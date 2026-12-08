export default {
  slug: 'batch-resize',
  name: 'Batch resize',
  category: 'images',
  description: 'Resize dozens of images to a width, height or percentage in one pass.',
  keywords: 'batch resize images width height percentage folder zip',
  accept: ['image/*'],
  about: [
    'Set a width, a height or a percentage and every image is redrawn to fit inside the box while keeping its proportions, or stretched to the exact size. Each new pixel size is written into the file name.',
    'Resizing cannot add detail: enlarging makes edges soft and blocky. The resampling quality is chosen by the browser, so results differ slightly between browsers, and all metadata is dropped.',
  ],
  related: ['image-resizer', 'batch-crop', 'batch-compress'],
};
