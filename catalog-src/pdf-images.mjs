export default {
  slug: 'pdf-images',
  name: 'Extract PDF images',
  category: 'pdf',
  description: 'Save the pictures embedded in a PDF as separate PNG or JPEG files.',
  keywords: 'extract images pictures photos embedded pdf save export',
  accept: ['.pdf', 'application/pdf'],
  about: [
    'The page content is read with the same engine that draws the pages, so pictures come out at their stored resolution instead of as screenshots. A picture used on several pages is saved once, and small icons and masks can be filtered by size.',
    'Pictures stored as vector art, as stencil masks or in colour spaces the browser cannot decode are skipped and counted. A scanned page is one large picture, so a scan yields one image per page.',
  ],
  related: ['pdf-to-images', 'image-convert', 'pdf-text-extractor'],
};
