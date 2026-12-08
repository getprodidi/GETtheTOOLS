export default {
  slug: 'pdf-flatten',
  name: 'Flatten PDF form',
  category: 'pdf',
  description: 'Turn filled form fields into fixed page content, or rasterise the pages.',
  keywords: 'flatten form fields acroform fill lock print values',
  accept: ['.pdf', 'application/pdf'],
  about: [
    'Flattening bakes each field value into the page content and removes the form, so the values can no longer be edited and look the same in every viewer. If a form refuses to flatten, the second mode draws the pages as images, which always works.',
    'Fields must already contain their values: this page does not calculate form formulas, and XFA forms from old Adobe workflows are not supported by the engine. The image mode loses text, links and any selectable content.',
  ],
  related: ['pdf-compress', 'pdf-to-images', 'pdf-watermark'],
};
