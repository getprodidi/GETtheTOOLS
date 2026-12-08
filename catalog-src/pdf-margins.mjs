export default {
  slug: 'pdf-margins',
  name: 'Add margins to PDF',
  category: 'pdf',
  description: 'Add white space around each page for binding, notes or headers.',
  keywords: 'margin margins white space border binding gutter pad pdf',
  accept: ['.pdf', 'application/pdf'],
  about: [
    'Every page is copied into a larger page and placed inside it, so the original content is not redrawn and stays sharp. Margins can be set per side in millimetres, inches or points, and the preview shows the new page before you save.',
    'Pages keep their rotation, so a page stored sideways keeps its margins in its own orientation; a margin that is the same on all four sides looks correct either way. Password-protected files cannot be opened here.',
  ],
  related: ['pdf-crop', 'pdf-page-numbers', 'pdf-watermark'],
};
