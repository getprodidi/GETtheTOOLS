export default {
  slug: 'camel-case',
  name: 'camelCase',
  category: 'text',
  description: 'Convert text to camelCase, with an option to keep words that are already capitalized.',
  keywords: 'camel case camelcase identifier variable name javascript convert',
  accept: ['text/*'],
  text: true,
  about: [
    'Splits the text at spaces, punctuation and case changes, then joins the words with the first one lowercase and each later one capitalized. With the option on, a word that is already all capitals keeps them, so parse HTML can become parseHTML.',
    'Accents are kept as typed and digits stay attached to the word they follow. A result that starts with a digit is not a valid identifier in most languages, so add a letter in front. The input is capped at 700 characters.',
  ],
  related: ['constant-case', 'dot-case', 'case-converter'],
};
