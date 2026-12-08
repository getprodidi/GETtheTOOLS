export default {
  slug: 'svg-studio',
  name: 'SVG viewer and optimizer',
  category: 'design',
  description: 'Inspect SVG viewBox metrics, edit and zoom safely in a live workspace, strip clutter, and export SVG or PNG.',
  keywords: 'svg optimizer minify clean viewbox inspect preview vector png studio strip metadata',
  accept: ['.svg', 'image/svg+xml', 'text/*'],
  text: true,
  about: [
    'Validates and strips scripts, foreignObject tags, XML comments, editor namespaces (Inkscape/Illustrator), and extra decimal digits from SVG documents in a 3-panel workspace.',
    'Shows live byte savings, element counts, zoomable Checker/Dark/Light preview stages, copyable CSS data URIs, optimized SVG download, and raster PNG/WebP export.',
  ],
  related: ['svg-to-png', 'whiteboard-studio', 'favicon-generator', 'code-to-image'],
};
