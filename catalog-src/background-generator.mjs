export default {
  slug: 'background-generator',
  name: 'Background generator',
  category: 'design',
  description: 'Build a wallpaper from mesh, linear or radial gradients with grain and a pattern, then download it.',
  keywords: 'wallpaper background mesh gradient noise grain pattern desktop phone',
  about: [
    'Paints the wallpaper on a canvas at the exact width and height you choose, with mesh, linear or radial gradients plus an optional grain and pattern layer. The CSS panel describes the same recipe as gradient layers and an inline SVG noise tile.',
    'The canvas download and the CSS are two renderings of the same numbers, not identical pixels: the browser draws CSS gradients and its SVG filter slightly differently from the canvas. Very large sizes need a lot of memory and can fail on low-end phones.',
  ],
  related: ['css-gradient-generator', 'css-pattern-generator', 'css-noise-generator'],
};
