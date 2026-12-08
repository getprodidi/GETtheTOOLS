import { openSendTextDialog } from '../app/chain.js';
import { el } from '../lib/dom.js';
import { parseJson } from '../lib/json.js';
import { jsonDiff } from '../lib/xml.js';
import { button, copyWithToast, field, notice, segmented, stack, stats, table, textarea } from '../ui.js';

const SAMPLE_A = `{
  "service": "billing",
  "version": 2,
  "retries": 3,
  "features": ["invoices", "webhooks"],
  "limits": { "rpm": 120, "burst": 20 }
}`;

const SAMPLE_B = `{
  "service": "billing",
  "version": 3,
  "retries": 3,
  "features": ["invoices", "webhooks", "exports"],
  "limits": { "rpm": 240 },
  "region": "eu-west-1"
}`;

const TYPE_LABEL = { add: 'Added', remove: 'Removed', change: 'Changed' };
const previewVal = (v) => (v === undefined ? '(absent)' : JSON.stringify(v));

export default {
  mount(root, ctx) {
    let filterType = 'all';
    let lastReport = null;

    const leftIn = textarea({ value: ctx.text || '', rows: 10, mono: true, placeholder: 'First JSON value', onInput: compare, 'aria-label': 'Original JSON' });
    const rightIn = textarea({ value: '', rows: 10, mono: true, placeholder: 'Second JSON value', onInput: compare, 'aria-label': 'Modified JSON' });
    const statusSlot = el('div');
    const summarySlot = el('div');
    const outSlot = el('div');
    const copyBtn = button('Copy diff JSON', () => lastReport && copyWithToast(JSON.stringify(lastReport.entries, null, 2)), { icon: 'copy' });
    const chainBtn = button('Send to tool', () => lastReport && openSendTextDialog(JSON.stringify(lastReport.entries, null, 2)), { icon: 'arrowRight' });
    copyBtn.disabled = true;
    chainBtn.disabled = true;

    const formatSide = (area) => {
      if (!area.value.trim()) return;
      try {
        area.value = JSON.stringify(parseJson(area.value), null, 2);
      } catch {
        // Keep invalid text intact so compare() displays the exact error line.
      }
    };

    const filterSeg = segmented('jdiff-filter', [
      ['all', 'All'],
      ['add', 'Added'],
      ['remove', 'Removed'],
      ['change', 'Changed'],
    ], 'all', (v) => {
      filterType = v;
      renderTable();
    }, { label: 'Filter changes' });

    function renderTable() {
      if (!lastReport) {
        outSlot.replaceChildren();
        return;
      }
      const rows = filterType === 'all' ? lastReport.entries : lastReport.entries.filter((e) => e.type === filterType);
      if (!lastReport.entries.length) {
        outSlot.replaceChildren(notice('Both JSON documents are structurally identical.', 'ok'));
        return;
      }
      if (!rows.length) {
        outSlot.replaceChildren(notice('No entries match this filter.', 'info'));
        return;
      }
      outSlot.replaceChildren(table(['Path', 'Change', 'Original', 'Modified'], rows.map((entry) => [
        el('code', null, entry.path),
        TYPE_LABEL[entry.type],
        el('code', null, previewVal(entry.left)),
        el('code', null, previewVal(entry.right)),
      ])));
    }

    function compare() {
      statusSlot.replaceChildren();
      summarySlot.replaceChildren();
      lastReport = null;
      copyBtn.disabled = true;
      chainBtn.disabled = true;

      if (!leftIn.value.trim() && !rightIn.value.trim()) {
        outSlot.replaceChildren(el('p', { class: 'empty' }, 'Paste JSON in both fields to compare keys, arrays, and values.'));
        return;
      }
      if (!leftIn.value.trim() || !rightIn.value.trim()) {
        outSlot.replaceChildren(notice('Paste a JSON document in both fields to view differences.', 'info'));
        return;
      }

      let left;
      let right;
      try {
        left = parseJson(leftIn.value);
      } catch (err) {
        statusSlot.replaceChildren(notice(`Original JSON: ${err.message}`, 'error'));
        outSlot.replaceChildren();
        return;
      }
      try {
        right = parseJson(rightIn.value);
      } catch (err) {
        statusSlot.replaceChildren(notice(`Modified JSON: ${err.message}`, 'error'));
        outSlot.replaceChildren();
        return;
      }

      lastReport = jsonDiff(left, right);
      copyBtn.disabled = lastReport.entries.length === 0;
      chainBtn.disabled = lastReport.entries.length === 0;
      summarySlot.replaceChildren(stats([
        ['Total differences', String(lastReport.summary.total)],
        ['Added', String(lastReport.summary.added)],
        ['Removed', String(lastReport.summary.removed)],
        ['Changed', String(lastReport.summary.changed)],
      ]));
      renderTable();
    }

    root.append(stack(
      el('div', { class: 'grid-2' },
        field('Original JSON', leftIn),
        field('Modified JSON', rightIn)),
      el('div', { class: 'toolbar' },
        button('Format both', () => { formatSide(leftIn); formatSide(rightIn); compare(); }),
        button('Swap sides', () => { const tmp = leftIn.value; leftIn.value = rightIn.value; rightIn.value = tmp; compare(); }, { icon: 'swap' }),
        button('Load example', () => { leftIn.value = SAMPLE_A; rightIn.value = SAMPLE_B; compare(); }),
        button('Clear', () => { leftIn.value = ''; rightIn.value = ''; compare(); }),
        copyBtn,
        chainBtn),
      filterSeg,
      statusSlot,
      summarySlot,
      outSlot,
    ));
    compare();
  },
};
