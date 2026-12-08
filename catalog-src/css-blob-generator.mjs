export default {
  slug: 'css-blob-generator',
  name: 'CSS blob generator',
  category: 'design',
  description: 'Shape an organic blob with eight border-radius values and copy the CSS.',
  keywords: 'blob organic shape border radius css pebble leaf morph',
  about: [
    'Builds the eight-value border-radius form, four horizontal and four vertical radii, so the outline stays smooth instead of turning into a rounded rectangle. Presets cover a circle, a leaf, a drop, a pebble and a wave.',
    'A border-radius blob is a static shape with no curve data, so the copied CSS cannot morph between two blobs. Radii that add up past the box size are scaled down by the browser, which makes extreme values less dramatic than the numbers suggest.',
  ],
  related: ['css-border-radius-generator', 'glassmorphism-generator', 'css-button-generator'],
};
