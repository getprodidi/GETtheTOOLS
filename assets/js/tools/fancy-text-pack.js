import { el } from '../lib/dom.js';
import { fancyToPlainAscii, transformExtraFancy } from '../lib/data-gen.js';
import { field, select, textTool } from '../ui.js';

const SAMPLE = 'Offline Typography 2026';

export default {
  mount(root, ctx) {
    let mode = 'sansItalic';
    const modeSel = select([
      ['sansItalic', 'Sans Italic Unicode (𝘐𝘵𝘢𝘭𝘪𝘤)'],
      ['smallCaps', 'Small Caps Unicode (ꜱᴍᴀʟʟ ᴄᴀᴘꜱ)'],
      ['strikethrough', 'Strikethrough combining (S̶t̶r̶i̶k̶e̶)'],
      ['underline', 'Underline combining (U̲n̲d̲e̲r̲)'],
      ['upsideDown', 'Upside Down flip (ʇxǝʇ uʍop ǝpısdn)'],
      ['toPlain', 'Fancy Unicode -> Plain ASCII letters'],
    ], mode, (v) => { mode = v; tool.run(); });

    const tool = textTool({
      placeholder: 'Type plain text or paste Unicode-styled text',
      outputLabel: 'Styled / normalized output',
      filename: 'unicode-text.txt',
      sample: SAMPLE,
      options: () => el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Unicode text transform'), field('Style mode', modeSel)),
      transform(raw) {
        if (!raw) return '';
        return mode === 'toPlain' ? fancyToPlainAscii(raw) : transformExtraFancy(raw, mode);
      },
    });

    root.append(tool.el);
    tool.set(ctx.text || SAMPLE);
  },
};
