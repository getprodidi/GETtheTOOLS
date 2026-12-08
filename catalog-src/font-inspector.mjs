export default {
  slug: 'font-inspector',
  name: 'Font preview',
  category: 'design',
  description: 'Open a local font file or preview an installed family as a type specimen.',
  keywords: 'font preview specimen ttf otf woff woff2 variable typeface glyphs',
  accept: ['.ttf', '.otf', '.woff', '.woff2', 'font/*'],
  about: [
    'Loads a font file with the FontFace API and keeps it in the page only, so the file never leaves the browser. The specimen shows a size-controlled alphabet, digits, punctuation and a paragraph, and the CSS panel gives you a matching @font-face rule.',
    'A browser exposes only the rendered glyphs, not the font name or its tables, so the family is named after the file you opened. The metrics shown are measured from canvas text and are approximate; installed family detection compares text widths and can be fooled by a font with the same metrics as the fallback.',
  ],
  related: ['font-pairing', 'type-scale-calculator'],
};
