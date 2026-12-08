export default {
  slug: 'code-to-image',
  name: 'Code screenshot generator',
  category: 'developer',
  description: 'Syntax-highlight code in a live studio with gradient backdrops, macOS or Windows chrome, and PNG/WebP/SVG export.',
  keywords: 'code image screenshot syntax highlight carbon gradient macos svg png webp export snippet developer',
  accept: ['.js', '.mjs', '.ts', '.py', '.html', '.css', '.json', '.md', '.sql', 'text/*'],
  text: true,
  about: [
    'Highlights code locally using a built-in tokenizer, wraps long lines to fit your chosen column limit, adds optional line numbers and window chrome, and frames everything over custom gradients or solid fills.',
    'Exports sharp vector SVG markup or full-resolution raster PNG, JPEG, and WebP images inside your browser without uploading snippets.',
  ],
  related: ['json-formatter', 'screenshot-studio', 'whiteboard-studio', 'svg-studio'],
};
