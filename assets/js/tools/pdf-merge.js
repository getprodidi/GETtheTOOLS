import { el } from '../lib/dom.js';
import { getPdfLib, pdfBlob } from '../lib/pdf.js';
import { entryRow, makeSortable, openEntries, pdfDrop } from '../lib/pdfui.js';
import { button, busy, download, field, stack, textInput } from '../ui.js';

export default {
  mount(root, ctx) {
    const entries = [];
    const list = el('ul', { class: 'file-list file-list--drag' });
    const name = textInput('', { placeholder: 'merged.pdf' });
    const merge = button('Merge PDFs', run, { variant: 'primary', icon: 'download' });
    const note = el('p', { class: 'muted' });

    const paint = () => {
      list.replaceChildren(...entries.map((entry, index) => entryRow(entry, [
        button('', () => move(index, -1), {
          size: 'sm', icon: 'arrowUp', title: 'Move up', 'aria-label': `Move ${entry.file.name} up`, disabled: index === 0,
        }),
        button('', () => move(index, 1), {
          size: 'sm', icon: 'arrowDown', title: 'Move down', 'aria-label': `Move ${entry.file.name} down`, disabled: index === entries.length - 1,
        }),
        button('', () => {
          entries.splice(index, 1);
          paint();
        }, { size: 'sm', icon: 'trash', title: 'Remove', 'aria-label': `Remove ${entry.file.name}` }),
      ])));
      for (const item of list.children) item.draggable = true;
      const ready = entries.filter((entry) => entry.pdf).length;
      merge.disabled = ready < 2;
      note.textContent = entries.length
        ? `${ready} of ${entries.length} files ready. Drag a file to change the order; its pages keep their own sequence.`
        : 'Add two or more PDFs.';
    };

    const move = (index, offset) => {
      const [entry] = entries.splice(index, 1);
      entries.splice(index + offset, 0, entry);
      paint();
    };

    makeSortable(list, (ids) => {
      entries.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
      paint();
    });

    async function run() {
      await busy(merge, async () => {
        const PDFLib = await getPdfLib();
        const merged = await PDFLib.PDFDocument.create();
        for (const entry of entries) {
          if (!entry.pdf) continue;
          const pages = await merged.copyPages(entry.pdf.reader, entry.pdf.reader.getPageIndices());
          pages.forEach((page) => merged.addPage(page));
        }
        const filename = `${(name.value.trim() || 'merged.pdf').replace(/\.pdf$/i, '')}.pdf`;
        download(await pdfBlob(merged), filename);
      });
      paint();
    }

    const add = (files) => openEntries(files, {
      onAdd: (created) => {
        entries.push(...created);
        paint();
      },
      onChange: paint,
    });
    ctx.onCleanup(() => entries.forEach((entry) => entry.pdf?.viewer.destroy()));

    const drop = pdfDrop(add);
    root.append(stack(drop.el, list, el('div', { class: 'row' }, merge, field('File name', name)), note));
    paint();
    if (ctx.files.length) add(ctx.files);
  },
};
