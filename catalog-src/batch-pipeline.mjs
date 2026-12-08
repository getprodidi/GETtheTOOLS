export default {
  slug: 'batch-pipeline',
  name: 'Batch image pipeline',
  category: 'images',
  description: 'Chain resize, aspect crop, tone adjust, filter, and watermark steps for multiple images and export as ZIP.',
  keywords: 'batch pipeline automate workflow resize crop filter watermark strip exif zip multi image',
  accept: ['image/*'],
  about: [
    'Builds reusable multi-step image recipes combining max-width resizing, center aspect cropping, tone and color adjustments, film filters, text watermarks, and format conversion.',
    'Previews your recipe live in the workspace, strips EXIF/GPS camera metadata on canvas encode, saves custom recipes locally, and bundles every processed photo into a ZIP archive.',
  ],
  related: ['photo-editor', 'batch-compress', 'batch-resize', 'zip-maker'],
};
