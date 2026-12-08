export default {
  slug: 'golden-ratio',
  name: 'Golden ratio calculator',
  category: 'design',
  description: 'Split a size by phi and build a golden ratio type scale with a live diagram.',
  keywords: 'golden ratio phi 1.618 proportion type scale layout fibonacci',
  about: [
    'Divides a total into the two parts of a golden section and multiplies a base size by phi for each step of a scale. The diagram draws the nested squares of the rectangle so the proportion is visible, and the CSS panel lists the steps as custom properties.',
    'The numbers are rounded for CSS, so a long scale accumulates a little drift from the exact irrational ratio. A golden section is a proportion, not a rule: text also needs line length, contrast and line height to be readable.',
  ],
  related: ['type-scale-calculator', 'clamp-generator'],
};
