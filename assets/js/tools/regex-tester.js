import { el } from '../lib/dom.js';
import { escapeHtml } from '../lib/format.js';
import { button, checkbox, copyWithToast, field, resultActions, stack, table, textInput, textarea } from '../ui.js';

const SAMPLE_PATTERN = '\\b([\\w.]+)@([\\w.]+\\.\\w{2,})\\b';
const SAMPLE_TEXT = 'Write to ada@example.com or grace.hopper@navy.mil before noon.\nNot an email: nobody@';
const FLAGS = [
  ['g', 'g: find every match'], ['i', 'i: ignore letter case'], ['m', 'm: ^ and $ match at each line'],
  ['s', 's: . also matches line breaks'], ['u', 'u: treat characters as Unicode'],
];
const TIMEOUT_MS = 1500;

const WORKER_SOURCE = `
self.onmessage = (event) => {
  const { id, pattern, flags, text, replacement } = event.data;
  try {
    const regex = new RegExp(pattern, flags);
    const matches = [];
    if (regex.global) {
      let match;
      while ((match = regex.exec(text)) && matches.length < 5000) {
        matches.push({ index: match.index, text: match[0], groups: match.slice(1), namedGroups: match.groups ?? null });
        if (match[0] === '') regex.lastIndex += 1;
      }
    } else {
      const match = regex.exec(text);
      if (match) matches.push({ index: match.index, text: match[0], groups: match.slice(1), namedGroups: match.groups ?? null });
    }
    const replaced = text.replace(new RegExp(pattern, flags), replacement);
    self.postMessage({ id, matches, replaced });
  } catch (err) {
    self.postMessage({ id, error: err && err.message ? err.message : String(err) });
  }
};
`;

const code = (text) => el('code', null, text);

export default {
  mount(root, ctx) {
    const pattern = textInput('', { placeholder: SAMPLE_PATTERN, class: 'input input--mono', spellcheck: false, onInput: run, 'aria-label': 'Pattern' });
    const text = textarea({ value: '', mono: true, rows: 8, placeholder: 'Paste the text to test against', onInput: run, 'aria-label': 'Test text' });
    const replacement = textInput('', { placeholder: 'Replacement, for example [$1]', class: 'input input--mono', spellcheck: false, onInput: run, 'aria-label': 'Replacement' });
    const result = textarea({ readOnly: true, rows: 8, class: 'textarea textarea--output textarea--mono', 'aria-label': 'Text after replacement' });
    const highlight = el('pre', { class: 'highlight', 'aria-label': 'Text with the matches highlighted' });
    const list = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const actions = resultActions({ getText: () => result.value, filename: 'replaced.txt' });
    const flags = new Set(['g']);

    const workerUrl = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' }));
    let worker = null;
    let timer = 0;
    let runId = 0;

    const stopWorker = () => {
      clearTimeout(timer);
      timer = 0;
      if (worker) {
        worker.terminate();
        worker = null;
      }
    };

    const sample = () => {
      pattern.value = SAMPLE_PATTERN;
      text.value = SAMPLE_TEXT;
      flags.clear();
      flags.add('g');
      for (const [flag, , box] of toggles) box.querySelector('input').checked = flags.has(flag);
      replacement.value = '';
      run();
    };

    function finish(message, error = false) {
      status.textContent = message;
      status.className = `tool-status${error ? ' is-error' : ''}`;
      actions.sync();
    }

    function applyOutput(regexFlags, found, replaced) {
      let html = '';
      let last = 0;
      for (const match of found) {
        html += escapeHtml(text.value.slice(last, match.index));
        html += match.text ? `<mark>${escapeHtml(match.text)}</mark>` : '<mark data-empty></mark>';
        last = match.index + match.text.length;
      }
      highlight.innerHTML = html + escapeHtml(text.value.slice(last));

      const groups = (match) => {
        const parts = [];
        for (let i = 0; i < match.groups.length; i += 1) parts.push(`$${i + 1}: ${match.groups[i] ?? ''}`);
        for (const [name, value] of Object.entries(match.namedGroups ?? {})) parts.push(`${name}: ${value ?? ''}`);
        return parts;
      };
      if (found.length) {
        list.append(table(['#', 'Match', 'Position', 'Groups'],
          found.slice(0, 500).map((match, index) => [
            index + 1,
            code(match.text),
            match.index,
            el('div', { class: 'row' }, groups(match).map((part) => code(part))),
          ])));
        if (found.length > 500) list.append(el('p', { class: 'muted' }, 'Only the first 500 matches are listed.'));
      }

      result.value = replaced;
      const word = found.length === 1 ? 'match' : 'matches';
      finish(found.length
        ? `${found.length} ${word} found.${regexFlags.includes('g') ? '' : ' Turn on "g" to find every match.'} The result below has each one replaced.`
        : 'No matches.');
    }

    function run() {
      const id = ++runId;
      stopWorker();
      list.replaceChildren();
      highlight.replaceChildren(code(text.value));
      result.value = '';
      if (!pattern.value) return finish('Enter a pattern.');
      const regexFlags = [...flags].join('');
      try {
        new RegExp(pattern.value, regexFlags);
      } catch (err) {
        // Browsers prefix the message with the faulty pattern; the reason alone is easier to read.
        return finish(err.message.replace(/^Invalid regular expression: [\s\S]*?: /, 'Invalid pattern: '), true);
      }
      if (!text.value) return finish('Paste some text to test the pattern against.');

      finish('Checking pattern…');
      worker = new Worker(workerUrl);
      worker.onmessage = (event) => {
        if (event.data.id !== runId) return;
        stopWorker();
        if (event.data.error) {
          finish(event.data.error.replace(/^Invalid regular expression: [\s\S]*?: /, 'Invalid pattern: '), true);
          return;
        }
        applyOutput(regexFlags, event.data.matches, event.data.replaced);
      };
      worker.onerror = (event) => {
        if (id !== runId) return;
        stopWorker();
        finish(event.message || 'The pattern could not be evaluated.', true);
      };
      timer = setTimeout(() => {
        if (id !== runId) return;
        stopWorker();
        finish('This pattern took too long and was stopped (possible heavy backtracking). Simplify the pattern or test on shorter text.', true);
      }, TIMEOUT_MS);
      worker.postMessage({ id, pattern: pattern.value, flags: regexFlags, text: text.value, replacement: replacement.value });
    }

    const toggles = FLAGS.map(([flag, label]) => {
      const box = checkbox(label, flags.has(flag), (on) => {
        if (on) flags.add(flag);
        else flags.delete(flag);
        run();
      });
      return [flag, label, box];
    });

    root.append(stack(
      el('div', { class: 'grid-2' }, field('Pattern', pattern), field('Replacement', replacement)),
      el('div', { class: 'checks' }, toggles.map(([, , box]) => box)),
      el('div', { class: 'toolbar' },
        button('Load example', sample),
        button('Clear', () => {
          pattern.value = '';
          text.value = '';
          replacement.value = '';
          run();
          pattern.focus();
        }),
        el('span', { class: 'toolbar__spacer' }),
        button('Copy highlighted text', () => copyWithToast(highlight.textContent), { icon: 'copy' })),
      field('Test text', text),
      status,
      list,
      highlight,
      field('Text after replacement', result),
      actions.el,
    ));
    ctx.onCleanup(() => {
      runId += 1;
      stopWorker();
      URL.revokeObjectURL(workerUrl);
    });
    if (ctx.text) {
      text.value = ctx.text;
      run();
    } else if (ctx.files.length) {
      ctx.files[0].text().then((content) => {
        text.value = content;
        run();
      });
    }
  },
};
