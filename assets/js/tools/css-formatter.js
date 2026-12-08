import { el } from '../lib/dom.js';
import { formatBytes } from '../lib/format.js';
import { CSS_SAMPLE, formatCss, minifyCss, summarizeCss } from '../lib/batch14-css.js';
import { checkbox, field, segmented, select, stack, stats, textTool } from '../ui.js';

export default {
  mount(root, ctx) {
    let mode = 'pretty';
    let indent = 2;
    let keepBanner = true;

    const modeSel = segmented('cssfmt-mode', [['pretty', 'Beautify CSS'], ['minify', 'Minify CSS']], mode, (v) => {
      mode = v;
      indentWrap.hidden = v === 'minify';
      bannerBox.hidden = v !== 'minify';
      tool.run();
    }, { label: 'Mode' });
    const indentSel = select([['2', '2 spaces'], ['4', '4 spaces']], '2', (v) => { indent = Number(v); tool.run(); });
    const indentWrap = field('Indentation', indentSel);
    const bannerBox = checkbox('Preserve /*! license */ comments when minifying', keepBanner, (v) => { keepBanner = v; tool.run(); });
    bannerBox.hidden = true;
    const statSlot = el('div');

    const tool = textTool({
      placeholder: 'Paste CSS rules here',
      outputLabel: 'Formatted CSS',
      filename: () => (mode === 'minify' ? 'styles.min.css' : 'styles.css'),
      mime: 'text/css;charset=utf-8',
      monoInput: true,
      openAccept: '.css,text/*',
      sample: CSS_SAMPLE,
      options: () => el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'CSS options'), modeSel, indentWrap, bannerBox),
      transform(raw) {
        if (!raw.trim()) {
          statSlot.replaceChildren();
          return '';
        }
        const out = mode === 'minify' ? minifyCss(raw, { keepComments: keepBanner }) : formatCss(raw, { indent });
        const inSum = summarizeCss(raw);
        const outBytes = new TextEncoder().encode(out).length;
        statSlot.replaceChildren(stats([
          ['Rules', String(inSum.rules)],
          ['Declarations', String(inSum.declarations)],
          ['Input size', formatBytes(inSum.bytes)],
          ['Output size', formatBytes(outBytes)],
        ]));
        return out;
      },
    });

    root.append(stack(tool.el, statSlot));
    if (ctx.files?.[0]) ctx.files[0].text().then((t) => tool.set(t));
    else tool.set(ctx.text || CSS_SAMPLE);
  },
};
