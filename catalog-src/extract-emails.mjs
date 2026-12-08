export default {
  slug: 'extract-emails',
  name: 'Extract emails',
  category: 'text',
  description: 'Find every email address in a block of text and count the repeats.',
  keywords: 'extract email addresses find emails contact list text',
  accept: ['text/*'],
  text: true,
  about: [
    'Reads addresses in the usual form, name@example.com, including plus tags and subdomains, and groups identical addresses with a count so a mailing list shows its duplicates at a glance. Copy takes one address per line.',
    'An address needs a dot in the domain, so a bare host such as user@localhost is skipped, and an address split across a line break is not rejoined. The text is capped at 700 characters, so a longer list has to be pasted in parts.',
  ],
  related: ['extract-mentions', 'extract-urls', 'text-extractor'],
};
