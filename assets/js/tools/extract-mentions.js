import { findMatches } from '../lib/text21.js';
import { extractScreen } from '../lib/text21-ui.js';

const SAMPLE = 'Thanks @ada and @grace_hopper for the notes. Ping @team.design when the draft is ready.\n'
  + 'Mail hello@example.org, which is not a mention, and @ada again.';

export default {
  mount(root, ctx) {
    extractScreen(root, ctx, {
      placeholder: 'Paste posts or notes with @mentions',
      sample: SAMPLE,
      filename: 'mentions.txt',
      valueLabel: 'Mention',
      emptyMessage: 'No @mentions were found in this text.',
      introduction: 'Paste text to collect the @mentions in it.',
      note: 'An @ inside an email address is not a mention.',
      find: (text, { sort }) => findMatches(text, 'mentions', { sort }),
    });
  },
};
