import { el } from '../lib/dom.js';
import { parseCSV, toCSV, toJSON } from '../lib/csv.js';
import { fileStem } from '../lib/format.js';
import { button, downloadText, field, fileDrop, select, stack, stats, table, textInput, textarea } from '../ui.js';

const SAMPLE = `item,category,price,stock
Keyboard,Hardware,79,24
Desk Lamp,Lighting,42,8
USB Hub,Hardware,29,65
Monitor Stand,Furniture,115,12
LED Strip,Lighting,19,140
Mechanical Switch Pack,Hardware,34,4`;

export default {
  mount(root, ctx) {
    let stem = 'filtered';
    let headers = [];
    let rows = [];
    let filtered = [];

    const rawIn = textarea({ value: ctx.text || SAMPLE, rows: 6, placeholder: 'Paste CSV/TSV data here', 'aria-label': 'CSV source', onInput: parseAndRun });
    const filterColSel = el('select', { class: 'select', 'aria-label': 'Filter column', onChange: applyFilterSort });
    const opSel = select([
      ['contains', 'contains'],
      ['equals', 'equals (=)'],
      ['gt', 'greater than (>)'],
      ['lt', 'less than (<)'],
      ['regex', 'matches regex'],
    ], 'contains', () => applyFilterSort());
    const valIn = textInput('', { placeholder: 'Filter value...', 'aria-label': 'Filter value', onInput: applyFilterSort });
    const sortColSel = el('select', { class: 'select', 'aria-label': 'Sort by column', onChange: applyFilterSort });
    const sortDirSel = select([['none', 'Original order'], ['asc', 'Ascending (A-Z / Low-High)'], ['desc', 'Descending (Z-A / High-Low)']], 'desc', () => applyFilterSort());

    const statSlot = el('div');
    const tableSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    function populateCols(hdrs) {
      const opts = [['-1', 'Any column'], ...hdrs.map((h, i) => [String(i), h || `Column ${i + 1}`])];
      const prevF = filterColSel.value;
      filterColSel.replaceChildren(...opts.map(([v, l]) => el('option', { value: v }, l)));
      filterColSel.value = [...filterColSel.options].some((o) => o.value === prevF) ? prevF : '-1';

      const sOpts = hdrs.map((h, i) => [String(i), h || `Column ${i + 1}`]);
      const prevS = sortColSel.value;
      sortColSel.replaceChildren(...sOpts.map(([v, l]) => el('option', { value: v }, l)));
      if ([...sortColSel.options].some((o) => o.value === prevS)) sortColSel.value = prevS;
      else if (hdrs.length > 2) sortColSel.value = '2';
    }

    function applyFilterSort() {
      const fCol = Number(filterColSel.value);
      const op = opSel.value;
      const needle = valIn.value.trim();
      const lowerNeedle = needle.toLowerCase();

      let rx = null;
      if (op === 'regex' && needle) {
        try { rx = new RegExp(needle, 'i'); }
        catch (err) {
          status.textContent = `Invalid filter regex: ${err.message}`;
          status.className = 'tool-status is-error';
          return;
        }
      }

      filtered = rows.filter((row) => {
        if (!needle) return true;
        const targets = fCol >= 0 ? [row[fCol] ?? ''] : row;
        return targets.some((rawCell) => {
          const cell = String(rawCell ?? '');
          if (op === 'contains') return cell.toLowerCase().includes(lowerNeedle);
          if (op === 'equals') return cell.toLowerCase() === lowerNeedle;
          if (op === 'gt' || op === 'lt') {
            const a = Number(cell); const b = Number(needle);
            if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
            return op === 'gt' ? a > b : a < b;
          }
          if (rx) return rx.test(cell);
          return true;
        });
      });

      const sCol = Number(sortColSel.value);
      const dir = sortDirSel.value;
      if (dir !== 'none' && sCol >= 0 && headers.length) {
        const sign = dir === 'asc' ? 1 : -1;
        filtered = [...filtered].sort((a, b) => {
          const av = String(a[sCol] ?? '').trim();
          const bv = String(b[sCol] ?? '').trim();
          const na = Number(av); const nb = Number(bv);
          if (av !== '' && bv !== '' && Number.isFinite(na) && Number.isFinite(nb)) return (na - nb) * sign;
          return av.localeCompare(bv, undefined, { numeric: true, sensitivity: 'base' }) * sign;
        });
      }

      statSlot.replaceChildren(stats([
        ['Total rows', String(rows.length)],
        ['Matching rows', String(filtered.length)],
        ['Columns', String(headers.length)],
      ]));
      tableSlot.replaceChildren(filtered.length
        ? table(headers, filtered.slice(0, 150))
        : el('p', { class: 'empty' }, 'No rows match the current filter.'));
      status.textContent = `Showing ${Math.min(150, filtered.length)} of ${filtered.length} matching rows.`;
      status.className = 'tool-status is-ok';
    }

    function parseAndRun() {
      const txt = rawIn.value;
      if (!txt.trim()) { headers = []; rows = []; filtered = []; tableSlot.replaceChildren(); statSlot.replaceChildren(); return; }
      const res = parseCSV(txt, { header: true });
      headers = res.headers;
      rows = res.rows;
      populateCols(headers);
      applyFilterSort();
    }

    async function loadFile(file) {
      if (!file) return;
      stem = fileStem(file.name);
      rawIn.value = await file.text();
      parseAndRun();
    }

    root.append(stack(
      fileDrop({ accept: '.csv,.tsv,text/csv,text/plain', label: 'Drop CSV/TSV file', onFiles: ([f]) => f && loadFile(f) }).el,
      rawIn,
      el('div', { class: 'options' },
        el('div', { class: 'grid-2' }, field('Filter column', filterColSel), field('Condition', opSel)),
        el('div', { class: 'grid-2' }, field('Filter value', valIn), field('Sort column', sortColSel)),
        field('Sort direction', sortDirSel),
        el('div', { class: 'toolbar' },
          button('Download filtered CSV', () => filtered.length && downloadText(`${toCSV(filtered, { headers })}\n`, `${stem}-filtered.csv`, 'text/csv;charset=utf-8'), { variant: 'primary', icon: 'download', size: 'sm' }),
          button('Download JSON', () => filtered.length && downloadText(`${toJSON(filtered, { headers })}\n`, `${stem}-filtered.json`, 'application/json;charset=utf-8'), { icon: 'download', size: 'sm' }),
          button('Load example', () => { rawIn.value = SAMPLE; parseAndRun(); }, { size: 'sm' }))),
      status,
      statSlot,
      tableSlot,
    ));

    if (ctx.files?.[0]) loadFile(ctx.files[0]);
    else parseAndRun();
  },
};
