import { findMatches } from '../lib/text21.js';
import { extractScreen } from '../lib/text21-ui.js';
import { field, select } from '../ui.js';

const SAMPLE = 'Call +1 (415) 555-0192 or the office on 020 7946 0958.\n'
  + 'After hours: 555-0143. The meeting is on 2026-12-05 at 10:30.';

const MINIMUMS = [['7', '7 digits'], ['8', '8 digits'], ['9', '9 digits'], ['10', '10 digits'], ['11', '11 digits']];

export default {
  mount(root, ctx) {
    let minDigits = 7;
    extractScreen(root, ctx, {
      placeholder: 'Paste text with phone numbers',
      sample: SAMPLE,
      filename: 'phone-numbers.txt',
      valueLabel: 'Phone number',
      emptyMessage: 'No phone numbers were found in this text.',
      introduction: 'Paste text to collect the phone numbers in it.',
      note: 'Order numbers and long IDs can look like phone numbers.',
      find: (text, { sort }) => findMatches(text, 'phones', { sort, minDigits }),
      extraControls: (rerun) => field('Shortest accepted number', select(MINIMUMS, '7', (value) => {
        minDigits = Number(value);
        rerun();
      })),
    });
  },
};
