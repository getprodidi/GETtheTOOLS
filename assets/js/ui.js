// Building blocks shared by the tools: buttons, fields, drop areas, results and notifications.
import { el } from './lib/dom.js';
import { formatHex, parseColor } from './lib/color.js';
import { JsonError, lineColumn } from './lib/json.js';
import { iconHTML } from './lib/icons.js?v=636';
import { openSendTextDialog } from './app/chain.js';
import { t } from './app/i18n.js';
import { matchesAccept } from './app/registry.js?v=636';
import { settings } from './app/store.js';
import { filesFromDataTransfer } from './lib/files.js';

export function icon(name, size = 20, cls = '') {
  const template = document.createElement('template');
  template.innerHTML = iconHTML(name, size, cls);
  return template.content.firstElementChild;
}

export function button(label, onClick, { variant = '', size = '', icon: iconName, ...rest } = {}) {
  return el('button', {
    type: 'button',
    class: ['btn', variant && `btn--${variant}`, size && `btn--${size}`].filter(Boolean).join(' '),
    onClick,
    ...rest,
  }, iconName && icon(iconName, 16), label);
}

export const row = (...children) => el('div', { class: 'row' }, ...children);
export const stack = (...children) => el('div', { class: 'stack' }, ...children);

export function panel(title, ...children) {
  return el('section', { class: 'panel' }, title && el('h2', { class: 'panel__title' }, title), ...children);
}

export function field(labelText, control, hint) {
  return el('label', { class: 'field' },
    el('span', { class: 'field__label' }, labelText), control, hint && el('span', { class: 'field__hint' }, hint));
}

// The input helpers below always return the control itself, so `.value` always works.
// Add a caption with field(label, control). The two exceptions are checkbox() and slider(), which
// return a wrapper that stands in for the control (`wrapper.checked`, `qs('input', wrapper).value`).

export function textInput(value, { placeholder = '', onInput, type = 'text', ...rest } = {}) {
  return el('input', { class: 'input', type, value, placeholder, onInput, ...rest });
}

export function numberInput(value, { min, max, step = 'any', placeholder = '', onInput, ...rest } = {}) {
  return el('input', { class: 'input input--num', type: 'number', value, min, max, step, placeholder, onInput, ...rest });
}

export function textarea({ value = '', placeholder = '', rows = 8, mono = false, onInput, readOnly = false, ...rest } = {}) {
  return el('textarea', {
    class: `textarea${mono ? ' textarea--mono' : ''}`, value, placeholder, rows, spellcheck: false, readOnly, onInput, ...rest,
  });
}

/** options: [[value, label], ...] */
export function select(options, value, onChange, rest = {}) {
  const node = el('select', { class: 'select', onChange: (event) => onChange?.(event.target.value), ...rest },
    options.map(([optionValue, text]) => el('option', { value: optionValue }, text)));
  node.value = value;
  return node;
}

/** A labelled checkbox. Append the returned wrapper; read or set `.checked` on it as on the box. */
export function checkbox(labelText, checked, onChange) {
  const input = el('input', { type: 'checkbox', checked, onChange: (event) => onChange(event.target.checked) });
  const wrapper = el('label', { class: 'check' }, input, el('span', null, labelText));
  Object.defineProperty(wrapper, 'checked', {
    get: () => input.checked,
    set: (value) => { input.checked = value; },
  });
  return wrapper;
}

/** A row of radio buttons shown as a single toggle. options: [[value, label], ...] */
export function segmented(name, options, value, onChange, { label } = {}) {
  const group = el('div', { class: 'segmented', role: 'radiogroup', 'aria-label': label },
    options.map(([optionValue, text]) => el('label', null,
      el('input', {
        type: 'radio', name, value: optionValue, checked: optionValue === value,
        onChange: (event) => onChange(event.target.value),
      }),
      el('span', null, text))));
  return label ? field(label, group) : group;
}

export function slider({ label, min = 0, max = 100, step = 1, value, format = (v) => v, onInput } = {}) {
  const output = el('output', { class: 'range__value' }, format(value));
  const input = el('input', {
    type: 'range', class: 'range', min, max, step, value, 'aria-label': label,
    onInput: () => {
      output.textContent = format(input.valueAsNumber);
      onInput(input.valueAsNumber);
    },
  });
  return el('label', { class: 'range-row' }, el('span', { class: 'field__label' }, label), input, output);
}

