import { openSendFilesDialog } from '../app/chain.js';
import { el } from '../lib/dom.js';
import { inspectImageMetadata, stripImageMetadata } from '../lib/exif.js';
import { fileExt, fileStem, formatBytes } from '../lib/format.js';
import { busy, button, download, fileDrop, notice, stack, stats, table } from '../ui.js';

export default {
  mount(root, ctx) {
    let current = null;
    let previewUrl = '';

    const thumb = el('img', { alt: 'Selected image preview', style: { maxHeight: '200px', borderRadius: 'var(--r-s)', border: '1px solid var(--line)' } });
    const summarySlot = el('div');
    const noteSlot = el('div');
    const tableSlot = el('div');
    const resultSlot = el('div');

    const stripBtn = button('Strip metadata and download', stripAndSave, { variant: 'primary', icon: 'shield' });
    const sendBtn = button('Send clean image to tool', sendClean, { icon: 'arrowRight' });
    stripBtn.disabled = true;
    sendBtn.disabled = true;

    const work = stack(
      thumb,
      summarySlot,
      noteSlot,
      el('div', { class: 'toolbar' }, stripBtn, sendBtn),
      resultSlot,
      tableSlot,
    );
    work.hidden = true;

    async function load(file) {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = URL.createObjectURL(file);
      thumb.src = previewUrl;
      work.hidden = false;
      current = null;
      stripBtn.disabled = true;
      sendBtn.disabled = true;
      noteSlot.replaceChildren();
      resultSlot.replaceChildren();
      tableSlot.replaceChildren();

      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const meta = inspectImageMetadata(bytes);
        current = { file, bytes, meta };
        stripBtn.disabled = false;
        sendBtn.disabled = false;

        summarySlot.replaceChildren(stats([
          ['Format', meta.format],
          ['Dimensions', meta.width && meta.height ? `${meta.width} × ${meta.height}` : 'Unknown'],
          ['Original size', formatBytes(bytes.length)],
          ['Metadata items', String(meta.fields.length || meta.removable.length)],
        ]));

        if (meta.fields.length) {
          tableSlot.replaceChildren(table(['Section', 'Field', 'Value'], meta.fields.map((row) => [row.group, row.key, row.value])));
        } else if (meta.removable.length) {
          noteSlot.replaceChildren(notice(`Detected metadata segments: ${meta.removable.join(', ')}.`, 'info'));
        } else {
          noteSlot.replaceChildren(notice('No EXIF, GPS, XMP, IPTC, or comment metadata segments were found in this image.', 'ok'));
        }
      } catch (err) {
        summarySlot.replaceChildren();
        noteSlot.replaceChildren(notice(err.message || `${file.name} could not be inspected.`, 'error'));
      }
    }

    function createCleanFile() {
      const cleaned = stripImageMetadata(current.bytes);
      const ext = fileExt(current.file.name) || (cleaned.mime === 'image/png' ? 'png' : cleaned.mime === 'image/webp' ? 'webp' : 'jpg');
      const outName = `${fileStem(current.file.name)}-clean.${ext}`;
      const blob = new Blob([cleaned.bytes], { type: cleaned.mime });
      return { cleaned, outName, blob };
    }

    async function stripAndSave() {
      if (!current) return;
      await busy(stripBtn, async () => {
        const { cleaned, outName, blob } = createCleanFile();
        download(blob, outName);
        const saved = current.bytes.length - cleaned.bytes.length;
        resultSlot.replaceChildren(notice(
          cleaned.stripped
            ? `Removed ${cleaned.stripped} metadata ${cleaned.stripped === 1 ? 'segment' : 'segments'} cleanly (${formatBytes(Math.max(0, saved))} smaller).`
            : 'No removable metadata segments were present; saved an exact copy.',
          'ok',
        ));
      });
    }

    function sendClean() {
      if (!current) return;
      const { outName, blob } = createCleanFile();
      openSendFilesDialog([new File([blob], outName, { type: blob.type })]);
    }

    ctx.onCleanup(() => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    });

    const drop = fileDrop({
      accept: '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp',
      multiple: false,
      label: 'Drop a JPEG, PNG, or WebP photo here',
      hint: 'Reads and strips metadata losslessly without re-encoding pixels.',
      onFiles: ([file]) => load(file),
    });
    root.append(stack(drop.el, work));
    if (ctx.files.length) load(ctx.files[0]);
  },
};
