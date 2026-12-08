import { CASE_MODES, convertCase } from '../lib/text.js';
import { segmented, textTool } from '../ui.js';

export default {
  mount(root, ctx) {
    const settings = { mode: 'title' };
    // The options row is built inside textTool, so `tool` only exists once that call returns.
    let tool;
    tool = textTool({
      placeholder: 'Type or paste text to change its case', outputLabel: 'Converted text',
      filename: 'converted.txt', sample: 'The quick brown fox jumps over the lazy dog', monoOutput: false,
      openAccept: '.txt,.md,text/*',
      transform: (text) => convertCase(text, settings.mode),
      options: () => segmented('case-mode', CASE_MODES, settings.mode, (value) => {
        settings.mode = value;
        tool.run();
      }, { label: 'Convert to' }),
    });
    root.append(tool.el);
    if (ctx.text) tool.set(ctx.text);
    else if (ctx.files.length) ctx.files[0].text().then(tool.set);
  },
};
