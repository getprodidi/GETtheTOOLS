import { findMatches } from '../lib/text21.js';
import { extractScreen } from '../lib/text21-ui.js';

const SAMPLE = 'Invoice 2026-12-05: 3 items at 1,299.50 each, minus a -50.00 discount, plus 8.5 percent tax.\n'
  + 'Order 0042 shipped in 2 boxes.';

export default {
  mount(root, ctx) {
    extractScreen(root, ctx, {
      placeholder: 'Paste text with numbers',
      sample: SAMPLE,
      filename: 'numbers.txt',
      valueLabel: 'Number',
      emptyMessage: 'No numbers were found in this text.',
      introduction: 'Paste text to pull the numbers out of it.',
      note: 'Dates and version numbers are listed in parts, and the values are not added up.',
      find: (text, { sort }) => findMatches(text, 'numbers', { sort }),
    });
  },
};
