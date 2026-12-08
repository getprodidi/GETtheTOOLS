import { el } from '../lib/dom.js';
import { formatBytes } from '../lib/format.js';
import { getPdfLib, openPdf, pdfBlob, pdfName } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { busy, button, download, stack, table } from '../ui.js';

export default {
  mount(root, ctx) {
    let pdf = null;
    const beforeSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const stripBtn = button('Strip all metadata and download PDF', stripMeta, { variant: 'primary', icon: 'download' });
    stripBtn.disabled = true;

    async function load(file) {
      if (!file) return;
      try {
        pdf = await openPdf(file);
        const r = pdf.reader;
        const rows = [
          ['Title', r.getTitle() || '(empty)'],
          ['Author', r.getAuthor() || '(empty)'],
          ['Subject', r.getSubject() || '(empty)'],
          ['Keywords', r.getKeywords() || '(empty)'],
          ['Creator', r.getCreator() || '(empty)'],
          ['Producer', r.getProducer() || '(empty)'],
          ['XMP catalog /Metadata', r.catalog.has(r.context.obj('Metadata').constructor.of ? (await getPdfLib()).PDFName.of('Metadata') : null) ? 'Checked on strip' : 'Checked on strip'],
        ].slice(0, 6);
        beforeSlot.replaceChildren(table(['Metadata field', 'Current value'], rows));
        stripBtn.disabled = false;
        status.textContent = `${file.name} (${formatBytes(file.size)}) ready to sanitize.`;
        status.className = 'tool-status';
      } catch (err) {
        stripBtn.disabled = true;
        status.textContent = err.message;
        status.className = 'tool-status is-error';
      }
    }

    async function stripMeta() {
      if (!pdf) return;
      await busy(stripBtn, async () => {
        const PDFLib = await getPdfLib();
        const doc = await PDFLib.PDFDocument.load(await pdf.file.arrayBuffer(), { ignoreEncryption: true });
        doc.setTitle('');
        doc.setAuthor('');
        doc.setSubject('');
        doc.setKeywords([]);
        doc.setCreator('');
        doc.setProducer('');
        doc.catalog.delete(PDFLib.PDFName.of('Metadata'));
        const infoDict = doc.getInfoDict();
        for (const k of ['Title', 'Author', 'Subject', 'Keywords', 'Creator', 'Producer', 'CreationDate', 'ModDate']) {
          infoDict.delete(PDFLib.PDFName.of(k));
        }
        const blob = await pdfBlob(doc);
        download(blob, pdfName(pdf.name, 'clean'));
        status.textContent = `Metadata removed. New size: ${formatBytes(blob.size)}.`;
        status.className = 'tool-status is-ok';
      });
    }

    const drop = pdfDrop(([f]) => load(f), { multiple: false, label: 'Drop a PDF to strip metadata' });
    root.append(stack(drop.el, el('div', { class: 'toolbar' }, stripBtn), status, beforeSlot));
    if (ctx.files?.[0]) load(ctx.files[0]);
  },
};
