// Parameterized PDF tools for Wave 4: blank page detector, page counters, boxes, version, color spaces,
// structure summary, format-locked PDF->image exporters (PNG/JPG/WebP), and page extraction/studio.
import { el } from '../lib/dom.js';
import { toCSV } from '../lib/csv.js';
import { canvasToBlob, encodeCanvas, supportsWebp } from '../lib/imaging.js';
import { getPdfLib, openPdf, pdfBlob, pdfName, renderPage } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { createZip } from '../lib/zip.js';
import { busy, button, download, downloadText, field, numberInput, select, slider, stack, stats, table } from '../ui.js';

function paperName(wPt, hPt) {
  const a = Math.min(wPt, hPt); const b = Math.max(wPt, hPt);
  if (Math.abs(a - 595) < 6 && Math.abs(b - 842) < 6) return 'A4';
  if (Math.abs(a - 612) < 6 && Math.abs(b - 792) < 6) return 'US Letter';
  if (Math.abs(a - 612) < 6 && Math.abs(b - 1008) < 6) return 'US Legal';
  if (Math.abs(a - 420) < 6 && Math.abs(b - 595) < 6) return 'A5';
  if (Math.abs(a - 842) < 6 && Math.abs(b - 1191) < 6) return 'A3';
  return 'Custom';
}

function makePdfImageExportPreset({ format = 'png' } = {}) {
  return {
    mount(root, ctx) {
      let pdf = null;
      let scale = 2;
      let quality = 0.9;
      const scaleSel = select([['1', '1x (72 DPI)'], ['2', '2x (144 DPI)'], ['3', '3x (216 DPI)']], '2', (v) => { scale = Number(v); });
      const qSlider = slider({ label: 'Quality', min: 30, max: 100, step: 5, value: 90, format: (v) => `${v}%`, onInput: (v) => { quality = v / 100; } });
      if (format === 'png') qSlider.hidden = true;
      const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, `Open a PDF to render every page to ${format.toUpperCase()}.`);
      const exportBtn = button(`Export all pages (${format.toUpperCase()})`, runExport, { variant: 'primary', icon: 'download' });
      exportBtn.disabled = true;

      async function runExport() {
        if (!pdf) return;
        await busy(exportBtn, async () => {
          const targetFmt = format === 'webp' && !supportsWebp() ? 'jpeg' : format;
          const ext = targetFmt === 'jpeg' ? 'jpg' : targetFmt;
          const entries = [];
          for (let p = 1; p <= pdf.pageCount; p += 1) {
            const c = await renderPage(pdf, p, { scale });
            const blob = targetFmt === 'png'
              ? await canvasToBlob(c, 'image/png', 1)
              : await encodeCanvas(c, { format: targetFmt, quality });
            entries.push({ path: `${pdf.name.replace(/\.pdf$/i, '')}-p${String(p).padStart(3, '0')}.${ext}`, blob });
          }
          if (entries.length === 1) download(entries[0].blob, entries[0].path);
          else download(await createZip(entries.map((e) => ({ path: e.path, data: e.blob }))), `${pdf.name.replace(/\.pdf$/i, '')}-${ext}.zip`);
          status.textContent = `Exported ${entries.length} ${ext.toUpperCase()} file(s).`;
          status.className = 'tool-status is-ok';
        });
      }

      async function open(file) {
        if (!file) return;
        pdf = await openPdf(file);
        exportBtn.disabled = false;
        status.textContent = `Loaded ${file.name} (${pdf.pageCount} pages).`;
        status.className = 'tool-status is-ok';
      }

      root.append(stack(pdfDrop(([f]) => f && open(f), { multiple: false }).el, el('div', { class: 'options' }, field('Scale', scaleSel), qSlider, el('div', { class: 'toolbar' }, exportBtn)), status));
      if (ctx.files?.[0]) open(ctx.files[0]);
    },
  };
}

export const pdfToPng = makePdfImageExportPreset({ format: 'png' });
export const pdfToJpg = makePdfImageExportPreset({ format: 'jpeg' });
export const pdfToWebp = makePdfImageExportPreset({ format: 'webp' });

