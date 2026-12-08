// The shared screen of single-image tools: one picture, a live preview, the tool's own controls
// and a download button. Batch tools use image-batch.js instead.
import { el, qs } from './dom.js';
import { fileStem } from './format.js';
import { FORMATS, encodeCanvas, loadImage, supportsWebp } from './imaging.js';
import { button, download, fileDrop, select, slider, stack } from '../ui.js';

/**
 * Builds the screen. `controls(state, update)` returns the option fields; call `update()` after a
 * change and the preview is drawn again. `draw(canvas, context, image, state)` paints the result.
 * `size(image, state)` may return a different canvas size (defaults to the source size).
 */
export function imageLab(root, ctx, {
  label = 'Drop an image here',
  hint = '',
  controls = null,
  draw,
  size = null,
  filename = (file, extension) => `${fileStem(file.name)}.${extension}`,
  note = '',
  emptyText = 'The preview appears here once you choose a picture.',
} = {}) {
  const state = {};
  let image = null;
  let file = null;

  const canvas = el('canvas', { class: 'preview-canvas' });
  const stage = el('div', { class: 'preview-stage preview-stage--checker' }, canvas);
  const placeholder = el('p', { class: 'empty' }, emptyText);
  const meta = el('p', { class: 'muted' });
  const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
  const options = el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Options'));
  const formats = [['png', 'PNG'], ['jpeg', 'JPEG']];
  if (supportsWebp()) formats.push(['webp', 'WebP']);
  const format = select(formats, 'png', () => paintLabels());
  const quality = slider({ label: 'Quality', min: 30, max: 100, value: 92, format: (value) => `${value}%` });
  const save = button('Download PNG', saveFile, { variant: 'primary', icon: 'download' });
  const send = button('Send to tool', sendResult, { icon: 'arrowRight' });
  let busy = false;

  const saveText = () => `Download ${FORMATS[format.value].ext.toUpperCase()}`;
  function paintLabels() {
    const text = save.lastChild;
    if (text) text.textContent = saveText();
    quality.hidden = format.value === 'png';
  }

  function redraw() {
    if (!image) return;
    const dims = size ? size(image, state) : { width: image.width, height: image.height };
    canvas.width = Math.max(1, Math.round(dims.width));
    canvas.height = Math.max(1, Math.round(dims.height));
    const context = canvas.getContext('2d');
    context.clearRect(0, 0, canvas.width, canvas.height);
    draw(canvas, context, image, state);
    save.disabled = false;
    send.disabled = false;
    meta.textContent = `${image.width} × ${image.height} px in, ${canvas.width} × ${canvas.height} px out`;
  }

  const update = () => redraw();

  async function open(next) {
    if (!next || busy) return;
    busy = true;
    status.textContent = '';
    try {
      const loaded = await loadImage(next);
      image?.close();
      image = loaded;
      file = next;
      stage.hidden = false;
      placeholder.hidden = true;
      meta.textContent = `${next.name} · ${image.width} × ${image.height} px`;
      redraw();
    } catch (error) {
      status.textContent = error.message || 'That image could not be opened.';
      status.className = 'tool-status is-error';
    } finally {
      busy = false;
    }
  }

  async function encode() {
    return encodeCanvas(canvas, { format: format.value, quality: qs('input', quality).valueAsNumber / 100 });
  }

  async function saveFile() {
    if (!image) return;
    const blob = await encode();
    const name = filename(file, FORMATS[format.value].ext);
    download(blob, name);
    status.textContent = `Saved ${name}.`;
    status.className = 'tool-status is-ok';
  }

  async function sendResult() {
    if (!image) return;
    const blob = await encode();
    const { openSendFilesDialog } = await import('../app/chain.js');
    openSendFilesDialog([new File([blob], filename(file, FORMATS[format.value].ext), { type: blob.type })]);
  }

  if (controls) options.append(controls(state, update));
  else options.hidden = true;

  const drop = fileDrop({ accept: 'image/*', multiple: false, label, hint, onFiles: (files) => open(files[0]) });

  root.append(stack(
    drop.el,
    stage,
    placeholder,
    meta,
    note && el('p', { class: 'muted' }, note),
    options,
    el('div', { class: 'toolbar' }, save, send, el('span', { class: 'muted' }, 'Format:'), format),
    quality,
    status,
  ));
  stage.hidden = true;
  save.disabled = true;
  send.disabled = true;
  paintLabels();

  ctx.onCleanup?.(() => image?.close());
  if (ctx.files?.length) open(ctx.files[0]);
}
