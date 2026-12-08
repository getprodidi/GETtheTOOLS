// The shared screen of the image compressor, converter and resizer: a list of pictures with
// their new size, processed again whenever an option changes.
import { el } from './dom.js';
import { formatBytes, randomId } from './format.js';
import { filePath } from './files.js';
import { loadImage } from './imaging.js';
import { createZip } from './zip.js';
import { openSendFilesDialog } from '../app/chain.js';
import { t } from '../app/i18n.js';
import { settings } from '../app/store.js';
import { button, download, fileDrop, icon, stack } from '../ui.js';

const change = (before, after) => {
  if (!before) return '';
  const percent = Math.round(((after - before) / before) * 100);
  return percent === 0 ? 'same size' : `${percent > 0 ? '+' : '−'}${Math.abs(percent)}%`;
};

// Two outputs with the same name would overwrite each other inside a ZIP.
function uniqueNames(names) {
  const seen = new Map();
  return names.map((name) => {
    const count = (seen.get(name) ?? 0) + 1;
    seen.set(name, count);
    if (count === 1) return name;
    const dot = name.lastIndexOf('.');
    return dot > 0 ? `${name.slice(0, dot)}-${count}${name.slice(dot)}` : `${name}-${count}`;
  });
}

/**
 * Builds the screen. `options(process)` returns the controls and `encode(image, file)` returns
 * { blob, name } for one picture.
 */
export function imageBatch(root, ctx, { label, hint, options, encode, zipName = 'images.zip' }) {
  const items = [];
  const list = el('ul', { class: 'file-list' });
  const summary = el('p', { class: 'muted' });
  const saveLabel = el('span', null, 'Download');
  const save = el('button', { class: 'btn btn--primary', type: 'button', onClick: saveAll }, icon('download', 16), saveLabel);
  const sendBtn = button(t(settings.get().lang, 'sendToTool'), sendAll, { icon: 'arrowRight' });
  let runId = 0;

  function paint() {
    list.replaceChildren(...items.map((item) => {
      const { result } = item;
      const state = item.error
        ? item.error
        : item.image ? `${formatBytes(item.file.size)} · ${item.image.width} × ${item.image.height}` : 'Reading…';
      const after = result
        ? `${formatBytes(result.blob.size)} (${change(item.file.size, result.blob.size)})`
        : item.image && !item.error ? 'Processing…' : '';
      return el('li', { class: `file-row${item.error ? ' is-error' : ''}` },
        item.preview,
        el('div', { class: 'file-row__body' },
          el('span', { class: 'file-row__name' }, filePath(item.file)),
          el('span', { class: 'file-row__meta' }, state),
          after && el('span', { class: 'file-row__meta' }, `New file: ${after}`)),
        el('div', { class: 'file-row__actions' },
          button('', () => result && download(result.blob, result.name), {
            size: 'sm', icon: 'download', title: 'Download this file', 'aria-label': `Download ${filePath(item.file)}`, disabled: !result,
          }),
          button('', () => {
            items.splice(items.indexOf(item), 1);
            paint();
          }, { size: 'sm', icon: 'trash', title: 'Remove', 'aria-label': `Remove ${filePath(item.file)}` })));
    }));

    const done = items.filter((item) => item.result);
    const before = done.reduce((sum, item) => sum + item.file.size, 0);
    const after = done.reduce((sum, item) => sum + item.result.blob.size, 0);
    summary.textContent = items.length
      ? `${items.length} ${items.length === 1 ? 'image' : 'images'}: ${formatBytes(before)} → ${formatBytes(after)} (${change(before, after) || 'not processed yet'})`
      : 'No images yet.';
    save.disabled = done.length === 0;
    sendBtn.disabled = done.length === 0;
    saveLabel.textContent = done.length > 1 ? 'Download ZIP' : 'Download';
  }

  // Processes the list in order. Starting a new run abandons the previous one.
  async function process() {
    const id = ++runId;
    for (const item of items) {
      if (id !== runId) return;
      if (!item.image || item.error) continue;
      item.result = null;
      try {
        item.result = await encode(item.image, item.file);
      } catch (err) {
        item.error = err.message || String(err);
      }
      if (id !== runId) return;
      paint();
    }
  }

  async function add(incoming) {
    for (const file of incoming) {
      const item = { id: randomId(), file, image: null, result: null, error: null, preview: el('img', { class: 'thumb', alt: '' }) };
      item.preview.src = URL.createObjectURL(file);
      items.push(item);
      paint();
      try {
        item.image = await loadImage(file);
      } catch (err) {
        item.error = err.message;
      }
      paint();
    }
    await process();
  }

  async function saveAll() {
    const done = items.filter((item) => item.result);
    if (!done.length) return;
    if (done.length === 1) {
      download(done[0].result.blob, done[0].result.name);
      return;
    }
    const names = uniqueNames(done.map((item) => item.result.name));
    const archive = await createZip(done.map((item, index) => ({ path: names[index], data: item.result.blob })));
    download(archive, zipName);
  }

  function sendAll() {
    const done = items.filter((item) => item.result);
    if (!done.length) return;
    const files = done.map((item) => new File([item.result.blob], item.result.name, { type: item.result.blob.type || 'image/png' }));
    openSendFilesDialog(files);
  }

  ctx.onCleanup(() => {
    for (const item of items) {
      URL.revokeObjectURL(item.preview.src);
      item.image?.close();
    }
  });

  const drop = fileDrop({ accept: 'image/*', label, hint, onFiles: add });
  root.append(stack(
    drop.el,
    el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Options'), options(process)),
    list,
    el('div', { class: 'toolbar' }, save, sendBtn),
    summary,
  ));
  paint();
  if (ctx.files.length) add(ctx.files);
}
