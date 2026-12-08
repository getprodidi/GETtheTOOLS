export default {
  slug: 'avif-to-jpg',
  name: 'AVIF to JPG',
  category: 'images',
  description: 'Convert AVIF images to JPG, one file or many, and download them together as a ZIP.',
  keywords: 'avif jpg jpeg convert heif photo batch',
  accept: ['.avif', 'image/avif'],
  about: [
    'Each AVIF file is decoded by the browser, drawn on a canvas and saved as a JPEG at the quality you choose. Transparency, which JPEG cannot store, is filled with the background colour.',
    'Decoding depends on the browser: recent Chrome, Edge, Firefox and Safari can open AVIF, older versions cannot, and those files are listed with an error. HDR and wide-gamut AVIF is converted to 8-bit sRGB, so very bright highlights can clip.',
  ],
  related: ['avif-to-png', 'image-convert', 'batch-convert'],
};
