export default {
  slug: 'csv-merge-columns',
  name: 'Column merger',
  category: 'data',
  description: 'Join two or more columns into one new column with a separator of your choice.',
  keywords: 'merge join combine columns concatenate concat separator csv table',
  accept: ['.csv', '.tsv', '.txt', 'text/*'],
  text: true,
  about: [
    'Every row is rebuilt: the chosen columns are trimmed, joined with the separator you type, and placed where the first of them stood, or at the end of the row. The other columns keep their order.',
    'Values are joined as text, so a date or a number is not reformatted. Pick columns with the All and None buttons and check the preview before saving. The file stays in this browser.',
  ],
  related: ['csv-split-column', 'csv-studio', 'csv-to-json'],
};
