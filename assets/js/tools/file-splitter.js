import { el } from '../lib/dom.js';
import { formatBytes } from '../lib/format.js';
import { createZip } from '../lib/zip.js';
import { busy, button, download, field, fileDrop, numberInput, segmented, select, stack, stats } from '../ui.js';

export default {
  mount(root, ctx) {
    let mode = 'split';
    let sourceFile = null;
    let partFiles = [];

    const modeSel = segmented('fs-mode', [['split', 'Split file into chunks'], ['join', 'Rejoin chunks']], mode, (v) => {
      mode = v;
      splitOpts.hidden = v !== 'split';
      joinHint.hidden = v !== 'join';
      sync();
    }, { label: 'Mode' });

    const sizeIn = numberInput(1, { min: 1, max: 2048, step: 1, onInput: sync });
    const unitSel = select([['1024', 'KB (KiB)'], ['1048576', 'MB (MiB)']], '1048576', sync);
    const splitOpts = el('div', { class: 'grid-2' }, field('Chunk size', sizeIn), field('Unit', unitSel));
    const joinHint = el('p', { class: 'muted' }, 'Drop chunk files (.part001, .part002, ...). Parts are sorted by part number and combined.');
    joinHint.hidden = true;

    const statSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const runBtn = button('Split & download ZIP', runOp, { variant: 'primary', icon: 'download' });
    runBtn.disabled = true;

    function sync() {
      if (mode === 'split') {
        runBtn.textContent = 'Split and download chunks (.zip)';
        runBtn.disabled = !sourceFile;
        if (sourceFile) {
          const chunkBytes = Math.max(1024, (Number(sizeIn.value) || 1) * Number(unitSel.value));
          const count = Math.ceil(sourceFile.size / chunkBytes) || 1;
          statSlot.replaceChildren(stats([
            ['Source', sourceFile.name],
            ['Total size', formatBytes(sourceFile.size)],
            ['Chunk size', formatBytes(chunkBytes)],
            ['Output parts', String(count)],
          ]));
        }
      } else {
        runBtn.textContent = 'Rejoin and download file';
        runBtn.disabled = partFiles.length < 2;
        if (partFiles.length) {
          const total = partFiles.reduce((s, f) => s + f.size, 0);
          statSlot.replaceChildren(stats([
            ['Chunks selected', String(partFiles.length)],
            ['Combined size', formatBytes(total)],
          ]));
        }
      }
    }

    function handleFiles(files) {
      if (files.length > 1 || /\.part\d+$/i.test(files[0]?.name || '')) {
        mode = 'join';
        root.querySelector('input[value="join"]').checked = true;
        splitOpts.hidden = true;
        joinHint.hidden = false;
        partFiles = [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      } else {
        mode = 'split';
        root.querySelector('input[value="split"]').checked = true;
        splitOpts.hidden = false;
        joinHint.hidden = true;
        sourceFile = files[0];
      }
      status.textContent = '';
      sync();
    }

    async function runOp() {
      await busy(runBtn, async () => {
        if (mode === 'split') {
          const bytes = new Uint8Array(await sourceFile.arrayBuffer());
          const chunkBytes = Math.max(1024, (Number(sizeIn.value) || 1) * Number(unitSel.value));
          const entries = [];
          const count = Math.ceil(bytes.length / chunkBytes) || 1;
          const pad = Math.max(3, String(count).length);
          for (let i = 0; i < count; i += 1) {
            const slice = bytes.subarray(i * chunkBytes, Math.min(bytes.length, (i + 1) * chunkBytes));
            entries.push({ path: `${sourceFile.name}.part${String(i + 1).padStart(pad, '0')}`, data: slice });
          }
          const zip = await createZip(entries, { level: 0 });
          download(zip, `${sourceFile.name}-parts.zip`);
          status.textContent = `Split into ${entries.length} parts inside ${sourceFile.name}-parts.zip.`;
          status.className = 'tool-status is-ok';
        } else {
          const bufs = await Promise.all(partFiles.map((f) => f.arrayBuffer()));
          const total = bufs.reduce((s, b) => s + b.byteLength, 0);
          const merged = new Uint8Array(total);
          let off = 0;
          for (const b of bufs) { merged.set(new Uint8Array(b), off); off += b.byteLength; }
          const origName = partFiles[0].name.replace(/\.part\d+$/i, '') || 'rejoined-file.bin';
          download(new Blob([merged], { type: 'application/octet-stream' }), origName);
          status.textContent = `Joined ${partFiles.length} chunks into ${origName} (${formatBytes(merged.length)}).`;
          status.className = 'tool-status is-ok';
        }
      });
    }

    const drop = fileDrop({ multiple: true, label: 'Drop 1 file to split, or multiple .part files to join', onFiles: handleFiles });
    root.append(stack(
      drop.el,
      el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Chunk settings'), modeSel, splitOpts, joinHint),
      el('div', { class: 'toolbar' }, runBtn),
      status,
      statSlot,
    ));

    if (ctx.files?.length) handleFiles(ctx.files);
  },
};
