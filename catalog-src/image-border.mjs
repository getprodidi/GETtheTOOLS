export default {
  slug: 'image-border',
  name: 'Add border and frame',
  category: 'images',
  description: 'Wrap a picture in a border, padding, rounded corners and a soft shadow.',
  keywords: 'border frame padding matte shadow rounded photo picture outline',
  accept: ['image/*'],
  about: [
    'Draws a new canvas around the picture instead of painting over its edges, so nothing of the original is lost. Padding, border width, corner radius and the shadow are all measured in pixels of the source image.',
    'The shadow is drawn behind the frame and needs a background colour to show against. Transparent output keeps the background colour out only in PNG and WebP; JPEG fills it.',
  ],
  related: ['image-cropper', 'add-caption', 'photo-editor'],
};
