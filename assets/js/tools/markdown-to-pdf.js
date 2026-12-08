import { el } from '../lib/dom.js';
import { importVendor } from '../lib/vendor.js';
import { documentHtml, MARGINS, PAGE_SIZES, printDocument, sanitizeHtml } from '../lib/pdfbatch-print.js';
import { button, busy, checkbox, downloadText, field, notice, openTextButton, select, slider, stack, textarea, toast } from '../ui.js';

const SAMPLE = `# Product notes

A short document that prints well on A4.

## What changed

- The editor keeps the last **ten** versions.
- Export now runs offline.
- Tables, quotes and code blocks print with rules.

| Item | Owner | Due |
| --- | --- | --- |
| Print layout | Mina | 12 Dec |
| Arabic text | Sami | 14 Dec |

> A blockquote keeps its left rule in print.

\`\`\`js
const notes = parse(markdown);
\`\`\`

## Other scripts

中文摘要：这份文档可以直接打印为 PDF。
ملخص بالعربية: يمكن طباعة هذا المستند مباشرة.
`;

let parserPromise = null;
const getParser = () => (parserPromise ??= importVendor('marked.esm.js').then((module) => module.parse));

const PRINT_CSS = `
h1 { border-bottom: 1px solid #ddd; padding-bottom: 0.25em; }
li > input[type="checkbox"] { margin-right: 4px; }
`;

export default {
  mount(root, ctx) {
    const state = { pageSize: PAGE_SIZES[0][0], margin: MARGINS[1][0], fontSize: 11 };
    let cleaned = { html: '', css: '', stats: { elements: 0, attributes: 0, images: 0, styleBlocks: 0 } };
    let version = 0;

    const input = textarea({
      rows: 14,
      mono: true,
      placeholder: '# Title\n\nWrite Markdown here.',
      'aria-label': 'Markdown',
      onInput: () => schedule(),
    });

    const preview = el('iframe', { title: 'Print preview' });
    preview.setAttribute('sandbox', '');
    preview.style.cssText = 'width:100%;height:520px;border:0;background:#fff;display:block;';

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const printBtn = button('Print as PDF', printNow, { variant: 'primary', icon: 'download' });
    const saveBtn = button('Download .html', saveHtml, { icon: 'download' });
    const softBreaks = checkbox('Treat a single line break as a new line', false, () => render());

    const sizeSel = select(PAGE_SIZES, state.pageSize, (value) => { state.pageSize = value; render(); });
    const marginSel = select(MARGINS, state.margin, (value) => { state.margin = value; render(); });
    const fontSlider = slider({
      label: 'Text size', min: 8, max: 16, step: 0.5, value: state.fontSize,
      format: (value) => `${value} pt`,
      onInput: (value) => { state.fontSize = value; render(); },
    });

    let timer = 0;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(render, 200);
    };

    async function render() {
      const current = ++version;
      if (!input.value.trim()) {
        cleaned = { html: '', css: '', stats: { elements: 0, attributes: 0, images: 0, styleBlocks: 0 } };
        preview.srcdoc = documentHtml({ title: 'Preview', body: '<p></p>', screen: true });
        status.textContent = 'Write Markdown or open a .md file to see the print preview.';
        printBtn.disabled = true;
        saveBtn.disabled = true;
        return;
      }
      const parse = await getParser();
      if (current !== version) return;
      let raw;
      try {
        raw = parse(input.value, { gfm: true, breaks: softBreaks.checked });
      } catch (err) {
        status.textContent = err.message;
        status.className = 'tool-status is-error';
        printBtn.disabled = saveBtn.disabled = true;
        return;
      }
      cleaned = sanitizeHtml(raw, { keepStyles: false });
      preview.srcdoc = documentHtml({
        title: 'Preview',
        body: cleaned.html,
        css: PRINT_CSS,
        pageSize: state.pageSize,
        margin: state.margin,
        fontSize: state.fontSize,
        screen: true,
      });
      const words = input.value.trim() ? input.value.trim().split(/\s+/).length : 0;
      status.className = 'tool-status';
      status.textContent = `${words} ${words === 1 ? 'word' : 'words'}, about ${Math.max(1, Math.ceil(words / 450))} printed ${words > 450 ? 'pages' : 'page'}.`;
      printBtn.disabled = !cleaned.html.trim();
      saveBtn.disabled = !cleaned.html.trim();
    }

    function titleOf(markdown) {
      const heading = markdown.match(/^\s{0,3}#\s+(.+)$/m);
      return heading ? heading[1].replace(/[#*_`]/g, '').trim().slice(0, 80) || 'Document' : 'Document';
    }

    const build = () => documentHtml({
      title: titleOf(input.value),
      body: cleaned.html,
      css: PRINT_CSS,
      pageSize: state.pageSize,
      margin: state.margin,
      fontSize: state.fontSize,
    });

    async function printNow() {
      if (!input.value.trim()) return;
      await render();
      if (!cleaned.html.trim()) return;
      await busy(printBtn, async () => {
        await printDocument(build());
        toast('Choose Save as PDF in the print dialog.', 'ok');
      });
    }

    function saveHtml() {
      if (!input.value.trim()) return;
      const name = titleOf(input.value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'document';
      downloadText(build(), `${name}.html`, 'text/html;charset=utf-8');
    }

    const load = (text) => {
      input.value = text;
      render();
    };

    const work = stack(
      field('Markdown', input, 'The page is printed with the browser dialog, so any script the system fonts can draw prints as it is.'),
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Printed page'),
        el('div', { class: 'grid-2' }, field('Paper size', sizeSel), field('Margins', marginSel)),
        fontSlider,
        softBreaks),
      el('div', { class: 'preview' }, preview),
      status,
      notice('The browser print dialog opens when you print. Choose Save as PDF as the destination; this page cannot write the PDF file itself.', 'info'),
      el('div', { class: 'toolbar' },
        printBtn,
        saveBtn,
        openTextButton(load, { accept: '.md,.markdown,.txt,text/markdown,text/plain', label: 'Open a Markdown file' }),
        button('Load example', () => load(SAMPLE), { size: 'sm' }),
        button('Clear', () => { input.value = ''; render(); input.focus(); }, { size: 'sm' })),
    );

    root.append(work);
    render();
    ctx.onCleanup(() => clearTimeout(timer));
    if (ctx.text) load(ctx.text);
    if (ctx.files.length) ctx.files[0].text().then(load).catch((err) => toast(err.message, 'error'));
  },
};
