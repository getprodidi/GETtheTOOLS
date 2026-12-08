export default {
  slug: 'grid-calculator',
  name: '8px grid calculator',
  category: 'design',
  description: 'Snap a pixel size to an 8, 4 or custom grid and read the nearest steps in px and rem.',
  keywords: '8 point grid spacing snap pixel rem design system layout',
  about: [
    'Rounds one measurement to the nearest, next or previous multiple of the grid you set, and shows the difference so an off-grid value is easy to spot. The chips list the first twelve grid steps in pixels and rem.',
    'The arithmetic is exact, but it says nothing about your layout: a snapped padding still adds up with margins, borders and line heights. Browsers also round subpixel values when they paint, so small differences can disappear.',
  ],
  related: ['type-scale-calculator', 'css-border-radius-generator', 'contrast-checker'],
};
