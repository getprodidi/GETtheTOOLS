import { styleScreen } from '../lib/text21-ui.js';

const STYLES = [
  ['script', 'Script'],
  ['boldScript', 'Bold script'],
  ['sansItalic', 'Sans italic'],
];

export default {
  mount(root, ctx) {
    styleScreen(root, ctx, {
      styles: STYLES,
      placeholder: 'Type or paste text to turn into cursive letters',
      sample: 'Cursive letters for a bio',
      filename: 'cursive-text.txt',
    });
  },
};
