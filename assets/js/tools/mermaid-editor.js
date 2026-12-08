import { el } from '../lib/dom.js';
import { clamp, fileStem } from '../lib/format.js';
import { getPdfLib } from '../lib/pdf.js';
import { loadScript } from '../lib/vendor.js';
import {
  button, checkbox, copyWithToast, download, downloadText, icon, pickFiles, select, stack, toast,
} from '../ui.js';

const STORAGE_KEY = 'getthetools:mermaid-studio:v1';

const MERMAID_TEMPLATES = [
  {
    id: 'flowchart',
    label: 'Flowchart',
    code: `flowchart TD
    A[User Request] --> B{Authenticated?}
    B -->|Yes| C[Validate Payload]
    B -->|No| D[Return 401 Unauthorized]
    C --> E{Valid?}
    E -->|Yes| F[(Write to Database)]
    E -->|No| G[Return 422 Errors]
    F --> H[Publish Event]
    H --> I[Return 200 OK]`,
  },
  {
    id: 'sequence',
    label: 'Sequence',
    code: `sequenceDiagram
    autonumber
    actor User
    participant Web as Web Client
    participant API as API Gateway
    participant DB as Primary DB

    User->>Web: Submit checkout form
    Web->>API: POST /orders (Idempotency-Key)
    API->>DB: BEGIN TRANSACTION
    DB-->>API: Order #4821 committed
    API-->>Web: 201 Created
    Web-->>User: Show receipt`,
  },
  {
    id: 'er',
    label: 'ER Diagram',
    code: `erDiagram
    CUSTOMER ||--o{ ORDER : places
    ORDER ||--|{ LINE_ITEM : contains
    PRODUCT ||--o{ LINE_ITEM : referenced_by
    CUSTOMER {
        uuid id PK
        string email UK
        string full_name
    }
    ORDER {
        uuid id PK
        uuid customer_id FK
        string status
        timestamp created_at
    }
    PRODUCT {
        uuid id PK
        string sku UK
        int price_cents
    }`,
  },
  {
    id: 'gantt',
    label: 'Gantt Chart',
    code: `gantt
    title Q3 Product Release Roadmap
    dateFormat YYYY-MM-DD
    section Discovery
    User interviews       :done,    d1, 2026-07-01, 7d
    Technical spec        :done,    d2, after d1, 5d
    section Implementation
    Core engine           :active,  i1, after d2, 12d
    Mobile polish         :         i2, after i1, 7d
    section Launch
    Security & QA audit   :         l1, after i2, 5d
    Production rollout    :milestone, l2, after l1, 1d`,
  },
  {
    id: 'class',
    label: 'Class Diagram',
    code: `classDiagram
    class Document {
        +string id
        +string title
        +Date updatedAt
        +exportPdf() Blob
    }
    class Workspace {
        +string name
        +Document[] items
        +add(doc) void
    }
    class Exporter {
        <<interface>>
        +render(doc) Uint8Array
    }
    Workspace "1" *-- "*" Document
    Document ..> Exporter : uses`,
  },
  {
    id: 'state',
    label: 'State Machine',
    code: `stateDiagram-v2
    [*] --> Draft
    Draft --> InReview : submit
    InReview --> ChangesRequested : reject
    ChangesRequested --> InReview : resubmit
    InReview --> Approved : approve
    Approved --> Published : deploy
    Published --> [*]`,
  },
  {
    id: 'mindmap',
    label: 'Mindmap',
    code: `mindmap
  root((Local Web App))
    Privacy
      Zero uploads
      Browser WASM
      Offline cache
    Performance
      Static HTML
      Lazy modules
      HTTP/2 gzip
    UX
      Responsive mobile
      Keyboard shortcuts
      Dark and light themes`,
  },
  {
    id: 'pie',
    label: 'Pie Chart',
    code: `pie showData
    title Traffic Sources Breakdown
    "Organic Search" : 48
    "Direct Visits" : 24
    "Social & Community" : 18
    "Referrals" : 10`,
  },
];

const SNIPPETS = [
  ['Node', 'A[Label] --> B[Next]'],
  ['Decision', 'B{Condition?} -->|Yes| C[Path A]\nB -->|No| D[Path B]'],
  ['Subgraph', 'subgraph Service\n  S1[Worker] --> S2[(Cache)]\nend'],
  ['Actor', 'actor User\nUser->>API: Request'],
  ['Note', 'Note right of API: Runs locally'],
];

