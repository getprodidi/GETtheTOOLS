import { el } from '../lib/dom.js';
import { buildHashtags } from '../lib/text.js';
import { button, copyWithToast, field, segmented, stack, textInput, textarea } from '../ui.js';

export default {
  mount(root, ctx) {
    let style = 'camel';
    let tags = [];
    const selected = new Set();

    const topic = textInput('', {
      placeholder: 'sourdough bread baking',
      onInput: rebuild,
      'aria-label': 'Topic or keywords',
    });
    const list = el('div', { class: 'tag-list' });
    const output = textarea({ readOnly: true, rows: 3, class: 'textarea textarea--output textarea--mono', 'aria-label': 'Selected hashtags' });
    const copyBtn = button('Copy selected (0)', () => copyWithToast(output.value), { variant: 'primary', icon: 'copy' });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    function syncOutput() {
      const chosen = tags.filter((tag) => selected.has(tag));
      output.value = chosen.join(' ');
      copyBtn.textContent = `Copy selected (${chosen.length})`;
      copyBtn.disabled = chosen.length === 0;
    }

    function paintTags() {
      list.replaceChildren(...tags.map((tag) => el('button', {
        type: 'button',
        class: 'chip',
        'aria-pressed': String(selected.has(tag)),
        style: { fontFamily: 'var(--font-mono)', fontSize: '13.5px' },
        onClick: () => {
          if (selected.has(tag)) selected.delete(tag);
          else selected.add(tag);
          paintTags();
          syncOutput();
        },
      }, tag)));
      syncOutput();
    }

    function rebuild() {
      const raw = buildHashtags(topic.value);
      tags = style === 'lower' ? [...new Set(raw.map((t) => t.toLowerCase()))] : raw;
      selected.clear();
      tags.forEach((tag) => selected.add(tag));
      if (!tags.length) {
        status.textContent = 'Enter a topic or a few keywords to build hashtags.';
      } else {
        status.textContent = `${tags.length} hashtags suggested. Click any tag to include or exclude it.`;
      }
      paintTags();
    }

    root.append(stack(
      field('Topic or keywords', topic),
      segmented('hashtag-style', [['camel', 'camelCase (#sourdoughBread)'], ['lower', 'lowercase (#sourdoughbread)']], style, (v) => {
        style = v;
        rebuild();
      }, { label: 'Capitalization' }),
      el('div', { class: 'toolbar' },
        button('Load example', () => { topic.value = 'sourdough bread baking'; rebuild(); }, { size: 'sm' }),
        button('Select all', () => { tags.forEach((t) => selected.add(t)); paintTags(); }, { size: 'sm' }),
        button('Select none', () => { selected.clear(); paintTags(); }, { size: 'sm' })),
      status,
      list,
      field('Selected hashtags', output),
      el('div', { class: 'toolbar' }, copyBtn),
    ));

    if (ctx.text) {
      topic.value = ctx.text.trim();
      rebuild();
    } else {
      topic.value = 'sourdough bread baking';
      rebuild();
    }
  },
};
