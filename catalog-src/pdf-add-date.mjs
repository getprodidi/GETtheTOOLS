export default {
  slug: 'pdf-add-date',
  name: 'Add date to PDF',
  category: 'pdf',
  description: 'Stamp a date on one page or every page of a PDF, at any corner and size.',
  keywords: 'date stamp today timestamp footer header PDF mark',
  accept: ['.pdf', 'application/pdf'],
  about: [
    'Writes a real text line into the page content with the standard Helvetica font, so the date stays sharp at any zoom and can be selected and searched. The original pages are copied, not redrawn.',
    'The date is taken from the date field, not from the file, so you can stamp a signing or filing date that is not today. Password-protected files cannot be opened here.',
  ],
  related: ['pdf-page-numbers', 'pdf-watermark', 'pdf-reorder-pages'],
};
