import { el } from '../lib/dom.js';
import { fileExt, formatBytes } from '../lib/format.js';
import { toCSV } from '../lib/csv.js';
import { button, downloadText, fileDrop, stack, stats, table } from '../ui.js';

export default {
  mount(root, ctx) {
    let currentFiles = [];
    const statSlot = el('div');
    const extTableSlot = el('div');
    const bigTableSlot = el('div');

    const csvBtn = button('Export file inventory CSV', () => {
      if (!currentFiles.length) return;
      const rows = currentFiles.map((f) => [f.webkitRelativePath || f.name, fileExt(f.name) || '(none)', f.size, formatBytes(f.size)]);
      downloadText(toCSV(['Path', 'Extension', 'Bytes', 'Readable size'], rows), 'folder-inventory.csv', 'text/csv;charset=utf-8');
    }, { variant: 'primary', icon: 'download' });
    csvBtn.disabled = true;

    function inspect(files) {
      currentFiles = [...files];
      csvBtn.disabled = !currentFiles.length;
      if (!currentFiles.length) {
        statSlot.replaceChildren(); extTableSlot.replaceChildren(); bigTableSlot.replaceChildren();
        return;
      }

      const totalSize = currentFiles.reduce((s, f) => s + f.size, 0);
      const byExt = new Map();
      for (const f of currentFiles) {
        const ext = fileExt(f.name) || '(no extension)';
        const rec = byExt.get(ext) || { ext, count: 0, bytes: 0 };
        rec.count += 1;
        rec.bytes += f.size;
        byExt.set(ext, rec);
      }
      const extRows = [...byExt.values()].sort((a, b) => b.bytes - a.bytes);
      const largest = [...currentFiles].sort((a, b) => b.size - a.size).slice(0, 15);

      statSlot.replaceChildren(stats([
        ['Total files', currentFiles.length.toLocaleString('en-US')],
        ['Total size', formatBytes(totalSize)],
        ['File types', String(extRows.length)],
        ['Largest file', formatBytes(largest[0]?.size || 0)],
      ]));

      extTableSlot.replaceChildren(
        el('h3', { class: 'options__title' }, 'Breakdown by file type'),
        table(['Extension', 'Count', 'Total size', 'Share'], extRows.map((r) => [
          r.ext,
          String(r.count),
          formatBytes(r.bytes),
          totalSize ? `${((r.bytes / totalSize) * 100).toFixed(1)}%` : '0%',
        ])),
      );

      bigTableSlot.replaceChildren(
        el('h3', { class: 'options__title' }, 'Largest files'),
        table(['File path', 'Type', 'Size'], largest.map((f) => [
          f.webkitRelativePath || f.name,
          fileExt(f.name) || '(none)',
          formatBytes(f.size),
        ])),
      );
    }

    const drop = fileDrop({
      multiple: true, folders: true,
      label: 'Drop files or choose a local folder to inspect sizes and types',
      onFiles: inspect,
    });
    root.append(stack(drop.el, el('div', { class: 'toolbar' }, csvBtn), statSlot, extTableSlot, bigTableSlot));
    if (ctx.files?.length) inspect(ctx.files);
  },
};
