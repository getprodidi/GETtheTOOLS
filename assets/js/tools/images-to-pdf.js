import { el } from '../lib/dom.js';
import { formatBytes, randomId } from '../lib/format.js';
import { canvasToBlob, loadImage, makeCanvas, sourceFormat } from '../lib/imaging.js';
import { getPdfLib, pdfBlob } from '../lib/pdf.js';
import { makeSortable } from '../lib/pdfui.js';
import { button, busy, download, field, fileDrop, select, stack, textInput } from '../ui.js';

const PAGE_SIZES = {
  fit: ['Fit each page to image', null],
  'a4-p': ['A4 portrait', [595.28, 841.89]],
  'a4-l': ['A4 landscape', [841.89, 595.28]],
  'letter-p': ['US Letter portrait', [612, 792]],
  'letter-l': ['US Letter landscape', [792, 612]],
};

export default {
  mount(root, ctx) {
    const items = [];
    let pageSize = 'a4-p';
    let margin = 24;

    const list = el('ul', { class: 'file-list file-list--drag' });
    const note = el('p', { class: 'muted' });
    const nameIn = textInput('', { placeholder: 'images.pdf' });
    const buildBtn = button('Create PDF', buildPdf, { variant: 'primary', icon: 'download' });

    const sizeSel = select(Object.entries(PAGE_SIZES).map(([k, [label]]) => [k, label]), pageSize, (v) => { pageSize = v; });
    const marginSel = select([['0', 'None'], ['24', 'Small (24 pt)'], ['48', 'Medium (48 pt)']], String(margin), (v) => { margin = Number(v); });

    const move = (index, delta) => {
      const [item] = items.splice(index, 1);
      items.splice(index + delta, 0, item);
      paint();
    };

    function paint() {
      list.replaceChildren(...items.map((item, index) => {
        const meta = item.error ? item.error
          : item.image ? `${item.image.width} × ${item.image.height} · ${formatBytes(item.file.size)}`
            : 'Reading…';
        return el('li', { class: `file-row${item.error ? ' is-error' : ''}`, 'data-id': item.id, draggable: true },
          item.preview,
          el('div', { class: 'file-row__body' },
            el('span', { class: 'file-row__name' }, item.file.name),
            el('span', { class: 'file-row__meta' }, meta)),
          el('div', { class: 'file-row__actions' },
            button('', () => move(index, -1), {
              size: 'sm', icon: 'arrowUp', title: 'Move up', 'aria-label': `Move ${item.file.name} up`, disabled: index === 0,
            }),
            button('', () => move(index, 1), {
              size: 'sm', icon: 'arrowDown', title: 'Move down', 'aria-label': `Move ${item.file.name} down`, disabled: index === items.length - 1,
            }),
            button('', () => {
              URL.revokeObjectURL(item.preview.src);
              item.image?.close();
              items.splice(index, 1);
              paint();
            }, { size: 'sm', icon: 'trash', title: 'Remove', 'aria-label': `Remove ${item.file.name}` })));
      }));

      const ready = items.filter((i) => i.image);
      buildBtn.disabled = ready.length === 0;
      note.textContent = items.length
        ? `${ready.length} of ${items.length} ${items.length === 1 ? 'image' : 'images'} ready. Drag rows to change page order.`
        : 'Add one or more images.';
    }

    makeSortable(list, (ids) => {
      items.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
      paint();
    });

    async function addFiles(incoming) {
      for (const file of incoming) {
        const preview = el('img', { class: 'thumb', alt: '' });
        preview.src = URL.createObjectURL(file);
        const item = { id: randomId(), file, image: null, error: '', preview };
        items.push(item);
        paint();
        try {
          item.image = await loadImage(file);
        } catch (err) {
          item.error = err.message;
        }
        paint();
      }
    }

    async function embedImage(doc, item) {
      const fmt = sourceFormat(item.file);
      if (fmt === 'jpeg') {
        try {
          return await doc.embedJpg(new Uint8Array(await item.file.arrayBuffer()));
        } catch {
          // Fall back to canvas PNG if JPEG decoding in pdf-lib fails.
        }
      }
      if (fmt === 'png') {
        try {
          return await doc.embedPng(new Uint8Array(await item.file.arrayBuffer()));
        } catch {
          // Fall back to canvas PNG below.
        }
      }
      const canvas = makeCanvas(item.image.width, item.image.height);
      canvas.getContext('2d').drawImage(item.image.source, 0, 0);
      const png = await canvasToBlob(canvas, 'image/png');
      return doc.embedPng(new Uint8Array(await png.arrayBuffer()));
    }

    async function buildPdf() {
      const ready = items.filter((i) => i.image);
      if (!ready.length) return;
      await busy(buildBtn, async () => {
        const PDFLib = await getPdfLib();
        const doc = await PDFLib.PDFDocument.create();
        const fixed = PAGE_SIZES[pageSize][1];

        for (const item of ready) {
          const embedded = await embedImage(doc, item);
          const dims = embedded.scale(1);
          const pad = margin;
          if (!fixed) {
            const page = doc.addPage([dims.width + pad * 2, dims.height + pad * 2]);
            page.drawImage(embedded, { x: pad, y: pad, width: dims.width, height: dims.height });
          } else {
            const [pw, ph] = fixed;
            const availW = Math.max(10, pw - pad * 2);
            const availH = Math.max(10, ph - pad * 2);
            const ratio = Math.min(availW / dims.width, availH / dims.height);
            const drawW = dims.width * ratio;
            const drawH = dims.height * ratio;
            const page = doc.addPage([pw, ph]);
            page.drawImage(embedded, {
              x: (pw - drawW) / 2,
              y: (ph - drawH) / 2,
              width: drawW,
              height: drawH,
            });
          }
        }
        const filename = `${(nameIn.value.trim() || 'images.pdf').replace(/\.pdf$/i, '')}.pdf`;
        download(await pdfBlob(doc), filename);
      });
    }

    const drop = fileDrop({
      accept: 'image/*',
      label: 'Drop images here to combine into a PDF',
      hint: 'Supports PNG, JPEG, WebP, GIF and SVG. Drag items to reorder pages.',
      buttonLabel: 'Choose images',
      onFiles: addFiles,
    });

    root.append(stack(
      drop.el,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Page layout'),
        el('div', { class: 'grid-3' },
          field('Page size', sizeSel),
          field('Margin', marginSel),
          field('File name', nameIn))),
      list,
      el('div', { class: 'toolbar' }, buildBtn),
      note,
    ));

    paint();
    ctx.onCleanup(() => {
      for (const item of items) {
        URL.revokeObjectURL(item.preview.src);
        item.image?.close();
      }
    });
    if (ctx.files.length) addFiles(ctx.files);
  },
};
