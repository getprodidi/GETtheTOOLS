export default {
  slug: 'image-redact',
  name: 'Blur and redact',
  category: 'images',
  description: 'Hide faces, names and numbers by blurring, pixelating or filling areas before sharing.',
  keywords: 'redact blur pixelate censor hide face name number privacy',
  accept: ['image/*'],
  about: [
    'Drag over the picture to mark each area, choose blur, pixelation or a solid fill, then download a new file with the effect painted into the pixels. Nothing is uploaded and no face detection is involved.',
    'Weak blur or pixelation can sometimes be reversed, so use a solid fill for anything sensitive. Saving as JPEG re-compresses the whole picture, and browsers without the canvas blur filter fall back to pixelation.',
  ],
  related: ['image-cropper', 'photo-editor', 'image-compress'],
};
