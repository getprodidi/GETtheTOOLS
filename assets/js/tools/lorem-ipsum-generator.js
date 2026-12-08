import { loremIpsum } from '../lib/text.js';
import { clamp } from '../lib/format.js';
import { el } from '../lib/dom.js';
import { button, checkbox, copyWithToast, downloadText, field, numberInput, stack, textarea } from '../ui.js';

const bounded = (input, limit) => Math.round(clamp(Number(input.value) || 1, 1, limit));

export default {
  mount(root) {
    const settings = { classic: true, html: false };
    const paragraphs = numberInput(3, { min: 1, max: 50, step: 1, onInput: generate });
    const shortest = numberInput(3, { min: 1, max: 15, step: 1, onInput: generate });
    const longest = numberInput(6, { min: 1, max: 15, step: 1, onInput: generate });
    const classic = checkbox('Start with the well-known opening sentence', true, (on) => {
      settings.classic = on;
      generate();
    });
    const html = checkbox('HTML paragraphs (<p> elements)', false, (on) => {
      settings.html = on;
      generate();
    });
    const output = textarea({ readOnly: true, rows: 12, class: 'textarea textarea--output', 'aria-label': 'Placeholder text' });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const copyButton = button('Copy', () => copyWithToast(output.value), { icon: 'copy' });
    const saveButton = button('Download', () => downloadText(
      output.value, settings.html ? 'lorem.html' : 'lorem.txt', settings.html ? 'text/html;charset=utf-8' : undefined,
    ), { icon: 'download' });

    function generate() {
      if (Number(shortest.value) > Number(longest.value)) {
        output.value = '';
        status.textContent = 'The shortest length cannot be larger than the longest.';
        status.className = 'tool-status is-error';
      } else {
        const count = bounded(paragraphs, 50);
        output.value = loremIpsum({
          paragraphs: count, min: bounded(shortest, 15), max: bounded(longest, 15), startClassic: settings.classic, html: settings.html,
        });
        const words = output.value.split(/\s+/).filter(Boolean).length;
        status.textContent = `${count} ${count === 1 ? 'paragraph' : 'paragraphs'}, about ${words} words.`;
        status.className = 'tool-status';
      }
      copyButton.disabled = saveButton.disabled = !output.value;
    }

    root.append(stack(
      el('div', { class: 'row' },
        field('Paragraphs', paragraphs), field('Shortest (sentences)', shortest), field('Longest (sentences)', longest)),
      el('div', { class: 'checks' }, classic, html),
      el('div', { class: 'toolbar' },
        button('Make a new text', generate, { variant: 'primary', icon: 'refresh' }), copyButton, saveButton),
      output,
      status,
    ));
    generate();
  },
};
