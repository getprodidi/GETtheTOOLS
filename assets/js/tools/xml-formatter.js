import { el } from '../lib/dom.js';
import { formatXmlString } from '../lib/dev-helpers.js';
import { field, segmented, select, textTool } from '../ui.js';

const SAMPLE = `<catalog shop="main"><item id="1"><name>Coffee</name><price currency="USD">12.50</price></item><item id="2"><name>Tea</name><price currency="USD">9.00</price></item></catalog>`;

export default {
  mount(root, ctx) {
    let mode = 'pretty';
    let indent = 2;

    const modeSel = segmented('xml-mode', [['pretty', 'Pretty-print'], ['minify', 'Minify']], mode, (v) => {
      mode = v;
      indentWrap.hidden = v === 'minify';
      tool.run();
    }, { label: 'Mode' });
    const indentSel = select([['2', '2 spaces'], ['4', '4 spaces']], '2', (v) => { indent = Number(v); tool.run(); });
    const indentWrap = field('Indentation', indentSel);

    const tool = textTool({
      placeholder: 'Paste XML markup here',
      outputLabel: 'Formatted XML',
      filename: 'formatted.xml',
      mime: 'application/xml;charset=utf-8',
      monoInput: true,
      openAccept: '.xml,.svg,.xhtml,.rss,.atom,text/*',
      sample: SAMPLE,
      options: () => el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'XML options'), modeSel, indentWrap),
      transform(raw) {
        if (!raw.trim()) return '';
        const doc = new DOMParser().parseFromString(raw, 'application/xml');
        const err = doc.querySelector('parsererror');
        if (err) throw new Error(err.textContent.split('\n')[0].trim() || 'Invalid XML structure.');
        return formatXmlString(raw, { indent, minify: mode === 'minify' });
      },
    });

    root.append(tool.el);
    if (ctx.files?.[0]) ctx.files[0].text().then((t) => tool.set(t));
    else tool.set(ctx.text || SAMPLE);
  },
};
