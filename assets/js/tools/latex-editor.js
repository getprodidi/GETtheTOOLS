import { el } from '../lib/dom.js';
import { clamp, escapeHtml as esc, fileStem, randomId } from '../lib/format.js';
import {
  LATEX_TEMPLATES, SYMBOL_GROUPS,
  compileLatexProject, extractLabels, extractOutline, parseBibEntries, resolveProjectFileKey,
} from '../lib/latex.js';
import { getPdfLib } from '../lib/pdf.js';
import { assetUrl, loadScript, loadStyle } from '../lib/vendor.js';
import { createZip, readZip } from '../lib/zip.js';
import {
  button, checkbox, copyWithToast, download, field, icon, pickFiles, stack, textInput, toast,
} from '../ui.js';

const STORAGE_KEY = 'getthetools:latex-projects';
const SAFE_URL = /^(?:https?:|mailto:|#)/i;
const IMAGE_EXT = /\.(?:png|jpe?g|webp|gif|svg)$/i;

let katexPromise = null;
let voltCatalogPromise = null;
const voltPackCache = new Map();

function getVoltCatalog() {
  voltCatalogPromise ??= fetch(assetUrl('assets/vendor/latex-templates/index.json'))
    .then((res) => {
      if (!res.ok) throw new Error(`Template index failed (HTTP ${res.status}).`);
      return res.json();
    })
    .catch((err) => {
      voltCatalogPromise = null;
      throw err;
    });
  return voltCatalogPromise;
}

async function getVoltTemplatePack(slug) {
  if (voltPackCache.has(slug)) return voltPackCache.get(slug);
  const res = await fetch(assetUrl(`assets/vendor/latex-templates/packs/${slug}.json`));
  if (!res.ok) throw new Error(`Could not load template "${slug}" (HTTP ${res.status}).`);
  const pack = await res.json();
  voltPackCache.set(slug, pack);
  return pack;
}

function getMainFile(proj) {
  if (proj?.mainFile && proj.mainFile in (proj.files || {})) return proj.mainFile;
  if ('main.tex' in (proj?.files || {})) return 'main.tex';
  const keys = Object.keys(proj?.files || {});
  return keys.find((k) => k.endsWith('.tex')) || keys[0] || 'main.tex';
}
function getKatex() {
  katexPromise ??= Promise.all([
    loadStyle('assets/vendor/katex/katex.min.css'),
    loadScript('assets/vendor/katex/katex.min.js'),
  ]).then(() => {
    if (!globalThis.katex) throw new Error('KaTeX math engine did not initialize.');
    return globalThis.katex;
  }).catch((err) => {
    katexPromise = null;
    throw err;
  });
  return katexPromise;
}

function makeProjectFromTemplate(tpl = LATEX_TEMPLATES[0]) {
  const mainFile = tpl.mainFile || 'main.tex';
  return {
    id: randomId(),
    name: tpl.name || tpl.title || 'Untitled',
    mainFile,
    activeFile: mainFile,
    files: { ...tpl.files },
    updatedAt: Date.now(),
  };
}

function loadStore() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (parsed && Array.isArray(parsed.projects) && parsed.projects.length) {
      return parsed;
    }
  } catch { /* ignore storage errors */ }
  const first = makeProjectFromTemplate(LATEX_TEMPLATES[0]);
  return { activeId: first.id, projects: [first] };
}

let storageQuotaWarned = false;
function saveStore(store) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    if (!storageQuotaWarned) {
      storageQuotaWarned = true;
      toast('Browser storage limit reached; export ZIP to save large multi-file templates.', 'warning');
    }
  }
}

