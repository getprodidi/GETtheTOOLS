export default {
  slug: 'pdf-extract-odd-even',
  name: 'Extract odd or even pages',
  category: 'pdf',
  description: 'Split a PDF into odd and even pages, for example after a duplex scan.',
  keywords: 'odd even pages split duplex scan separate sides',
  accept: ['.pdf', 'application/pdf'],
  about: [
    'Pages are counted from the first page, or from the other side when a scan started on the back of a sheet. You can keep one set, or download both as two PDFs in one ZIP.',
    'Each page is copied as it is, so size, rotation and text are kept. A one-page file has no even pages, and the button says so instead of writing an empty PDF.',
  ],
  related: ['pdf-split', 'pdf-interleave', 'pdf-reorder-pages'],
};
