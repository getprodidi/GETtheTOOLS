import { el } from '../lib/dom.js';
import { fileStem } from '../lib/format.js';
import { assetUrl, loadScript } from '../lib/vendor.js';
import {
  button, copyWithToast, download, downloadText, icon, pickFiles, stack, textInput, toast,
} from '../ui.js';

let sqlJsPromise = null;
function getSqlJs() {
  sqlJsPromise ??= loadScript('assets/vendor/sqljs/sql-wasm.js')
    .then(() => {
      if (typeof globalThis.initSqlJs !== 'function') throw new Error('SQLite WASM engine did not initialize.');
      return globalThis.initSqlJs({
        locateFile: (file) => assetUrl(`assets/vendor/sqljs/${file}`),
      });
    })
    .catch((err) => {
      sqlJsPromise = null;
      throw err;
    });
  return sqlJsPromise;
}

const SAMPLE_SQL = `
CREATE TABLE customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  city TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sku TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  price_usd REAL NOT NULL,
  stock INTEGER NOT NULL
);
CREATE TABLE orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  product_id INTEGER NOT NULL REFERENCES products(id),
  quantity INTEGER NOT NULL,
  status TEXT NOT NULL,
  ordered_at TEXT NOT NULL
);
INSERT INTO customers (name, email, city, created_at) VALUES
  ('Rina Pratama', 'rina@example.com', 'Jakarta', '2026-01-12'),
  ('Dito Wijaya', 'dito@example.com', 'Bandung', '2026-02-03'),
  ('Nadia Kusuma', 'nadia@example.com', 'Surabaya', '2026-02-19'),
  ('Fajar Hidayat', 'fajar@example.com', 'Yogyakarta', '2026-03-08'),
  ('Sari Lestari', 'sari@example.com', 'Bali', '2026-04-14');
INSERT INTO products (sku, title, category, price_usd, stock) VALUES
  ('KB-01', 'Mechanical Keyboard 75%', 'Peripherals', 89.00, 34),
  ('MS-02', 'Wireless Ergonomic Mouse', 'Peripherals', 49.50, 52),
  ('MN-03', '27-inch 4K IPS Monitor', 'Displays', 329.00, 14),
  ('HB-04', 'USB-C 8-in-1 Dock', 'Accessories', 42.00, 68),
  ('HD-05', 'NVMe 2TB External SSD', 'Storage', 149.00, 21);
INSERT INTO orders (customer_id, product_id, quantity, status, ordered_at) VALUES
  (1, 1, 1, 'paid', '2026-05-01'),
  (1, 4, 2, 'paid', '2026-05-01'),
  (2, 3, 1, 'shipped', '2026-05-04'),
  (3, 5, 1, 'paid', '2026-05-06'),
  (4, 2, 3, 'pending', '2026-05-09'),
  (5, 1, 2, 'shipped', '2026-05-11'),
  (2, 5, 1, 'paid', '2026-05-15');
`;

