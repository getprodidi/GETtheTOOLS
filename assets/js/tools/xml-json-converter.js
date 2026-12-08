import { el } from '../lib/dom.js';
import { parseJson } from '../lib/json.js';
import { jsonToXml, xmlToJson } from '../lib/xml.js';
import { checkbox, field, select, segmented, stack, textTool } from '../ui.js';

const SAMPLES = {
  'xml-to-json': `<?xml version="1.0" encoding="UTF-8"?>
<catalog shop="north">
  <book id="bk-101">
    <title>Field Guide</title>
    <price currency="USD">24.50</price>
  </book>
  <book id="bk-102">
    <title>Pocket Notes</title>
    <price currency="USD">12.00</price>
  </book>
</catalog>`,
  'json-to-xml': `{
  "catalog": {
    "@attributes": { "shop": "north" },
    "book": [
      { "@attributes": { "id": "bk-101" }, "title": "Field Guide", "price": "24.50" },
      { "@attributes": { "id": "bk-102" }, "title": "Pocket Notes", "price": "12.00" }
    ]
  }
}`,
};

export default {
  mount(root, ctx) {
    const state = { direction: 'xml-to-json', indent: 2, declaration: true };
    let tool;

    const indentSelect = select([['2', '2 spaces'], ['4', '4 spaces'], ['0', 'Compact']], '2', (v) => {
      state.indent = Number(v);
      tool.run();
    });
    const declCheck = checkbox('Include <?xml?> header', true, (on) => {
      state.declaration = on;
      tool.run();
    });

    const updateDirection = (dir) => {
      state.direction = dir;
      tool.setOutputLabel(dir === 'xml-to-json' ? 'JSON output' : 'XML output');
      declCheck.hidden = dir !== 'json-to-xml';
      tool.run();
    };

    tool = textTool({
      placeholder: 'Paste XML or JSON here',
      outputLabel: 'JSON output',
      monoInput: true,
      filename: () => (state.direction === 'xml-to-json' ? 'converted.json' : 'converted.xml'),
      mime: () => (state.direction === 'xml-to-json' ? 'application/json;charset=utf-8' : 'application/xml;charset=utf-8'),
      openAccept: '.xml,.json,application/xml,text/xml,application/json,text/*',
      sample: () => SAMPLES[state.direction],
      options: () => el('div', { class: 'options' },
        segmented('xml-dir', [['xml-to-json', 'XML to JSON'], ['json-to-xml', 'JSON to XML']], state.direction, updateDirection, { label: 'Direction' }),
        el('div', { class: 'row' },
          field('Indentation', indentSelect),
          declCheck)),
      transform(raw) {
        if (!raw.trim()) return '';
        if (state.direction === 'xml-to-json') {
          return xmlToJson(raw, { indent: state.indent });
        }
        const parsed = parseJson(raw);
        return jsonToXml(parsed, { indent: state.indent, declaration: state.declaration });
      },
    });

    declCheck.hidden = true;
    root.append(stack(tool.el));
    if (ctx.text) {
      if (ctx.text.trim().startsWith('{') || ctx.text.trim().startsWith('[')) {
        state.direction = 'json-to-xml';
        declCheck.hidden = false;
        const radio = tool.el.querySelector('input[value="json-to-xml"]');
        if (radio) radio.checked = true;
      }
      tool.set(ctx.text);
    }
  },
};
