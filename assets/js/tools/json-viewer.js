import { el } from '../lib/dom.js';
import { stack, stats, button, textInput } from '../ui.js';

const SAMPLE = {
  service: 'GETtheTOOLS Local Suite',
  version: 3,
  offline: true,
  features: ['Command palette', 'Offline workers', 'Zero uploads'],
  metrics: { tools: 330, categories: 12, latencyMs: 0 },
  maintainer: null,
};

export default {
  mount(root, ctx) {
    let parsed = SAMPLE;
    let expandDepth = 2;
    let filterText = '';

    const rawIn = el('textarea', {
      class: 'textarea textarea--mono',
      rows: 7,
      value: ctx.text || JSON.stringify(SAMPLE, null, 2),
      placeholder: 'Paste valid JSON to explore its tree',
      'aria-label': 'JSON input',
      onInput: parseAndRender,
    });
    const searchIn = textInput('', { placeholder: 'Filter keys or values...', 'aria-label': 'Filter JSON nodes', onInput: () => { filterText = searchIn.value.trim().toLowerCase(); paintTree(); } });
    const treeHost = el('div', { class: 'panel stack', style: { maxHeight: '420px', overflow: 'auto', fontFamily: 'var(--font-mono)', fontSize: '13px' } });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const statSlot = el('div');
    const selectedPath = el('p', { class: 'tool-status' }, 'Click any key/node row to copy its JSONPath.');

    function typeTag(v) {
      if (v === null) return 'null';
      if (Array.isArray(v)) return `array[${v.length}]`;
      return typeof v;
    }

    function matchesSearch(key, val) {
      if (!filterText) return true;
      if (String(key).toLowerCase().includes(filterText)) return true;
      if (val === null || typeof val !== 'object') return String(val).toLowerCase().includes(filterText);
      return JSON.stringify(val).toLowerCase().includes(filterText);
    }

    function renderNode(key, val, pathStr, depth) {
      if (!matchesSearch(key, val)) return null;
      const isObj = val !== null && typeof val === 'object';
      if (!isObj) {
        const preview = typeof val === 'string' ? JSON.stringify(val) : String(val);
        return el('button', {
          type: 'button',
          class: 'row',
          style: { width: '100%', justifyContent: 'space-between', background: 'transparent', border: 0, padding: '4px 8px', textAlign: 'left', color: 'var(--ink)', cursor: 'pointer', paddingLeft: `${depth * 14 + 8}px` },
          onClick: () => { navigator.clipboard?.writeText(pathStr).catch(() => {}); selectedPath.textContent = `Copied path: ${pathStr} = ${preview}`; },
        }, el('span', null, el('strong', null, `${key}: `), preview), el('span', { class: 'tag' }, typeTag(val)));
      }

      const entries = Array.isArray(val) ? val.map((v, i) => [String(i), v, `${pathStr}[${i}]`]) : Object.entries(val).map(([k, v]) => [k, v, /^[a-zA-Z_$][\w$]*$/.test(k) ? `${pathStr}.${k}` : `${pathStr}[${JSON.stringify(k)}]`]);
      const kids = entries.map(([k, v, p]) => renderNode(k, v, p, depth + 1)).filter(Boolean);
      const det = el('details', { open: filterText ? true : depth < expandDepth, style: { paddingLeft: `${depth > 0 ? 12 : 0}px` } });
      const sum = el('summary', {
        class: 'faq__q',
        style: { border: 0, padding: '4px 8px' },
        onClick: () => { navigator.clipboard?.writeText(pathStr).catch(() => {}); selectedPath.textContent = `Path: ${pathStr} (${typeTag(val)})`; },
      }, el('span', null, `${key}`), el('span', { class: 'tag' }, typeTag(val)));
      det.append(sum, ...kids);
      return det;
    }

    function paintTree() {
      if (parsed === undefined) { treeHost.replaceChildren(); return; }
      const node = renderNode('$', parsed, '$', 0);
      treeHost.replaceChildren(node || el('p', { class: 'muted' }, 'No keys or values match the filter.'));
    }

    function parseAndRender() {
      const txt = rawIn.value.trim();
      if (!txt) { parsed = undefined; treeHost.replaceChildren(); statSlot.replaceChildren(); status.textContent = 'Paste JSON to view.'; return; }
      try {
        parsed = JSON.parse(txt);
        const totalChars = txt.length;
        const topKeys = Array.isArray(parsed) ? parsed.length : (parsed && typeof parsed === 'object' ? Object.keys(parsed).length : 1);
        statSlot.replaceChildren(stats([
          ['Root type', typeTag(parsed)],
          ['Top entries', String(topKeys)],
          ['Size', `${totalChars} chars`],
        ]));
        status.textContent = 'Valid JSON tree ready.';
        status.className = 'tool-status is-ok';
        paintTree();
      } catch (err) {
        parsed = undefined;
        treeHost.replaceChildren();
        status.textContent = err.message || 'Invalid JSON';
        status.className = 'tool-status is-error';
      }
    }

    root.append(stack(
      rawIn,
      el('div', { class: 'toolbar' },
        button('Expand all', () => { expandDepth = 99; paintTree(); }, { size: 'sm' }),
        button('Collapse to root', () => { expandDepth = 1; paintTree(); }, { size: 'sm' }),
        button('Load example', () => { rawIn.value = JSON.stringify(SAMPLE, null, 2); parseAndRender(); }, { size: 'sm' })),
      searchIn,
      status,
      statSlot,
      selectedPath,
      treeHost,
    ));

    parseAndRender();
  },
};
