import { el } from '../lib/dom.js';
import { fileStem, formatBytes } from '../lib/format.js';
import { getPdfJs } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { busy, button, checkbox, field, notice, resultActions, stack, stats, textInput, textarea } from '../ui.js';

function parsePageList(raw, pageCount) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return Array.from({ length: pageCount }, (_, i) => i + 1);
  const pages = new Set();
  for (const part of trimmed.split(/[,;]+/).map((s) => s.trim()).filter(Boolean)) {
    const match = part.match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!match) throw new Error(`"${part}" is not a valid page number or range.`);
    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : start;
    if (start < 1 || end > pageCount || start > end) {
      throw new Error(`Page range "${part}" must stay between 1 and ${pageCount}.`);
    }
    for (let p = start; p <= end; p += 1) pages.add(p);
  }
  return [...pages];
}

export default {
  mount(root, ctx) {
    let viewer = null;
    let fileMeta = null;

    const rangeInput = textInput('', { placeholder: 'All pages, or e.g. 1-3, 5' });
    const includeHeaders = checkbox('Include page headings (Page N)', true, () => extract());
    const extractBtn = button('Extract text', () => busy(extractBtn, extract), { variant: 'primary', icon: 'fileText' });

    const info = el('p', { class: 'muted' });
    const statsSlot = el('div');
    const warnSlot = el('div');
    const output = textarea({ rows: 14, mono: true, readOnly: true, 'aria-label': 'Extracted PDF text' });
    const actions = resultActions({
      getText: () => output.value,
      filename: () => `${fileStem(fileMeta?.name || 'document')}.txt`,
    });

    const work = stack(
      info,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Extraction options'),
        field('Pages', rangeInput, 'Leave empty to extract all pages, or specify pages like 1-3, 5.'),
        includeHeaders),
      el('div', { class: 'toolbar' }, extractBtn, actions.el),
      warnSlot,
      statsSlot,
      field('Extracted text', output),
    );
    work.hidden = true;

    async function extract() {
      if (!viewer) return;
      warnSlot.replaceChildren();
      let pageNumbers;
      try {
        pageNumbers = parsePageList(rangeInput.value, viewer.numPages);
      } catch (err) {
        warnSlot.replaceChildren(notice(err.message, 'error'));
        return;
      }

      const chunks = [];
      let totalWords = 0;
      for (const pageNum of pageNumbers) {
        const page = await viewer.getPage(pageNum);
        const content = await page.getTextContent();
        let text = '';
        for (const item of content.items) {
          text += item.str + (item.hasEOL ? '\n' : ' ');
        }
        const cleaned = text.replace(/[ \t]+\n/g, '\n').replace(/[ \t]{2,}/g, ' ').trim();
        if (cleaned) totalWords += cleaned.split(/\s+/).length;
        chunks.push(includeHeaders.checked ? `=== Page ${pageNum} ===\n${cleaned}` : cleaned);
      }

      const joined = chunks.join('\n\n').trim();
      output.value = joined;
      actions.sync();
      statsSlot.replaceChildren(stats([
        ['Pages extracted', String(pageNumbers.length)],
        ['Words', new Intl.NumberFormat('en-US').format(totalWords)],
        ['Characters', new Intl.NumberFormat('en-US').format(joined.length)],
      ]));

      if (!totalWords) {
        warnSlot.replaceChildren(notice('No selectable text was found in this PDF. It appears to contain scanned images rather than embedded text.', 'warn'));
      }
    }

    async function load(file) {
      await viewer?.destroy();
      viewer = null;
      work.hidden = false;
      output.value = '';
      actions.sync();
      warnSlot.replaceChildren(el('p', { class: 'busy' }, el('span', { class: 'spinner' }), `Opening ${file.name}…`));
      statsSlot.replaceChildren();
      try {
        const pdfjs = await getPdfJs();
        const bytes = new Uint8Array(await file.arrayBuffer());
        viewer = await pdfjs.getDocument({ data: bytes }).promise;
        fileMeta = file;
        info.textContent = `${file.name} (${formatBytes(file.size)}, ${viewer.numPages} ${viewer.numPages === 1 ? 'page' : 'pages'}).`;
        await extract();
      } catch (err) {
        warnSlot.replaceChildren(notice(err.message || `${file.name} could not be read as a PDF.`, 'error'));
      }
    }

    ctx.onCleanup(() => viewer?.destroy());
    const drop = pdfDrop(([file]) => load(file), { multiple: false, label: 'Drop a PDF here to extract text' });
    root.append(stack(drop.el, work));
    if (ctx.files.length) load(ctx.files[0]);
  },
};
