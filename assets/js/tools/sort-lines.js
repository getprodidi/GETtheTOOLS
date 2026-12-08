import { SORT_ORDERS, sortLines } from '../lib/text.js';
import { el } from '../lib/dom.js';
import { checkbox, segmented, textTool } from '../ui.js';

export default {
  mount(root, ctx) {
    const settings = { order: 'asc', unique: false, ignoreCase: false, natural: false };
    const toggle = (label, key) => checkbox(label, settings[key], (on) => {
      settings[key] = on;
      tool.run();
    });
    let tool;
    tool = textTool({
      placeholder: 'Paste one item per line', outputLabel: 'Sorted lines', filename: 'sorted.txt',
      sample: 'banana\napple\nCherry\napple\ndate\nBanana', monoOutput: false, openAccept: '.txt,text/*',
      transform: (text) => sortLines(text, settings),
      options: () => el('div', { class: 'stack' },
        segmented('sort-order', SORT_ORDERS, settings.order, (value) => {
          settings.order = value;
          tool.run();
        }, { label: 'Order' }),
        el('div', { class: 'checks' },
          toggle('Remove duplicates', 'unique'),
          toggle('Ignore letter case', 'ignoreCase'),
          toggle('Sort numbers naturally (2 before 10)', 'natural'))),
    });
    root.append(tool.el);
    if (ctx.text) tool.set(ctx.text);
    else if (ctx.files.length) ctx.files[0].text().then(tool.set);
  },
};