let mermaidPromise = null;
function getMermaid() {
  mermaidPromise ??= loadScript('assets/vendor/mermaid/mermaid.min.js')
    .then(() => {
      if (!globalThis.mermaid) throw new Error('Mermaid diagram engine did not initialize.');
      return globalThis.mermaid;
    })
    .catch((err) => {
      mermaidPromise = null;
      throw err;
    });
  return mermaidPromise;
}

function loadSaved() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (raw && typeof raw.code === 'string') return raw;
  } catch { /* ignore */ }
  return {
    name: 'diagram',
    code: MERMAID_TEMPLATES[0].code,
    theme: 'default',
    bg: 'white',
    scale: 2,
  };
}

function saveState(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch { /* ignore */ }
}

function svgDimensions(svgEl) {
  const vb = svgEl.viewBox?.baseVal;
  if (vb && vb.width > 0 && vb.height > 0) {
    return { width: Math.ceil(vb.width), height: Math.ceil(vb.height) };
  }
  const attrW = parseFloat(svgEl.getAttribute('width') || '0');
  const attrH = parseFloat(svgEl.getAttribute('height') || '0');
  if (attrW > 0 && attrH > 0) return { width: Math.ceil(attrW), height: Math.ceil(attrH) };
  const rect = svgEl.getBoundingClientRect();
  return {
    width: Math.max(320, Math.ceil(rect.width || 800)),
    height: Math.max(200, Math.ceil(rect.height || 500)),
  };
}

function serializeSvgClean(svgEl) {
  const clone = svgEl.cloneNode(true);
  const { width, height } = svgDimensions(svgEl);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  if (!clone.getAttribute('viewBox')) clone.setAttribute('viewBox', `0 0 ${width} ${height}`);
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  return { svgText: new XMLSerializer().serializeToString(clone), width, height };
}

async function svgToPngBlob(svgEl, { scale = 2, bg = 'white' } = {}) {
  const { svgText, width, height } = serializeSvgClean(svgEl);
  const pad = 24;
  const outW = Math.ceil((width + pad * 2) * scale);
  const outH = Math.ceil((height + pad * 2) * scale);
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (bg === 'white') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outW, outH);
  } else if (bg === 'dark') {
    ctx.fillStyle = '#111318';
    ctx.fillRect(0, 0, outW, outH);
  }
  const img = new Image();
  const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = () => reject(new Error('Could not rasterize Mermaid SVG.'));
    img.src = dataUrl;
  });
  ctx.drawImage(img, pad * scale, pad * scale, width * scale, height * scale);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG export failed.'))), 'image/png');
  });
}

