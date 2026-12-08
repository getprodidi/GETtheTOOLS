export default {
  slug: 'duplicate-word-finder',
  name: 'Duplicate word finder',
  category: 'text',
  description: 'Find words doubled by accident and see which words the text uses most.',
  keywords: 'duplicate words repeated words overused words frequency writing',
  accept: ['text/*'],
  text: true,
  about: [
    'Finds words that repeat immediately, such as the the and that that, and lists the words used most often. A double is caught across punctuation and, by default, across a change of case.',
    'Words are split at spaces, punctuation and hyphens, and tokens that are only digits are not counted. A deliberate repeat such as very very good is reported the same way, so read each line before changing it. The input is capped at 700 characters.',
  ],
  related: ['word-counter', 'duplicate-line-remover', 'case-converter'],
};
