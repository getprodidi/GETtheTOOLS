import { uniqueLines } from '../lib/text.js';
import { el } from '../lib/dom.js';
import { checkbox, textTool } from '../ui.js';

export default {
  mount(root, ctx) {
    const settings = { ignoreCase: false, trim: false, keepBlank: true };
    const removedLabel = el('span', { class: 'muted' });
    const toggle = (label, key) => checkbox(label, settings[key], (on) => {
      settings[key] = on;
      tool.run();
    });
    let tool;
    tool = textTool({
      placeholder: 'Paste lines here', outputLabel: 'Without duplicates', filename: 'unique.txt', monoOutput: false,
      sample: 'apple\nbanana\nApple\napple\n\nbanana\ncherry', openAccept: '.txt,text/*',
      transform: (text) => uniqueLines(text, settings).text,
      afterRun: ({ output, error }) => {
        if (error) removedLabel.textContent = '';
        else {
          const lines = (value) => (value ? value.split('\n').length : 0);
          const before = lines(tool.input.value);
          const after = lines(output);
          removedLabel.textContent = before ? `${before - after} ${before - after === 1 ? 'line' : 'lines'} removed, ${after} kept.` : '';
        }
      },
      options: () => el('div', { class: 'stack' },
        el('div', { class: 'checks' },
          toggle('Ignore letter case', 'ignoreCase'),
          toggle('Ignore spaces at the ends of lines', 'trim'),
          checkbox('Remove blank lines', false, (on) => {
            settings.keepBlank = !on;
            tool.run();
          })),
        removedLabel),
    });
    root.append(tool.el);
    if (ctx.text) tool.set(ctx.text);
    else if (ctx.files.length) ctx.files[0].text().then(tool.set);
  },
};
