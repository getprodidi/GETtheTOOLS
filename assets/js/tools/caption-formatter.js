import { el } from '../lib/dom.js';
import { buildHashtags } from '../lib/text.js';
import { checkbox, field, textInput, textTool } from '../ui.js';

const SAMPLE = `Launching our offline-first toolkit today!

Built to keep every PDF, image and note in your browser without uploads.

Try it locally and let us know what you think.`;

export default {
  mount(root, ctx) {
    let preserveBlank = true;
    let keepTags = true;
    const tagIn = textInput('webdev privacy localfirst productivity', {
      placeholder: 'Optional hashtag topics', 'aria-label': 'Hashtags', onInput: () => tool.run(),
    });
    const blankBox = checkbox('Insert invisible Braille separator (U+2800) so Instagram/LinkedIn keep empty lines', preserveBlank, (v) => { preserveBlank = v; tool.run(); });
    const dotsBox = checkbox('Add 3 spacing dots before hashtag drawer', keepTags, (v) => { keepTags = v; tool.run(); });

    const tool = textTool({
      placeholder: 'Write your Instagram or LinkedIn caption here',
      outputLabel: 'Formatted caption',
      filename: 'caption.txt',
      sample: SAMPLE,
      options: () => el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Line breaks & hashtags'),
        blankBox,
        dotsBox,
        field('Trailing hashtags (space or comma separated)', tagIn)),
      transform(raw) {
        if (!raw.trim()) return '';
        let lines = raw.replace(/\r\n/g, '\n').split('\n').map((l) => l.trimEnd());
        if (preserveBlank) {
          lines = lines.map((l) => (l.trim() === '' ? '\u2800' : l));
        }
        let body = lines.join('\n').trim();
        const tags = tagIn.value.trim() ? buildHashtags(tagIn.value, { casing: 'camel' }).split(' ').filter(Boolean) : [];
        if (tags.length) {
          const divider = keepTags ? '\n\u2800\n.\n.\n.\n' : '\n\n';
          body += divider + tags.join(' ');
        }
        return body;
      },
    });

    root.append(tool.el);
    tool.set(ctx.text || SAMPLE);
  },
};
