import { el } from '../lib/dom.js';
import { fileStem } from '../lib/format.js';
import { loadScript } from '../lib/vendor.js';
import {
  button, copyWithToast, download, downloadText, pickFiles, stack, textInput, toast,
} from '../ui.js';

let xlsxPromise = null;
function getXlsx() {
  xlsxPromise ??= loadScript('assets/vendor/xlsx/xlsx.full.min.js')
    .then(() => {
      if (!globalThis.XLSX) throw new Error('Spreadsheet engine did not initialize.');
      return globalThis.XLSX;
    })
    .catch((err) => {
      xlsxPromise = null;
      throw err;
    });
  return xlsxPromise;
}

function makeSampleSheets() {
  return {
    'Q2 Sales': [
      ['Order ID', 'Region', 'Product', 'Units', 'Unit Price (USD)', 'Revenue (USD)'],
      ['ORD-101', 'Jakarta', 'Mechanical Keyboard', 14, 89, 1246],
      ['ORD-102', 'Bandung', '4K IPS Monitor', 6, 329, 1974],
      ['ORD-103', 'Surabaya', 'USB-C Dock', 25, 42, 1050],
      ['ORD-104', 'Bali', 'NVMe 2TB SSD', 9, 149, 1341],
      ['ORD-105', 'Jakarta', 'Wireless Mouse', 30, 49.5, 1485],
    ],
    'Regional Targets': [
      ['Region', 'Target (USD)', 'Actual (USD)', 'Status'],
      ['Jakarta', 2500, 2731, 'Exceeded'],
      ['Bandung', 2000, 1974, 'Near Target'],
      ['Surabaya', 1000, 1050, 'Exceeded'],
      ['Bali', 1200, 1341, 'Exceeded'],
    ],
  };
}

function csvCell(v) {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function normalizeCell(v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v);
}

function toMarkdownTable(rows) {
  if (!rows.length) return '';
  const width = Math.max(...rows.map((r) => r.length), 1);
  const padRow = (r) => Array.from({ length: width }, (_, i) => normalizeCell(r[i]).replace(/\|/g, '\\|').replace(/\r?\n/g, ' '));
  const head = padRow(rows[0]);
  const sep = head.map(() => '---');
  const body = rows.slice(1).map(padRow);
  return [
    `| ${head.join(' | ')} |`,
    `| ${sep.join(' | ')} |`,
    ...body.map((r) => `| ${r.join(' | ')} |`),
  ].join('\n');
}

function toSqlInserts(sheetName, rows) {
  if (rows.length < 2) return '-- Need at least a header row and one data row.\n';
  const tbl = sheetName.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_|_$/g, '') || 'sheet_data';
  const cols = rows[0].map((c, i) => `"${(normalizeCell(c) || `col_${i + 1}`).replace(/"/g, '""')}"`);
  return rows.slice(1).map((r) => {
    const vals = cols.map((_, i) => {
      const v = r[i];
      if (v === '' || v === null || v === undefined) return 'NULL';
      if (typeof v === 'number' && Number.isFinite(v)) return String(v);
      return `'${normalizeCell(v).replace(/'/g, "''")}'`;
    });
    return `INSERT INTO "${tbl}" (${cols.join(', ')}) VALUES (${vals.join(', ')});`;
  }).join('\n') + '\n';
}

