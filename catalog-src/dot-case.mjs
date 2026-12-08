export default {
  slug: 'dot-case',
  name: 'dot.case',
  category: 'text',
  description: 'Convert text to dot.case with a period between words.',
  keywords: 'dot case dotted identifier object path key convert',
  accept: ['text/*'],
  text: true,
  about: [
    'Splits the text at spaces, punctuation and case changes, lowercases each word and joins them with periods. User Profile Page becomes user.profile.page.',
    'Accents are kept, other punctuation is dropped, and no leading or trailing period is added. A period in the input is treated as a separator, so a version such as v1.2 comes out unchanged. The input is capped at 700 characters.',
  ],
  related: ['camel-case', 'constant-case', 'slugify'],
};
