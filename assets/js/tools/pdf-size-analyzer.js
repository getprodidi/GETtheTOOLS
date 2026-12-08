import { el } from '../lib/dom.js';
import { formatBytes } from '../lib/format.js';
import { getPdfLib, openPdf } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { stack, stats, table } from '../ui.js';

export default {
  mount(root, ctx) {
    const statSlot = el('div');
    const tableSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    async function analyze(file) {
      if (!file) return;
      status.textContent = 'Analyzing PDF object sizes...';
      status.className = 'tool-status';
      try {
        const PDFLib = await getPdfLib();
        const pdf = await openPdf(file);
        const categories = { Images: 0, Fonts: 0, 'Content Streams': 0, Metadata: 0, 'Other Objects': 0 };
        const counts = { Images: 0, Fonts: 0, 'Content Streams': 0, Metadata: 0, 'Other Objects': 0 };

        for (const [, obj] of pdf.reader.context.enumerateIndirectObjects()) {
          const size = obj.sizeInBytes ? obj.sizeInBytes() : 0;
          let dict = null;
          if (obj instanceof PDFLib.PDFRawStream || obj instanceof PDFLib.PDFStream) dict = obj.dict;
          else if (obj instanceof PDFLib.PDFDict) dict = obj;

          const typeName = dict?.get?.(PDFLib.PDFName.of('Type'))?.toString?.() || '';
          const subtypeName = dict?.get?.(PDFLib.PDFName.of('Subtype'))?.toString?.() || '';

          if (subtypeName === '/Image') {
            categories.Images += size; counts.Images += 1;
          } else if (typeName === '/Font' || typeName === '/FontDescriptor' || subtypeName === '/Type1C' || subtypeName === '/CIDFontType0C' || dict?.has?.(PDFLib.PDFName.of('Length1'))) {
            categories.Fonts += size; counts.Fonts += 1;
          } else if (subtypeName === '/XML' || typeName === '/Metadata') {
            categories.Metadata += size; counts.Metadata += 1;
          } else if (obj instanceof PDFLib.PDFRawStream || obj instanceof PDFLib.PDFStream) {
            categories['Content Streams'] += size; counts['Content Streams'] += 1;
          } else {
            categories['Other Objects'] += size; counts['Other Objects'] += 1;
          }
        }

        const totalObj = Object.values(categories).reduce((a, b) => a + b, 0) || 1;
        const rows = Object.entries(categories)
          .sort((a, b) => b[1] - a[1])
          .map(([cat, bytes]) => [
            cat,
            String(counts[cat]),
            formatBytes(bytes),
            `${((bytes / totalObj) * 100).toFixed(1)}%`,
          ]);

        statSlot.replaceChildren(stats([
          ['File size', formatBytes(file.size)],
          ['Pages', String(pdf.pageCount)],
          ['Images share', `${((categories.Images / totalObj) * 100).toFixed(1)}%`],
          ['Fonts share', `${((categories.Fonts / totalObj) * 100).toFixed(1)}%`],
        ]));
        tableSlot.replaceChildren(table(['Resource bucket', 'Object count', 'Estimated bytes', 'Share of objects'], rows));
        status.textContent = `Inspected ${Object.values(counts).reduce((a, b) => a + b, 0)} indirect objects.`;
        status.className = 'tool-status is-ok';
      } catch (err) {
        statSlot.replaceChildren();
        tableSlot.replaceChildren();
        status.textContent = err.message;
        status.className = 'tool-status is-error';
      }
    }

    const drop = pdfDrop(([f]) => analyze(f), { multiple: false, label: 'Drop a PDF to inspect what takes up space' });
    root.append(stack(drop.el, status, statSlot, tableSlot));
    if (ctx.files?.[0]) analyze(ctx.files[0]);
  },
};
