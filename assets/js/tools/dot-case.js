import { limitProblem, toDotCase } from '../lib/text21.js';
import { limitCounter } from '../lib/text21-ui.js';
import { textTool } from '../ui.js';

const SAMPLE = 'User Profile Page v1.2';

export default {
  mount(root, ctx) {
    const counter = limitCounter();
    let tool;
    const refresh = () => counter.update(tool?.input.value ?? '');
    tool = textTool({
      placeholder: 'Type or paste text to turn into dot.case',
      outputLabel: 'dot.case result',
      filename: 'dot-case.txt',
      sample: SAMPLE,
      openAccept: '.txt,.md,text/*',
      transform: (text) => {
        const problem = limitProblem(text);
        if (problem) throw new Error(problem);
        return toDotCase(text);
      },
      options: () => counter.el,
      afterRun: refresh,
    });
    root.append(tool.el);
    refresh();
    if (ctx.text) tool.set(ctx.text);
    else if (ctx.files.length) ctx.files[0].text().then((text) => tool.set(text));
  },
};
