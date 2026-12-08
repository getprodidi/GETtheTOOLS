import { decodeUrl, encodeUrl } from '../lib/encodings.js';
import { el } from '../lib/dom.js';
import { row, segmented, textTool } from '../ui.js';

export default {
  mount(root, ctx) {
    const settings = { mode: 'encode', scope: 'component' };
    let tool;
    tool = textTool({
      placeholder: 'Type text to encode, or paste URL-encoded text to decode', outputLabel: 'Result',
      filename: 'url-encoded.txt', sample: 'https://example.com/search?q=cats & dogs&lang=en',
      openAccept: '.txt,text/*',
      transform: (text) => (settings.mode === 'encode'
        ? encodeUrl(text, { component: settings.scope === 'component' })
        : decodeUrl(text, { component: settings.scope === 'component' })),
      options: () => el('div', { class: 'stack' },
        row(
          segmented('url-mode', [['encode', 'Encode'], ['decode', 'Decode']], settings.mode, (value) => {
            settings.mode = value;
            tool.run();
          }, { label: 'Direction' }),
          segmented('url-scope', [['component', 'A value (spaces become %20)'], ['full', 'A whole address (keeps : / ? & =)']], settings.scope, (value) => {
            settings.scope = value;
            tool.run();
          }, { label: 'Treat the text as' })),
        el('p', { class: 'field__hint' }, 'Encode a single value before adding it to a query string. Encoding a whole address keeps its structure readable.')),
    });
    root.append(tool.el);
    if (ctx.text) tool.set(ctx.text);
    else if (ctx.files.length) ctx.files[0].text().then(tool.set);
  },
};