export const pdfDeleteBlank = {
  mount(root, ctx) {
    let pdf = null;
    let blankPages = [];
    const rangeIn = el('input', { class: 'input', type: 'text', placeholder: 'Pages to drop, e.g. 2, 5-7', 'aria-label': 'Pages to drop' });
    const statSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Open a PDF to scan for blank pages or drop specific page numbers.');
    const saveBtn = button('Save cleaned PDF', saveOut, { variant: 'primary', icon: 'download' });
    saveBtn.disabled = true;

    async function open(file) {
      if (!file) return;
      pdf = await openPdf(file);
      blankPages = [];
      for (let p = 1; p <= pdf.pageCount; p += 1) {
        const page = await pdf.viewer.getPage(p);
        const tc = await page.getTextContent();
        const hasText = (tc.items || []).some((it) => it.str && it.str.trim());
        if (!hasText) {
          const thumb = await renderPage(pdf, p, { maxWidth: 96 });
          const d = thumb.getContext('2d').getImageData(0, 0, thumb.width, thumb.height).data;
          let nonWhite = 0;
          for (let i = 0; i < d.length; i += 4) if (d[i] < 248 || d[i + 1] < 248 || d[i + 2] < 248) nonWhite += 1;
          if (nonWhite < (d.length / 4) * 0.005) blankPages.push(p);
        }
      }
      rangeIn.value = blankPages.join(', ');
      saveBtn.disabled = false;
      statSlot.replaceChildren(stats([
        ['Total pages', String(pdf.pageCount)],
        ['Detected blank pages', blankPages.length ? blankPages.join(', ') : 'None'],
      ]));
      status.textContent = blankPages.length
        ? `Detected ${blankPages.length} blank page(s): ${blankPages.join(', ')}.`
        : 'No blank pages detected. Enter page numbers or ranges to remove manually.';
      status.className = 'tool-status is-ok';
    }

    function parseRanges(spec, maxPage) {
      const drop = new Set();
      for (const tok of spec.split(',').map((s) => s.trim()).filter(Boolean)) {
        const m = /^(\d+)-(\d+)$/.exec(tok);
        if (m) {
          const a = Math.max(1, Number(m[1])); const b = Math.min(maxPage, Number(m[2]));
          for (let i = a; i <= b; i += 1) drop.add(i);
        } else if (/^\d+$/.test(tok)) {
          const p = Number(tok);
          if (p >= 1 && p <= maxPage) drop.add(p);
        }
      }
      return drop;
    }

    async function saveOut() {
      if (!pdf) return;
      await busy(saveBtn, async () => {
        const { PDFDocument } = await getPdfLib();
        const src = await PDFDocument.load(await pdf.file.arrayBuffer());
        const dropSet = parseRanges(rangeIn.value, src.getPageCount());
        const keepIndices = Array.from({ length: src.getPageCount() }, (_, i) => i).filter((i) => !dropSet.has(i + 1));
        if (!keepIndices.length) throw new Error('At least one page must remain.');
        const out = await PDFDocument.create();
        const copied = await out.copyPages(src, keepIndices);
        copied.forEach((p) => out.addPage(p));
        download(await pdfBlob(out), pdfName(pdf.name, 'cleaned'));
        status.textContent = `Saved ${keepIndices.length} remaining pages.`;
        status.className = 'tool-status is-ok';
      });
    }

    root.append(stack(
      pdfDrop(([f]) => f && open(f), { multiple: false }).el,
      field('Pages / ranges to remove (auto-filled when blank pages found)', rangeIn),
      el('div', { class: 'toolbar' }, saveBtn),
      status,
      statSlot,
    ));
    if (ctx.files?.[0]) open(ctx.files[0]);
  },
};

