export default {
  slug: 'pdf-interleave',
  name: 'Merge front and back scans',
  category: 'pdf',
  description: 'Interleave two PDFs so page 1 of each comes first, then page 2 of each.',
  keywords: 'interleave merge front back duplex scan combine sides',
  accept: ['.pdf', 'application/pdf'],
  about: [
    'The first file supplies the front sides and the second the back sides; the result alternates front 1, back 1, front 2, back 2. Reversing the back file fixes the common case where a duplex scanner returns the back sides in reverse order.',
    'Pages are copied as they are, so text and image quality are unchanged. When the two files have different lengths you can keep the extra pages at the end or stop at the shorter file.',
  ],
  related: ['pdf-merge', 'pdf-extract-odd-even', 'pdf-reorder-pages'],
};
