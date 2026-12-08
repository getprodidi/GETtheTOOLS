export default {
  slug: 'pdf-crop',
  name: 'Crop PDF',
  category: 'pdf',
  description: 'Trim white margins from pages, with automatic edge detection or fixed margins.',
  keywords: 'crop trim margins whitespace scan border cut page box',
  accept: ['.pdf', 'application/pdf'],
  about: [
    'Automatic mode finds the outermost non-white pixels on each page and crops just outside them, plus a margin you choose. Manual mode trims a fixed amount from each side, and the preview draws the crop box before you save.',
    'The crop is written as the page box: viewers and printers show only the kept area, but the removed content stays inside the file. Pages stored sideways are measured in their displayed orientation. Password-protected files cannot be opened here.',
  ],
  related: ['pdf-margins', 'pdf-rotate', 'pdf-to-images'],
};