export default {
  mount(root, ctx) {
    let workbookName = 'sample-sales.xlsx';
    let sheets = makeSampleSheets(); // { [name]: any[][] }
    let activeSheet = Object.keys(sheets)[0];
    let sortCol = -1;
    let sortAsc = true;
    let pageIdx = 0;
    const PAGE_SIZE = 100;

    const tabsBar = el('div', { class: 'xlsx-tabs', role: 'tablist', 'aria-label': 'Workbook sheets' });
    const searchIn = textInput('', { placeholder: 'Search cells in active sheet...', 'aria-label': 'Search cells' });
    const metaLabel = el('span', { class: 'muted' }, '');
    const pagerWrap = el('div', { class: 'row' });
    const tableHost = el('div', { class: 'sql-table-wrap xlsx-table-wrap' });
    const statusLeft = el('span', { class: 'studio__foot-status' }, 'Ready');
    const statusRight = el('span', null, 'Runs locally in this browser · spreadsheets never leave your device');

    function getRows() {
      return sheets[activeSheet] || [[]];
    }

    function renderTabs() {
      const names = Object.keys(sheets);
      tabsBar.replaceChildren(...names.map((name) => el('button', {
        type: 'button',
        role: 'tab',
        'aria-selected': String(name === activeSheet),
        class: `btn btn--sm${name === activeSheet ? ' btn--primary' : ''}`,
        onClick: () => {
          activeSheet = name;
          sortCol = -1;
          pageIdx = 0;
          renderTabs();
          renderGrid();
        },
      }, `${name} (${Math.max(0, (sheets[name]?.length || 1) - 1)})`)));
    }

    function renderGrid() {
      const rawRows = getRows();
      if (!rawRows.length) {
        tableHost.replaceChildren(el('p', { class: 'muted sql-empty' }, 'Empty sheet.'));
        metaLabel.textContent = '0 rows';
        pagerWrap.replaceChildren();
        return;
      }

      const colCount = Math.max(...rawRows.map((r) => r.length), 1);
      const header = Array.from({ length: colCount }, (_, i) => normalizeCell(rawRows[0][i]) || `Col ${i + 1}`);
      const indexedBody = rawRows.slice(1).map((row, idx) => ({ row, origIdx: idx + 1 }));

      const q = searchIn.value.trim().toLowerCase();
      let filtered = q
        ? indexedBody.filter(({ row }) => row.some((c) => normalizeCell(c).toLowerCase().includes(q)))
        : indexedBody;

      if (sortCol >= 0 && sortCol < colCount) {
        const dir = sortAsc ? 1 : -1;
        filtered = [...filtered].sort((a, b) => {
          const av = a.row[sortCol];
          const bv = b.row[sortCol];
          const an = Number(av);
          const bn = Number(bv);
          if (av !== '' && bv !== '' && Number.isFinite(an) && Number.isFinite(bn)) return (an - bn) * dir;
          return normalizeCell(av).localeCompare(normalizeCell(bv)) * dir;
        });
      }

      const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
      if (pageIdx >= totalPages) pageIdx = totalPages - 1;
      const slice = filtered.slice(pageIdx * PAGE_SIZE, (pageIdx + 1) * PAGE_SIZE);

      metaLabel.textContent = `${filtered.length} ${filtered.length === 1 ? 'row' : 'rows'} · ${colCount} columns · click any cell to edit`;
      statusLeft.textContent = `${workbookName} · ${Object.keys(sheets).length} sheets · active: ${activeSheet}`;

      if (totalPages > 1) {
        pagerWrap.replaceChildren(
          button('Prev', () => { pageIdx = Math.max(0, pageIdx - 1); renderGrid(); }, { size: 'sm', disabled: pageIdx === 0 }),
          el('span', { class: 'muted' }, `Page ${pageIdx + 1} / ${totalPages}`),
          button('Next', () => { pageIdx = Math.min(totalPages - 1, pageIdx + 1); renderGrid(); }, { size: 'sm', disabled: pageIdx >= totalPages - 1 }),
        );
      } else {
        pagerWrap.replaceChildren();
      }

      const tbl = el('table', { class: 'oas-table sql-grid' },
        el('thead', null, el('tr', null,
          el('th', { class: 'xlsx-rn' }, '#'),
          ...header.map((h, idx) => el('th', null,
            el('button', {
              type: 'button',
              class: 'sql-th-btn',
              onClick: () => {
                if (sortCol === idx) sortAsc = !sortAsc;
                else { sortCol = idx; sortAsc = true; }
                renderGrid();
              },
            }, h, sortCol === idx ? (sortAsc ? ' ▲' : ' ▼') : ''))))),
        el('tbody', null, ...slice.map(({ row, origIdx }) => el('tr', null,
          el('td', { class: 'xlsx-rn muted' }, String(origIdx)),
          ...Array.from({ length: colCount }, (_, cIdx) => {
            const cellEl = el('td', {
              contenteditable: 'true',
              spellcheck: 'false',
              class: 'xlsx-cell',
            }, normalizeCell(row[cIdx]));
            cellEl.addEventListener('blur', () => {
              const nextVal = cellEl.textContent ?? '';
              const numVal = Number(nextVal);
              row[cIdx] = nextVal !== '' && Number.isFinite(numVal) && String(numVal) === nextVal.trim() ? numVal : nextVal;
            });
            return cellEl;
          })))));

      tableHost.replaceChildren(tbl);
    }

    async function loadFile(file) {
      try {
        statusLeft.textContent = `Parsing ${file.name}...`;
        const XLSX = await getXlsx();
        const bytes = new Uint8Array(await file.arrayBuffer());
        const wb = XLSX.read(bytes, { type: 'array', cellDates: true });
        if (!wb.SheetNames.length) throw new Error('Workbook contains no sheets.');
        const nextSheets = {};
        for (const name of wb.SheetNames) {
          const aoa = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '' });
          nextSheets[name] = aoa.length ? aoa : [['Column 1']];
        }
        sheets = nextSheets;
        workbookName = file.name;
        activeSheet = wb.SheetNames[0];
        sortCol = -1;
        pageIdx = 0;
        renderTabs();
        renderGrid();
        toast(`Loaded ${file.name} (${wb.SheetNames.length} ${wb.SheetNames.length === 1 ? 'sheet' : 'sheets'})`);
      } catch (err) {
        toast(`Could not read spreadsheet: ${err.message}`, 'error');
        statusLeft.textContent = 'Parse error';
      }
    }

    function exportCsv() {
      const rows = getRows();
      const csv = rows.map((r) => r.map(csvCell).join(',')).join('\n');
      downloadText(csv, `${fileStem(activeSheet) || 'sheet'}.csv`, 'text/csv');
    }

    function exportJson() {
      const rows = getRows();
      if (rows.length < 2) return toast('Sheet needs at least one data row.', 'error');
      const header = rows[0].map((h, i) => normalizeCell(h) || `col_${i + 1}`);
      const objs = rows.slice(1).map((r) => {
        const o = {};
        header.forEach((h, i) => { o[h] = r[i] ?? ''; });
        return o;
      });
      downloadText(JSON.stringify(objs, null, 2), `${fileStem(activeSheet) || 'sheet'}.json`, 'application/json');
    }

    function exportMarkdown() {
      const md = toMarkdownTable(getRows());
      copyWithToast(md);
    }

    function exportSql() {
      downloadText(toSqlInserts(activeSheet, getRows()), `${fileStem(activeSheet) || 'sheet'}.sql`, 'text/plain');
    }

    async function downloadXlsx() {
      try {
        const XLSX = await getXlsx();
        const wb = XLSX.utils.book_new();
        for (const [name, rows] of Object.entries(sheets)) {
          const ws = XLSX.utils.aoa_to_sheet(rows);
          XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
        }
        const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
        download(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${fileStem(workbookName) || 'workbook'}.xlsx`);
        toast('Exported .xlsx workbook');
      } catch (err) {
        toast(err.message || 'XLSX export failed.', 'error');
      }
    }

    searchIn.addEventListener('input', () => { pageIdx = 0; renderGrid(); });

    const topBar = el('div', { class: 'studio__bar' },
      button('Open .xlsx / .xls / .ods', async () => {
        const fs = await pickFiles({ accept: '.xlsx,.xls,.ods,.csv,.tsv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel' });
        if (fs.length) await loadFile(fs[0]);
      }, { size: 'sm', icon: 'upload' }),
      button('Sample', () => {
        workbookName = 'sample-sales.xlsx';
        sheets = makeSampleSheets();
        activeSheet = Object.keys(sheets)[0];
        sortCol = -1;
        pageIdx = 0;
        renderTabs();
        renderGrid();
      }, { size: 'sm' }),
      button('Add row', () => {
        const rows = getRows();
        const cols = Math.max(rows[0]?.length || 1, 1);
        rows.push(Array(cols).fill(''));
        renderTabs();
        renderGrid();
      }, { size: 'sm', icon: 'plus' }),
      el('span', { class: 'toolbar__spacer' }),
      button('CSV', exportCsv, { size: 'sm', icon: 'download' }),
      button('JSON', exportJson, { size: 'sm', icon: 'download' }),
      button('Copy MD', exportMarkdown, { size: 'sm', icon: 'copy' }),
      button('SQL', exportSql, { size: 'sm', icon: 'code' }),
      button('Download .xlsx', downloadXlsx, { size: 'sm', variant: 'primary', icon: 'download' }),
    );

    const shell = el('div', { class: 'studio xlsx-studio' },
      topBar,
      tabsBar,
      el('div', { class: 'sql-result-bar' }, searchIn, metaLabel, el('span', { class: 'toolbar__spacer' }), pagerWrap),
      tableHost,
      el('div', { class: 'studio__foot' }, statusLeft, statusRight));

    root.append(stack(shell));

    if (ctx.files && ctx.files.length) loadFile(ctx.files[0]);
    else {
      renderTabs();
      renderGrid();
    }
  },
};
