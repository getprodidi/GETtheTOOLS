import { el } from '../lib/dom.js';
import { getPdfLib, openPdf, pdfBlob, pdfName } from '../lib/pdf.js';
import { pagePicker, pdfDrop } from '../lib/pdfui.js';
import { button, busy, download, notice, stack, toast } from '../ui.js';

export default {
  mount(root, ctx) {
    let pdf = null;
    let picker = null;
    const selected = new Set();

    const info = el('p', { class: 'muted' });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const pickerSlot = el('div');
    const saveBtn = button('Remove selected pages and download', save, { variant: 'primary', icon: 'trash' });
    const work = stack(
      info,
      el('div', { class: 'toolbar' },
        button('Select all', () => {
          if (!pdf) return;
          for (let p = 1; p <= pdf.pageCount; p += 1) selected.add(p);
          picker?.paint();
          sync();
        }, { size: 'sm' }),
        button('Clear selection', () => {
          selected.clear();
          picker?.paint();
          sync();
        }, { size: 'sm' }),
        button('Invert selection', () => {
          if (!pdf) return;
          for (let p = 1; p <= pdf.pageCount; p += 1) {
            if (selected.has(p)) selected.delete(p);
            else selected.add(p);
          }
          picker?.paint();
          sync();
        }, { size: 'sm' })),
      pickerSlot,
      status,
      el('div', { class: 'toolbar' }, saveBtn),
    );
    work.hidden = true;

    function sync() {
      if (!pdf) {
        saveBtn.disabled = true;
        return;
      }
      const removeCount = selected.size;
      const keepCount = pdf.pageCount - removeCount;
      if (removeCount === 0) {
        status.textContent = 'Select the pages you want to remove.';
        status.className = 'tool-status';
        saveBtn.disabled = true;
      } else if (keepCount <= 0) {
        status.textContent = 'At least one page must remain in the PDF.';
        status.className = 'tool-status is-error';
        saveBtn.disabled = true;
      } else {
        status.textContent = `${removeCount} ${removeCount === 1 ? 'page' : 'pages'} marked for removal; ${keepCount} will remain.`;
        status.className = 'tool-status';
        saveBtn.disabled = false;
      }
    }

    async function load(file) {
      picker?.destroy();
      pdf?.viewer.destroy();
      pdf = null;
      selected.clear();
      work.hidden = false;
      pickerSlot.replaceChildren(el('p', { class: 'busy' }, el('span', { class: 'spinner' }), `Opening ${file.name}…`));
      sync();
      try {
        pdf = await openPdf(file);
      } catch (err) {
        pickerSlot.replaceChildren(notice(err.message, 'error'));
        return;
      }
      info.textContent = `${pdf.name} · ${pdf.pageCount} ${pdf.pageCount === 1 ? 'page' : 'pages'}. Click pages to mark them for removal.`;
      picker = pagePicker(pdf, selected, sync);
      pickerSlot.replaceChildren(picker.el);
      sync();
    }

    async function save() {
      if (!pdf || selected.size === 0 || selected.size >= pdf.pageCount) return;
      await busy(saveBtn, async () => {
        const PDFLib = await getPdfLib();
        const out = await PDFLib.PDFDocument.create();
        const keep = [];
        for (let p = 1; p <= pdf.pageCount; p += 1) {
          if (!selected.has(p)) keep.push(p - 1);
        }
        const copied = await out.copyPages(pdf.reader, keep);
        copied.forEach((page) => out.addPage(page));
        download(await pdfBlob(out), pdfName(pdf.name, 'trimmed'));
        toast(`Saved PDF with ${keep.length} ${keep.length === 1 ? 'page' : 'pages'}.`);
      });
      sync();
    }

    const drop = pdfDrop(([file]) => load(file), { multiple: false, label: 'Drop a PDF here to remove pages' });
    root.append(stack(drop.el, work));
    ctx.onCleanup(() => {
      picker?.destroy();
      pdf?.viewer.destroy();
    });
    if (ctx.files.length) load(ctx.files[0]);
  },
};
