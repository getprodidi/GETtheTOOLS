export default {
  slug: 'avif-to-png',
  name: 'AVIF to PNG',
  category: 'images',
  description: 'Convert AVIF images to PNG, keeping transparency and downloading the results as a ZIP.',
  keywords: 'avif png convert lossless transparent batch',
  accept: ['.avif', 'image/avif'],
  about: [
    'Each AVIF file is decoded by the browser and written as a lossless PNG, so the pixels are kept as the canvas sees them. Transparency stays transparent unless you ask for a white fill.',
    'Decoding depends on the browser version, and files it cannot open are listed with an error. PNG files are usually much larger than the AVIF they came from, and 10-bit or HDR sources are reduced to 8-bit sRGB.',
  ],
  related: ['avif-to-jpg', 'image-convert', 'batch-convert'],
};
