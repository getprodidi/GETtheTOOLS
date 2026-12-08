import { el } from '../lib/dom.js';
import { formatBytes } from '../lib/format.js';
import { readZip } from '../lib/zip.js';
import { button, download, fileDrop, stack, stats, table, textInput } from '../ui.js';

export default {
  mount(root, ctx) {
    let entries = [];
    const searchIn = textInput('', { placeholder: 'Filter files inside archive by path or extension', 'aria-label': 'Filter archive entries', onInput: paint });
    const statSlot = el('div');
    const tableSlot = el('div');
    const previewSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    function previewEntry(entry) {
      const ext = entry.name.split('.').pop().toLowerCase();
      if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext)) {
        const mime = ext === 'svg' ? 'image/svg+xml' : `image/${ext === 'jpg' ? 'jpeg' : ext}`;
        const url = URL.createObjectURL(new Blob([entry.data], { type: mime }));
        const img = el('img', { src: url, alt: entry.name, style: { maxWidth: '100%', maxHeight: '320px' } });
        img.onload = () => URL.revokeObjectURL(url);
        previewSlot.replaceChildren(el('div', { class: 'panel' }, el('h3', { class: 'panel__title' }, entry.name), img));
        return;
      }
      const text = new TextDecoder('utf-8', { fatal: false }).decode(entry.data.subarray(0, 16000));
      previewSlot.replaceChildren(el('div', { class: 'panel' },
        el('h3', { class: 'panel__title' }, `${entry.name}${entry.data.length > 16000 ? ' (first 16 KB)' : ''}`),
        el('pre', { class: 'output' }, text)));
    }

    function paint() {
      if (!entries.length) {
        tableSlot.replaceChildren();
        return;
      }
      const q = searchIn.value.trim().toLowerCase();
      const shown = q ? entries.filter((e) => e.name.toLowerCase().includes(q)) : entries;
      if (!shown.length) {
        tableSlot.replaceChildren(el('p', { class: 'muted' }, 'No files inside this ZIP match that filter.'));
        return;
      }
      tableSlot.replaceChildren(table(
        ['Path inside archive', 'Uncompressed size', 'Actions'],
        shown.slice(0, 200).map((entry) => [
          entry.name,
          formatBytes(entry.data.length),
          el('div', { class: 'row' },
            button('Preview', () => previewEntry(entry), { size: 'sm' }),
            button('Extract', () => {
              const filename = entry.name.split('/').pop() || 'file';
              download(new Blob([entry.data], { type: 'application/octet-stream' }), filename);
            }, { size: 'sm', variant: 'dark' })),
        ]),
      ));
    }

    async function load(file) {
      if (!file) return;
      entries = [];
      previewSlot.replaceChildren();
      status.textContent = 'Reading ZIP contents...';
      status.className = 'tool-status';
      try {
        entries = await readZip(file);
        const totalOut = entries.reduce((s, e) => s + e.data.length, 0);
        statSlot.replaceChildren(stats([
          ['Archive', file.name],
          ['Compressed ZIP size', formatBytes(file.size)],
          ['Files inside', String(entries.length)],
          ['Uncompressed total', formatBytes(totalOut)],
        ]));
        paint();
        status.textContent = `Listed ${entries.length} ${entries.length === 1 ? 'file' : 'files'}. Click Extract on any single item.`;
        status.className = 'tool-status is-ok';
      } catch (err) {
        statSlot.replaceChildren();
        tableSlot.replaceChildren();
        status.textContent = err.message;
        status.className = 'tool-status is-error';
      }
    }

    const drop = fileDrop({ accept: '.zip,application/zip', multiple: false, label: 'Drop a .zip archive to browse without extracting all', onFiles: ([f]) => load(f) });
    root.append(stack(drop.el, searchIn, status, statSlot, tableSlot, previewSlot));
    if (ctx.files?.[0]) load(ctx.files[0]);
  },
};
