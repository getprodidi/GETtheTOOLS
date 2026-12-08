export default {
  slug: 'pdf-compare',
  name: 'Compare PDFs',
  category: 'pdf',
  description: 'See two PDFs side by side, overlaid, blinking or as a difference map, page by page.',
  keywords: 'compare diff difference overlay changes versions review proof',
  accept: ['.pdf', 'application/pdf'],
  about: [
    'Both files are drawn page by page in the browser and compared pixel by pixel at the same scale. Each page gets a change score from 0 to 100 percent, and the report lists pages that exist in only one of the files when the page counts differ.',
    'The comparison is visual: a text change that looks the same at the chosen resolution can score as unchanged, and a page that is shifted by a pixel scores high. Scanned pages with slight skew always show as changed.',
  ],
  related: ['pdf-merge', 'diff-checker', 'pdf-text-extractor'],
};
