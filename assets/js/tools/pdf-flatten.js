import { el } from '../lib/dom.js';
import { formatBytes } from '../lib/format.js';
import { canvasToBlob } from '../lib/imaging.js';
import { getPdfLib, openPdf, pdfBlob, pdfName, renderPage } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { busy, button, download, field, notice, segmented, select, stack, stats } from '../ui.js';

export default {
  mount(root, ctx) {
    let pdf = null;
    const state = { mode: 'form', dpi: 150, fieldCount: 0 };

    const info = el('p', { class: 'muted' });
    const summarySlot = el('div');
    const warnSlot = el('div');
    const progress = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    const dpiSel = select([
      ['100', '100 dpi (compact)'],
      ['150', '150 dpi (standard reading)'],
      ['200', '200 dpi (sharp print)'],
      ['300', '300 dpi (high resolution, large)'],
    ], String(state.dpi), (v) => { state.dpi = Number(v); });
    const dpiWrap = field('Rasterize resolution', dpiSel, 'Pages are drawn as JPEG images so annotations, signatures, and forms become fixed pixels.');
    dpiWrap.hidden = true;

    const modeSeg = segmented('flatten-mode', [
      ['form', 'Flatten vector form fields'],
      ['raster', 'Rasterize every page as images'],
    ], state.mode, (v) => {
      state.mode = v;
      dpiWrap.hidden = v !== 'raster';
    }, { label: 'Method' });

    const runBtn = button('Flatten and download PDF', run, { variant: 'primary', icon: 'download' });
    runBtn.disabled = true;

    const work = stack(
      info,
      summarySlot,
      el('div', { class: 'options' }, modeSeg, dpiWrap),
      warnSlot,
      progress,
      el('div', { class: 'toolbar' }, runBtn),
    );
    work.hidden = true;

    async function load(file) {
      pdf?.viewer.destroy();
      pdf = null;
      work.hidden = false;
      warnSlot.replaceChildren();
      progress.textContent = '';
      runBtn.disabled = true;
      info.textContent = `Opening ${file.name}…`;
      try {
        pdf = await openPdf(file);
        const PDFLib = await getPdfLib();
        const freshBytes = new Uint8Array(await file.arrayBuffer());
        const doc = await PDFLib.PDFDocument.load(freshBytes, { ignoreEncryption: true });
        let fields = 0;
        let hasXfa = false;
        try {
          const form = doc.getForm();
          hasXfa = Boolean(form.hasXFA?.());
          fields = form.getFields().length;
        } catch {
          fields = 0;
        }
        state.fieldCount = fields;
        info.textContent = `${file.name} (${formatBytes(file.size)}).`;
        summarySlot.replaceChildren(stats([
          ['Pages', String(pdf.pageCount)],
          ['AcroForm fields', String(fields)],
          ['File size', formatBytes(file.size)],
        ]));
        if (hasXfa) {
          warnSlot.replaceChildren(notice('This PDF uses Adobe XFA form data, which vector form flattening cannot bake cleanly. Switch to Rasterize mode if fields disappear.', 'warn'));
        } else if (fields === 0) {
          warnSlot.replaceChildren(notice('No editable AcroForm fields were detected. Choose Rasterize mode to flatten annotations, stamps, or layers visually.', 'info'));
        }
        runBtn.disabled = false;
      } catch (err) {
        info.textContent = '';
        summarySlot.replaceChildren();
        warnSlot.replaceChildren(notice(err.message, 'error'));
      }
    }

    async function run() {
      if (!pdf) return;
      await busy(runBtn, async () => {
        const PDFLib = await getPdfLib();
        const bytes = new Uint8Array(await pdf.file.arrayBuffer());
        if (state.mode === 'form') {
          const doc = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
          const form = doc.getForm();
          form.flatten();
          const blob = await pdfBlob(doc);
          download(blob, pdfName(pdf.name, 'flattened'));
          progress.textContent = `Flattened ${state.fieldCount} form field(s) cleanly.`;
          progress.className = 'tool-status is-ok';
          return;
        }

        const outDoc = await PDFLib.PDFDocument.create();
        const scale = state.dpi / 72;
        for (let pageNumber = 1; pageNumber <= pdf.pageCount; pageNumber += 1) {
          progress.textContent = `Rendering page ${pageNumber} of ${pdf.pageCount}…`;
          progress.className = 'tool-status';
          const canvas = await renderPage(pdf, pageNumber, { scale });
          const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', 0.9);
          const embedded = await outDoc.embedJpg(new Uint8Array(await jpgBlob.arrayBuffer()));
          const page = outDoc.addPage([embedded.width / scale, embedded.height / scale]);
          page.drawImage(embedded, { x: 0, y: 0, width: embedded.width / scale, height: embedded.height / scale });
        }
        const blob = await pdfBlob(outDoc);
        download(blob, pdfName(pdf.name, 'rasterized'));
        progress.textContent = `Rasterized ${pdf.pageCount} page(s) (${formatBytes(blob.size)}).`;
        progress.className = 'tool-status is-ok';
      });
    }

    ctx.onCleanup(() => pdf?.viewer.destroy());
    const drop = pdfDrop(([file]) => load(file), { multiple: false, label: 'Drop a PDF here to flatten forms or pages' });
    root.append(stack(drop.el, work));
    if (ctx.files.length) load(ctx.files[0]);
  },
};
