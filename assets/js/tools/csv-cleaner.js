import { el } from '../lib/dom.js';
import { parseCSV, toCSV } from '../lib/csv.js';
import { fileStem } from '../lib/format.js';
import { button, checkbox, copyWithToast, downloadText, field, fileDrop, stack, stats, table, textInput, textarea } from '../ui.js';

const SAMPLE = `name, email, role, city
  Alice ,alice@example.org , Engineer , Jakarta
,,,
Bob,bob@example.org,Designer,Bandung
Alice,alice@example.org,Engineer,Jakarta
Cara,,PM, `;

export default {
  mount(root, ctx) {
    let stem = 'cleaned';
    const opts = { trimCells: true, dropEmptyRows: true, dedupe: true, dedupeCol: 0, fillVal: '', dropCols: '' };

    const rawIn = textarea({ value: ctx.text || SAMPLE, rows: 7, placeholder: 'Paste CSV text or drop a CSV file below', 'aria-label': 'Raw CSV data', onInput: runClean });
    const outBox = textarea({ value: '', rows: 7, readOnly: true, mono: true, 'aria-label': 'Cleaned CSV output' });

    const trimCheck = checkbox('Trim surrounding spaces in every cell', opts.trimCells, (v) => { opts.trimCells = v; runClean(); });
    const emptyCheck = checkbox('Drop completely blank rows', opts.dropEmptyRows, (v) => { opts.dropEmptyRows = v; runClean(); });
    const dedupeCheck = checkbox('Deduplicate matching rows', opts.dedupe, (v) => { opts.dedupe = v; runClean(); });
    const dedupeColIn = el('select', { class: 'select', 'aria-label': 'Deduplicate key column', onChange: () => { opts.dedupeCol = Number(dedupeColIn.value); runClean(); } });
    const fillIn = textInput('', { placeholder: 'Leave empty to keep blank cells', 'aria-label': 'Fill missing cells with', onInput: () => { opts.fillVal = fillIn.value; runClean(); } });
    const dropColsIn = textInput('', { placeholder: 'Column names to remove, e.g. temp, notes', 'aria-label': 'Drop columns', onInput: () => { opts.dropCols = dropColsIn.value; runClean(); } });

    const statSlot = el('div');
    const missingSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    function syncDedupeOptions(headers) {
      const prev = dedupeColIn.value;
      const choices = [['-1', 'Entire row (all columns)'], ...headers.map((h, i) => [String(i), `Column ${i + 1}: ${h || '(unnamed)'}`])];
      dedupeColIn.replaceChildren(...choices.map(([val, label]) => el('option', { value: val }, label)));
      if ([...dedupeColIn.options].some((o) => o.value === prev)) dedupeColIn.value = prev;
      else dedupeColIn.value = '-1';
      opts.dedupeCol = Number(dedupeColIn.value);
    }

    function runClean() {
      const text = rawIn.value;
      if (!text.trim()) {
        outBox.value = '';
        statSlot.replaceChildren();
        missingSlot.replaceChildren();
        status.textContent = 'Paste CSV text or drop a file.';
        status.className = 'tool-status';
        return;
      }

      const parsed = parseCSV(text, { header: true });
      const rawHeaders = parsed.headers.map((h) => (opts.trimCells ? h.trim() : h));
      syncDedupeOptions(rawHeaders);

      const dropSet = new Set(opts.dropCols.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));
      const keepIdx = rawHeaders.map((h, i) => (dropSet.has(h.toLowerCase()) ? -1 : i)).filter((i) => i >= 0);
      const headers = keepIdx.map((i) => rawHeaders[i]);

      let rows = parsed.rows.map((r) => rawHeaders.map((_h, idx) => {
        let val = r[idx] ?? '';
        if (opts.trimCells) val = val.trim();
        return val;
      }));

      const missingBefore = new Array(rawHeaders.length).fill(0);
      rows.forEach((r) => r.forEach((cell, idx) => { if (cell === '') missingBefore[idx] += 1; }));

      const beforeCount = rows.length;
      if (opts.dropEmptyRows) rows = rows.filter((r) => r.some((cell) => cell !== ''));
      if (opts.fillVal) rows = rows.map((r) => r.map((cell) => (cell === '' ? opts.fillVal : cell)));

      if (opts.dedupe) {
        const seen = new Set();
        rows = rows.filter((r) => {
          const key = opts.dedupeCol >= 0 ? String(r[opts.dedupeCol] ?? '') : JSON.stringify(r);
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      }

      const finalRows = rows.map((r) => keepIdx.map((i) => r[i]));
      outBox.value = toCSV(finalRows, { headers });

      statSlot.replaceChildren(stats([
        ['Rows (before -> after)', `${beforeCount} -> ${finalRows.length}`],
        ['Removed rows', String(beforeCount - finalRows.length)],
        ['Columns kept', `${headers.length} / ${rawHeaders.length}`],
      ]));

      const missingRows = rawHeaders.map((h, i) => [h || `Column ${i + 1}`, String(missingBefore[i]), `${beforeCount ? ((missingBefore[i] / beforeCount) * 100).toFixed(1) : '0.0'}%`]);
      missingSlot.replaceChildren(table(['Column', 'Missing cells (source)', 'Missing %'], missingRows));
      status.textContent = `Cleaned CSV: ${finalRows.length} rows × ${headers.length} columns ready.`;
      status.className = 'tool-status is-ok';
    }

    async function loadFile(file) {
      if (!file) return;
      stem = fileStem(file.name);
      rawIn.value = await file.text();
      runClean();
    }

    root.append(stack(
      fileDrop({ accept: '.csv,.tsv,text/csv,text/plain', label: 'Drop a CSV / TSV file', onFiles: ([f]) => f && loadFile(f) }).el,
      rawIn,
      el('div', { class: 'options' },
        trimCheck,
        emptyCheck,
        dedupeCheck,
        el('div', { class: 'grid-2' }, field('Deduplicate key column', dedupeColIn), field('Fill empty cells with', fillIn)),
        field('Drop columns (comma-separated names)', dropColsIn),
        el('div', { class: 'toolbar' },
          button('Download cleaned CSV', () => outBox.value && downloadText(`${outBox.value}\n`, `${stem}-cleaned.csv`, 'text/csv;charset=utf-8'), { variant: 'primary', icon: 'download', size: 'sm' }),
          button('Copy output', () => outBox.value && copyWithToast(outBox.value, 'Cleaned CSV copied'), { size: 'sm' }),
          button('Load example', () => { rawIn.value = SAMPLE; runClean(); }, { size: 'sm' }))),
      outBox,
      status,
      statSlot,
      missingSlot,
    ));

    if (ctx.files?.[0]) loadFile(ctx.files[0]);
    else runClean();
  },
};
