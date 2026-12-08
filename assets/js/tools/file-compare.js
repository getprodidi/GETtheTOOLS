import { el } from '../lib/dom.js';
import { formatBytes } from '../lib/format.js';
import { fileDrop, notice, stack, stats, table } from '../ui.js';

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const ascii = (b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.');

export default {
  mount(root, ctx) {
    let fileA = null;
    let fileB = null;
    const resultSlot = el('div');
    const statSlot = el('div');
    const diffSlot = el('div');

    async function runCompare() {
      if (!fileA || !fileB) return;
      const [bufA, bufB] = await Promise.all([fileA.arrayBuffer(), fileB.arrayBuffer()]);
      const [hashA, hashB] = await Promise.all([
        crypto.subtle.digest('SHA-256', bufA),
        crypto.subtle.digest('SHA-256', bufB),
      ]);
      const hA = hex(hashA);
      const hB = hex(hashB);
      const a = new Uint8Array(bufA);
      const b = new Uint8Array(bufB);
      const minLen = Math.min(a.length, b.length);
      const maxLen = Math.max(a.length, b.length);
      const diffs = [];
      let totalDiffs = maxLen - minLen;

      for (let i = 0; i < minLen; i += 1) {
        if (a[i] !== b[i]) {
          totalDiffs += 1;
          if (diffs.length < 32) {
            diffs.push([
              `0x${i.toString(16).padStart(8, '0')}`,
              String(i),
              `${a[i].toString(16).padStart(2, '0')} (${ascii(a[i])})`,
              `${b[i].toString(16).padStart(2, '0')} (${ascii(b[i])})`,
            ]);
          }
        }
      }

      const exact = totalDiffs === 0 && hA === hB;
      statSlot.replaceChildren(stats([
        ['File A', `${fileA.name} (${formatBytes(a.length)})`],
        ['File B', `${fileB.name} (${formatBytes(b.length)})`],
        ['Byte differences', totalDiffs.toLocaleString('en-US')],
        ['Match status', exact ? 'Identical' : 'Different'],
      ]));

      resultSlot.replaceChildren(
        notice(
          exact
            ? `Files are byte-for-byte identical (SHA-256: ${hA}).`
            : `Files differ at ${totalDiffs.toLocaleString('en-US')} byte offsets. SHA-256 A: ${hA.slice(0, 16)}... vs B: ${hB.slice(0, 16)}...`,
          exact ? 'ok' : 'warn',
        ),
      );

      diffSlot.replaceChildren(diffs.length
        ? table(['Hex offset', 'Decimal offset', 'File A byte', 'File B byte'], diffs)
        : a.length !== b.length
          ? el('p', { class: 'muted' }, `First ${minLen.toLocaleString('en-US')} bytes match; files differ only in trailing length (${Math.abs(a.length - b.length)} bytes).`)
          : el('span'));
    }

    const dropA = fileDrop({ multiple: false, compact: true, label: 'Drop File A', onFiles: ([f]) => { fileA = f; runCompare(); } });
    const dropB = fileDrop({ multiple: false, compact: true, label: 'Drop File B', onFiles: ([f]) => { fileB = f; runCompare(); } });

    root.append(stack(
      el('div', { class: 'grid-2' }, dropA.el, dropB.el),
      resultSlot,
      statSlot,
      diffSlot,
    ));

    if (ctx.files?.length >= 2) {
      fileA = ctx.files[0];
      fileB = ctx.files[1];
      runCompare();
    }
  },
};