function csvCell(v) {
  if (v === null || v === undefined) return '';
  const s = v instanceof Uint8Array ? `<BLOB ${v.length}B>` : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function sqlLiteral(v) {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') return String(v);
  if (v instanceof Uint8Array) {
    return `X'${Array.from(v, (b) => b.toString(16).padStart(2, '0')).join('')}'`;
  }
  return `'${String(v).replace(/'/g, "''")}'`;
}

function formatCellValue(v) {
  if (v === null || v === undefined) return 'NULL';
  if (v instanceof Uint8Array) return `[BLOB ${v.length} bytes]`;
  return String(v);
}

export default {
  mount(root, ctx) {
    let SQL = null;
    let db = null;
    let dbName = 'sample-store.sqlite';
    let lastResult = null; // { columns, values, sql, ms }
    let activeTable = '';
    let sortCol = -1;
    let sortAsc = true;
    let pageIdx = 0;
    const PAGE_SIZE = 100;

    const schemaList = el('ul', { class: 'latex-list', 'aria-label': 'Database tables and views' });
    const ddlBox = el('pre', { class: 'sql-ddl', hidden: true });
    const queryEditor = el('textarea', {
      class: 'latex-textarea sql-editor',
      spellcheck: 'false',
      rows: '6',
      'aria-label': 'SQL query editor',
      placeholder: 'SELECT * FROM sqlite_master;',
    });
    queryEditor.value = `SELECT
  c.name AS customer,
  c.city,
  p.title AS product,
  o.quantity,
  ROUND(o.quantity * p.price_usd, 2) AS total_usd,
  o.status
FROM orders o
JOIN customers c ON c.id = o.customer_id
JOIN products p ON p.id = o.product_id
ORDER BY total_usd DESC;`;

    const errBanner = el('div', { class: 'mmd-error', hidden: true, role: 'alert' });
    const filterIn = textInput('', { placeholder: 'Filter visible rows...', 'aria-label': 'Filter query rows' });
    const resultInfo = el('span', { class: 'muted' }, 'Run a query to view results');
    const pagerWrap = el('div', { class: 'row' });
    const tableHost = el('div', { class: 'sql-table-wrap' });
    const statusLeft = el('span', { class: 'studio__foot-status' }, 'Initializing SQLite WASM...');
    const statusRight = el('span', null, 'SQLite 3 in WebAssembly · database stays on your device');

    async function ensureEngine() {
      if (!SQL) SQL = await getSqlJs();
      return SQL;
    }

    function refreshSchema() {
      if (!db) return;
      const items = [];
      try {
        const res = db.exec("SELECT type, name, sql FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%' ORDER BY type, name;");
        if (res.length) {
          for (const [type, name, ddl] of res[0].values) {
            let count = '';
            try {
              const cRes = db.exec(`SELECT COUNT(*) FROM "${String(name).replace(/"/g, '""')}";`);
              count = String(cRes[0]?.values?.[0]?.[0] ?? '');
            } catch { /* view or virtual table */ }
            items.push({ type, name: String(name), ddl: String(ddl || ''), count });
          }
        }
      } catch { /* empty */ }

      if (!items.length) {
        schemaList.replaceChildren(el('li', { class: 'latex-list__empty' }, 'No user tables yet. Run CREATE TABLE.'));
        ddlBox.hidden = true;
        return;
      }

      schemaList.replaceChildren(...items.map((it) => el('li', { class: `latex-list__row${activeTable === it.name ? ' is-active' : ''}` },
        el('button', {
          type: 'button',
          class: 'latex-list__btn',
          onClick: () => {
            activeTable = it.name;
            ddlBox.textContent = it.ddl || `-- ${it.type} ${it.name}`;
            ddlBox.hidden = !it.ddl;
            queryEditor.value = `SELECT * FROM "${it.name.replace(/"/g, '""')}" LIMIT 200;`;
            refreshSchema();
            runQuery();
          },
        },
        icon('table', 14),
        el('span', null, it.name),
        it.count !== '' && el('span', { class: 'latex-outline__ln' }, it.count)))));
    }

    function renderResults() {
      if (!lastResult || !lastResult.columns.length) {
        tableHost.replaceChildren(el('p', { class: 'muted sql-empty' }, lastResult ? 'Query executed successfully (0 columns returned).' : 'Run a SQL statement above.'));
        pagerWrap.replaceChildren();
        return;
      }
      const q = filterIn.value.trim().toLowerCase();
      let rows = lastResult.values;
      if (q) {
        rows = rows.filter((r) => r.some((cell) => formatCellValue(cell).toLowerCase().includes(q)));
      }
      if (sortCol >= 0 && sortCol < lastResult.columns.length) {
        const dir = sortAsc ? 1 : -1;
        rows = [...rows].sort((a, b) => {
          const av = a[sortCol];
          const bv = b[sortCol];
          if (av === bv) return 0;
          if (av === null || av === undefined) return 1;
          if (bv === null || bv === undefined) return -1;
          if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
          return String(av).localeCompare(String(bv)) * dir;
        });
      }

      const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
      if (pageIdx >= totalPages) pageIdx = totalPages - 1;
      const start = pageIdx * PAGE_SIZE;
      const slice = rows.slice(start, start + PAGE_SIZE);

      resultInfo.textContent = `${rows.length} ${rows.length === 1 ? 'row' : 'rows'} · ${lastResult.columns.length} columns · ${lastResult.ms} ms`;

      if (totalPages > 1) {
        pagerWrap.replaceChildren(
          button('Prev', () => { pageIdx = Math.max(0, pageIdx - 1); renderResults(); }, { size: 'sm', disabled: pageIdx === 0 }),
          el('span', { class: 'muted' }, `Page ${pageIdx + 1} / ${totalPages}`),
          button('Next', () => { pageIdx = Math.min(totalPages - 1, pageIdx + 1); renderResults(); }, { size: 'sm', disabled: pageIdx >= totalPages - 1 }),
        );
      } else {
        pagerWrap.replaceChildren();
      }

      const tbl = el('table', { class: 'oas-table sql-grid' },
        el('thead', null, el('tr', null, ...lastResult.columns.map((col, idx) => el('th', null,
          el('button', {
            type: 'button',
            class: 'sql-th-btn',
            onClick: () => {
              if (sortCol === idx) sortAsc = !sortAsc;
              else { sortCol = idx; sortAsc = true; }
              renderResults();
            },
          }, col, sortCol === idx ? (sortAsc ? ' ▲' : ' ▼') : ''))))),
        el('tbody', null, ...slice.map((row) => el('tr', null, ...row.map((val) => el('td', {
          class: val === null ? 'is-null' : '',
          title: formatCellValue(val),
        }, formatCellValue(val)))))));
      tableHost.replaceChildren(tbl);
    }

    function runQuery() {
      if (!db) return;
      const sql = queryEditor.value.trim();
      if (!sql) return;
      const t0 = performance.now();
      try {
        const sets = db.exec(sql);
        const ms = Math.max(1, Math.round(performance.now() - t0));
        errBanner.hidden = true;
        sortCol = -1;
        pageIdx = 0;
        if (sets.length) {
          const last = sets[sets.length - 1];
          lastResult = { columns: last.columns, values: last.values, sql, ms };
        } else {
          const modified = db.getRowsModified();
          lastResult = { columns: [], values: [], sql, ms };
          resultInfo.textContent = `Statement executed (${modified} rows modified · ${ms} ms)`;
        }
        refreshSchema();
        renderResults();
        statusLeft.textContent = `${dbName} · executed in ${ms} ms`;
      } catch (err) {
        errBanner.textContent = `SQLite error: ${err.message}`;
        errBanner.hidden = false;
        statusLeft.textContent = 'Query error';
      }
    }

    async function loadSampleDb() {
      const eng = await ensureEngine();
      db?.close();
      db = new eng.Database();
      db.run(SAMPLE_SQL);
      dbName = 'sample-store.sqlite';
      activeTable = '';
      ddlBox.hidden = true;
      refreshSchema();
      runQuery();
    }

    async function loadEmptyDb() {
      const eng = await ensureEngine();
      db?.close();
      db = new eng.Database();
      dbName = 'untitled.sqlite';
      activeTable = '';
      ddlBox.hidden = true;
      queryEditor.value = 'CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT);\nINSERT INTO notes (body) VALUES (\'Hello local SQLite\');\nSELECT * FROM notes;';
      refreshSchema();
      runQuery();
      toast('Created new in-memory SQLite database');
    }

    async function loadFile(file) {
      try {
        const eng = await ensureEngine();
        const bytes = new Uint8Array(await file.arrayBuffer());
        const nextDb = new eng.Database(bytes);
        // Validate readable sqlite header by querying sqlite_master
        const tables = nextDb.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name LIMIT 1;");
        db?.close();
        db = nextDb;
        dbName = file.name;
        const firstTbl = tables[0]?.values?.[0]?.[0];
        activeTable = firstTbl ? String(firstTbl) : '';
        queryEditor.value = firstTbl
          ? `SELECT * FROM "${String(firstTbl).replace(/"/g, '""')}" LIMIT 200;`
          : 'SELECT type, name, tbl_name FROM sqlite_master;';
        refreshSchema();
        runQuery();
        toast(`Opened ${file.name}`);
      } catch (err) {
        errBanner.textContent = `Could not open "${file.name}": ${err.message}`;
        errBanner.hidden = false;
      }
    }

    function exportCsv() {
      if (!lastResult?.columns.length) return toast('No query result to export.', 'error');
      const lines = [
        lastResult.columns.map(csvCell).join(','),
        ...lastResult.values.map((r) => r.map(csvCell).join(',')),
      ];
      downloadText(lines.join('\n'), `${fileStem(dbName) || 'query'}.csv`, 'text/csv');
    }

    function exportJson() {
      if (!lastResult?.columns.length) return toast('No query result to export.', 'error');
      const rows = lastResult.values.map((r) => {
        const obj = {};
        lastResult.columns.forEach((c, i) => { obj[c] = r[i] instanceof Uint8Array ? formatCellValue(r[i]) : r[i]; });
        return obj;
      });
      downloadText(JSON.stringify(rows, null, 2), `${fileStem(dbName) || 'query'}.json`, 'application/json');
    }

    function exportSqlInserts() {
      if (!lastResult?.columns.length) return toast('No query result to export.', 'error');
      const tbl = activeTable || 'exported_rows';
      const cols = lastResult.columns.map((c) => `"${c.replace(/"/g, '""')}"`).join(', ');
      const lines = lastResult.values.map((r) => `INSERT INTO "${tbl.replace(/"/g, '""')}" (${cols}) VALUES (${r.map(sqlLiteral).join(', ')});`);
      downloadText(lines.join('\n') + '\n', `${tbl}.sql`, 'text/plain');
    }

    function downloadDbFile() {
      if (!db) return;
      const bytes = db.export();
      download(new Blob([bytes], { type: 'application/x-sqlite3' }), dbName.endsWith('.sqlite') || dbName.endsWith('.db') ? dbName : `${dbName}.sqlite`);
      toast(`Downloaded ${dbName}`);
    }

    queryEditor.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        runQuery();
      }
    });
    filterIn.addEventListener('input', () => { pageIdx = 0; renderResults(); });

    const topBar = el('div', { class: 'studio__bar' },
      button('Open .sqlite / .db', async () => {
        const fs = await pickFiles({ accept: '.sqlite,.sqlite3,.db,.s3db,*/*' });
        if (fs.length) await loadFile(fs[0]);
      }, { size: 'sm', icon: 'upload' }),
      button('Sample DB', loadSampleDb, { size: 'sm' }),
      button('New DB', loadEmptyDb, { size: 'sm', icon: 'plus' }),
      el('span', { class: 'toolbar__spacer' }),
      button('CSV', exportCsv, { size: 'sm', icon: 'download' }),
      button('JSON', exportJson, { size: 'sm', icon: 'download' }),
      button('SQL', exportSqlInserts, { size: 'sm', icon: 'code' }),
      button('Save .sqlite', downloadDbFile, { size: 'sm', icon: 'download' }),
      button('Run SQL', runQuery, { size: 'sm', variant: 'primary', icon: 'play', title: 'Run query (Ctrl+Enter)' }),
    );

    const snippets = [
      ['Schema', 'SELECT type, name, sql FROM sqlite_master WHERE name NOT LIKE \'sqlite_%\';'],
      ['Summary', 'SELECT status, COUNT(*) AS orders, ROUND(SUM(o.quantity * p.price_usd), 2) AS revenue FROM orders o JOIN products p ON p.id = o.product_id GROUP BY status;'],
    ];

    const mainPane = el('div', { class: 'sql-main' },
      el('div', { class: 'sql-query-bar' },
        el('span', { class: 'muted' }, 'Ctrl+Enter to run'),
        ...snippets.map(([lbl, q]) => button(lbl, () => { queryEditor.value = q; runQuery(); }, { size: 'sm' })),
        button('Copy SQL', () => copyWithToast(queryEditor.value), { size: 'sm', icon: 'copy' })),
      queryEditor,
      errBanner,
      el('div', { class: 'sql-result-bar' }, filterIn, resultInfo, el('span', { class: 'toolbar__spacer' }), pagerWrap),
      tableHost);

    const sidePane = el('aside', { class: 'sql-sidebar', 'aria-label': 'SQLite schema explorer' },
      el('div', { class: 'latex-side-head' }, el('span', null, 'Tables & Views')),
      schemaList,
      ddlBox);

    const grid = el('div', { class: 'sql-ide' }, sidePane, mainPane);
    const shell = el('div', { class: 'studio sql-studio' },
      topBar,
      grid,
      el('div', { class: 'studio__foot' }, statusLeft, statusRight));

    root.append(stack(shell));

    if (ctx.files && ctx.files.length) loadFile(ctx.files[0]);
    else loadSampleDb();

    return () => {
      db?.close();
      db = null;
    };
  },
};
