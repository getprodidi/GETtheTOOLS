import { el } from '../lib/dom.js';
import { openPdf } from '../lib/pdf.js';
import { splitWords } from '../lib/text.js';
import { pdfDrop } from '../lib/pdfui.js';
import { button, copyWithToast, stack, stats, table } from '../ui.js';
import { openSendTextDialog } from '../app/chain.js';

export default {
  mount(root, ctx) {
    let allText = '';
    const statSlot = el('div');
    const tableSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    const copyBtn = button('Copy extracted text', () => allText && copyWithToast(allText), { icon: 'copy' });
    const sendBtn = button('Send text to tool', () => allText && openSendTextDialog(allText), { icon: 'arrowRight' });
    copyBtn.disabled = sendBtn.disabled = true;

    async function countPdf(file) {
      if (!file) return;
      allText = '';
      copyBtn.disabled = sendBtn.disabled = true;
      status.textContent = 'Reading text layer...';
      status.className = 'tool-status';
      try {
        const pdf = await openPdf(file);
        const pageRows = [];
        const chunks = [];
        let totalWords = 0;
        let totalChars = 0;

        for (let i = 1; i <= pdf.pageCount; i += 1) {
          const page = await pdf.viewer.getPage(i);
          const content = await page.getTextContent();
          const line = content.items.map((it) => it.str).join(' ').replace(/\s+/g, ' ').trim();
          const words = splitWords(line).length;
          totalWords += words;
          totalChars += line.length;
          if (line) chunks.push(line);
          pageRows.push([`Page ${i}`, String(words), String(line.length)]);
        }

        allText = chunks.join('\n\n');
        const readMin = Math.max(1, Math.ceil(totalWords / 200));
        statSlot.replaceChildren(stats([
          ['Pages', String(pdf.pageCount)],
          ['Words', totalWords.toLocaleString('en-US')],
          ['Characters', totalChars.toLocaleString('en-US')],
          ['Reading time', `~${readMin} min`],
        ]));
        tableSlot.replaceChildren(table(['Page', 'Words', 'Characters'], pageRows));
        copyBtn.disabled = sendBtn.disabled = !allText;
        status.textContent = totalWords ? `Counted ${totalWords.toLocaleString('en-US')} words across ${pdf.pageCount} pages.` : 'No selectable text found on pages (this may be a scanned PDF).';
        status.className = totalWords ? 'tool-status is-ok' : 'tool-status';
      } catch (err) {
        statSlot.replaceChildren();
        tableSlot.replaceChildren();
        status.textContent = err.message;
        status.className = 'tool-status is-error';
      }
    }

    const drop = pdfDrop(([f]) => countPdf(f), { multiple: false, label: 'Drop a PDF to count words and reading time' });
    root.append(stack(drop.el, el('div', { class: 'toolbar' }, copyBtn, sendBtn), status, statSlot, tableSlot));
    if (ctx.files?.[0]) countPdf(ctx.files[0]);
  },
};
