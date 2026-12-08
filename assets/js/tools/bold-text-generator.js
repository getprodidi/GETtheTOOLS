import { styleScreen } from '../lib/text21-ui.js';

const STYLES = [
  ['boldSerif', 'Bold serif'],
  ['boldSans', 'Bold sans'],
  ['boldItalic', 'Bold italic'],
  ['boldFraktur', 'Bold fraktur'],
];

export default {
  mount(root, ctx) {
    styleScreen(root, ctx, {
      styles: STYLES,
      placeholder: 'Type or paste text to make it bold',
      sample: 'Bold text stands out in a feed.',
      filename: 'bold-text.txt',
    });
  },
};
