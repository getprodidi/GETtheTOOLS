import { el } from '../lib/dom.js';
import { formatBytes } from '../lib/format.js';
import { toCSV } from '../lib/csv.js';
import { button, downloadText, fileDrop, notice, stack, stats, table } from '../ui.js';

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export default {
  mount(root, ctx) {
    let groups = [];
    const statSlot = el('div');
    const outSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const csvBtn = button('Download duplicate report CSV', () => {
      if (!groups.length) return;
      const rows = groups.flatMap((g, gi) => g.files.map((f) => [`Group ${gi + 1}`, g.hash, formatBytes(g.size), f.webkitRelativePath || f.name]));
      downloadText(toCSV(['Group', 'SHA-256', 'Size', 'File path'], rows), 'duplicate-files.csv', 'text/csv;charset=utf-8');
    }, { variant: 'primary', icon: 'download' });
    csvBtn.disabled = true;

    async function scan(files) {
      if (!files.length) return;
      groups = [];
      csvBtn.disabled = true;
      status.textContent = `Hashing ${files.length} files via SHA-256...`;
      status.className = 'tool-status';
      try {
        const bySize = new Map();
        for (const f of files) {
          const list = bySize.get(f.size);
          if (list) list.push(f);
          else bySize.set(f.size, [f]);
        }

        const byHash = new Map();
        let hashedCount = 0;
        for (const [size, bucket] of bySize) {
          if (bucket.length < 2) continue;
          for (const f of bucket) {
            const digest = hex(await crypto.subtle.digest('SHA-256', await f.arrayBuffer()));
            hashedCount += 1;
            const entry = byHash.get(digest);
            if (entry) entry.files.push(f);
            else byHash.set(digest, { hash: digest, size, files: [f] });
          }
        }

        groups = [...byHash.values()].filter((g) => g.files.length > 1).sort((a, b) => b.size * b.files.length - a.size * a.files.length);
        const dupFilesCount = groups.reduce((s, g) => s + (g.files.length - 1), 0);
        const wastedBytes = groups.reduce((s, g) => s + g.size * (g.files.length - 1), 0);

        statSlot.replaceChildren(stats([
          ['Files scanned', String(files.length)],
          ['Duplicate groups', String(groups.length)],
          ['Extra copies', String(dupFilesCount)],
          ['Reclaimable space', formatBytes(wastedBytes)],
        ]));

        if (!groups.length) {
          outSlot.replaceChildren(notice(`All ${files.length} scanned files have unique content (${hashedCount} candidate hashes computed).`, 'ok'));
          status.textContent = 'No duplicate files found.';
          status.className = 'tool-status is-ok';
          return;
        }

        const rows = groups.map((g, idx) => [
          `#${idx + 1}`,
          `${g.files.length} copies`,
          formatBytes(g.size),
          g.hash.slice(0, 16) + '...',
          g.files.map((f) => f.webkitRelativePath || f.name).join(' | '),
        ]);
        outSlot.replaceChildren(table(['Group', 'Count', 'Each file size', 'SHA-256', 'Matching files'], rows));
        csvBtn.disabled = false;
        status.textContent = `Found ${dupFilesCount} duplicate ${dupFilesCount === 1 ? 'copy' : 'copies'} across ${groups.length} groups.`;
        status.className = 'tool-status is-ok';
      } catch (err) {
        status.textContent = err.message;
        status.className = 'tool-status is-error';
      }
    }

    const drop = fileDrop({
      multiple: true, folders: true,
      label: 'Drop multiple files or pick a folder to detect exact duplicates',
      onFiles: scan,
    });

    root.append(stack(drop.el, el('div', { class: 'toolbar' }, csvBtn), status, statSlot, outSlot));
    if (ctx.files?.length) scan(ctx.files);
  },
};