function makePdfAuditTool(kind) {
  return {
    mount(root, ctx) {
      const statSlot = el('div');
      const tableSlot = el('div');
      const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Open a PDF to inspect its internal structure.');
      let lastRows = []; let headers = [];

      const csvBtn = button('Download CSV', () => lastRows.length && downloadText(`${toCSV(lastRows, { headers })}\n`, `pdf-${kind}.csv`, 'text/csv;charset=utf-8'), { size: 'sm', icon: 'download' });
      csvBtn.disabled = true;

      async function open(file) {
        if (!file) return;
        const { PDFName } = await getPdfLib();
        const rawBytes = new Uint8Array(await file.arrayBuffer());
        const headerStr = new TextDecoder('latin1').decode(rawBytes.subarray(0, 64));
        const verMatch = /%PDF-(\d\.\d)/.exec(headerStr);
        const tailStr = new TextDecoder('latin1').decode(rawBytes.subarray(Math.max(0, rawBytes.length - 4096)));
        const headStr = new TextDecoder('latin1').decode(rawBytes.subarray(0, Math.min(2048, rawBytes.length)));

        const pdf = await openPdf(file);
        const pages = pdf.reader.getPages();
        const ctxDoc = pdf.reader.context;

        if (kind === 'version') {
          const isLin = /\/Linearized\b/.test(headStr);
          const isTagged = Boolean(pdf.reader.catalog.get(PDFName.of('MarkInfo')));
          headers = ['Property', 'Value'];
          lastRows = [
            ['PDF Header Version', verMatch ? verMatch[1] : 'Unknown'],
            ['Fast Web View (Linearized)', isLin ? 'Yes' : 'No'],
            ['Tagged PDF (MarkInfo)', isTagged ? 'Yes' : 'No'],
            ['Page Count', String(pdf.pageCount)],
            ['Title / Creator / Producer', [pdf.reader.getTitle() || '-', pdf.reader.getCreator() || '-', pdf.reader.getProducer() || '-'].join(' | ')],
            ['Incremental %%EOF markers', String((tailStr.match(/%%EOF/g) || []).length || 1)],
          ];
          statSlot.replaceChildren(stats([['PDF Version', verMatch ? verMatch[1] : '-'], ['Pages', String(pdf.pageCount)], ['Fast Web View', isLin ? 'Yes' : 'No'], ['Tagged', isTagged ? 'Yes' : 'No']]));
        } else if (kind === 'dimensions' || kind === 'counter') {
          headers = ['Page', 'Paper Size', 'Width x Height (pt)', 'Inches (in)', 'Rotation', 'MediaBox'];
          lastRows = pages.map((p, i) => {
            const { width, height } = p.getSize();
            const rot = p.getRotation()?.angle || 0;
            const mb = p.getMediaBox();
            return [String(i + 1), paperName(width, height), `${width.toFixed(1)} x ${height.toFixed(1)}`, `${(width / 72).toFixed(2)} x ${(height / 72).toFixed(2)}`, `${rot}°`, `[${mb.x}, ${mb.y}, ${mb.width.toFixed(0)}, ${mb.height.toFixed(0)}]`];
          });
          const portrait = pages.filter((p) => p.getSize().height >= p.getSize().width).length;
          statSlot.replaceChildren(stats([['Pages', String(pdf.pageCount)], ['Portrait / Landscape', `${portrait} / ${pdf.pageCount - portrait}`], ['Primary paper', lastRows[0]?.[1] || '-']]));
        } else {
          // colorspace or structure
          let xobjCount = 0; let annotCount = 0;
          const colorSpaces = new Set();
          headers = ['Page', 'XObjects', 'Annotations', 'Fonts', 'ColorSpaces'];
          lastRows = pages.map((p, i) => {
            const res = ctxDoc.lookup(p.node.Resources?.());
            const xobj = res?.get ? ctxDoc.lookup(res.get(PDFName.of('XObject'))) : null;
            const fnt = res?.get ? ctxDoc.lookup(res.get(PDFName.of('Font'))) : null;
            const cs = res?.get ? ctxDoc.lookup(res.get(PDFName.of('ColorSpace'))) : null;
            const annots = p.node.Annots?.();
            const xc = xobj?.entries ? [...xobj.entries()].length : 0;
            const ac = annots?.size ? annots.size() : 0;
            const fc = fnt?.entries ? [...fnt.entries()].length : 0;
            xobjCount += xc; annotCount += ac;
            const csNames = [];
            if (cs?.entries) for (const [k] of cs.entries()) { const nm = String(k).replace(/^\//, ''); csNames.push(nm); colorSpaces.add(nm); }
            return [String(i + 1), String(xc), String(ac), String(fc), csNames.join(', ') || 'Default Device'];
          });
          statSlot.replaceChildren(stats([['Pages', String(pdf.pageCount)], ['XObjects', String(xobjCount)], ['Annotations', String(annotCount)], ['Color spaces', colorSpaces.size ? [...colorSpaces].join(', ') : 'DeviceRGB/Gray']]));
        }
        tableSlot.replaceChildren(table(headers, lastRows));
        csvBtn.disabled = !lastRows.length;
        status.textContent = `Audited ${file.name} (${pdf.pageCount} pages).`;
        status.className = 'tool-status is-ok';
      }

      root.append(stack(pdfDrop(([f]) => f && open(f), { multiple: false }).el, el('div', { class: 'toolbar' }, csvBtn), status, statSlot, tableSlot));
      if (ctx.files?.[0]) open(ctx.files[0]);
    },
  };
}

export const pdfPageCounter = makePdfAuditTool('counter');
export const pdfPageDimensions = makePdfAuditTool('dimensions');
export const pdfVersion = makePdfAuditTool('version');
export const pdfColorSpace = makePdfAuditTool('colorspace');
export const pdfStructure = makePdfAuditTool('structure');
