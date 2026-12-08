export default {
  slug: 'color-blindness-simulator',
  name: 'Color blindness simulator',
  category: 'design',
  description: 'Preview a picture or a palette through protanopia, deuteranopia, tritanopia and achromatopsia.',
  keywords: 'color blindness deuteranopia protanopia tritanopia achromatopsia accessibility cvd palette simulation',
  accept: ['image/*'],
  about: [
    'Applies the Machado 2009 color vision deficiency matrices in linear RGB, either to every pixel of a picture or to a list of palette colours, and lets you blend the effect from normal vision to the full deficiency.',
    'This is a simulation for design checks, not a diagnosis and not a substitute for testing with people. The severity blend is a straight interpolation between no effect and the full matrix, while the published tables are measured at each severity, so mid values are approximate.',
  ],
  related: ['contrast-checker', 'color-palette-generator', 'palette-from-image'],
};
