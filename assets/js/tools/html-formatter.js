import { el } from '../lib/dom.js';
import { formatHtmlString } from '../lib/dev-helpers.js';
import { field, segmented, select, textTool } from '../ui.js';

const SAMPLE = `<!doctype html><html><head><title>Demo</title></head><body><main class="wrap"><h1>Hello</h1><p>Local <strong>HTML</strong> formatting.</p><pre><code>const x = 1;</code></pre></main></body></html>`;

export default {
  mount(root, ctx) {
    let mode = 'pretty';
    let indent = 2;

    const modeSel = segmented('html-mode', [['pretty', 'Beautify'], ['minify', 'Minify']], mode, (v) => {
      mode = v;
      indentWrap.hidden = v === 'minify';
      tool.run();
    }, { label: 'Mode' });
    const indentSel = select([['2', '2 spaces'], ['4', '4 spaces']], '2', (v) => { indent = Number(v); tool.run(); });
    const indentWrap = field('Indentation', indentSel);

    const tool = textTool({
      placeholder: 'Paste HTML markup here',
      outputLabel: 'Formatted HTML',
      filename: () => (mode === 'minify' ? 'page.min.html' : 'page.html'),
      mime: 'text/html;charset=utf-8',
      monoInput: true,
      openAccept: '.html,.htm,text/*',
      sample: SAMPLE,
      options: () => el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'HTML options'), modeSel, indentWrap),
      transform(raw) {
        if (!raw.trim()) return '';
        return formatHtmlString(raw, { indent, minify: mode === 'minify' });
      },
    });

    root.append(tool.el);
    if (ctx.files?.[0]) ctx.files[0].text().then((t) => tool.set(t));
    else tool.set(ctx.text || SAMPLE);
  },
};
