export default {
  slug: 'csv-split-column',
  name: 'Column splitter',
  category: 'data',
  description: 'Split one column into several columns by a character, a string or a regular expression.',
  keywords: 'split explode delimiter separate column csv text to columns',
  accept: ['.csv', '.tsv', '.txt', 'text/*'],
  text: true,
  about: [
    'Each value in the chosen column is cut at every match of the separator, and the parts become numbered columns in its place. The rest of the row is left alone, and each part can be trimmed.',
    'A plain separator is matched literally, while the regular expression option uses JavaScript patterns, where characters such as a dot or a bracket need escaping. A row that splits into more than 40 parts is refused instead of building a huge table.',
  ],
  related: ['csv-merge-columns', 'json-to-csv', 'csv-studio'],
};
