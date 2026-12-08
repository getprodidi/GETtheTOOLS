import { el } from '../lib/dom.js';
import { detectFileSignature } from '../lib/exif.js';
import { formatBytes } from '../lib/format.js';
import { copyField, copyWithToast, button, field, fileDrop, notice, select, stack, stats } from '../ui.js';

function formatHexDump(bytes, limit) {
  const slice = bytes.slice(0, limit);
  const lines = [];
  for (let offset = 0; offset < slice.length; offset += 16) {
    const chunk = slice.slice(offset, offset + 16);
    const hex = [...chunk].map((b) => b.toString(16).padStart(2, '0')).join(' ').padEnd(47, ' ');
    const asc = [...chunk].map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.')).join('');
    lines.push(`${offset.toString(16).padStart(8, '0')}  ${hex}  |${asc}|`);
  }
  return lines.join('\n');
}

export default {
  mount(root, ctx) {
    let currentBytes = null;
    let byteLimit = 512;

    const statsSlot = el('div');
    const warnSlot = el('div');
    const shaField = copyField('SHA-256');
    const nameField = copyField('Detected format');
    const dumpPre = el('pre', { class: 'hex-dump' });
    const limitSel = select([['256', 'First 256 bytes'], ['512', 'First 512 bytes'], ['1024', 'First 1 KB'], ['4096', 'First 4 KB']], '512', (v) => {
      byteLimit = Number(v);
      paintDump();
    });
    const copyDumpBtn = button('Copy hex dump', () => copyWithToast(dumpPre.textContent), { size: 'sm', icon: 'copy' });

    const work = stack(
      statsSlot,
      warnSlot,
      nameField.el,
      shaField.el,
      el('div', { class: 'toolbar' }, field('Preview range', limitSel), copyDumpBtn),
      field('Hex + ASCII header dump', dumpPre),
    );
    work.hidden = true;

    function paintDump() {
      if (!currentBytes) return;
      dumpPre.textContent = currentBytes.length ? formatHexDump(currentBytes, byteLimit) : '(Empty file, 0 bytes)';
    }

    async function inspect(file) {
      work.hidden = false;
      warnSlot.replaceChildren();
      shaField.set('Computing…');
      try {
        const buffer = await file.arrayBuffer();
        currentBytes = new Uint8Array(buffer);
        const sig = detectFileSignature(currentBytes, file.name);
        statsSlot.replaceChildren(stats([
          ['File name', file.name],
          ['Size', `${formatBytes(file.size)} (${new Intl.NumberFormat('en-US').format(file.size)} B)`],
          ['Declared MIME', file.type || '(none)'],
          ['Content kind', sig.isText ? 'UTF-8 text' : 'Binary / structured'],
        ]));
        nameField.set(`${sig.detected} (${sig.mime})`);
        if (sig.extensionMismatch) {
          warnSlot.replaceChildren(notice(`Extension mismatch: file bytes match ${sig.detected} (.${sig.expectedExtensions.join('/.')}), which differs from "${file.name}".`, 'warn'));
        }
        paintDump();
        if (globalThis.crypto?.subtle) {
          const digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', buffer));
          shaField.set([...digest].map((b) => b.toString(16).padStart(2, '0')).join(''));
        } else {
          shaField.set('Unavailable in this browser');
        }
      } catch (err) {
        warnSlot.replaceChildren(notice(err.message || `Could not inspect ${file.name}.`, 'error'));
      }
    }

    const drop = fileDrop({
      accept: '*/*', multiple: false,
      label: 'Drop any file here to inspect bytes and signature',
      hint: 'Checks magic bytes, extension match, SHA-256 checksum, and header hex dump locally.',
      onFiles: ([file]) => inspect(file),
    });
    root.append(stack(drop.el, work));
    if (ctx.files.length) inspect(ctx.files[0]);
  },
};
