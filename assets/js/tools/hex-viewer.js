import { el } from '../lib/dom.js';
import { formatBytes } from '../lib/format.js';
import { button, copyWithToast, field, fileDrop, numberInput, stack, stats, textInput } from '../ui.js';

export default {
  mount(root, ctx) {
    let bytes = new TextEncoder().encode('GETtheTOOLS local binary inspector - PNG / PDF / ZIP magic headers & IEEE754 floats!');
    let fileName = 'sample.bin';
    let offset = 0;
    const PAGE_BYTES = 512;

    const searchIn = textInput('', { placeholder: 'Find ASCII (e.g. PNG) or hex (e.g. 50 4B 03 04)', 'aria-label': 'Find in bytes' });
    const goOffsetIn = numberInput(0, { min: 0, step: 16, onInput: () => { offset = Math.max(0, Math.min(Math.max(0, bytes.length - 1), Math.floor(Number(goOffsetIn.value) || 0))); offset -= offset % 16; paintHex(); } });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Open any file or enter offset/search to inspect hex bytes & integers.');
    const statSlot = el('div');
    const inspectorSlot = el('div');
    const hexPre = el('pre', { class: 'output', style: { fontSize: '12px', overflow: 'auto', lineHeight: '1.55' } });

    const prevBtn = button('Prev 512B', () => { offset = Math.max(0, offset - PAGE_BYTES); goOffsetIn.value = offset; paintHex(); }, { size: 'sm' });
    const nextBtn = button('Next 512B', () => { offset = Math.min(Math.max(0, bytes.length - PAGE_BYTES), offset + PAGE_BYTES); offset -= offset % 16; goOffsetIn.value = offset; paintHex(); }, { size: 'sm' });

    function inspectAt(pos) {
      if (pos < 0 || pos >= bytes.length) return;
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const rem = bytes.length - pos;
      inspectorSlot.replaceChildren(stats([
        ['Offset', `0x${pos.toString(16).toUpperCase().padStart(8, '0')} (${pos})`],
        ['Int8 / Uint8', `${view.getInt8(pos)} / ${view.getUint8(pos)}`],
        ['Uint16 LE / BE', rem >= 2 ? `${view.getUint16(pos, true)} / ${view.getUint16(pos, false)}` : '-'],
        ['Int32 LE / Float32 LE', rem >= 4 ? `${view.getInt32(pos, true)} / ${view.getFloat32(pos, true).toPrecision(5)}` : '-'],
      ]));
    }

    function paintHex() {
      const end = Math.min(bytes.length, offset + PAGE_BYTES);
      const lines = [];
      for (let i = offset; i < end; i += 16) {
        const slice = bytes.subarray(i, Math.min(end, i + 16));
        const addr = i.toString(16).toUpperCase().padStart(8, '0');
        const hex = Array.from(slice, (b) => b.toString(16).toUpperCase().padStart(2, '0'));
        while (hex.length < 16) hex.push('  ');
        const ascii = Array.from(slice, (b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.')).join('');
        lines.push(`${addr}  ${hex.slice(0, 8).join(' ')}  ${hex.slice(8).join(' ')}  |${ascii}|`);
      }
      hexPre.textContent = lines.join('\n') || '(Empty file)';
      statSlot.replaceChildren(stats([
        ['File', fileName],
        ['Total size', `${bytes.length} B (${formatBytes(bytes.length)})`],
        ['Window', `${offset} - ${Math.max(0, end - 1)}`],
      ]));
      prevBtn.disabled = offset <= 0;
      nextBtn.disabled = end >= bytes.length;
      inspectAt(offset);
    }

    function runFind() {
      const q = searchIn.value.trim();
      if (!q) return;
      let needle = null;
      if (/^[0-9a-fA-F\s]+$/.test(q) && q.replace(/\s+/g, '').length % 2 === 0) {
        const clean = q.replace(/\s+/g, '');
        needle = Uint8Array.from({ length: clean.length / 2 }, (_, i) => parseInt(clean.slice(i * 2, i * 2 + 2), 16));
      } else {
        needle = new TextEncoder().encode(q);
      }
      if (!needle.length) return;
      for (let i = offset + 1; i <= bytes.length - needle.length; i += 1) {
        let match = true;
        for (let j = 0; j < needle.length; j += 1) if (bytes[i + j] !== needle[j]) { match = false; break; }
        if (match) {
          offset = i - (i % 16);
          goOffsetIn.value = offset;
          paintHex();
          inspectAt(i);
          status.textContent = `Match found at offset 0x${i.toString(16).toUpperCase()} (${i}).`;
          status.className = 'tool-status is-ok';
          return;
        }
      }
      status.textContent = 'Pattern not found after current offset (reset offset to 0 to search from start).';
      status.className = 'tool-status is-error';
    }

    async function loadFile(file) {
      if (!file) return;
      const maxRead = Math.min(file.size, 8 * 1024 * 1024);
      bytes = new Uint8Array(await file.slice(0, maxRead).arrayBuffer());
      fileName = file.name;
      offset = 0;
      goOffsetIn.value = 0;
      paintHex();
      status.textContent = file.size > maxRead ? `Loaded first ${formatBytes(maxRead)} of ${file.name}.` : `Inspecting ${file.name}.`;
      status.className = 'tool-status is-ok';
    }

    root.append(stack(
      fileDrop({ accept: '*/*', label: 'Drop any binary or text file to inspect raw hex bytes', onFiles: ([f]) => f && loadFile(f) }).el,
      el('div', { class: 'options' },
        el('div', { class: 'grid-2' },
          field('Jump to offset (bytes)', goOffsetIn),
          field('Search hex bytes or ASCII text', searchIn)),
        el('div', { class: 'toolbar' },
          button('Find next', runFind, { variant: 'primary', size: 'sm' }),
          prevBtn,
          nextBtn,
          button('Copy visible hex', () => hexPre.textContent && copyWithToast(hexPre.textContent, 'Hex dump copied'), { size: 'sm' }))),
      status,
      statSlot,
      inspectorSlot,
      hexPre,
    ));

    paintHex();
    if (ctx.files?.[0]) loadFile(ctx.files[0]);
  },
};
