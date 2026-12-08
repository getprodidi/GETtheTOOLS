import { findMatches } from '../lib/text21.js';
import { extractScreen } from '../lib/text21-ui.js';

const SAMPLE = 'Write to hello@example.org or support@example.org for help.\n'
  + 'Invoices: accounts@northwind.io, and Accounts@northwind.io for copies.\n'
  + 'Not an address: user@localhost or a plain @ sign.';

export default {
  mount(root, ctx) {
    extractScreen(root, ctx, {
      placeholder: 'Paste text with email addresses',
      sample: SAMPLE,
      filename: 'email-addresses.txt',
      valueLabel: 'Email address',
      emptyMessage: 'No email addresses were found in this text.',
      introduction: 'Paste text to collect the email addresses in it.',
      note: 'An address needs a dot in the domain, so user@localhost is not listed.',
      find: (text, { sort }) => findMatches(text, 'emails', { sort }),
    });
  },
};
