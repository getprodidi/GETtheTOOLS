import { el } from '../lib/dom.js';
import { formatBytes, randomId } from '../lib/format.js';
import { button, checkbox, copyField, copyWithToast, downloadText, field, fileDrop, notice, stack, textInput } from '../ui.js';

const ALGOS = ['SHA-256', 'SHA-1', 'SHA-384', 'SHA-512'];
const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');

export default {
  mount(root, ctx) {
    const selected = new Set(['SHA-256']);
    const items = [];
    let uppercase = false;

    const expectedInput = textInput('', {
      placeholder: 'Optional: paste an expected checksum to compare against every file',
      class: 'input input--mono',
      spellcheck: false,
      onInput: paint,
    });
    const list = el('div', { class: 'stack' });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const copyAllBtn = button('Copy checksums', () => copyWithToast(buildText()), { icon: 'copy' });
    const saveAllBtn = button('Download (.txt)', () => downloadText(buildText(), 'checksums.txt'), { icon: 'download' });
    const clearBtn = button('Clear list', () => { items.length = 0; paint(); });

    function buildText() {
      const lines = [];
      for (const item of items) {
        for (const algo of ALGOS) {
          if (!selected.has(algo) || !item.hashes[algo]) continue;
          const digest = uppercase ? item.hashes[algo].toUpperCase() : item.hashes[algo];
          lines.push(`${digest}  ${item.file.name}`);
        }
      }
      return lines.join('\n');
    }

    async function computeItem(item) {
      item.busy = true;
      item.error = '';
      paint();
      try {
        const buffer = await item.file.arrayBuffer();
        for (const algo of ALGOS) {
          if (!selected.has(algo) || item.hashes[algo]) continue;
          item.hashes[algo] = hex(await crypto.subtle.digest(algo, buffer));
        }
      } catch (err) {
        item.error = err.message || 'Could not read this file.';
      }
      item.busy = false;
      paint();
    }

    async function recomputeAll() {
      if (!selected.size) {
        status.textContent = 'Select at least one hash algorithm.';
        status.className = 'tool-status is-error';
        paint();
        return;
      }
      status.textContent = '';
      status.className = 'tool-status';
      for (const item of items) await computeItem(item);
    }

    function paint() {
      const expected = expectedInput.value.trim().toLowerCase();
      const text = buildText();
      copyAllBtn.disabled = saveAllBtn.disabled = !text;
      clearBtn.disabled = items.length === 0;

      if (!items.length) {
        list.replaceChildren();
        return;
      }

      list.replaceChildren(...items.map((item) => {
        const rows = [];
        let matchedAlgo = null;
        for (const algo of ALGOS) {
          if (!selected.has(algo)) continue;
          const raw = item.hashes[algo];
          const fieldRow = copyField(algo);
          fieldRow.set(raw ? (uppercase ? raw.toUpperCase() : raw) : (item.busy ? 'Calculating…' : ''));
          rows.push(fieldRow.el);
          if (expected && raw === expected) matchedAlgo = algo;
        }
        const matchBadge = expected && !item.busy && !item.error
          ? (matchedAlgo
            ? notice(`Matches expected ${matchedAlgo} checksum.`, 'ok')
            : notice('Does not match the expected checksum.', 'error'))
          : null;

        return el('section', { class: 'panel stack' },
          el('div', { class: 'row', style: { justifyContent: 'space-between' } },
            el('div', null,
              el('strong', null, item.file.name),
              el('p', { class: 'muted', style: { fontSize: '13.5px' } }, formatBytes(item.file.size))),
            button('', () => {
              const index = items.indexOf(item);
              if (index >= 0) items.splice(index, 1);
              paint();
            }, { size: 'sm', icon: 'trash', title: 'Remove', 'aria-label': `Remove ${item.file.name}` })),
          item.error && notice(item.error, 'error'),
          ...rows,
          matchBadge);
      }));
    }

    async function addFiles(incoming) {
      if (!selected.size) {
        status.textContent = 'Select at least one hash algorithm.';
        status.className = 'tool-status is-error';
        return;
      }
      status.textContent = '';
      status.className = 'tool-status';
      for (const file of incoming) {
        const item = { id: randomId(), file, hashes: {}, busy: true, error: '' };
        items.push(item);
        await computeItem(item);
      }
    }

    const algoBoxes = ALGOS.map((algo) => checkbox(algo, selected.has(algo), (on) => {
      if (on) selected.add(algo);
      else selected.delete(algo);
      recomputeAll();
    }));

    const drop = fileDrop({
      label: 'Drop files here to calculate checksums',
      hint: 'Any file type. Checksums are calculated on your device.',
      onFiles: addFiles,
    });

    root.append(stack(
      drop.el,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Algorithms'),
        el('div', { class: 'checks' },
          ...algoBoxes,
          checkbox('Uppercase', false, (on) => { uppercase = on; paint(); })),
        field('Compare with expected checksum', expectedInput)),
      status,
      el('div', { class: 'toolbar' }, copyAllBtn, saveAllBtn, clearBtn),
      list,
    ));

    paint();
    if (ctx.files.length) addFiles(ctx.files);
  },
};
