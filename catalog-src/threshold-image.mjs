export default {
  slug: 'threshold-image',
  name: 'Black and white threshold',
  category: 'images',
  description: 'Turn a picture into pure black and white with an adjustable cutoff and optional dithering.',
  keywords: 'threshold black white monochrome binarize contrast stencil',
  accept: ['image/*'],
  about: [
    'Each pixel is compared with the cutoff using its perceived brightness, then set to pure black or white. Optional ordered dithering mixes the two tones so soft gradients do not collapse into one flat band.',
    'There is no background removal or edge detection, so a photo becomes a high-contrast silhouette rather than a clean line drawing. Antialiased edges turn jagged, and JPEG output adds ringing around them, so PNG is the better save.',
  ],
  related: ['photo-editor', 'image-border', 'image-convert'],
};
