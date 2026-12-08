export default {
  slug: 'extract-phone-numbers',
  name: 'Extract phone numbers',
  category: 'text',
  description: 'Find phone numbers written with spaces, dashes or brackets.',
  keywords: 'extract phone numbers telephone mobile text contacts',
  accept: ['text/*'],
  text: true,
  about: [
    'Finds phone numbers with spaces, dashes, dots, brackets or a leading plus, accepts seven to fifteen digits, and counts each distinct format. Copy takes one number per line.',
    'Nothing is checked against a real numbering plan, so order numbers and long IDs can appear in the list, and two numbers separated only by a space are read as one. ISO dates are skipped and numbers split over two lines are not rejoined. The text is capped at 700 characters.',
  ],
  related: ['extract-numbers', 'extract-emails', 'text-extractor'],
};
