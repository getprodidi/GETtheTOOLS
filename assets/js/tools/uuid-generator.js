import { clamp } from '../lib/format.js';
import { uuidV4, uuidV7 } from '../lib/identifiers.js';
import { el } from '../lib/dom.js';
import { button, checkbox, field, numberInput, resultActions, segmented, stack, textarea } from '../ui.js';

const NOTES = {
  v4: 'Version 4 IDs are random and carry no information about when or where they were made.',
  v7: 'Version 7 IDs start with their creation time, so they sort in the order they were made. They also reveal that time.',
};

export default {
  mount(root) {
    const settings = { version: 'v4', count: 5, upper: false, hyphens: true };
    const count = numberInput(settings.count, { min: 1, max: 500, step: 1, onInput: generate });
    const output = textarea({ readOnly: true, rows: 8, class: 'textarea textarea--output', 'aria-label': 'Generated IDs' });
    const note = el('p', { class: 'field__hint' }, NOTES.v4);
    const actions = resultActions({ getText: () => output.value, filename: 'ids.txt' });

    function generate() {
      const make = settings.version === 'v7' ? uuidV7 : uuidV4;
      let ids = Array.from({ length: Math.round(clamp(Number(count.value) || 1, 1, 500)) }, () => make());
      if (!settings.hyphens) ids = ids.map((id) => id.replaceAll('-', ''));
      if (settings.upper) ids = ids.map((id) => id.toUpperCase());
      output.value = ids.join('\n');
      actions.sync();
    }

    root.append(stack(
      el('div', { class: 'row' },
        segmented('uuid-version', [['v4', 'Version 4 (random)'], ['v7', 'Version 7 (time-ordered)']], settings.version, (value) => {
          settings.version = value;
          note.textContent = NOTES[value];
          generate();
        }, { label: 'Type' }),
        field('How many', count),
        button('Make new IDs', generate, { variant: 'primary', icon: 'refresh' })),
      el('div', { class: 'checks' },
        checkbox('Capital letters', false, (on) => { settings.upper = on; generate(); }),
        checkbox('Keep the dashes', true, (on) => { settings.hyphens = on; generate(); })),
      output,
      actions.el,
      note,
    ));
    generate();
  },
};
