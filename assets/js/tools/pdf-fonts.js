import { el } from '../lib/dom.js';
import { toCSV } from '../lib/csv.js';
import { getPdfLib, openPdf } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { button, downloadText, stack, stats, table } from '../ui.js';

export default {
  mount(root, ctx) {
    let rows = [];
    let fileStem = 'pdf-fonts';
    const statSlot = el('div');
    const tableSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Open a PDF to inspect fonts, subtypes, encodings, and embedding status.');
    const csvBtn = button('Download CSV report', () => {
      if (!rows.length) return;
      downloadText(toCSV(rows, { headers: ['Font', 'Subtype', 'Encoding', 'Embedded', 'Pages'] }), `${fileStem}-fonts.csv`, 'text/csv;charset=utf-8');
    }, { variant: 'primary', icon: 'download' });
    csvBtn.disabled = true;

    async function loadFile(file) {
      if (!file) return;
      fileStem = file.name.replace(/\.pdf$/i, '');
      rows = [];
      tableSlot.replaceChildren();
      try {
        const { PDFName } = await getPdfLib();
        const pdf = await openPdf(file);
        const ctxDoc = pdf.reader.context;
        const found = new Map();
        const nameOf = (v) => (v?.asString ? v.asString() : v?.encodedName ? decodeURIComponent(v.encodedName.replace(/^\//, '')) : v ? String(v).replace(/^\//, '') : '-');

        const pages = pdf.reader.getPages();
        pages.forEach((page, pIdx) => {
          const res = ctxDoc.lookup(page.node.Resources?.());
          const fontDict = res?.get ? ctxDoc.lookup(res.get(PDFName.of('Font'))) : null;
          if (!fontDict || !fontDict.entries) return;
          for (const [_key, refOrObj] of fontDict.entries()) {
            const fontObj = ctxDoc.lookup(refOrObj);
            if (!fontObj?.get) continue;
            const base = nameOf(ctxDoc.lookup(fontObj.get(PDFName.of('BaseFont')))) || 'Unnamed';
            const subtype = nameOf(ctxDoc.lookup(fontObj.get(PDFName.of('Subtype'))));
            const encObj = ctxDoc.lookup(fontObj.get(PDFName.of('Encoding')));
            const enc = encObj?.encodedName ? nameOf(encObj) : encObj ? 'Custom' : '-';

            let embedded = 'No';
            const descRef = fontObj.get(PDFName.of('FontDescriptor'));
            const desc = descRef ? ctxDoc.lookup(descRef) : null;
            if (desc?.get) {
              if (desc.get(PDFName.of('FontFile')) || desc.get(PDFName.of('FontFile2')) || desc.get(PDFName.of('FontFile3'))) {
                embedded = 'Yes';
              }
            }
            const sig = `${base}|${subtype}|${enc}|${embedded}`;
            if (!found.has(sig)) found.set(sig, { base, subtype, enc, embedded, pages: new Set() });
            found.get(sig).pages.add(pIdx + 1);
          }
        });

        rows = [...found.values()].map((f) => [f.base, f.subtype, f.enc, f.embedded, [...f.pages].join(', ')]);
        const embeddedCount = rows.filter((r) => r[3] === 'Yes').length;
        statSlot.replaceChildren(stats([
          ['Pages', String(pdf.pageCount)],
          ['Unique font entries', String(rows.length)],
          ['Embedded fonts', String(embeddedCount)],
          ['Non-embedded', String(rows.length - embeddedCount)],
        ]));
        if (rows.length) {
          tableSlot.replaceChildren(table(['Font name', 'Subtype', 'Encoding', 'Embedded', 'Pages'], rows));
        }
        csvBtn.disabled = !rows.length;
        status.textContent = rows.length ? `Found ${rows.length} font entries across ${pdf.pageCount} pages.` : 'No resource font dictionaries declared on these pages (scanned or outlined PDF).';
        status.className = 'tool-status is-ok';
      } catch (err) {
        status.textContent = err.message || 'Could not inspect fonts in this PDF.';
        status.className = 'tool-status is-error';
      }
    }

    root.append(stack(
      pdfDrop(([f]) => f && loadFile(f), { multiple: false }).el,
      el('div', { class: 'toolbar' }, csvBtn),
      status,
      statSlot,
      tableSlot,
    ));

    if (ctx.files?.[0]) loadFile(ctx.files[0]);
  },
};
