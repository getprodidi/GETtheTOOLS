import { el } from '../lib/dom.js';
import { formatBytes } from '../lib/format.js';
import { importVendor } from '../lib/vendor.js';
import { busy, button, download, field, fileDrop, segmented, select, stack, stats } from '../ui.js';

export default {
  mount(root, ctx) {
    let selectedFile = null;
    let mode = 'compress';

    const modeSel = segmented('gz-mode', [['compress', 'Compress to .gz'], ['decompress', 'Decompress .gz']], mode, (v) => {
      mode = v;
      levelWrap.hidden = v !== 'compress';
      actionBtn.textContent = v === 'compress' ? 'Compress to .gz' : 'Decompress file';
    }, { label: 'Mode' });

    const levelSel = select([['1', 'Fast (level 1)'], ['6', 'Balanced (level 6)'], ['9', 'Best compression (level 9)']], '6');
    const levelWrap = field('Compression level', levelSel);
    const statSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const actionBtn = button('Compress to .gz', runGzip, { variant: 'primary', icon: 'download' });
    actionBtn.disabled = true;

    async function load(file) {
      if (!file) return;
      selectedFile = file;
      const isGz = /\.gz$/i.test(file.name) || file.type === 'application/gzip';
      mode = isGz ? 'decompress' : 'compress';
      root.querySelector(`input[value="${mode}"]`).checked = true;
      levelWrap.hidden = mode !== 'compress';
      actionBtn.textContent = mode === 'compress' ? 'Compress to .gz' : 'Decompress file';
      actionBtn.disabled = false;
      statSlot.replaceChildren(stats([['File', file.name], ['Input size', formatBytes(file.size)]]));
      status.textContent = '';
    }

    async function runGzip() {
      if (!selectedFile) return;
      await busy(actionBtn, async () => {
        const fflate = await importVendor('fflate.mjs');
        const input = new Uint8Array(await selectedFile.arrayBuffer());
        let out;
        let outName;
        if (mode === 'compress') {
          out = fflate.gzipSync(input, { level: Number(levelSel.value) || 6, filename: selectedFile.name });
          outName = `${selectedFile.name}.gz`;
        } else {
          out = fflate.decompressSync(input);
          outName = selectedFile.name.replace(/\.gz$/i, '') || 'decompressed.bin';
          if (outName === selectedFile.name) outName = `${selectedFile.name}.out`;
        }
        const ratio = input.length ? (((input.length - out.length) / input.length) * 100).toFixed(1) : '0.0';
        statSlot.replaceChildren(stats([
          ['Input', formatBytes(input.length)],
          ['Output', formatBytes(out.length)],
          ['Difference', mode === 'compress' ? `${ratio}% saved` : `${((out.length / Math.max(1, input.length))).toFixed(1)}x expanded`],
        ]));
        download(new Blob([out], { type: mode === 'compress' ? 'application/gzip' : 'application/octet-stream' }), outName);
        status.textContent = `Created ${outName} (${formatBytes(out.length)}).`;
        status.className = 'tool-status is-ok';
      });
    }

    const drop = fileDrop({ multiple: false, label: 'Drop a file to GZIP compress or a .gz file to unpack', onFiles: ([f]) => load(f) });
    root.append(stack(
      drop.el,
      el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'GZIP / Deflate'), modeSel, levelWrap),
      el('div', { class: 'toolbar' }, actionBtn),
      status,
      statSlot,
    ));

    if (ctx.files?.[0]) load(ctx.files[0]);
  },
};