export default {
  mount(root, ctx) {
    const saved = loadSaved();
    if (ctx.text && ctx.text.trim()) saved.code = ctx.text;

    let mermaidRef = null;
    let renderSeq = 0;
    let renderTimer = null;
    let autoRender = true;
    let zoomPct = 100;
    let panX = 0;
    let panY = 0;
    let dragging = false;
    let dragStart = null;
    let mobilePane = 'editor';
    let lastSvgEl = null;
    let lastSvgText = '';

    const gutter = el('div', { class: 'latex-gutter', 'aria-hidden': 'true' });
    const editor = el('textarea', {
      class: 'latex-textarea',
      spellcheck: 'false',
      'aria-label': 'Mermaid diagram source',
      placeholder: 'Write Mermaid diagram syntax here...',
    });
    editor.value = saved.code;

    const errBanner = el('div', { class: 'mmd-error', hidden: true, role: 'alert' });
    const canvasWrap = el('div', { class: 'mmd-canvas-inner' });
    const previewStage = el('div', { class: 'mmd-stage', 'data-bg': saved.bg || 'white' }, canvasWrap);
    const zoomLabel = el('span', { class: 'studio__zoom-val' }, '100%');
    const statusLeft = el('span', { class: 'studio__foot-status' }, 'Ready');
    const statusRight = el('span', null, 'Runs locally in this browser · nothing uploaded');

    const themeSel = select(
      [
        ['default', 'Theme: Default'],
        ['dark', 'Theme: Dark'],
        ['forest', 'Theme: Forest'],
        ['neutral', 'Theme: Neutral'],
        ['base', 'Theme: Base'],
      ],
      saved.theme || 'default',
      (val) => {
        saved.theme = val;
        if (val === 'dark' && saved.bg === 'white') {
          saved.bg = 'dark';
          bgSel.value = 'dark';
          previewStage.dataset.bg = 'dark';
        } else if (val !== 'dark' && saved.bg === 'dark') {
          saved.bg = 'white';
          bgSel.value = 'white';
          previewStage.dataset.bg = 'white';
        }
        saveState(saved);
        renderNow();
      },
      { 'aria-label': 'Diagram theme' },
    );

    const bgSel = select(
      [
        ['white', 'BG: White'],
        ['dark', 'BG: Dark'],
        ['transparent', 'BG: Transparent'],
      ],
      saved.bg || 'white',
      (val) => {
        saved.bg = val;
        previewStage.dataset.bg = val;
        saveState(saved);
      },
      { 'aria-label': 'Export background' },
    );

    const scaleSel = select(
      [['1', 'PNG 1x'], ['2', 'PNG 2x'], ['3', 'PNG 3x']],
      String(saved.scale || 2),
      (val) => {
        saved.scale = Number(val);
        saveState(saved);
      },
      { 'aria-label': 'PNG export scale' },
    );

    const tplSel = select(
      [['', 'Load template...'], ...MERMAID_TEMPLATES.map((t) => [t.id, t.label])],
      '',
      (val) => {
        const found = MERMAID_TEMPLATES.find((t) => t.id === val);
        if (!found) return;
        editor.value = found.code;
        saved.code = found.code;
        saved.name = found.id;
        saveState(saved);
        updateGutter();
        resetView();
        renderNow();
        tplSel.value = '';
        toast(`Loaded ${found.label} template`);
      },
      { 'aria-label': 'Diagram templates' },
    );

    function updateGutter() {
      const count = editor.value.split('\n').length;
      const lines = [];
      for (let i = 1; i <= count; i += 1) lines.push(String(i));
      gutter.textContent = lines.join('\n');
    }

    function applyTransform() {
      const s = zoomPct / 100;
      canvasWrap.style.transform = `translate(${panX}px, ${panY}px) scale(${s})`;
      zoomLabel.textContent = `${zoomPct}%`;
    }

    function resetView() {
      zoomPct = 100;
      panX = 0;
      panY = 0;
      applyTransform();
    }

    async function renderNow() {
      const seq = ++renderSeq;
      const t0 = performance.now();
      const src = editor.value.trim();
      if (!src) {
        canvasWrap.replaceChildren(el('p', { class: 'muted' }, 'Write Mermaid syntax on the left to render a diagram.'));
        errBanner.hidden = true;
        lastSvgEl = null;
        lastSvgText = '';
        statusLeft.textContent = 'Empty diagram';
        return;
      }

      if (!mermaidRef) {
        statusLeft.textContent = 'Loading local Mermaid engine...';
        try {
          mermaidRef = await getMermaid();
        } catch (err) {
          errBanner.textContent = err.message;
          errBanner.hidden = false;
          statusLeft.textContent = 'Engine load error';
          return;
        }
      }
      if (seq !== renderSeq) return;

      try {
        mermaidRef.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: saved.theme || 'default',
          flowchart: { htmlLabels: false },
        });
        const id = `mmd-svg-${Date.now()}-${seq}`;
        const { svg } = await mermaidRef.render(id, src);
        if (seq !== renderSeq) return;
        const holder = el('div', { class: 'mmd-svg-host' });
        holder.innerHTML = svg;
        const svgNode = holder.querySelector('svg');
        if (svgNode) {
          const { svgText, width, height } = serializeSvgClean(svgNode);
          svgNode.setAttribute('width', String(width));
          svgNode.setAttribute('height', String(height));
          svgNode.style.maxWidth = 'none';
          svgNode.style.width = `${width}px`;
          svgNode.style.height = `${height}px`;
          lastSvgEl = svgNode;
          lastSvgText = svgText;
          const ms = Math.max(1, Math.round(performance.now() - t0));
          statusLeft.textContent = `${width} x ${height} px · rendered in ${ms} ms`;
        }
        canvasWrap.replaceChildren(holder);
        errBanner.hidden = true;
      } catch (err) {
        if (seq !== renderSeq) return;
        const msg = String(err?.str || err?.message || err || 'Syntax error').replace(/\s+/g, ' ').trim();
        errBanner.textContent = `Mermaid syntax error: ${msg}`;
        errBanner.hidden = false;
        statusLeft.textContent = 'Syntax error';
      }
    }

    function scheduleRender() {
      if (!autoRender) return;
      clearTimeout(renderTimer);
      renderTimer = setTimeout(renderNow, 220);
    }

    function insertSnippet(snippet) {
      const start = editor.selectionStart;
      const end = editor.selectionEnd;
      const prefix = start > 0 && editor.value[start - 1] !== '\n' ? '\n' : '';
      editor.setRangeText(`${prefix}${snippet}\n`, start, end, 'end');
      editor.focus();
      saved.code = editor.value;
      saveState(saved);
      updateGutter();
      scheduleRender();
    }

    editor.addEventListener('input', () => {
      saved.code = editor.value;
      saveState(saved);
      updateGutter();
      scheduleRender();
    });
    editor.addEventListener('scroll', () => { gutter.scrollTop = editor.scrollTop; });
    editor.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        const s = editor.selectionStart;
        editor.setRangeText('  ', s, editor.selectionEnd, 'end');
        saved.code = editor.value;
        saveState(saved);
        updateGutter();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        renderNow();
      }
    });

    // Pointer pan + wheel zoom on preview stage
    previewStage.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      dragging = true;
      dragStart = { x: e.clientX - panX, y: e.clientY - panY };
      previewStage.setPointerCapture(e.pointerId);
      previewStage.classList.add('is-grabbing');
    });
    previewStage.addEventListener('pointermove', (e) => {
      if (!dragging || !dragStart) return;
      panX = e.clientX - dragStart.x;
      panY = e.clientY - dragStart.y;
      applyTransform();
    });
    const endDrag = () => {
      dragging = false;
      previewStage.classList.remove('is-grabbing');
    };
    previewStage.addEventListener('pointerup', endDrag);
    previewStage.addEventListener('pointercancel', endDrag);
    previewStage.addEventListener('wheel', (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoomPct = clamp(zoomPct + (e.deltaY < 0 ? 15 : -15), 40, 260);
      applyTransform();
    }, { passive: false });

    async function exportPng() {
      if (!lastSvgEl) return toast('Render a diagram first.', 'error');
      try {
        const blob = await svgToPngBlob(lastSvgEl, { scale: saved.scale || 2, bg: saved.bg || 'white' });
        download(blob, `${fileStem(saved.name) || 'diagram'}.png`);
        toast('PNG exported');
      } catch (err) {
        toast(err.message || 'PNG export failed.', 'error');
      }
    }

    async function exportPdf() {
      if (!lastSvgEl) return toast('Render a diagram first.', 'error');
      try {
        const pngBlob = await svgToPngBlob(lastSvgEl, { scale: 2, bg: saved.bg === 'dark' ? 'dark' : 'white' });
        const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
        const { PDFDocument } = await getPdfLib();
        const pdfDoc = await PDFDocument.create();
        const img = await pdfDoc.embedPng(pngBytes);
        const pageW = Math.max(595.28, img.width / 2 + 48);
        const pageH = Math.max(420, img.height / 2 + 48);
        const page = pdfDoc.addPage([pageW, pageH]);
        const drawW = img.width / 2;
        const drawH = img.height / 2;
        page.drawImage(img, { x: (pageW - drawW) / 2, y: (pageH - drawH) / 2, width: drawW, height: drawH });
        const bytes = await pdfDoc.save();
        download(new Blob([bytes], { type: 'application/pdf' }), `${fileStem(saved.name) || 'diagram'}.pdf`);
        toast('PDF exported');
      } catch (err) {
        toast(err.message || 'PDF export failed.', 'error');
      }
    }

    async function openFile() {
      const files = await pickFiles({ accept: '.mmd,.mermaid,.md,.txt,text/*' });
      if (!files.length) return;
      const f = files[0];
      saved.name = fileStem(f.name) || 'diagram';
      saved.code = await f.text();
      editor.value = saved.code;
      saveState(saved);
      updateGutter();
      resetView();
      renderNow();
      toast(`Loaded ${f.name}`);
    }

    const paneBtns = new Map();
    const paneSwitch = el('div', { class: 'segmented mmd-pane-switch', role: 'tablist', 'aria-label': 'Workspace view' },
      [['editor', 'Code'], ['preview', 'Diagram']].map(([id, label]) => {
        const lbl = el('label', null,
          el('input', {
            type: 'radio',
            name: 'mmd-pane',
            value: id,
            checked: id === mobilePane,
            onChange: () => {
              mobilePane = id;
              ideGrid.dataset.mobilePane = id;
            },
          }),
          el('span', null, label));
        paneBtns.set(id, lbl.querySelector('input'));
        return lbl;
      }));

    const topBar = el('div', { class: 'studio__bar' },
      tplSel,
      themeSel,
      bgSel,
      scaleSel,
      button('Open', openFile, { size: 'sm', icon: 'upload' }),
      el('span', { class: 'toolbar__spacer' }),
      checkbox('Auto', autoRender, (on) => { autoRender = on; if (on) renderNow(); }),
      button('Render', renderNow, { size: 'sm', icon: 'play' }),
      button('Copy SVG', () => (lastSvgText ? copyWithToast(lastSvgText) : toast('Nothing rendered yet.', 'error')), { size: 'sm', icon: 'copy' }),
      button('SVG', () => (lastSvgText ? downloadText(lastSvgText, `${fileStem(saved.name) || 'diagram'}.svg`, 'image/svg+xml') : toast('Nothing rendered yet.', 'error')), { size: 'sm', icon: 'download' }),
      button('PDF', exportPdf, { size: 'sm', icon: 'fileText' }),
      button('Download PNG', exportPng, { size: 'sm', variant: 'primary', icon: 'download' }),
    );

    const snippetBar = el('div', { class: 'mmd-snippets', 'aria-label': 'Quick syntax snippets' },
      el('span', { class: 'muted' }, 'Insert:'),
      ...SNIPPETS.map(([lbl, code]) => button(lbl, () => insertSnippet(code), { size: 'sm' })),
      button('Copy code', () => copyWithToast(editor.value), { size: 'sm', icon: 'copy' }),
    );

    const editorPane = el('section', { class: 'latex-editor-pane', 'aria-label': 'Mermaid editor' },
      snippetBar,
      el('div', { class: 'latex-editor-body' }, gutter, editor));

    const previewPane = el('section', { class: 'latex-preview-pane', 'aria-label': 'Diagram preview' },
      el('div', { class: 'latex-preview-head' },
        el('div', { class: 'studio__zoom' },
          button('', () => { zoomPct = clamp(zoomPct - 20, 40, 260); applyTransform(); }, { size: 'sm', icon: 'zoomOut', 'aria-label': 'Zoom out' }),
          button('Reset', resetView, { size: 'sm' }),
          button('', () => { zoomPct = clamp(zoomPct + 20, 40, 260); applyTransform(); }, { size: 'sm', icon: 'zoomIn', 'aria-label': 'Zoom in' }),
          zoomLabel),
        el('span', { class: 'muted' }, 'Drag to pan · Ctrl+Wheel to zoom')),
      errBanner,
      previewStage);

    const ideGrid = el('div', { class: 'mmd-ide', 'data-mobile-pane': mobilePane }, editorPane, previewPane);

    const shell = el('div', { class: 'studio mmd-studio' },
      topBar,
      paneSwitch,
      ideGrid,
      el('div', { class: 'studio__foot' }, statusLeft, statusRight));

    root.append(stack(shell));

    if (ctx.files && ctx.files.length) {
      ctx.files[0].text().then((txt) => {
        saved.name = fileStem(ctx.files[0].name) || 'diagram';
        saved.code = txt;
        editor.value = txt;
        saveState(saved);
        updateGutter();
        renderNow();
      });
    } else {
      updateGutter();
      renderNow();
    }

    return () => {
      clearTimeout(renderTimer);
    };
  },
};
