export default {
  slug: 'constant-case',
  name: 'CONSTANT_CASE',
  category: 'text',
  description: 'Convert text to CONSTANT_CASE with underscores between words.',
  keywords: 'constant case screaming snake case uppercase underscore identifier',
  accept: ['text/*'],
  text: true,
  about: [
    'Splits the text at spaces, punctuation and case changes, uppercases each word and joins them with underscores. Total order amount becomes TOTAL_ORDER_AMOUNT.',
    'Accents are kept, other punctuation is dropped, and no separator is added at the start or the end. The result is a label rather than a checked identifier for any language. The input is capped at 700 characters.',
  ],
  related: ['camel-case', 'dot-case', 'slugify'],
};
