import { findMatches } from '../lib/text21.js';
import { extractScreen } from '../lib/text21-ui.js';
import { checkbox } from '../ui.js';

const SAMPLE = 'Docs: https://getthetools.local/guide/ and www.example.com/status.\n'
  + 'Old link http://example.org/old (moved), mailto:hello@example.org, and a link at the end https://example.org/tips.';

export default {
  mount(root, ctx) {
    let includeWww = true;
    extractScreen(root, ctx, {
      placeholder: 'Paste text with links',
      sample: SAMPLE,
      filename: 'urls.txt',
      valueLabel: 'Link',
      emptyMessage: 'No links were found in this text.',
      introduction: 'Paste text to pull the links out of it.',
      note: 'Links must start with http, https, www or mailto.',
      find: (text, { sort }) => findMatches(text, 'urls', { sort, includeWww }),
      extraControls: (rerun) => checkbox('Include www. links', true, (on) => {
        includeWww = on;
        rerun();
      }),
    });
  },
};
