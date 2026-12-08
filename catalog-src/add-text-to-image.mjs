export default {
  slug: 'add-text-to-image',
  name: 'Add text to image',
  category: 'images',
  description: 'Place text on a photo with a font, size, colour, outline and one of nine positions.',
  keywords: 'text overlay photo caption font outline typography label',
  accept: ['image/*'],
  about: [
    'Text is drawn into the pixels of the picture, with a chosen font family, a size measured against the image width, a fill colour and an outline for contrast. Nine anchor points place the block, and long lines wrap inside a margin.',
    'Only fonts already installed in the browser are available, so a file can look different from the preview on another machine. The text becomes part of the image and cannot be edited or selected after saving.',
  ],
  related: ['add-caption', 'image-watermark', 'photo-editor'],
};
