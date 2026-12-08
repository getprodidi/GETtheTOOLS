import { el } from '../lib/dom.js';
import { formatBytes } from '../lib/format.js';
import { getPdfLib, openPdf, pdfBlob, pdfName } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { busy, button, download, field, stack, stats, table, textInput } from '../ui.js';

export default {
  mount(root, ctx) {
    let pdf = null;
    const titleIn = textInput('', { 'aria-label': 'Title' });
    const authorIn = textInput('', { 'aria-label': 'Author' });
    const subjectIn = textInput('', { 'aria-label': 'Subject' });
    const keywordsIn = textInput('', { placeholder: 'comma-separated keywords', 'aria-label': 'Keywords' });
    const creatorIn = textInput('', { 'aria-label': 'Creator application' });

    const statSlot = el('div');
    const pagesTableSlot = el('div');
    const fontsSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const saveBtn = button('Save metadata and download PDF', saveMetadata, { variant: 'primary', icon: 'download' });
    saveBtn.disabled = true;

    async function inspect(file) {
      if (!file) return;
      status.textContent = 'Reading PDF internals...';
      status.className = 'tool-status';
      try {
        pdf = await openPdf(file);
        const r = pdf.reader;
        titleIn.value = r.getTitle() || '';
        authorIn.value = r.getAuthor() || '';
        subjectIn.value = r.getSubject() || '';
        keywordsIn.value = r.getKeywords() || '';
        creatorIn.value = r.getCreator() || '';

        let headerVer = '1.x';
        const rawBytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
        const hdr = String.fromCharCode(...rawBytes);
        const m = /^%PDF-(\d\.\d)/.exec(hdr);
        if (m) headerVer = m[1];

        const jsMeta = await pdf.viewer.getMetadata().catch(() => ({ info: {} }));
        const encrypted = r.isEncrypted ? 'Yes' : 'No';

        const pageRows = [];
        const fonts = new Set();
        const limit = Math.min(pdf.pageCount, 30);
        for (let i = 1; i <= limit; i += 1) {
          const pLib = r.getPage(i - 1);
          const { width, height } = pLib.getSize();
          const rot = pLib.getRotation().angle;
          const inW = (width / 72).toFixed(2);
          const inH = (height / 72).toFixed(2);
          const orient = width > height ? 'Landscape' : 'Portrait';
          pageRows.push([String(i), `${Math.round(width)} × ${Math.round(height)} pt`, `${inW} × ${inH} in`, orient, `${rot}°`]);

          const pJs = await pdf.viewer.getPage(i);
          await pJs.getOperatorList().catch(() => {});
          for (const key of pJs.commonObjs?._objs?.keys?.() || []) {
            const obj = pJs.commonObjs._objs.get(key)?.data;
            if (obj?.name) fonts.add(obj.name);
          }
        }

        statSlot.replaceChildren(stats([
          ['PDF version', headerVer],
          ['Pages', String(pdf.pageCount)],
          ['Encrypted', encrypted],
          ['File size', formatBytes(file.size)],
          ['Fonts detected', String(fonts.size)],
          ['Producer', jsMeta?.info?.Producer || 'None'],
        ]));

        pagesTableSlot.replaceChildren(table(['Page', 'Points (pt)', 'Inches', 'Orientation', 'Rotation'], pageRows));
        fontsSlot.replaceChildren(fonts.size
          ? table(['Detected font resources'], [...fonts].sort().map((f) => [f]))
          : el('p', { class: 'muted' }, 'No named embedded fonts enumerated on inspected pages.'));

        saveBtn.disabled = false;
        status.textContent = pdf.pageCount > limit ? `Showing first ${limit} of ${pdf.pageCount} pages.` : `Inspected ${pdf.pageCount} pages.`;
        status.className = 'tool-status is-ok';
      } catch (err) {
        saveBtn.disabled = true;
        status.textContent = err.message;
        status.className = 'tool-status is-error';
      }
    }

    async function saveMetadata() {
      if (!pdf) return;
      await busy(saveBtn, async () => {
        const PDFLib = await getPdfLib();
        const doc = await PDFLib.PDFDocument.load(await pdf.file.arrayBuffer(), { ignoreEncryption: true });
        doc.setTitle(titleIn.value);
        doc.setAuthor(authorIn.value);
        doc.setSubject(subjectIn.value);
        doc.setKeywords(keywordsIn.value ? keywordsIn.value.split(',').map((s) => s.trim()).filter(Boolean) : []);
        doc.setCreator(creatorIn.value);
        doc.setModificationDate(new Date());
        download(await pdfBlob(doc), pdfName(pdf.name, 'edited-meta'));
        status.textContent = 'Saved PDF with updated metadata.';
        status.className = 'tool-status is-ok';
      });
    }

    const drop = pdfDrop(([f]) => inspect(f), { multiple: false, label: 'Drop a PDF to inspect structure and edit metadata' });
    root.append(stack(
      drop.el,
      statSlot,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Editable document info'),
        el('div', { class: 'grid-2' }, field('Title', titleIn), field('Author', authorIn)),
        el('div', { class: 'grid-2' }, field('Subject', subjectIn), field('Creator software', creatorIn)),
        field('Keywords', keywordsIn),
        el('div', { class: 'toolbar' }, saveBtn)),
      status,
      pagesTableSlot,
      fontsSlot,
    ));

    if (ctx.files?.[0]) inspect(ctx.files[0]);
  },
};
