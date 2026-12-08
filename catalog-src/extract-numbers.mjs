export default {
  slug: 'extract-numbers',
  name: 'Extract numbers',
  category: 'text',
  description: 'Pull every number out of text, including decimals and thousands.',
  keywords: 'extract numbers digits decimals amounts text',
  accept: ['text/*'],
  text: true,
  about: [
    'Pulls out whole numbers and decimals, including a leading sign and thousands separators, and groups repeats with a count. Copy takes one value per line.',
    'A comma is read as a thousands separator when it groups three digits, so 1,234 stays one number while 3,14 is read as 3 and 14. Dates come out in parts, and the values are not added up. The text is capped at 700 characters.',
  ],
  related: ['extract-phone-numbers', 'text-extractor', 'word-counter'],
};
