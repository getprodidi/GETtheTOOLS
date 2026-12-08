import { el } from '../lib/dom.js';
import { fileStem } from '../lib/format.js';
import { pdfPageTextToHtml } from '../lib/office.js';
import { openPdf } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { button, copyWithToast, downloadText, stack, stats } from '../ui.js';

export default {
  mount(root, ctx) {
    let lastHtml = '';
    let stem = 'document';

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Open a PDF to convert text layers into clean semantic HTML.');
    const statSlot = el('div');
    const codeOut = el('pre', { class: 'output', style: { maxHeight: '300px', overflow: 'auto' } });
    codeOut.hidden = true;
    const frame = el('iframe', {
      title: 'Converted HTML preview',
      sandbox: '',
      style: { width: '100%', minHeight: '280px', border: '1px solid var(--line-strong)', borderRadius: 'var(--r-s)', background: '#ffffff' },
    });
    frame.hidden = true;

    const dlBtn = button('Download HTML', () => lastHtml && downloadText(lastHtml, `${stem}.html`, 'text/html;charset=utf-8'), { variant: 'primary', icon: 'download' });
    const copyBtn = button('Copy HTML', () => copyWithToast(lastHtml, 'HTML copied'), { size: 'sm' });
    dlBtn.disabled = copyBtn.disabled = true;

    async function loadFile(file) {
      if (!file) return;
      stem = fileStem(file.name);
      status.textContent = 'Extracting PDF text layout...';
      status.className = 'tool-status';
      try {
        const pdf = await openPdf(file);
        const pages = [];
        for (let p = 1; p <= pdf.pageCount; p += 1) {
          const page = await pdf.viewer.getPage(p);
          const tc = await page.getTextContent();
          const items = (tc.items || []).map((it) => ({
            str: it.str,
            x: it.transform?.[4] || 0,
            y: it.transform?.[5] || 0,
            height: Math.abs(it.transform?.[3] || it.height || 12),
            width: it.width || 0,
          }));
          pages.push({ pageNum: p, items });
        }

        const res = pdfPageTextToHtml(pages, stem);
        lastHtml = res.fullHtml;
        codeOut.textContent = res.bodyHtml;
        codeOut.hidden = false;
        frame.srcdoc = res.fullHtml;
        frame.hidden = false;
        dlBtn.disabled = copyBtn.disabled = false;

        statSlot.replaceChildren(stats([
          ['Pages', String(pdf.pageCount)],
          ['Headings inferred', String(res.headingCount)],
          ['Paragraphs / Items', String(res.paragraphCount)],
        ]));
        status.textContent = `Converted ${pdf.pageCount} pages to semantic HTML.`;
        status.className = 'tool-status is-ok';
      } catch (err) {
        status.textContent = err.message || 'Could not extract HTML from PDF.';
        status.className = 'tool-status is-error';
      }
    }

    root.append(stack(
      pdfDrop(([f]) => f && loadFile(f), { multiple: false }).el,
      el('div', { class: 'toolbar' }, dlBtn, copyBtn),
      status,
      statSlot,
      frame,
      codeOut,
    ));

    if (ctx.files?.[0]) loadFile(ctx.files[0]);
  },
};
