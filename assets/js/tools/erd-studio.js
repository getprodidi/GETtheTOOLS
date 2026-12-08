import { el } from '../lib/dom.js';
import { SAMPLE_DBML, emitSqlDdl, layoutSchema, parseSchema, renderErdSvg } from '../lib/erd.js';
import { go, href } from '../app/nav.js';
import { state } from '../app/state.js';
import {
  button, copyWithToast, download, downloadText, pickFiles, select, textarea, toast,
} from '../ui.js';

const STORAGE_KEY = 'getthetools:erd-studio:v1';

const SAMPLE_SQL = `CREATE TABLE customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  company TEXT NOT NULL
);

CREATE TABLE orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  total_cents INTEGER NOT NULL,
  status TEXT DEFAULT 'pending'
);

CREATE TABLE order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id),
  sku TEXT NOT NULL,
  qty INTEGER NOT NULL
);`;

export default {
  mount(root, ctx = {}) {
    let source = ctx.text?.trim() || localStorage.getItem(STORAGE_KEY) || SAMPLE_DBML;
    let dialect = 'postgres';
    let positions = {};
    let zoom = 1;
    let lastSchema = { format: 'dbml', tables: [], refs: [] };
    let lastSvg = '';
    let dragTable = null;
    let dragOffset = { x: 0, y: 0 };

    const statusEl = el('div', { class: 'tool-status' });
    const stageEl = el('div', { class: 'erd-stage', 'aria-label': 'Interactive entity relationship diagram' });
    const ddlOut = el('pre', { class: 'output', style: 'max-height:14rem;margin:10px 12px 12px;' });

    const editor = textarea({
      value: source,
      rows: 18,
      mono: true,
      placeholder: 'Write DBML tables or paste CREATE TABLE SQL...',
      'aria-label': 'DBML or SQL schema editor',
      onInput: (e) => {
        source = e.target.value;
        try { localStorage.setItem(STORAGE_KEY, source); } catch {}
        rebuild();
      },
    });
    editor.classList.add('latex-textarea');

    const dialectSel = select(
      [['postgres', 'PostgreSQL DDL'], ['mysql', 'MySQL DDL'], ['sqlite', 'SQLite DDL']],
      dialect,
      (val) => { dialect = val; updateDdl(); },
      { 'aria-label': 'SQL export dialect' },
    );

    function updateDdl() {
      ddlOut.textContent = lastSchema.tables.length
        ? emitSqlDdl(lastSchema, dialect)
        : '-- Add at least one Table or CREATE TABLE block to generate SQL DDL.';
    }

    function renderCanvas() {
      const nodes = layoutSchema(lastSchema.tables, positions);
      for (const n of nodes) positions[n.table.name] = { x: n.x, y: n.y };
      const dark = document.documentElement.dataset.theme !== 'light';
      lastSvg = renderErdSvg(nodes, lastSchema.refs, { dark });
      stageEl.innerHTML = lastSvg;
      const svgEl = stageEl.querySelector('svg');
      if (svgEl) {
        svgEl.style.transform = `scale(${zoom})`;
        svgEl.style.transformOrigin = '0 0';
      }
    }

    function rebuild() {
      try {
        lastSchema = parseSchema(source);
        renderCanvas();
        updateDdl();
        statusEl.textContent = lastSchema.tables.length
          ? `Parsed ${lastSchema.tables.length} table(s) and ${lastSchema.refs.length} relationship(s) (${lastSchema.format.toUpperCase()}). Drag table cards to rearrange.`
          : 'No tables found yet. Define a DBML "Table name { ... }" or SQL "CREATE TABLE ...;" block.';
        statusEl.className = 'tool-status';
      } catch (err) {
        statusEl.textContent = err.message;
        statusEl.className = 'tool-status is-error';
      }
    }

    stageEl.addEventListener('pointerdown', (e) => {
      const nodeG = e.target.closest('.erd-node');
      if (!nodeG) return;
      const name = nodeG.getAttribute('data-table');
      if (!name || !positions[name]) return;
      dragTable = name;
      const rect = stageEl.getBoundingClientRect();
      const sx = (e.clientX - rect.left + stageEl.scrollLeft) / zoom;
      const sy = (e.clientY - rect.top + stageEl.scrollTop) / zoom;
      dragOffset = { x: sx - positions[name].x, y: sy - positions[name].y };
      stageEl.setPointerCapture(e.pointerId);
    });

    stageEl.addEventListener('pointermove', (e) => {
      if (!dragTable) return;
      const rect = stageEl.getBoundingClientRect();
      const sx = (e.clientX - rect.left + stageEl.scrollLeft) / zoom;
      const sy = (e.clientY - rect.top + stageEl.scrollTop) / zoom;
      positions[dragTable] = {
        x: Math.max(12, Math.round(sx - dragOffset.x)),
        y: Math.max(12, Math.round(sy - dragOffset.y)),
      };
      renderCanvas();
    });

    stageEl.addEventListener('pointerup', () => { dragTable = null; });

    function exportPng() {
      const blob = new Blob([lastSvg], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.width * 2;
        c.height = img.height * 2;
        const g = c.getContext('2d');
        g.scale(2, 2);
        g.drawImage(img, 0, 0);
        URL.revokeObjectURL(url);
        c.toBlob((png) => {
          if (png) { download(png, 'erd-diagram.png'); toast('Exported PNG diagram'); }
        }, 'image/png');
      };
      img.onerror = () => { URL.revokeObjectURL(url); toast('PNG export failed', 'error'); };
      img.src = url;
    }

    function openInSqlite() {
      const sql = emitSqlDdl(lastSchema, 'sqlite');
      if (!sql.trim()) return toast('Add tables before sending to SQLite Studio', 'error');
      state.setText(sql);
      go(href('tools/sqlite-studio/'));
    }

    const topBar = el('div', { class: 'studio__bar' },
      button('Sample DBML', () => { positions = {}; source = SAMPLE_DBML; editor.value = source; rebuild(); }, { size: 'sm' }),
      button('Sample SQL', () => { positions = {}; source = SAMPLE_SQL; editor.value = source; rebuild(); }, { size: 'sm' }),
      button('Open file', async () => {
        const [f] = await pickFiles({ accept: '.dbml,.sql,.txt,text/*' });
        if (!f) return;
        source = await f.text();
        editor.value = source;
        positions = {};
        rebuild();
      }, { size: 'sm', icon: 'upload' }),
      button('Auto layout', () => { positions = {}; renderCanvas(); toast('Reset layout'); }, { size: 'sm' }),
      button('Zoom -', () => { zoom = Math.max(0.5, Number((zoom - 0.1).toFixed(2))); renderCanvas(); }, { size: 'sm' }),
      button('Zoom +', () => { zoom = Math.min(1.6, Number((zoom + 0.1).toFixed(2))); renderCanvas(); }, { size: 'sm' }),
      dialectSel,
      button('Copy SQL', () => copyWithToast(ddlOut.textContent), { size: 'sm', icon: 'copy' }),
      button('SVG', () => { downloadText(lastSvg, 'erd-diagram.svg', 'image/svg+xml;charset=utf-8'); toast('Exported SVG'); }, { size: 'sm', icon: 'download' }),
      button('PNG', exportPng, { size: 'sm', icon: 'download' }),
      button('Run in SQLite Studio', openInSqlite, { variant: 'primary', size: 'sm' }),
    );

    const ide = el('div', { class: 'mmd-ide' },
      el('div', { class: 'latex-editor-pane' },
        el('div', { class: 'latex-editor-head' }, el('span', { class: 'latex-editor__file' }, 'schema.dbml / schema.sql')),
        el('div', { class: 'latex-editor-body' }, editor),
      ),
      el('div', { class: 'latex-preview-pane' },
        el('div', { class: 'latex-preview-head' }, el('span', { class: 'latex-editor__file' }, 'Interactive ER Diagram (drag tables to position)')),
        stageEl,
        ddlOut,
      ),
    );

    const shell = el('div', { class: 'studio' }, topBar, ide);
    root.replaceChildren(el('div', { class: 'stack' }, shell, statusEl));

    if (ctx.files?.[0]) {
      ctx.files[0].text().then((t) => { source = t; editor.value = t; positions = {}; rebuild(); }).catch(() => {});
    }
    rebuild();

    const themeObs = new MutationObserver(renderCanvas);
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => themeObs.disconnect();
  },
};
