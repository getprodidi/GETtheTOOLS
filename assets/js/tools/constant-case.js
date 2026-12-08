import { limitProblem, toConstantCase } from '../lib/text21.js';
import { limitCounter } from '../lib/text21-ui.js';
import { textTool } from '../ui.js';

const SAMPLE = 'Total order amount and café menu';

export default {
  mount(root, ctx) {
    const counter = limitCounter();
    let tool;
    const refresh = () => counter.update(tool?.input.value ?? '');
    tool = textTool({
      placeholder: 'Type or paste text to turn into CONSTANT_CASE',
      outputLabel: 'CONSTANT_CASE result',
      filename: 'constant-case.txt',
      sample: SAMPLE,
      openAccept: '.txt,.md,text/*',
      transform: (text) => {
        const problem = limitProblem(text);
        if (problem) throw new Error(problem);
        return toConstantCase(text);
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