const TYPE_NAMES = [[/^image\//, 'images'], [/^audio\//, 'audio'], [/^video\//, 'video'], [/^text\//, 'text'], ['application/pdf', 'PDF'], ['application/json', 'JSON']];

/** "Accepts .pdf, images" for an accept attribute. */
export function acceptLabel(accept = '') {
  const parts = accept.split(',').map((part) => part.trim()).filter(Boolean);
  const extensions = parts.filter((part) => part.startsWith('.'));
  const names = parts
    .filter((part) => !part.startsWith('.'))
    .map((part) => TYPE_NAMES.find(([pattern]) => (typeof pattern === 'string' ? part.includes(pattern) : pattern.test(part)))?.[1])
    .filter(Boolean);
  const shown = [...new Set([...extensions, ...names])];
  return shown.length ? `Accepts ${shown.join(', ')}` : '';
}

let toastRegion = null;
export function toast(message, type = 'ok') {
  toastRegion ??= el('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
  if (!toastRegion.isConnected) document.body.append(toastRegion);
  const glyph = type === 'error' ? 'alert' : type === 'ok' ? 'check' : 'info';
  const node = el('div', { class: `toast toast--${type}` }, icon(glyph, 16), message);
  toastRegion.append(node);
  setTimeout(() => {
    node.classList.add('is-leaving');
    setTimeout(() => node.remove(), 200);
  }, 2600);
}

export async function copyText(text) {
  if (!text) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Clipboard access needs a secure context; fall back to selecting a temporary field.
    const helper = el('textarea', { value: text, tabIndex: -1, style: { position: 'fixed', left: '-9999px', opacity: '0' } });
    document.body.append(helper);
    helper.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } catch { /* nothing more to try */ }
    helper.remove();
    return copied;
  }
}

/** Runs a task with the button disabled, and reports a failure as a toast instead of a stuck page. */
export async function busy(buttonEl, task) {
  if (buttonEl.disabled) return undefined;
  buttonEl.disabled = true;
  buttonEl.classList.add('is-busy');
  try {
    return await task();
  } catch (err) {
    console.error(err);
    toast(err.message || 'Something went wrong. Please try again.', 'error');
    return undefined;
  } finally {
    buttonEl.classList.remove('is-busy');
    buttonEl.disabled = false;
  }
}

export function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = el('a', { href: url, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export const downloadText = (text, filename, mime = 'text/plain;charset=utf-8') => (
  download(new Blob([text], { type: mime }), filename)
);

/** Opens the file picker once. Resolves with the chosen files, or an empty list if cancelled. */
export function pickFiles({ accept = '', multiple = false } = {}) {
  return new Promise((resolve) => {
    const input = el('input', { type: 'file', accept, multiple: multiple || null });
    input.addEventListener('change', () => { resolve([...input.files]); input.remove(); });
    input.addEventListener('cancel', () => { resolve([]); input.remove(); });
    document.body.append(input);
    input.click();
  });
}

/**
 * A drop area with a "Choose files" button. `onFiles` receives files that match `accept`.
 * With `folders` on, an extra button picks a whole folder and keeps its structure.
 */
export function fileDrop({ accept = '', multiple = true, label = 'Drop files here', hint = '', buttonLabel = 'Choose files', onFiles, compact = false, folders = false } = {}) {
  const rules = accept.split(',').map((part) => part.trim()).filter(Boolean);
  const emit = (files) => {
    // Without an accept list, every file type is allowed.
    const usable = files.filter((file) => !rules.length || matchesAccept(file, rules));
    if (!usable.length) {
      toast(`That file type is not supported here. ${acceptLabel(accept)}`, 'error');
      return;
    }
    onFiles(multiple ? usable : usable.slice(0, 1));
  };

  const input = el('input', { type: 'file', accept, multiple: multiple || null, hidden: true });
  input.addEventListener('change', () => {
    emit([...input.files]);
    input.value = '';
  });
  const folderInput = folders ? el('input', { type: 'file', webkitdirectory: true, multiple: true, hidden: true }) : null;
  folderInput?.addEventListener('change', () => {
    emit([...folderInput.files]);
    folderInput.value = '';
  });

  const actions = [button(buttonLabel, () => input.click(), { variant: 'dark', icon: 'folder' })];
  if (folderInput) actions.push(button('Choose a folder', () => folderInput.click(), { icon: 'folder' }));
  const zone = el('div', { class: `dropzone${compact ? ' dropzone--compact' : ''}` },
    icon('upload', compact ? 24 : 28, 'dropzone__icon'),
    el('p', { class: 'dropzone__title' }, label),
    hint && el('p', { class: 'dropzone__hint' }, hint),
    el('div', { class: 'dropzone__actions' }, actions, acceptLabel(accept) && el('span', { class: 'dropzone__accept' }, acceptLabel(accept))),
    input, folderInput,
  );
  zone.addEventListener('dragover', (event) => {
    event.preventDefault();
    zone.classList.add('dropzone--over');
  });
  zone.addEventListener('dragleave', (event) => {
    if (!zone.contains(event.relatedTarget)) zone.classList.remove('dropzone--over');
  });
  zone.addEventListener('drop', async (event) => {
    event.preventDefault();
    event.stopPropagation();
    zone.classList.remove('dropzone--over');
    emit(await filesFromDataTransfer(event.dataTransfer));
  });
  return { el: zone, input };
}

/** Copy, Download and optional Send-to-tool buttons for a text result. */
export function resultActions({ getText, filename = 'result.txt', mime, chain = true } = {}) {
  const value = (option) => (typeof option === 'function' ? option() : option);
  const copyButton = button('Copy', () => copyWithToast(getText()), { icon: 'copy' });
  const saveButton = button('Download', () => {
    const type = value(mime);
    downloadText(getText(), value(filename), type);
  }, { icon: 'download' });
  const lang = settings.get().lang;
  const sendButton = chain ? button(t(lang, 'sendToTool'), () => openSendTextDialog(getText()), { icon: 'arrowRight' }) : null;
  const sync = () => {
    const empty = !getText();
    copyButton.disabled = saveButton.disabled = empty;
    if (sendButton) sendButton.disabled = empty;
  };
  sync();
  return { el: row(copyButton, saveButton, sendButton), sync };
}

/**
 * A text-in, text-out tool: input field, optional options row, result field and actions.
 * `transform(text)` returns the new text (or a promise of it), or throws to show an error under the
 * fields. `afterRun` is told when a run finishes, with { output } or { error }.
 */
export function textTool({
  placeholder = 'Type or paste text here', outputLabel = 'Result', filename = 'result.txt', mime, transform, options, sample,
  monoInput = false, monoOutput = true, sampleLabel = 'Load example', openAccept = '', afterRun,
} = {}) {
  const input = el('textarea', { class: `textarea${monoInput ? ' textarea--mono' : ''}`, rows: 10, placeholder, spellcheck: false, 'aria-label': 'Input' });
  const output = el('textarea', { class: `textarea textarea--output${monoOutput ? ' textarea--mono' : ''}`, rows: 10, readOnly: true, 'aria-label': outputLabel });
  const outputCaption = el('span', { class: 'field__label' }, outputLabel);
  const status = el('span', { class: 'tool-status', 'aria-live': 'polite' });

  const actions = resultActions({ getText: () => output.value, filename, mime });

  // A later run cancels an earlier one that is still waiting, so results never arrive out of order.
  let runId = 0;
  const run = () => {
    const id = ++runId;
    const done = () => { if (id === runId) actions.sync(); };
    Promise.resolve()
      .then(() => transform(input.value))
      .then((result) => {
        if (id !== runId) return;
        output.value = result ?? '';
        status.textContent = input.value ? `${count(input.value.length)} in, ${count(output.value.length)} out` : '';
        status.className = 'tool-status';
        afterRun?.({ output: output.value });
        done();
      }, (err) => {
        if (id !== runId) return;
        output.value = '';
        const position = err instanceof JsonError ? lineColumn(err.index, input.value) : null;
        status.textContent = `${err.message || String(err)}${position ? ` (line ${position.line}, column ${position.column})` : ''}`;
        status.className = 'tool-status is-error';
        afterRun?.({ error: err });
        done();
      });
  };
  input.addEventListener('input', run);

  const node = stack(
    field('Input', input),
    options?.(),
    el('div', { class: 'toolbar' }, actions.el,
      button('Clear', () => { input.value = ''; run(); input.focus(); }),
      openAccept && openTextButton((text) => { input.value = text; run(); }, { accept: openAccept }),
      sample && button(sampleLabel, () => { input.value = typeof sample === 'function' ? sample() : sample; run(); })),
    el('label', { class: 'field' }, outputCaption, output),
    status,
  );
  return {
    el: node, input, output, run,
    set(text) { input.value = text; run(); },
    setOutputLabel(text) {
      outputCaption.textContent = text;
      output.setAttribute('aria-label', text);
    },
  };
}

const count = (value) => `${new Intl.NumberFormat('en-US').format(value)} characters`;

/* Small helpers for showing results. */

export async function copyWithToast(text) {
  const ok = await copyText(text);
  toast(ok ? 'Copied to clipboard' : 'Could not copy. Select the text and copy it manually.', ok ? 'ok' : 'error');
  return ok;
}

/** A label, a value and a Copy button. `set` replaces the value and enables the button when there is one. */
export function copyField(label) {
  const caption = el('span', { class: 'copy-field__label' }, label);
  const value = el('code', { class: 'copy-field__value' });
  const copyButton = button('Copy', () => copyWithToast(value.textContent), { icon: 'copy', size: 'sm' });
  copyButton.disabled = true;
  return {
    el: el('div', { class: 'copy-field' }, caption, value, copyButton),
    set(text) {
      value.textContent = text ?? '';
      copyButton.disabled = !text;
    },
    setLabel(text) {
      caption.textContent = text;
    },
  };
}

/**
 * A color picker next to a text field that also takes rgb(), hsl() and color names.
 * onInput receives { color, text, valid }, where color is { r, g, b, a } or null.
 */
export function colorInput(initial, onInput) {
  const text = el('input', { class: 'input', type: 'text', value: initial, spellcheck: false, autocomplete: 'off', 'aria-label': 'Color' });
  const picker = el('input', { class: 'input input--color', type: 'color', value: '#000000' });
  const set = (value, source, notify = true) => {
    const color = parseColor(value);
    picker.value = color ? formatHex(color).slice(0, 7) : '#000000';
    if (source !== text) text.value = color ? formatHex(color) : String(value);
    text.setAttribute('aria-invalid', String(!color));
    if (notify) onInput({ color, text: text.value, valid: !!color });
  };
  text.addEventListener('input', () => set(text.value, text));
  picker.addEventListener('input', () => set(picker.value, picker));
  set(initial, null, false);
  return { el: el('div', { class: 'color-input' }, picker, text), set: (value) => set(value, null) };
}

/** "Open a file" button that reads one text file into `load(text, file)`. */
export function openTextButton(load, { accept = '.txt,.md,.csv,.tsv,.json,.yaml,.yml,text/*', label = 'Open a file' } = {}) {
  return button(label, async () => {
    const [file] = await pickFiles({ accept });
    if (file) load(await file.text(), file);
  }, { size: 'sm', icon: 'folder' });
}

/** A read-only text block with a Copy button. */
export function codeBlock(text = '') {
  const pre = el('pre', { class: 'output' }, text);
  const copyButton = button('Copy', () => copyWithToast(pre.textContent), { icon: 'copy', size: 'sm' });
  return { el: stack(el('div', { class: 'toolbar toolbar--end' }, copyButton), pre), pre };
}

export function table(headers, rows) {
  return el('div', { class: 'table-wrap' }, el('table', { class: 'table' },
    headers && el('thead', null, el('tr', null, headers.map((header) => el('th', { scope: 'col' }, header)))),
    el('tbody', null, rows.map((cells) => el('tr', null, cells.map((cell) => el('td', null, cell)))))));
}

export function stats(entries) {
  return el('div', { class: 'stats' }, entries.map(([label, value]) => (
    el('div', { class: 'stat' }, el('span', { class: 'stat__value' }, value), el('span', { class: 'stat__label' }, label))
  )));
}

export function notice(message, type = 'info') {
  const glyph = type === 'error' ? 'alert' : type === 'warn' ? 'alert' : type === 'ok' ? 'check' : 'info';
  return el('p', { class: `notice notice--${type}` }, icon(glyph, 18), el('span', null, message));
}

/** "Working…" line for operations that take a moment. */
export function busyNote(text = 'Working…') {
  return el('p', { class: 'busy', role: 'status' }, el('span', { class: 'spinner' }), text);
}
