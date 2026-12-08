export default {
  slug: 'batch-compress',
  name: 'Batch compressor',
  category: 'images',
  description: 'Compress a folder of images at once with quality and size limits, then save a ZIP.',
  keywords: 'batch compress folder images quality reduce size zip',
  accept: ['image/*'],
  about: [
    'Every picture in the list is redrawn at the quality and longest-edge limit you set, and the before and after size is shown per file. Several results download as one ZIP.',
    'Compression works by re-encoding, so a PNG stays lossless and only gets smaller when you convert it to WebP or JPEG, or lower its dimensions. EXIF, colour profiles and other metadata are dropped in the process, and the camera orientation is baked into the pixels.',
  ],
  related: ['image-compress', 'batch-resize', 'batch-convert'],
};
