import { decodeBase64, encodeBase64 } from '../lib/encodings.js';
import { el } from '../lib/dom.js';
import { checkbox, row, segmented, textTool } from '../ui.js';

export default {
  mount(root, ctx) {
    const settings = { mode: 'encode', urlSafe: false };
    const note = el('span', { class: 'muted' });
    let tool;
    tool = textTool({
      placeholder: 'Type text to encode, or paste Base64 to decode', outputLabel: 'Result', filename: 'base64.txt',
      sample: 'Hello, world! ✓', openAccept: '.txt,.json,text/*',
      transform: (text) => {
        if (settings.mode === 'encode') {
          note.textContent = '';
          return encodeBase64(text, { urlSafe: settings.urlSafe, pad: !settings.urlSafe });
        }
        const decoded = decodeBase64(text);
        note.textContent = decoded.binary ? 'These bytes are not valid text, so each was read as one character.' : '';
        return decoded.text;
      },
      afterRun: ({ error }) => {
        if (error) note.textContent = '';
      },
      options: () => el('div', { class: 'stack' },
        row(
          segmented('base64-mode', [['encode', 'Encode'], ['decode', 'Decode']], settings.mode, (value) => {
            settings.mode = value;
            tool.run();
          }, { label: 'Direction' }),
          checkbox('URL-safe alphabet (- and _ instead of + and /)', false, (on) => {
            settings.urlSafe = on;
            tool.run();
          })),
        note),
    });
    root.append(tool.el);
    if (ctx.text) tool.set(ctx.text);
    else if (ctx.files.length) ctx.files[0].text().then(tool.set);
  },
};
