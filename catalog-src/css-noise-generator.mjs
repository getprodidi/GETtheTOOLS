export default {
  slug: 'css-noise-generator',
  name: 'CSS noise generator',
  category: 'design',
  description: 'Generate a grain texture as a small inline SVG and copy it as CSS or download the tile.',
  keywords: 'noise grain texture svg turbulence css overlay film',
  about: [
    'Builds one feTurbulence filter with the frequency, octaves and seed you choose, desaturates it, and wraps it in a data URI small enough to paste into a stylesheet. The copy block includes an overlay rule you can drop on any element.',
    'The texture is drawn by the browser filter engine, so Chrome, Firefox and Safari do not produce identical grain from the same numbers. The SVG tile repeats, which keeps the file tiny; at very low frequencies the repeat seam can become visible.',
  ],
  related: ['css-pattern-generator', 'background-generator', 'css-gradient-generator'],
};
