import { escapeHtml, unescapeHtml } from '../lib/encodings.js';
import { el } from '../lib/dom.js';
import { checkbox, segmented, textTool } from '../ui.js';

export default {
  mount(root, ctx) {
    const settings = { mode: 'encode', nonAscii: false };
    let tool;
    tool = textTool({
      placeholder: 'Type text to encode, or paste HTML entities to decode', outputLabel: 'Result', filename: 'entities.txt',
      sample: 'Fish & chips: "£5" <del>sold out</del>', openAccept: '.txt,.html,.htm,text/*',
      transform: (text) => (settings.mode === 'encode'
        ? escapeHtml(text, { nonAscii: settings.nonAscii })
        : unescapeHtml(text)),
      options: () => el('div', { class: 'stack' },
        segmented('entities-mode', [['encode', 'Encode'], ['decode', 'Decode']], settings.mode, (value) => {
          settings.mode = value;
          tool.run();
        }, { label: 'Direction' }),
        checkbox('Also encode characters outside ASCII, such as é and ✓', false, (on) => {
          settings.nonAscii = on;
          tool.run();
        }),
        el('p', { class: 'field__hint' }, 'Encoding makes text safe to place inside HTML. It also shows < and > as &lt; and &gt;, so tags can be displayed instead of rendered.')),
    });
    root.append(tool.el);
    if (ctx.text) tool.set(ctx.text);
    else if (ctx.files.length) ctx.files[0].text().then(tool.set);
  },
};
