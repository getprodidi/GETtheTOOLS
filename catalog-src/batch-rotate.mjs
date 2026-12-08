export default {
  slug: 'batch-rotate',
  name: 'Batch rotate',
  category: 'images',
  description: 'Rotate or flip many images at once and download the results as a ZIP.',
  keywords: 'batch rotate flip mirror images 90 180 270 folder',
  accept: ['image/*'],
  about: [
    'Rotate by 90, 180 or 270 degrees, flip horizontally or vertically, and combine the two. A quarter turn swaps the width and height, which the output follows and the file name records.',
    'The picture is redrawn rather than rotated by a metadata flag, so the result looks the same everywhere and the EXIF orientation is gone. Right angles are exact; there is no free angle and no horizon straightening.',
  ],
  related: ['photo-editor', 'batch-crop', 'batch-resize'],
};
