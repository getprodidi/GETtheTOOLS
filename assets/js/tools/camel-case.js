import { el } from '../lib/dom.js';
import { limitProblem, toCamelCase } from '../lib/text21.js';
import { limitCounter } from '../lib/text21-ui.js';
import { checkbox, stack, textTool } from '../ui.js';

const SAMPLE = 'parse HTML into a user profile page';

export default {
  mount(root, ctx) {
    let keepAcronyms = false;
    const counter = limitCounter();
    let tool;
    const refresh = () => counter.update(tool?.input.value ?? '');
    tool = textTool({
      placeholder: 'Type or paste text to turn into camelCase',
      outputLabel: 'camelCase result',
      filename: 'camel-case.txt',
      sample: SAMPLE,
      openAccept: '.txt,.md,text/*',
      transform: (text) => {
        const problem = limitProblem(text);
        if (problem) throw new Error(problem);
        return toCamelCase(text, { keepAcronyms });
      },
      options: () => stack(
        counter.el,
        el('div', { class: 'options' }, checkbox('Keep words that are already in capitals', false, (on) => {
          keepAcronyms = on;
          tool.run();
        })),
      ),
      afterRun: refresh,
    });
    root.append(tool.el);
    refresh();
    if (ctx.text) tool.set(ctx.text);
    else if (ctx.files.length) ctx.files[0].text().then((text) => tool.set(text));
  },
};
