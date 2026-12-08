export default {
  slug: 'pdf-duplicate',
  name: 'Duplicate pages',
  category: 'pdf',
  description: 'Copy pages inside a PDF, either after each page or at the end.',
  keywords: 'duplicate copy repeat pages insert clone booklet',
  accept: ['.pdf', 'application/pdf'],
  about: [
    'Choose the pages to copy and how many copies you need. Copies can follow each original page, which is what a booklet or a sign-in sheet needs, or be collected at the end of the document.',
    'The new file is built from copies of the original pages, so text and links stay intact and nothing is rerendered. Password-protected files cannot be opened here.',
  ],
  related: ['pdf-reorder-pages', 'pdf-split', 'pdf-page-remover'],
};
