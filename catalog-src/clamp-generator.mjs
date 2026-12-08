export default {
  slug: 'clamp-generator',
  name: 'CSS clamp generator',
  category: 'design',
  description: 'Turn a size at two viewport widths into a fluid clamp() value, with the arithmetic shown.',
  keywords: 'clamp fluid typography responsive font size viewport css',
  about: [
    'Fits a straight line between your minimum and maximum size at the two viewport widths, then writes it as clamp(min, calc(...), max). A viewport slider shows the size at any width between 320 and 2560 pixels.',
    'The line is linear between the two widths and flat outside them, which is what clamp() does. On desktop 100vw can be wider than the visible content area when a scrollbar is present, and page zoom changes the viewport, so the rendered size can land a fraction off.',
  ],
  related: ['type-scale-calculator', 'golden-ratio', 'font-pairing'],
};
