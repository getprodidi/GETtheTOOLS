export default {
  slug: 'batch-convert',
  name: 'Batch converter',
  category: 'images',
  description: 'Convert many images to PNG, JPEG or WebP in one pass and download them as a ZIP.',
  keywords: 'batch convert images format png jpeg webp folder zip',
  accept: ['image/*'],
  about: [
    'All images in the list are redrawn on a canvas and encoded in one target format, with quality for JPEG and WebP and a background colour for the formats without transparency.',
    'Converting through a canvas drops metadata and animation, so an animated GIF or WebP keeps only its first frame. PNG output is lossless but often larger than the JPEG it replaces.',
  ],
  related: ['image-convert', 'batch-compress', 'avif-to-jpg'],
};