function dataUrlToBytes(dataUrl) {
  const b64 = String(dataUrl).split(',')[1] || '';
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function winAnsiSafe(str) {
  const map = {
    'α': 'alpha', 'β': 'beta', 'γ': 'gamma', 'δ': 'delta', 'ε': 'epsilon',
    'θ': 'theta', 'λ': 'lambda', 'μ': 'mu', 'π': 'pi', 'ρ': 'rho',
    'σ': 'sigma', 'φ': 'phi', 'ω': 'omega', 'Σ': 'Sigma', 'Δ': 'Delta',
    'Ω': 'Omega', 'Π': 'Pi', '≤': '<=', '≥': '>=', '≠': '!=', '≈': '~=',
    '≡': '===', '∞': 'infinity', '→': '->', '⇒': '=>', '⇔': '<=>',
    '∑': 'sum', '∫': 'int', '√': 'sqrt', '∈': 'in', '∉': 'not in',
    '∀': 'for all', '∃': 'exists', '∂': 'd', '∇': 'nabla', '□': '[QED]',
    '“': '"', '”': '"', '‘': "'", '’': "'", '\u2013': '-', '\u2014': '-',
  };
  return String(str || '').replace(/[^\x20-\x7E\xA0-\xFF]/g, (ch) => map[ch] || '?');
}

function flattenInlineToText(tokens, citeMap, labels) {
  return (tokens || []).map((tok) => {
    if (tok.type === 'text') return tok.text;
    if (tok.type === 'break') return '\n';
    if (tok.type === 'mathInline') return tok.tex;
    if (tok.type === 'cite') return `[${tok.keys.map((k) => citeMap.get(k) || '?').join(', ')}]`;
    if (tok.type === 'ref') {
      const val = labels.get(tok.key) || '?';
      return tok.eq ? `(${val})` : val;
    }
    if (tok.children) return flattenInlineToText(tok.children, citeMap, labels);
    return '';
  }).join('');
}

function formatBibItemText(entry) {
  if (!entry) return 'Citation key missing from .bib file.';
  const f = entry.fields || {};
  const parts = [];
  if (f.author) parts.push(f.author);
  if (f.title) parts.push(`"${f.title}"`);
  if (f.journal) parts.push(f.journal);
  else if (f.booktitle) parts.push(f.booktitle);
  else if (f.publisher) parts.push(f.publisher);
  if (f.volume) parts.push(`vol. ${f.volume}${f.number ? `(${f.number})` : ''}`);
  if (f.pages) parts.push(`pp. ${f.pages}`);
  if (f.year) parts.push(f.year);
  return parts.join(', ') + '.';
}

export default {
  mount(root, ctx) {
    const store = loadStore();
    const getActiveProject = () => store.projects.find((p) => p.id === store.activeId) || store.projects[0];

    // If opened with dropped file(s) or pasted text, create/update an entry cleanly
    if (ctx.text && ctx.text.trim()) {
      const proj = makeProjectFromTemplate(LATEX_TEMPLATES[6]);
      proj.name = 'Pasted TeX';
      proj.files['main.tex'] = ctx.text;
      store.projects.unshift(proj);
      store.activeId = proj.id;
      saveStore(store);
    }

    let katexRef = null;
    let mobilePane = 'editor'; // 'editor' | 'preview' | 'files'
    let zoomPct = 100;
    let autoCompile = true;
    let compileTimer = null;
    let symbolsOpen = false;
    let findOpen = false;
    let logOpen = false;
    let lastCompiled = null;
    let lastCompileMs = 0;

    // UI elements
    const projectNameInput = textInput(getActiveProject().name, {
      'aria-label': 'Project name',
      placeholder: 'Project title',
      onInput: () => {
        const proj = getActiveProject();
        proj.name = projectNameInput.value || 'Untitled';
        proj.updatedAt = Date.now();
        saveStore(store);
      },
    });

    const filesList = el('ul', { class: 'latex-list', 'aria-label': 'Project files' });
    const outlineList = el('ul', { class: 'latex-list', 'aria-label': 'Document outline' });

    const activeFileLabel = el('span', { class: 'latex-editor__file' });
    const gutter = el('div', { class: 'latex-gutter', 'aria-hidden': 'true' });
    const editor = el('textarea', {
      class: 'latex-textarea',
      spellcheck: 'false',
      'aria-label': 'LaTeX source editor',
      placeholder: 'Write LaTeX source here...',
    });
    const imageAssetBox = el('div', { class: 'latex-asset-view', hidden: true });
    const symbolsPanel = el('div', { class: 'latex-symbols', hidden: true, role: 'region', 'aria-label': 'Math symbols palette' });

    // Find & replace bar
    const findInput = textInput('', { placeholder: 'Find', 'aria-label': 'Find text' });
    const replaceInput = textInput('', { placeholder: 'Replace', 'aria-label': 'Replace with' });
    const matchCountEl = el('span', { class: 'latex-find__count' }, '0 matches');
    const findBar = el('div', { class: 'latex-find', hidden: true });

    // Preview & compiler elements
    const previewStage = el('div', { class: 'latex-stage' });
    const paperStack = el('div', { class: 'latex-paper-stack' });
    previewStage.append(paperStack);

    const zoomLabel = el('span', { class: 'studio__zoom-val' }, '100%');
    const pageCountEl = el('span', { class: 'latex-preview__pages' }, '1 page');
    const diagBtn = el('button', {
      type: 'button',
      class: 'btn btn--sm latex-diag-btn',
      onClick: () => {
        logOpen = !logOpen;
        logDrawer.hidden = !logOpen;
      },
    }, '0 errors');
    const logDrawer = el('div', { class: 'latex-log', hidden: true, role: 'region', 'aria-label': 'Compiler diagnostics' });

    const statusLeft = el('span', { class: 'studio__foot-status' }, '0 words · 1 file · saved locally');
    const statusRight = el('span', null, 'Runs in this browser · nothing uploaded');

    // Editor helpers
    function updateGutter() {
      const lines = editor.value.split('\n').length;
      const nums = [];
      for (let i = 1; i <= lines; i += 1) nums.push(String(i));
      gutter.textContent = nums.join('\n');
    }

    function insertText(snippet, { wrapStart = '', wrapEnd = '', placeholder = 'text' } = {}) {
      const proj = getActiveProject();
      if (!isTextFile(proj.activeFile)) return;
      const start = editor.selectionStart;
      const end = editor.selectionEnd;
      const selected = editor.value.slice(start, end);
      let insert;
      let cursorStart;
      let cursorEnd;
      if (wrapStart) {
        const inner = selected || placeholder;
        insert = `${wrapStart}${inner}${wrapEnd}`;
        cursorStart = start + wrapStart.length;
        cursorEnd = cursorStart + inner.length;
      } else {
        insert = snippet;
        cursorStart = start + insert.length;
        cursorEnd = cursorStart;
      }
      editor.setRangeText(insert, start, end, 'end');
      editor.focus();
      editor.setSelectionRange(cursorStart, cursorEnd);
      onEditorChange();
    }

    function toggleLineComment() {
      const proj = getActiveProject();
      if (!isTextFile(proj.activeFile)) return;
      const val = editor.value;
      const s = editor.selectionStart;
      const e = editor.selectionEnd;
      const lineStart = val.lastIndexOf('\n', s - 1) + 1;
      const lineEndIdx = val.indexOf('\n', e);
      const lineEnd = lineEndIdx === -1 ? val.length : lineEndIdx;
      const block = val.slice(lineStart, lineEnd).split('\n');
      const allCommented = block.every((l) => /^\s*%/.test(l));
      const nextBlock = block.map((l) => (allCommented ? l.replace(/^(\s*)%\s?/, '$1') : `% ${l}`)).join('\n');
      editor.setRangeText(nextBlock, lineStart, lineEnd, 'select');
      editor.focus();
      onEditorChange();
    }

    function jumpToLine(lineNum) {
      const proj = getActiveProject();
      const mainFile = getMainFile(proj);
      if (proj.activeFile !== mainFile) {
        selectFile(mainFile);
      }
      if (window.innerWidth < 1024) setMobilePane('editor');
      const lines = editor.value.split('\n');
      let pos = 0;
      for (let i = 0; i < Math.min(lineNum - 1, lines.length); i += 1) {
        pos += lines[i].length + 1;
      }
      const targetLen = (lines[lineNum - 1] || '').length;
      editor.focus();
      editor.setSelectionRange(pos, pos + targetLen);
      const lineHeight = 20.8;
      editor.scrollTop = Math.max(0, (lineNum - 4) * lineHeight);
    }

    function isTextFile(name) {
      return !IMAGE_EXT.test(name) && !String(getActiveProject().files[name] || '').startsWith('data:image/');
    }

    function selectFile(name) {
      const proj = getActiveProject();
      if (!(name in proj.files)) return;
      proj.activeFile = name;
      saveStore(store);
      syncEditorPane();
      renderFiles();
    }

    function syncEditorPane() {
      const proj = getActiveProject();
      const fname = proj.activeFile;
      activeFileLabel.textContent = fname;
      const val = proj.files[fname] || '';
      if (val.startsWith('data:image/')) {
        editor.hidden = true;
        gutter.hidden = true;
        imageAssetBox.hidden = false;
        imageAssetBox.replaceChildren(
          el('img', { src: val, alt: fname, class: 'latex-asset-img' }),
          el('p', { class: 'muted' }, `Use \\includegraphics[width=0.8\\linewidth]{${fname}} inside main.tex`),
          button('Copy \\includegraphics snippet', () => copyWithToast(`\\includegraphics[width=0.8\\linewidth]{${fname}}`), { size: 'sm', icon: 'copy' }),
        );
      } else {
        imageAssetBox.hidden = true;
        editor.hidden = false;
        gutter.hidden = false;
        editor.value = val;
        updateGutter();
      }
    }

    function renderFiles() {
      const proj = getActiveProject();
      const mainFile = getMainFile(proj);
      const names = Object.keys(proj.files).sort((a, b) => (a === mainFile ? -1 : b === mainFile ? 1 : a.localeCompare(b)));
      filesList.replaceChildren(...names.map((fname) => {
        const isActive = fname === proj.activeFile;
        const canDelete = names.length > 1 && fname !== mainFile;
        return el('li', { class: `latex-list__row${isActive ? ' is-active' : ''}` },
          el('button', {
            type: 'button',
            class: 'latex-list__btn',
            onClick: () => {
              selectFile(fname);
              if (window.innerWidth < 1024) setMobilePane('editor');
            },
          }, icon(fname.startsWith('data:') || IMAGE_EXT.test(fname) ? 'image' : 'fileText', 14), el('span', null, fname)),
          canDelete && button('', () => {
            delete proj.files[fname];
            if (proj.activeFile === fname) proj.activeFile = mainFile;
            saveStore(store);
            syncEditorPane();
            renderFiles();
            scheduleCompile();
          }, { size: 'sm', icon: 'trash', 'aria-label': `Delete ${fname}`, title: `Delete ${fname}` }));
      }));
    }

    function renderOutline(outline) {
      if (!outline.length) {
        outlineList.replaceChildren(el('li', { class: 'latex-list__empty' }, 'No \\section headings yet'));
        return;
      }
      outlineList.replaceChildren(...outline.map((item) => el('li', { class: 'latex-list__row' },
        el('button', {
          type: 'button',
          class: `latex-list__btn latex-outline--l${item.level}`,
          title: `Jump to line ${item.line}`,
          onClick: () => jumpToLine(item.line),
        }, el('span', null, item.title), el('span', { class: 'latex-outline__ln' }, `L${item.line}`)))));
    }

    // Inline rendering to DOM nodes using vendored KaTeX for math
    function renderInline(tokens, compiled, runtimeErrors) {
      const frag = document.createDocumentFragment();
      for (const tok of tokens || []) {
        if (tok.type === 'text') {
          frag.append(document.createTextNode(tok.text));
        } else if (tok.type === 'break') {
          frag.append(el('br'));
        } else if (tok.type === 'bold') {
          frag.append(el('strong', null, renderInline(tok.children, compiled, runtimeErrors)));
        } else if (tok.type === 'italic') {
          frag.append(el('em', null, renderInline(tok.children, compiled, runtimeErrors)));
        } else if (tok.type === 'mono') {
          frag.append(el('code', { class: 'latex-inline-code' }, renderInline(tok.children, compiled, runtimeErrors)));
        } else if (tok.type === 'underline') {
          frag.append(el('u', null, renderInline(tok.children, compiled, runtimeErrors)));
        } else if (tok.type === 'link') {
          const hrefVal = SAFE_URL.test(tok.url) ? tok.url : '#';
          frag.append(el('a', { href: hrefVal, target: '_blank', rel: 'noopener noreferrer' }, renderInline(tok.children, compiled, runtimeErrors)));
        } else if (tok.type === 'cite') {
          const nums = tok.keys.map((k) => compiled.citeMap.get(k) || '?').join(', ');
          frag.append(el('span', { class: 'latex-cite' }, `[${nums}]`));
        } else if (tok.type === 'ref') {
          const val = compiled.labels.get(tok.key) || '?';
          frag.append(el('span', { class: 'latex-ref' }, tok.eq ? `(${val})` : val));
        } else if (tok.type === 'footnote') {
          frag.append(el('span', { class: 'latex-footnote', title: flattenInlineToText(tok.children, compiled.citeMap, compiled.labels) }, '[note]'));
        } else if (tok.type === 'mathInline') {
          frag.append(renderMathNode(tok.tex, false, runtimeErrors));
        }
      }
      return frag;
    }

    function renderMathNode(tex, displayMode, runtimeErrors) {
      const wrap = el(displayMode ? 'div' : 'span', { class: displayMode ? 'latex-math-block' : 'latex-math-inline' });
      if (katexRef) {
        try {
          wrap.innerHTML = katexRef.renderToString(tex, {
            displayMode,
            throwOnError: true,
            strict: false,
            trust: false,
          });
          return wrap;
        } catch (err) {
          runtimeErrors.push({ line: 0, message: `Math error in "${tex.slice(0, 48)}": ${err.message}` });
          wrap.classList.add('is-math-error');
          wrap.title = err.message;
        }
      }
      wrap.textContent = displayMode ? `$$${tex}$$` : `$${tex}$`;
      return wrap;
    }

    function renderBlocks(blocks, compiled, runtimeErrors) {
      const out = [];
      const proj = getActiveProject();
      for (const b of blocks) {
        if (b.type === 'maketitle') {
          const header = el('header', { class: 'latex-doc-head' });
          if (compiled.meta.title) header.append(el('div', { class: 'latex-doc-title' }, compiled.meta.title));
          if (compiled.meta.author) header.append(el('p', { class: 'latex-doc-author' }, compiled.meta.author));
          if (compiled.meta.date) header.append(el('p', { class: 'latex-doc-date' }, compiled.meta.date));
          out.push(header);
        } else if (b.type === 'hr') {
          out.push(el('hr', { class: 'latex-hr' }));
        } else if (b.type === 'heading') {
          const tag = b.level === 1 ? 'h2' : b.level === 2 ? 'h2' : b.level === 3 ? 'h3' : 'h4';
          const h = el(tag, { class: `latex-h latex-h--${b.level}` });
          if (b.num) h.append(el('span', { class: 'latex-h__num' }, `${b.num} `));
          h.append(renderInline(b.tokens, compiled, runtimeErrors));
          out.push(h);
        } else if (b.type === 'paragraph') {
          out.push(el('p', { class: 'latex-p' }, renderInline(b.tokens, compiled, runtimeErrors)));
        } else if (b.type === 'abstract') {
          const box = el('section', { class: 'latex-abstract' }, el('h3', { class: 'latex-abstract__title' }, 'Abstract'));
          box.append(...renderBlocks(b.blocks, compiled, runtimeErrors));
          out.push(box);
        } else if (b.type === 'mathBlock') {
          const rowBox = el('div', { class: 'latex-eq-row' },
            el('div', { class: 'latex-eq-main' }, renderMathNode(b.tex, true, runtimeErrors)));
          if (b.number) rowBox.append(el('span', { class: 'latex-eq-num' }, b.number));
          out.push(rowBox);
        } else if (b.type === 'list') {
          const listEl = el(b.ordered ? 'ol' : 'ul', { class: 'latex-doc-list', style: b.ordered ? { listStyleType: b.style } : {} });
          for (const it of b.items) {
            const li = el('li', null);
            if (it.label) li.append(el('strong', null, `${it.label} `));
            li.append(renderInline(it.tokens, compiled, runtimeErrors));
            listEl.append(li);
          }
          out.push(listEl);
        } else if (b.type === 'proof' || b.type === 'theorem') {
          const box = el('div', { class: `latex-${b.type}` },
            el('span', { class: 'latex-env-label' }, `${b.title}. `));
          const inner = renderBlocks(b.blocks, compiled, runtimeErrors);
          if (inner.length === 1 && inner[0].tagName === 'P') {
            box.append(...inner[0].childNodes);
          } else {
            box.append(...inner);
          }
          if (b.type === 'proof') box.append(el('span', { class: 'latex-qed', 'aria-label': 'End of proof' }, '□'));
          out.push(box);
        } else if (b.type === 'quote') {
          out.push(el('blockquote', { class: 'latex-quote' }, ...renderBlocks(b.blocks, compiled, runtimeErrors)));
        } else if (b.type === 'center') {
          out.push(el('div', { class: 'latex-center' }, ...renderBlocks(b.blocks, compiled, runtimeErrors)));
        } else if (b.type === 'verbatim') {
          out.push(el('pre', { class: 'latex-verbatim' }, b.text));
        } else if (b.type === 'table') {
          const tbl = el('table', { class: `latex-table${b.bordered ? ' is-bordered' : ''}` });
          const tbody = el('tbody');
          for (let rIdx = 0; rIdx < b.rows.length; rIdx += 1) {
            const tr = el('tr');
            const cells = b.rows[rIdx];
            for (let cIdx = 0; cIdx < cells.length; cIdx += 1) {
              const td = el(rIdx === 0 ? 'th' : 'td', { style: { textAlign: b.aligns[cIdx] || 'left' } });
              td.append(renderInline(cells[cIdx], compiled, runtimeErrors));
              tr.append(td);
            }
            tbody.append(tr);
          }
          tbl.append(tbody);
          out.push(el('div', { class: 'latex-table-wrap' }, tbl));
        } else if (b.type === 'tableWrap') {
          const fig = el('div', { class: 'latex-float' }, ...renderBlocks(b.blocks, compiled, runtimeErrors));
          if (b.caption) {
            fig.append(el('p', { class: 'latex-caption' }, el('strong', null, `Table ${b.num}: `), renderInline(b.caption, compiled, runtimeErrors)));
          }
          out.push(fig);
        } else if (b.type === 'figure') {
          const fig = el('figure', { class: 'latex-float' });
          const imgKey = resolveProjectFileKey(proj.files, b.srcName, ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg']);
          const imgData = imgKey ? proj.files[imgKey] : '';
          if (imgData && imgData.startsWith('data:image/')) {
            fig.append(el('img', { src: imgData, alt: b.srcName, class: 'latex-fig-img' }));
          } else {
            fig.append(el('div', { class: 'latex-fig-missing' }, `Image placeholder: ${b.srcName || '(no filename)'}`));
          }
          if (b.caption) {
            fig.append(el('figcaption', { class: 'latex-caption' }, el('strong', null, `Figure ${b.num}: `), renderInline(b.caption, compiled, runtimeErrors)));
          }
          out.push(fig);
        } else if (b.type === 'references') {
          if (compiled.bibList.length) {
            const sec = el('section', { class: 'latex-refs' }, el('h2', { class: 'latex-h latex-h--2' }, 'References'));
            const ol = el('ol', { class: 'latex-refs__list' });
            for (const item of compiled.bibList) {
              ol.append(el('li', null, `[${item.index}] ${formatBibItemText(item.entry)}`));
            }
            sec.append(ol);
            out.push(sec);
          }
        }
      }
      return out;
    }

    async function compileNow() {
      const t0 = performance.now();
      const proj = getActiveProject();
      if (!katexRef) {
        try {
          katexRef = await getKatex();
        } catch (err) {
          toast(err.message, 'error');
        }
      }
      const compiled = compileLatexProject(proj.files, getMainFile(proj));
      lastCompiled = compiled;
      const runtimeErrors = [];

      paperStack.replaceChildren(...compiled.pages.map((blocks, idx) => {
        const sheet = el('article', { class: `latex-paper${compiled.meta.isBeamer ? ' is-beamer' : ''}` });
        const body = el('div', { class: 'latex-paper__body' });
        if (!blocks.length) {
          body.append(el('p', { class: 'latex-empty-sheet' }, 'Empty page. Type inside \\begin{document}...\\end{document} to preview.'));
        } else {
          body.append(...renderBlocks(blocks, compiled, runtimeErrors));
        }
        sheet.append(body, el('footer', { class: 'latex-paper__foot' }, `${idx + 1}`));
        return sheet;
      }));

      lastCompileMs = Math.max(1, Math.round(performance.now() - t0));
      renderOutline(compiled.outline);

      const allErrors = [...compiled.diagnostics.errors, ...runtimeErrors];
      const allWarnings = compiled.diagnostics.warnings;
      diagBtn.textContent = `${allErrors.length} ${allErrors.length === 1 ? 'error' : 'errors'} · ${allWarnings.length} ${allWarnings.length === 1 ? 'warning' : 'warnings'}`;
      diagBtn.classList.toggle('has-errors', allErrors.length > 0);
      diagBtn.classList.toggle('has-warnings', allErrors.length === 0 && allWarnings.length > 0);

      logDrawer.replaceChildren(
        el('div', { class: 'latex-log__head' }, el('strong', null, `Local KaTeX Compiler (${lastCompileMs} ms)`), button('Close', () => { logOpen = false; logDrawer.hidden = true; }, { size: 'sm' })),
        !allErrors.length && !allWarnings.length
          ? el('p', { class: 'latex-log__ok' }, 'Compiled cleanly with 0 errors and 0 warnings.')
          : el('ul', { class: 'latex-log__list' },
            ...allErrors.map((e) => el('li', { class: 'is-err' }, `${e.line ? `Line ${e.line}: ` : ''}${e.message}`)),
            ...allWarnings.map((w) => el('li', { class: 'is-warn' }, `${w.line ? `Line ${w.line}: ` : ''}${w.message}`))),
      );

      const nPages = compiled.pages.length;
      pageCountEl.textContent = `${nPages} ${nPages === 1 ? 'page' : 'pages'}`;
      const nFiles = Object.keys(proj.files).length;
      statusLeft.textContent = `${compiled.words} words · ${nFiles} ${nFiles === 1 ? 'file' : 'files'} · compiled in ${lastCompileMs} ms`;
      applyZoom();
    }

    function applyZoom() {
      const scale = zoomPct / 100;
      paperStack.style.transform = scale === 1 ? '' : `scale(${scale})`;
      paperStack.style.transformOrigin = 'top center';
      zoomLabel.textContent = `${zoomPct}%`;
    }

    function scheduleCompile() {
      if (!autoCompile) return;
      clearTimeout(compileTimer);
      compileTimer = setTimeout(compileNow, 160);
    }

    function onEditorChange() {
      const proj = getActiveProject();
      if (!isTextFile(proj.activeFile)) return;
      proj.files[proj.activeFile] = editor.value;
      proj.updatedAt = Date.now();
      saveStore(store);
      updateGutter();
      if (findOpen) updateFindCount();
      scheduleCompile();
    }

    editor.addEventListener('input', onEditorChange);
    editor.addEventListener('scroll', () => { gutter.scrollTop = editor.scrollTop; });
    editor.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        insertText('  ');
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        insertText('', { wrapStart: '\\textbf{', wrapEnd: '}', placeholder: 'bold text' });
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        insertText('', { wrapStart: '\\textit{', wrapEnd: '}', placeholder: 'italic text' });
      } else if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault();
        toggleLineComment();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleFind(true);
      }
    });

    // Find & Replace logic
    function updateFindCount() {
      const q = findInput.value;
      if (!q) { matchCountEl.textContent = '0 matches'; return []; }
      const hay = editor.value;
      const matches = [];
      let pos = 0;
      while ((pos = hay.indexOf(q, pos)) !== -1) {
        matches.push(pos);
        pos += Math.max(1, q.length);
      }
      matchCountEl.textContent = `${matches.length} ${matches.length === 1 ? 'match' : 'matches'}`;
      return matches;
    }
    function findNext() {
      const matches = updateFindCount();
      const q = findInput.value;
      if (!matches.length || !q) return;
      const after = matches.find((idx) => idx >= editor.selectionEnd) ?? matches[0];
      editor.focus();
      editor.setSelectionRange(after, after + q.length);
    }
    function replaceOne() {
      const q = findInput.value;
      if (!q) return;
      if (editor.value.slice(editor.selectionStart, editor.selectionEnd) !== q) {
        findNext();
        return;
      }
      editor.setRangeText(replaceInput.value, editor.selectionStart, editor.selectionEnd, 'select');
      onEditorChange();
      findNext();
    }
    function replaceAll() {
      const q = findInput.value;
      if (!q) return;
      const next = editor.value.split(q).join(replaceInput.value);
      if (next !== editor.value) {
        editor.value = next;
        onEditorChange();
        updateFindCount();
        toast('Replaced all matches.');
      }
    }
    function toggleFind(force) {
      findOpen = force !== undefined ? force : !findOpen;
      findBar.hidden = !findOpen;
      if (findOpen) {
        updateFindCount();
        findInput.focus();
      }
    }
    findInput.addEventListener('input', updateFindCount);
    findInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); findNext(); } });
    findBar.append(
      findInput,
      replaceInput,
      matchCountEl,
      button('Next', findNext, { size: 'sm' }),
      button('Replace', replaceOne, { size: 'sm' }),
      button('All', replaceAll, { size: 'sm' }),
      button('', () => toggleFind(false), { size: 'sm', icon: 'close', 'aria-label': 'Close find' }),
    );

    // Symbols panel (kept outside scrollable toolbar so it never clips!)
    symbolsPanel.append(
      el('div', { class: 'latex-symbols__head' },
        el('strong', null, 'Math & Greek Symbols'),
        button('', () => { symbolsOpen = false; symbolsPanel.hidden = true; }, { size: 'sm', icon: 'close', 'aria-label': 'Close symbols' })),
      ...SYMBOL_GROUPS.map((grp) => el('div', { class: 'latex-symbols__group' },
        el('span', { class: 'latex-symbols__label' }, grp.name),
        el('div', { class: 'latex-symbols__grid' },
          grp.items.map(([glyph, tex]) => el('button', {
            type: 'button',
            class: 'latex-sym-btn',
            title: tex,
            'aria-label': `Insert ${tex}`,
            onClick: () => {
              const proj = getActiveProject();
              if (!isTextFile(proj.activeFile)) return;
              // Wrap with $...$ if cursor is outside math mode heuristically
              const before = editor.value.slice(0, editor.selectionStart);
              const dollarCount = (before.match(/(?<!\\)\$/g) || []).length;
              const inMath = dollarCount % 2 === 1 || /\\begin\{(?:equation|align|gather)/.test(before.slice(-300));
              insertText(inMath ? tex : `$${tex}$`);
            },
          }, glyph))))),
    );

    // Formatting toolbar (15 actions)
    const fmtButtons = [
      { label: 'Bold (Ctrl+B)', icon: 'bold', run: () => insertText('', { wrapStart: '\\textbf{', wrapEnd: '}', placeholder: 'bold text' }) },
      { label: 'Italic (Ctrl+I)', icon: 'italic', run: () => insertText('', { wrapStart: '\\textit{', wrapEnd: '}', placeholder: 'italic text' }) },
      { label: 'Section', icon: 'hash', run: () => insertText('\n\\section{Section Title}\n') },
      { label: 'Bulleted list', icon: 'list', run: () => insertText('\n\\begin{itemize}\n  \\item First item\n  \\item Second item\n\\end{itemize}\n') },
      { label: 'Numbered list', icon: 'listOrdered', run: () => insertText('\n\\begin{enumerate}\n  \\item First step\n  \\item Second step\n\\end{enumerate}\n') },
      { label: 'Inline math', text: '$x$', run: () => insertText('', { wrapStart: '$', wrapEnd: '$', placeholder: 'x^2 + y^2 = z^2' }) },
      { label: 'Equation block', icon: 'sigma', run: () => insertText('\n\\begin{equation}\n  E = mc^2\n\\end{equation}\n') },
      { label: 'Figure', icon: 'image', run: () => insertText('\n\\begin{figure}[h]\n  \\centering\n  \\includegraphics[width=0.8\\linewidth]{image.png}\n  \\caption{Figure caption}\n\\end{figure}\n') },
      { label: 'Table', icon: 'table', run: () => insertText('\n\\begin{tabular}{|l|c|r|}\n\\hline\nColumn A & Column B & Column C \\\\\n\\hline\nValue 1 & Value 2 & Value 3 \\\\\n\\hline\n\\end{tabular}\n') },
      { label: 'Link', icon: 'link', run: () => insertText('\\href{https://example.com}{link text}') },
      { label: 'Citation', text: '\\cite', run: () => {
        const bibKeys = [];
        for (const [fn, content] of Object.entries(getActiveProject().files)) {
          if (fn.endsWith('.bib') && typeof content === 'string') bibKeys.push(...parseBibEntries(content).keys());
        }
        insertText(`\\cite{${bibKeys[0] || 'key'}}`);
      } },
      { label: 'Reference', text: '\\ref', run: () => {
        const keys = extractLabels(getActiveProject().files);
        insertText(`\\ref{${keys[0] || 'label'}}`);
      } },
      { label: 'Comment / uncomment (Ctrl+/)', icon: 'code', run: toggleLineComment },
      { label: 'Symbols', text: 'Ω', run: () => {
        symbolsOpen = !symbolsOpen;
        symbolsPanel.hidden = !symbolsOpen;
      } },
      { label: 'Find and replace (Ctrl+F)', icon: 'search', run: () => toggleFind() },
    ];

    const fmtToolbar = el('div', { class: 'latex-toolbar', role: 'toolbar', 'aria-label': 'LaTeX formatting toolbar' },
      fmtButtons.map((b) => el('button', {
        type: 'button',
        class: 'latex-tool-btn',
        'aria-label': b.label,
        title: b.label,
        onClick: b.run,
      }, b.icon ? icon(b.icon, 16) : el('span', { class: 'latex-tool-txt' }, b.text))));

    // Dialog helpers (Projects & Templates)
    function openProjectsDialog() {
      const dlg = el('dialog', { class: 'dialog', 'aria-label': 'Saved LaTeX projects' });
      const paint = () => {
        dlg.replaceChildren(
          el('div', { class: 'studio-dialog__head' },
            el('h2', null, 'Projects'),
            button('', () => dlg.close(), { size: 'sm', icon: 'close', 'aria-label': 'Close' })),
          el('ul', { class: 'latex-dialog-list' }, ...store.projects.map((p) => {
            const active = p.id === store.activeId;
            return el('li', { class: 'latex-dialog-row' },
              el('div', { class: 'latex-dialog-row__meta' },
                el('strong', null, p.name || 'Untitled'),
                el('span', { class: 'muted' }, `${Object.keys(p.files).length} files · ${new Date(p.updatedAt || Date.now()).toLocaleDateString()}`)),
              el('div', { class: 'row' },
                active
                  ? el('span', { class: 'chip is-active' }, 'Open')
                  : button('Open', () => {
                    store.activeId = p.id;
                    saveStore(store);
                    loadProjectIntoUi();
                    dlg.close();
                  }, { size: 'sm' }),
                store.projects.length > 1 && button('', () => {
                  const idx = store.projects.findIndex((x) => x.id === p.id);
                  if (idx !== -1) store.projects.splice(idx, 1);
                  if (store.activeId === p.id) store.activeId = store.projects[0].id;
                  saveStore(store);
                  loadProjectIntoUi();
                  paint();
                }, { size: 'sm', icon: 'trash', 'aria-label': `Delete ${p.name}` })));
          })),
        );
      };
      paint();
      dlg.addEventListener('close', () => dlg.remove());
      root.append(dlg);
      dlg.showModal();
    }

    function openTemplatesDialog() {
      const dlg = el('dialog', { class: 'dialog latex-tpl-dialog', 'aria-label': 'LaTeX templates' });
      const searchIn = textInput('', {
        class: 'input latex-tpl-search',
        placeholder: 'Search 924 templates (CV, IEEE, Beamer, thesis, invoice)...',
        'aria-label': 'Search templates',
      });
      const catSelect = el('select', { class: 'input latex-tpl-select', 'aria-label': 'Filter by category' },
        el('option', { value: 'all' }, 'All Categories'),
        el('option', { value: 'featured' }, `Featured Starters (${LATEX_TEMPLATES.length})`),
      );
      const metaBar = el('div', { class: 'latex-tpl-meta-bar muted' }, 'Loading 917 VoltLaTeX templates...');
      const grid = el('div', { class: 'latex-tpl-grid latex-tpl-grid--library' });
      const moreWrap = el('div', { class: 'latex-tpl-more' });

      let catalog = null;
      let catNameBySlug = new Map();
      let limit = 48;
      let loadingSlug = '';

      const createBuiltinCard = (tpl) => el('button', {
        type: 'button',
        class: 'latex-tpl-card',
        onClick: () => {
          const proj = makeProjectFromTemplate(tpl);
          store.projects.unshift(proj);
          store.activeId = proj.id;
          saveStore(store);
          loadProjectIntoUi();
          dlg.close();
          toast(`Created ${tpl.name}`);
        },
      },
      el('div', { class: 'latex-tpl-card__top' },
        el('span', { class: 'latex-tpl-badge' }, tpl.label),
        el('span', { class: 'latex-tpl-badge is-subtle' }, 'starter')),
      el('strong', null, tpl.name),
      el('span', { class: 'latex-tpl-desc' }, `${Object.keys(tpl.files).length} files · Instant offline starter`));

      const openVoltItem = async (item, cardEl) => {
        if (loadingSlug) return;
        loadingSlug = item.slug;
        cardEl.disabled = true;
        cardEl.classList.add('is-loading');
        try {
          const pack = await getVoltTemplatePack(item.slug);
          const proj = makeProjectFromTemplate({
            name: pack.title || item.title,
            mainFile: pack.mainFile || item.mainFile || 'main.tex',
            files: pack.files || {},
          });
          store.projects.unshift(proj);
          store.activeId = proj.id;
          saveStore(store);
          loadProjectIntoUi();
          dlg.close();
          toast(`Loaded ${proj.name} (${Object.keys(proj.files).length} files)`);
        } catch (err) {
          toast(err.message || 'Could not load template pack.', 'error');
        } finally {
          loadingSlug = '';
          cardEl.disabled = false;
          cardEl.classList.remove('is-loading');
        }
      };

      const createVoltCard = (item) => {
        const catTitle = catNameBySlug.get(item.category) || item.category;
        const card = el('button', {
          type: 'button',
          class: 'latex-tpl-card',
          onClick: () => openVoltItem(item, card),
        },
        el('div', { class: 'latex-tpl-card__top' },
          el('span', { class: 'latex-tpl-badge' }, catTitle),
          item.engine && el('span', { class: 'latex-tpl-badge is-subtle' }, item.engine)),
        el('strong', null, item.title),
        el('span', { class: 'latex-tpl-desc' }, item.desc || `${item.fileCount} files`));
        return card;
      };

      const paintGrid = () => {
        const q = searchIn.value.trim().toLowerCase();
        const cat = catSelect.value;

        const matchingBuiltins = (cat === 'all' || cat === 'featured')
          ? LATEX_TEMPLATES.filter((t) => !q || `${t.label} ${t.name}`.toLowerCase().includes(q))
          : [];

        const items = catalog?.items || [];
        const matchingVolt = cat === 'featured'
          ? []
          : items.filter((item) => {
            if (cat !== 'all' && item.category !== cat) return false;
            if (!q) return true;
            const catText = catNameBySlug.get(item.category) || item.category;
            return `${item.title} ${item.desc} ${catText} ${item.slug}`.toLowerCase().includes(q);
          });

        const totalMatches = matchingBuiltins.length + matchingVolt.length;
        const shownVolt = matchingVolt.slice(0, limit);
        const cards = [
          ...matchingBuiltins.map(createBuiltinCard),
          ...shownVolt.map(createVoltCard),
        ];

        if (!cards.length) {
          grid.replaceChildren(el('p', { class: 'muted' }, 'No templates match your filter.'));
        } else {
          grid.replaceChildren(...cards);
        }

        if (catalog) {
          const shownCount = matchingBuiltins.length + shownVolt.length;
          metaBar.textContent = `Showing ${shownCount} of ${totalMatches} matching templates (${LATEX_TEMPLATES.length} built-in + ${catalog.count} VoltLaTeX templates)`;
        }

        if (matchingVolt.length > limit) {
          moreWrap.replaceChildren(button(`Show 48 more (${matchingVolt.length - limit} remaining)`, () => {
            limit += 48;
            paintGrid();
          }, { size: 'sm' }));
        } else {
          moreWrap.replaceChildren();
        }
      };

      searchIn.addEventListener('input', () => { limit = 48; paintGrid(); });
      catSelect.addEventListener('change', () => { limit = 48; paintGrid(); });

      dlg.append(
        el('div', { class: 'studio-dialog__head' },
          el('div', { class: 'row' },
            el('h2', null, 'New from template'),
            el('span', { class: 'chip' }, `${LATEX_TEMPLATES.length + 917} templates`)),
          button('', () => dlg.close(), { size: 'sm', icon: 'close', 'aria-label': 'Close' })),
        el('div', { class: 'latex-tpl-controls' }, searchIn, catSelect),
        metaBar,
        grid,
        moreWrap,
      );

      paintGrid();
      getVoltCatalog().then((data) => {
        catalog = data;
        catNameBySlug = new Map((data.categories || []).map((c) => [c.slug, c.title]));
        catSelect.replaceChildren(
          el('option', { value: 'all' }, `All Categories (${LATEX_TEMPLATES.length + data.count})`),
          el('option', { value: 'featured' }, `Featured Starters (${LATEX_TEMPLATES.length})`),
          ...(data.categories || []).map((c) => el('option', { value: c.slug }, `${c.title} (${c.count})`)),
        );
        paintGrid();
      }).catch((err) => {
        metaBar.textContent = `Showing ${LATEX_TEMPLATES.length} built-in starters (${err.message})`;
      });

      dlg.addEventListener('close', () => dlg.remove());
      root.append(dlg);
      dlg.showModal();
      searchIn.focus();
    }

    async function addNewFilePrompt() {
      const proj = getActiveProject();
      const dlg = el('dialog', { class: 'dialog', 'aria-label': 'New file' });
      const nameIn = textInput('', { placeholder: 'section1.tex or references.bib', 'aria-label': 'Filename' });
      const submit = (e) => {
        e.preventDefault();
        const raw = nameIn.value.trim().replace(/[\\/]/g, '');
        if (!raw) return;
        const fname = raw.includes('.') ? raw : `${raw}.tex`;
        if (fname in proj.files) {
          toast(`${fname} already exists`, 'error');
          return;
        }
        proj.files[fname] = fname.endsWith('.bib') ? '% BibTeX entries\n' : '% LaTeX section\n';
        proj.activeFile = fname;
        saveStore(store);
        syncEditorPane();
        renderFiles();
        dlg.close();
      };
      dlg.append(
        el('div', { class: 'studio-dialog__head' },
          el('h2', null, 'New file'),
          button('', () => dlg.close(), { size: 'sm', icon: 'close', 'aria-label': 'Close' })),
        el('form', { class: 'stack', onSubmit: submit },
          field('File name', nameIn),
          el('div', { class: 'dialog__actions' }, button('Create file', null, { type: 'submit', variant: 'primary' }))),
      );
      dlg.addEventListener('close', () => dlg.remove());
      root.append(dlg);
      dlg.showModal();
      nameIn.focus();
    }

    async function importFiles(fileList) {
      const proj = getActiveProject();
      let imported = 0;
      for (const file of fileList) {
        if (/\.zip$/i.test(file.name)) {
          const entries = await readZip(file);
          for (const ent of entries) {
            const cleanName = ent.name.split('/').pop();
            if (!cleanName) continue;
            if (/\.(?:tex|bib|txt|cls|sty)$/i.test(cleanName)) {
              proj.files[cleanName] = new TextDecoder().decode(ent.data);
              imported += 1;
            }
          }
        } else if (IMAGE_EXT.test(file.name)) {
          proj.files[file.name] = await readFileAsDataUrl(file);
          imported += 1;
        } else {
          proj.files[file.name] = await file.text();
          if (file.name.endsWith('.tex') && imported === 0) proj.activeFile = file.name;
          imported += 1;
        }
      }
      if (imported) {
        proj.updatedAt = Date.now();
        saveStore(store);
        syncEditorPane();
        renderFiles();
        compileNow();
        toast(`Imported ${imported} ${imported === 1 ? 'file' : 'files'}`);
      }
    }

    async function exportZip() {
      const proj = getActiveProject();
      const entries = Object.entries(proj.files).map(([path, data]) => ({
        path,
        data: String(data).startsWith('data:image/') ? dataUrlToBytes(data) : data,
      }));
      const blob = await createZip(entries);
      download(blob, `${fileStem(proj.name) || 'latex-project'}.zip`);
    }

    async function downloadPdf() {
      const activeProj = getActiveProject();
      const compiled = lastCompiled || compileLatexProject(activeProj.files, getMainFile(activeProj));
      const { PDFDocument, StandardFonts, rgb } = await getPdfLib();
      const pdfDoc = await PDFDocument.create();
      const fRegular = await pdfDoc.embedFont(StandardFonts.TimesRoman);
      const fBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
      const fItalic = await pdfDoc.embedFont(StandardFonts.TimesRomanItalic);
      const fMono = await pdfDoc.embedFont(StandardFonts.Courier);

      const pageW = compiled.meta.isBeamer ? 792 : 595.28;
      const pageH = compiled.meta.isBeamer ? 445.5 : 841.89;
      const marginX = 56;
      const marginY = 56;
      const contentW = pageW - marginX * 2;
      const ink = rgb(0.08, 0.08, 0.08);
      const muted = rgb(0.42, 0.42, 0.42);
      const ruleCol = rgb(0.82, 0.82, 0.82);

      let page = pdfDoc.addPage([pageW, pageH]);
      let y = pageH - marginY;

      const nextPage = () => {
        page = pdfDoc.addPage([pageW, pageH]);
        y = pageH - marginY;
      };
      const ensureSpace = (needed) => {
        if (y - needed < marginY + 18) nextPage();
      };

      const drawWrapped = (text, { font = fRegular, size = 11, lineH = 16, x = marginX, maxW = contentW, color = ink, align = 'left' } = {}) => {
        const clean = winAnsiSafe(text);
        const paras = clean.split('\n');
        for (const p of paras) {
          const words = p.trim().split(/\s+/).filter(Boolean);
          if (!words.length) { y -= lineH * 0.6; continue; }
          let line = '';
          const lines = [];
          for (const w of words) {
            const test = line ? `${line} ${w}` : w;
            if (font.widthOfTextAtSize(test, size) > maxW && line) {
              lines.push(line);
              line = w;
            } else {
              line = test;
            }
          }
          if (line) lines.push(line);
          for (const ln of lines) {
            ensureSpace(lineH);
            const lw = font.widthOfTextAtSize(ln, size);
            const dx = align === 'center' ? x + (maxW - lw) / 2 : x;
            page.drawText(ln, { x: dx, y: y - size, size, font, color });
            y -= lineH;
          }
        }
      };

      const walkBlocksPdf = async (blocks) => {
        for (const b of blocks) {
          if (b.type === 'maketitle') {
            if (compiled.meta.title) {
              drawWrapped(compiled.meta.title, { font: fBold, size: 18, lineH: 24, align: 'center' });
              y -= 4;
            }
            if (compiled.meta.author) drawWrapped(compiled.meta.author, { font: fRegular, size: 12, lineH: 17, align: 'center' });
            if (compiled.meta.date) drawWrapped(compiled.meta.date, { font: fRegular, size: 10, lineH: 15, color: muted, align: 'center' });
            y -= 10;
          } else if (b.type === 'hr') {
            ensureSpace(14);
            page.drawLine({ start: { x: marginX, y: y - 6 }, end: { x: pageW - marginX, y: y - 6 }, thickness: 0.7, color: ruleCol });
            y -= 14;
          } else if (b.type === 'heading') {
            y -= 8;
            const sz = b.level === 1 ? 15 : b.level === 2 ? 13 : 11.5;
            const txt = `${b.num ? `${b.num} ` : ''}${flattenInlineToText(b.tokens, compiled.citeMap, compiled.labels)}`;
            drawWrapped(txt, { font: fBold, size: sz, lineH: sz + 6 });
            y -= 4;
          } else if (b.type === 'paragraph') {
            drawWrapped(flattenInlineToText(b.tokens, compiled.citeMap, compiled.labels), { size: 11, lineH: 16 });
            y -= 6;
          } else if (b.type === 'abstract') {
            drawWrapped('Abstract', { font: fBold, size: 11, lineH: 16, align: 'center' });
            await walkBlocksPdf(b.blocks);
            y -= 6;
          } else if (b.type === 'mathBlock') {
            const label = b.number ? `   ${b.number}` : '';
            drawWrapped(`${b.tex}${label}`, { font: fMono, size: 10.5, lineH: 16, align: 'center' });
            y -= 6;
          } else if (b.type === 'list') {
            b.items.forEach((it, idx) => {
              const bullet = it.label || (b.ordered ? `${idx + 1}.` : '*');
              drawWrapped(`${bullet} ${flattenInlineToText(it.tokens, compiled.citeMap, compiled.labels)}`, {
                x: marginX + 16, maxW: contentW - 16, size: 11, lineH: 16,
              });
            });
            y -= 6;
          } else if (b.type === 'proof' || b.type === 'theorem') {
            drawWrapped(`${b.title}.`, { font: fItalic, size: 11, lineH: 16 });
            await walkBlocksPdf(b.blocks);
            if (b.type === 'proof') drawWrapped('[QED]', { font: fMono, size: 9.5, lineH: 13, color: muted });
            y -= 6;
          } else if (b.type === 'quote' || b.type === 'center' || b.type === 'tableWrap') {
            await walkBlocksPdf(b.blocks);
            if (b.caption) drawWrapped(`Table ${b.num}: ${flattenInlineToText(b.caption, compiled.citeMap, compiled.labels)}`, { font: fItalic, size: 10, lineH: 14, color: muted, align: 'center' });
          } else if (b.type === 'verbatim') {
            drawWrapped(b.text, { font: fMono, size: 9.5, lineH: 13.5 });
            y -= 6;
          } else if (b.type === 'table') {
            for (let r = 0; r < b.rows.length; r += 1) {
              const rowStr = b.rows[r].map((c) => flattenInlineToText(c, compiled.citeMap, compiled.labels)).join('   |   ');
              drawWrapped(rowStr, { font: r === 0 ? fBold : fRegular, size: 10, lineH: 15 });
            }
            y -= 8;
          } else if (b.type === 'figure') {
            const activeFiles = getActiveProject().files;
            const imgKey = resolveProjectFileKey(activeFiles, b.srcName, ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg']);
            const imgData = imgKey ? activeFiles[imgKey] : '';
            if (imgData && /^data:image\/(?:png|jpeg|jpg);base64,/i.test(imgData)) {
              try {
                const bytes = dataUrlToBytes(imgData);
                const img = /image\/png/i.test(imgData) ? await pdfDoc.embedPng(bytes) : await pdfDoc.embedJpg(bytes);
                const scale = Math.min(contentW / img.width, 220 / img.height, 1);
                const w = img.width * scale;
                const h = img.height * scale;
                ensureSpace(h + 18);
                page.drawImage(img, { x: marginX + (contentW - w) / 2, y: y - h, width: w, height: h });
                y -= h + 8;
              } catch { /* fallback if corrupt image */ }
            }
            if (b.caption) drawWrapped(`Figure ${b.num}: ${flattenInlineToText(b.caption, compiled.citeMap, compiled.labels)}`, { font: fItalic, size: 10, lineH: 14, color: muted, align: 'center' });
          } else if (b.type === 'references' && compiled.bibList.length) {
            y -= 8;
            drawWrapped('References', { font: fBold, size: 13, lineH: 18 });
            for (const item of compiled.bibList) {
              drawWrapped(`[${item.index}] ${formatBibItemText(item.entry)}`, { size: 10, lineH: 14.5 });
            }
          }
        }
      };

      for (let pIdx = 0; pIdx < compiled.pages.length; pIdx += 1) {
        if (pIdx > 0) nextPage();
        await walkBlocksPdf(compiled.pages[pIdx]);
      }

      const pages = pdfDoc.getPages();
      pages.forEach((p, idx) => {
        p.drawText(String(idx + 1), { x: pageW / 2 - 4, y: 24, size: 9.5, font: fRegular, color: muted });
      });

      const bytes = await pdfDoc.save();
      download(new Blob([bytes], { type: 'application/pdf' }), `${fileStem(getActiveProject().name) || 'document'}.pdf`);
      toast('PDF exported');
    }

    function loadProjectIntoUi() {
      const proj = getActiveProject();
      projectNameInput.value = proj.name;
      syncEditorPane();
      renderFiles();
      compileNow();
    }

    // Mobile pane toggle bar
    const paneBtns = new Map();
    const paneSwitch = el('div', { class: 'segmented latex-pane-switch', role: 'tablist', 'aria-label': 'Workspace views' },
      [['editor', 'Editor'], ['preview', 'Preview'], ['files', 'Files & Outline']].map(([id, label]) => {
        const lbl = el('label', null,
          el('input', {
            type: 'radio',
            name: 'latex-pane',
            value: id,
            checked: id === mobilePane,
            onChange: () => setMobilePane(id),
          }),
          el('span', null, label));
        paneBtns.set(id, lbl.querySelector('input'));
        return lbl;
      }));

    const ideGrid = el('div', { class: 'latex-ide', 'data-mobile-pane': mobilePane });
    function setMobilePane(next) {
      mobilePane = next;
      ideGrid.dataset.mobilePane = next;
      const radio = paneBtns.get(next);
      if (radio) radio.checked = true;
    }

    // Top studio action bar
    const autoCheck = checkbox('Auto', autoCompile, (on) => {
      autoCompile = on;
      if (on) compileNow();
    });

    const topBar = el('div', { class: 'studio__bar' },
      button('Projects', openProjectsDialog, { size: 'sm', icon: 'folder' }),
      button('New', openTemplatesDialog, { size: 'sm', icon: 'plus' }),
      button('Import', () => pickFiles({ accept: '.tex,.bib,.txt,.zip,image/*', multiple: true }).then((fs) => fs.length && importFiles(fs)), { size: 'sm', icon: 'upload' }),
      button('Export ZIP', exportZip, { size: 'sm', icon: 'download' }),
      el('span', { class: 'toolbar__spacer' }),
      button('Copy LaTeX', () => copyWithToast(editor.value), { size: 'sm', icon: 'copy' }),
      button('Compile', compileNow, { size: 'sm', icon: 'play' }),
      autoCheck,
      button('Print', () => window.print(), { size: 'sm', icon: 'printer', title: 'Print or Save vector PDF from browser' }),
      button('Download PDF', downloadPdf, { size: 'sm', variant: 'primary', icon: 'download' }),
    );

    // 3 Panes
    const sidebarPane = el('aside', { class: 'latex-sidebar', 'aria-label': 'Project files and outline' },
      el('div', { class: 'latex-side-sec' },
        field('Project', projectNameInput)),
      el('div', { class: 'latex-side-sec' },
        el('div', { class: 'latex-side-head' },
          el('span', null, 'Files'),
          el('div', { class: 'row' },
            button('', addNewFilePrompt, { size: 'sm', icon: 'plus', 'aria-label': 'New file', title: 'New file' }),
            button('', () => pickFiles({ accept: '.tex,.bib,.txt,.zip,image/*', multiple: true }).then((fs) => fs.length && importFiles(fs)), { size: 'sm', icon: 'upload', 'aria-label': 'Upload files', title: 'Upload files' }))),
        filesList),
      el('div', { class: 'latex-side-sec latex-side-sec--grow' },
        el('div', { class: 'latex-side-head' }, el('span', null, 'Outline')),
        outlineList));

    const editorPane = el('section', { class: 'latex-editor-pane', 'aria-label': 'Source editor' },
      el('div', { class: 'latex-editor-head' }, activeFileLabel),
      fmtToolbar,
      symbolsPanel,
      findBar,
      el('div', { class: 'latex-editor-body' }, gutter, editor, imageAssetBox));

    const previewPane = el('section', { class: 'latex-preview-pane', 'aria-label': 'Live PDF preview' },
      el('div', { class: 'latex-preview-head' },
        el('div', { class: 'studio__zoom' },
          button('', () => { zoomPct = clamp(zoomPct - 15, 55, 160); applyZoom(); }, { size: 'sm', icon: 'zoomOut', 'aria-label': 'Zoom out' }),
          button('100%', () => { zoomPct = 100; applyZoom(); }, { size: 'sm' }),
          button('', () => { zoomPct = clamp(zoomPct + 15, 55, 160); applyZoom(); }, { size: 'sm', icon: 'zoomIn', 'aria-label': 'Zoom in' }),
          zoomLabel),
        el('div', { class: 'row' }, diagBtn, pageCountEl)),
      logDrawer,
      previewStage);

    ideGrid.append(sidebarPane, editorPane, previewPane);

    const shell = el('div', { class: 'studio latex-studio' },
      topBar,
      paneSwitch,
      ideGrid,
      el('div', { class: 'studio__foot' }, statusLeft, statusRight));

    root.append(stack(shell));

    const onGlobalKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        compileNow();
      } else if (e.key === 'Escape') {
        if (symbolsOpen) { symbolsOpen = false; symbolsPanel.hidden = true; }
        if (findOpen) toggleFind(false);
        if (logOpen) { logOpen = false; logDrawer.hidden = true; }
      }
    };
    document.addEventListener('keydown', onGlobalKey);

    if (ctx.files && ctx.files.length) importFiles(ctx.files).then(loadProjectIntoUi);
    else loadProjectIntoUi();

    return () => {
      clearTimeout(compileTimer);
      document.removeEventListener('keydown', onGlobalKey);
    };
  },
};
