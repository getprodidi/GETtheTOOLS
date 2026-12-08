import { el } from '../lib/dom.js';
import { cleanTextPipeline } from '../lib/data-gen.js';
import { checkbox, textTool } from '../ui.js';

const SAMPLE = `  <p>“Welcome”   to   GETtheTOOLS!</p>  

   Here   are   extra    spaces   and   ‘curly quotes’.

3.   Line   with   old   number prefix  `;

export default {
  mount(root, ctx) {
    const opts = {
      trimLines: true,
      collapseSpaces: true,
      removeBlankLines: true,
      straightQuotes: true,
      stripHtml: true,
      stripLineNumbers: false,
      addLineNumbers: false,
    };

    const makeBox = (key, label) => checkbox(label, opts[key], (v) => {
      opts[key] = v;
      if (key === 'addLineNumbers' && v) { opts.stripLineNumbers = false; stripNumBox.checked = false; }
      if (key === 'stripLineNumbers' && v) { opts.addLineNumbers = false; addNumBox.checked = false; }
      tool.run();
    });

    const trimBox = makeBox('trimLines', 'Trim leading/trailing spaces per line');
    const spaceBox = makeBox('collapseSpaces', 'Collapse multiple spaces/tabs to one');
    const blankBox = makeBox('removeBlankLines', 'Remove empty lines');
    const quoteBox = makeBox('straightQuotes', 'Convert smart/curly quotes to straight ASCII');
    const htmlBox = makeBox('stripHtml', 'Strip HTML tags');
    const stripNumBox = makeBox('stripLineNumbers', 'Remove existing line numbers');
    const addNumBox = makeBox('addLineNumbers', 'Add 1: line numbers');

    const tool = textTool({
      placeholder: 'Paste messy text here',
      outputLabel: 'Cleaned text',
      filename: 'cleaned-text.txt',
      sample: SAMPLE,
      options: () => el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Cleanup pipeline'),
        el('div', { class: 'grid-2' }, trimBox, spaceBox, blankBox, quoteBox, htmlBox, stripNumBox, addNumBox)),
      transform(raw) {
        return cleanTextPipeline(raw, opts);
      },
    });

    root.append(tool.el);
    if (ctx.files?.[0]) ctx.files[0].text().then((t) => tool.set(t));
    else tool.set(ctx.text || SAMPLE);
  },
};
