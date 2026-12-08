import { el } from '../lib/dom.js';
import { documentHtml, MARGINS, PAGE_SIZES, printDocument, sanitizeHtml } from '../lib/pdfbatch-print.js';
import { button, busy, checkbox, downloadText, field, notice, openTextButton, select, slider, stack, textarea, toast } from '../ui.js';

const SAMPLE = `<h1>Studio invoice 1042</h1>
<p><strong>Northline Studio</strong><br>12 Bridge Street, Leeds<br>Invoice date: 5 December 2026</p>
<table>
  <thead><tr><th>Item</th><th>Qty</th><th>Price</th></tr></thead>
  <tbody>
    <tr><td>Brand workshop</td><td>2</td><td>480.00</td></tr>
    <tr><td>Design system audit</td><td>1</td><td>650.00</td></tr>
  </tbody>
</table>
<p>Payment is due within 30 days. Thank you.</p>`;

export default {
  mount(root, ctx) {
    const state = { pageSize: PAGE_SIZES[0][0], margin: MARGINS[1][0], fontSize: 11 };
    let cleaned = { html: '', css: '', stats: { elements: 0, attributes: 0, images: 0, styleBlocks: 0 } };

    const input = textarea({
      rows: 12,
      mono: true,
      placeholder: 'Paste HTML here, for example <h1>Report</h1><p>Text</p>',
      'aria-label': 'HTML source',
      onInput: () => schedule(),
    });

    const preview = el('iframe', { title: 'Print preview' });
    preview.setAttribute('sandbox', '');
    preview.style.cssText = 'width:100%;height:520px;border:0;background:#fff;display:block;';

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const printBtn = button('Print as PDF', printNow, { variant: 'primary', icon: 'download' });
    const saveBtn = button('Download .html', saveHtml, { icon: 'download' });
    const keepStyles = checkbox('Keep the page styles, cleaned of remote references', true, () => render());

    const sizeSel = select(PAGE_SIZES, state.pageSize, (value) => { state.pageSize = value; render(); });
    const marginSel = select(MARGINS, state.margin, (value) => { state.margin = value; render(); });
    const fontSlider = slider({
      label: 'Text size', min: 8, max: 16, step: 0.5, value: state.fontSize,
      format: (value) => `${value} pt`,
      onInput: (value) => { state.fontSize = value; render(); },
    });

    const options = el('div', { class: 'options' },
      el('h3', { class: 'options__title' }, 'Printed page'),
      el('div', { class: 'grid-2' }, field('Paper size', sizeSel), field('Margins', marginSel)),
      fontSlider,
      keepStyles);

    let timer = 0;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(render, 200);
    };

    function summary(stats) {
      const parts = [];
      if (stats.elements) parts.push(`${stats.elements} unsafe ${stats.elements === 1 ? 'element' : 'elements'} removed`);
      if (stats.attributes) parts.push(`${stats.attributes} ${stats.attributes === 1 ? 'attribute' : 'attributes'} dropped`);
      if (stats.images) parts.push(`${stats.images} remote ${stats.images === 1 ? 'image' : 'images'} left out`);
      if (stats.styleBlocks) parts.push(`${stats.styleBlocks} style ${stats.styleBlocks === 1 ? 'block' : 'blocks'} kept`);
      return parts.length ? `${parts.join(', ')}.` : 'Nothing was removed from this HTML.';
    }

    function render() {
      if (!input.value.trim()) {
        cleaned = { html: '', css: '', stats: { elements: 0, attributes: 0, images: 0, styleBlocks: 0 } };
        preview.srcdoc = documentHtml({ title: 'Preview', body: '<p></p>', screen: true });
        status.textContent = 'Paste HTML or open an .html file to see the print preview.';
        printBtn.disabled = true;
        saveBtn.disabled = true;
        return;
      }
      cleaned = sanitizeHtml(input.value, { keepStyles: keepStyles.checked });
      preview.srcdoc = documentHtml({
        title: 'Preview',
        body: cleaned.html,
        css: cleaned.css,
        pageSize: state.pageSize,
        margin: state.margin,
        fontSize: state.fontSize,
        screen: true,
      });
      status.textContent = summary(cleaned.stats);
      printBtn.disabled = !cleaned.html.trim();
      saveBtn.disabled = !cleaned.html.trim();
    }

    function titleOf(html) {
      const match = html.match(/<h[12][^>]*>([\s\S]*?)<\/h[12]>/i);
      const text = match?.[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      return text ? text.slice(0, 80) : 'Document';
    }

    const build = () => documentHtml({
      title: titleOf(input.value),
      body: cleaned.html,
      css: cleaned.css,
      pageSize: state.pageSize,
      margin: state.margin,
      fontSize: state.fontSize,
    });

    async function printNow() {
      if (!input.value.trim()) return;
      cleaned = sanitizeHtml(input.value, { keepStyles: keepStyles.checked });
      await busy(printBtn, async () => {
        await printDocument(build());
        toast('Choose Save as PDF in the print dialog.', 'ok');
      });
    }

    function saveHtml() {
      if (!input.value.trim()) return;
      cleaned = sanitizeHtml(input.value, { keepStyles: keepStyles.checked });
      const name = titleOf(input.value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'document';
      downloadText(build(), `${name}.html`, 'text/html;charset=utf-8');
    }

    const load = (text) => {
      input.value = text;
      render();
    };

    const work = stack(
      field('HTML source', input, 'Scripts, frames, forms, remote images and external style references are removed before printing.'),
      options,
      el('div', { class: 'preview' }, preview),
      status,
      notice('The browser print dialog opens when you print. Choose Save as PDF as the destination; this page cannot write the PDF file itself.', 'info'),
      el('div', { class: 'toolbar' },
        printBtn,
        saveBtn,
        openTextButton(load, { accept: '.html,.htm,text/html', label: 'Open an HTML file' }),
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
