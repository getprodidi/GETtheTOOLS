import { styleScreen } from '../lib/text21-ui.js';

const STYLES = [
  ['circled', 'Circled'],
  ['filledCircled', 'Filled circles'],
  ['squared', 'Squared'],
  ['filledSquared', 'Filled squares'],
];

export default {
  mount(root, ctx) {
    styleScreen(root, ctx, {
      styles: STYLES,
      placeholder: 'Type or paste text to turn into bubble letters',
      sample: 'Bubble text for short labels 2026',
      filename: 'bubble-text.txt',
    });
  },
};
