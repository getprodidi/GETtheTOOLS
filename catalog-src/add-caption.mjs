export default {
  slug: 'add-caption',
  name: 'Add caption to image',
  category: 'images',
  description: 'Add a clean caption bar above or below a picture, with text that wraps to the image width.',
  keywords: 'caption bar label title subtitle text photo below above',
  accept: ['image/*'],
  about: [
    'The caption bar is drawn outside the picture, above or below it, and the canvas grows to fit. Text wraps to the picture width and the bar height follows the number of lines, so no part of the photo is covered.',
    'The font is the browser sans-serif face, so letter shapes depend on the system and differ from a design app. The bar stays flat: no gradient, border or shadow, and the caption is typed by hand rather than read from the file name.',
  ],
  related: ['add-text-to-image', 'image-border', 'photo-editor'],
};
