export default {
  slug: 'aspect-ratio',
  name: 'Aspect ratio calculator',
  category: 'utilities',
  description: 'Work out a ratio from width and height, or scale a size while keeping the ratio.',
  keywords: 'aspect ratio resize scale dimensions width height 16:9 4:3 crop',
  about: [
    'The ratio comes from the width and height you enter, reduced by their greatest common divisor. Change either side of the new size and the other side follows, so the picture keeps its shape.',
    'When the numbers do not reduce to a simple ratio, the closest simple ratio is shown with its error, as a suggestion rather than a measurement. The tool works with numbers only; it does not open or resize an image file.',
  ],
  related: ['image-resizer', 'image-cropper', 'area-converter'],
};
