import { el } from '../lib/dom.js';
import { JsonError, lineColumn, parseJson } from '../lib/json.js';
import { button, checkbox, field, pickFiles, resultActions, select, stack } from '../ui.js';

const SAMPLE = '{\n  "tool": "JSON formatter",\n  "runs": ["browser"],\n  "uploads": false,\n  "options": { "indent": [2, 4, "tab"], "sort": true }\n}';

function describe(value) {
  if (Array.isArray(value)) return `an array with ${value.length} items`;
  if (value && typeof value === 'object') return `an object with ${Object.keys(value).length} keys`;
  return value === null ? 'null' : `a ${typeof value}`;
}

// Keeps objects intact but lists their keys from A to Z.
const sortKeys = (_key, value) => (value && typeof value === 'object' && !Array.isArray(value)
  ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]]))
  : value);

export default {
  mount(root, ctx) {
    const settings = { indent: '2', sort: false };
    const input = el('textarea', {
      class: 'textarea textarea--mono', rows: 14, placeholder: 'Paste JSON here', spellcheck: false, 'aria-label': 'JSON',
    });
    const output = el('textarea', {
      class: 'textarea textarea--mono textarea--output', rows: 14, readOnly: true, 'aria-label': 'Result',
    });
    const status = el('div', { class: 'stack', 'aria-live': 'polite' });
    const actions = resultActions({ getText: () => output.value, filename: 'formatted.json', mime: 'application/json' });

    const validate = () => {
      if (!input.value.trim()) {
        status.replaceChildren(el('p', { class: 'tool-status' }, 'Paste JSON to check and format it.'));
        return;
      }
      try {
        status.replaceChildren(el('p', { class: 'tool-status is-ok' }, `Valid JSON: ${describe(parseJson(input.value))}.`));
      } catch (err) {
        const position = err instanceof JsonError ? lineColumn(err.index, input.value) : null;
        const line = position ? (input.value.split('\n')[position.line - 1] ?? '') : '';
        status.replaceChildren(
          el('p', { class: 'tool-status is-error' }, `${err.message}.${position ? ` Line ${position.line}, column ${position.column}.` : ''}`),
          position && el('pre', { class: 'output output--snippet', 'aria-hidden': 'true' }, `${line}\n${' '.repeat(Math.max(0, position.column - 1))}^`),
        );
      }
    };

    const format = ({ minify = false } = {}) => {
      let value;
      try {
        value = parseJson(input.value);
      } catch {
        // The input is no longer valid, so an earlier result must not look current.
        output.value = '';
        actions.sync();
        validate();
        return;
      }
      const indent = minify ? undefined : (settings.indent === 'tab' ? '\t' : Number(settings.indent));
      output.value = JSON.stringify(value, settings.sort ? sortKeys : undefined, indent);
      actions.sync();
    };

    // After a setting changes, format again with what is already in the input.
    const rerun = () => {
      if (output.value) format({ minify: !output.value.includes('\n') });
    };
    input.addEventListener('input', () => {
      validate();
      rerun();
    });

    const indentation = select([['2', 'Indent: 2 spaces'], ['4', 'Indent: 4 spaces'], ['tab', 'Indent: tabs']], settings.indent, (value) => {
      settings.indent = value;
      rerun();
    }, { 'aria-label': 'Indentation' });
    const sortToggle = checkbox('Sort keys A to Z', false, (on) => {
      settings.sort = on;
      rerun();
    });

    const load = (text) => {
      input.value = text;
      validate();
      format();
    };

    root.append(stack(
      input,
      el('div', { class: 'toolbar' },
        button('Format', () => format(), { variant: 'primary', icon: 'check' }),
        indentation,
        button('Minify', () => format({ minify: true })),
        sortToggle),
      el('div', { class: 'toolbar toolbar--end' },
        button('Open a file', async () => {
          const [file] = await pickFiles({ accept: '.json,application/json' });
          if (file) load(await file.text());
        }, { size: 'sm', icon: 'folder' }),
        button('Load example', () => load(SAMPLE), { size: 'sm' }),
        button('Clear', () => {
          input.value = '';
          output.value = '';
          validate();
          actions.sync();
          input.focus();
        }, { size: 'sm' })),
      field('Result', output),
      actions.el,
      status,
    ));

    if (ctx.text) load(ctx.text);
    else if (ctx.files.length) ctx.files[0].text().then(load);
  },
};
