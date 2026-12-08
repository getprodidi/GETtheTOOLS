import { el } from '../lib/dom.js';
import { clamp, formatBytes } from '../lib/format.js';
import { makeCanvas } from '../lib/imaging.js';
import { buildZoomBar, openStudioExportDialog } from '../lib/studio-ui.js';
import {
  button, checkbox, codeBlock, copyWithToast, downloadText, field, icon,
  pickFiles, segmented, stats, textarea, toast,
} from '../ui.js';
import { openSendTextDialog } from '../app/chain.js';

const SAMPLE = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
  <!-- Decorative sample badge -->
  <g id="layer-1" data-name="Grid Mark">
    <rect x="16" y="16" width="208" height="208" rx="24" fill="#171717" stroke="#e5e5e5" stroke-width="2" />
    <circle cx="120" cy="120" r="52" fill="none" stroke="#ffffff" stroke-width="4" />
    <path d="M120 48v144M48 120h144" stroke="#a3a3a3" stroke-width="2.5" stroke-linecap="round" />
  </g>
</svg>`;

const DROP_ATTRS = /^(?:xmlns:(?:inkscape|sodipodi|sketch|illustrator|xlink)|inkscape:|sodipodi:|data-name$)/i;

function sanitizeAndInspectSvg(source, opts) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(source, 'image/svg+xml');
  const parseError = doc.querySelector('parsererror');
  if (parseError) throw new Error('The SVG markup could not be parsed. Check closing tags and attributes.');
  const svg = doc.documentElement;
  if (!svg || svg.tagName.toLowerCase() !== 'svg') throw new Error('Expected a root <svg> element.');

  let dropped = 0;
  for (const dangerous of [...svg.querySelectorAll('script, foreignObject, iframe, embed, object')]) {
    dangerous.remove();
    dropped += 1;
  }
  const all = [svg, ...svg.querySelectorAll('*')];
  for (const node of all) {
    if (opts.stripMetadata && /^(?:metadata|title|desc)$/i.test(node.tagName)) {
      node.remove();
      continue;
    }
    for (const attr of [...node.attributes]) {
      const name = attr.name;
      if (name.toLowerCase().startsWith('on')) {
        node.removeAttribute(name);
        dropped += 1;
        continue;
      }
      if (opts.stripEditor && DROP_ATTRS.test(name)) node.removeAttribute(name);
      if (opts.stripIds && name.toLowerCase() === 'id') node.removeAttribute(name);
    }
  }

  let output = new XMLSerializer().serializeToString(svg);
  if (opts.stripComments) output = output.replace(/<!--[\s\S]*?-->/g, '');
  if (opts.roundNumbers) {
    output = output.replace(/(\d+\.\d{3,})/g, (m) => String(Number(Number(m).toFixed(2))));
  }
  if (opts.minify) {
    output = output.replace(/>\s+</g, '><').replace(/\s{2,}/g, ' ').trim();
  }

  return {
    output,
    dropped,
    width: svg.getAttribute('width') || 'auto',
    height: svg.getAttribute('height') || 'auto',
    viewBox: svg.getAttribute('viewBox') || 'none',
    elements: svg.querySelectorAll('*').length,
  };
}

export default {
  mount(root, ctx) {
    const opts = {
      stripComments: true,
      stripMetadata: true,
      stripEditor: true,
      stripIds: false,
      roundNumbers: true,
      minify: true,
    };

    let activePanel = 'optimize';
    let surfaceBg = 'checker';
    let zoomFactor = 1;
    let currentSvg = '';
    let lastInfo = null;
    let svgText = ctx.text || SAMPLE;

    const previewImg = el('img', {
      alt: 'SVG preview',
      style: { display: 'block', width: '240px', height: '240px', objectFit: 'contain' },
    });
    const frameBox = el('div', { class: 'studio__frame' }, previewImg);
    const viewport = el('div', { class: 'studio__viewport' }, frameBox);
    const zoomBar = buildZoomBar({
      onZoomOut: () => { zoomFactor = clamp(zoomFactor / 1.25, 0.25, 4); applyZoom(); },
      onPreset: (f) => { zoomFactor = f; applyZoom(); },
      onZoomIn: () => { zoomFactor = clamp(zoomFactor * 1.25, 0.25, 4); applyZoom(); },
      onFit: () => { zoomFactor = 1; applyZoom(); },
      initialLabel: '100%',
    });
    const stage = el('div', { class: 'studio__stage' }, viewport, zoomBar.el);
    const panel = el('aside', { class: 'studio__panel', 'aria-label': 'SVG studio inspector' });
    const dimFoot = el('span', { class: 'studio__foot-status' });

    const saveBtn = button('Download SVG', () => {
      if (currentSvg) downloadText(currentSvg, 'optimized.svg', 'image/svg+xml;charset=utf-8');
    }, { size: 'sm', variant: 'primary', icon: 'download' });
    const pngBtn = button('Export PNG', () => openStudioExportDialog({
      renderFullCanvas: rasterizeSvg,
      baseName: 'svg-render',
    }), { size: 'sm', icon: 'image' });
    const dataUriBtn = button('Copy URI', () => {
      if (currentSvg) copyWithToast(`data:image/svg+xml;utf8,${encodeURIComponent(currentSvg)}`);
    }, { size: 'sm', icon: 'copy' });
    const sendBtn = button('Send to tool', () => currentSvg && openSendTextDialog(currentSvg), { size: 'sm', icon: 'arrowRight' });

    function rasterizeSvg() {
      const nW = Math.max(128, Math.min(2048, Number.parseInt(lastInfo?.width || '512', 10) || 512));
      const nH = Math.max(128, Math.min(2048, Number.parseInt(lastInfo?.height || String(nW), 10) || nW));
      const c = makeCanvas(nW, nH);
      if (previewImg.complete && previewImg.naturalWidth > 0) {
        c.getContext('2d').drawImage(previewImg, 0, 0, nW, nH);
      }
      return c;
    }

    function applyZoom() {
      const base = 240 * zoomFactor;
      previewImg.style.width = `${Math.round(base)}px`;
      previewImg.style.height = `${Math.round(base)}px`;
      zoomBar.setLabel(`${Math.round(zoomFactor * 100)}%`);
      stage.classList.toggle('studio__stage--dark', surfaceBg === 'dark');
      stage.classList.toggle('studio__stage--light', surfaceBg === 'light');
    }

    function updateSvg() {
      const raw = svgText.trim();
      if (!raw) {
        currentSvg = '';
        lastInfo = null;
        previewImg.removeAttribute('src');
        saveBtn.disabled = pngBtn.disabled = dataUriBtn.disabled = sendBtn.disabled = true;
        dimFoot.textContent = 'Paste SVG markup or open an .svg file.';
        if (activePanel === 'optimize') renderPanel();
        return;
      }
      try {
        const res = sanitizeAndInspectSvg(raw, opts);
        currentSvg = res.output;
        lastInfo = res;
        previewImg.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(currentSvg)}`;
        saveBtn.disabled = pngBtn.disabled = dataUriBtn.disabled = sendBtn.disabled = false;
        const inBytes = new Blob([raw]).size;
        const outBytes = new Blob([currentSvg]).size;
        const savedPct = inBytes ? Math.round(((inBytes - outBytes) / inBytes) * 100) : 0;
        res.inBytes = inBytes;
        res.outBytes = outBytes;
        res.savedPct = savedPct;
        dimFoot.textContent = `${formatBytes(inBytes)} -> ${formatBytes(outBytes)} (${savedPct >= 0 ? `-${savedPct}%` : `+${-savedPct}%`}) · viewBox ${res.viewBox} · ${res.elements} elements`;
      } catch (err) {
        currentSvg = '';
        lastInfo = { error: err.message };
        saveBtn.disabled = pngBtn.disabled = dataUriBtn.disabled = sendBtn.disabled = true;
        dimFoot.textContent = err.message;
      }
      applyZoom();
      if (activePanel === 'optimize' || activePanel === 'code') renderOutBlock();
    }

    let outBlock = null;
    let metricsWrap = null;
    function renderOutBlock() {
      if (metricsWrap) {
        if (lastInfo?.error) {
          metricsWrap.replaceChildren(el('p', { class: 'tool-status is-error' }, lastInfo.error));
        } else if (lastInfo) {
          metricsWrap.replaceChildren(stats([
            ['Original', formatBytes(lastInfo.inBytes)],
            ['Optimized', `${formatBytes(lastInfo.outBytes)} (${lastInfo.savedPct >= 0 ? `-${lastInfo.savedPct}%` : `+${-lastInfo.savedPct}%`})`],
            ['viewBox', lastInfo.viewBox],
            ['Elements', String(lastInfo.elements)],
          ]));
        } else {
          metricsWrap.replaceChildren();
        }
      }
      if (outBlock) outBlock.pre.textContent = currentSvg;
    }

    const railButtons = new Map();
    const rail = el('div', { class: 'studio__rail', role: 'toolbar', 'aria-label': 'SVG studio tools' },
      [
        { id: 'optimize', label: 'Optimize rules & metrics', icon: 'sliders' },
        { id: 'code', label: 'SVG source & output', icon: 'code' },
        { id: 'stage', label: 'Preview background', icon: 'palette' },
      ].map((t) => {
        const btn = el('button', {
          type: 'button',
          class: `studio__tool${t.id === activePanel ? ' is-active' : ''}`,
          'aria-label': t.label,
          title: t.label,
          'aria-pressed': String(t.id === activePanel),
          onClick: () => {
            activePanel = t.id;
            for (const [k, node] of railButtons) {
              node.classList.toggle('is-active', k === activePanel);
              node.setAttribute('aria-pressed', String(k === activePanel));
            }
            renderPanel();
          },
        }, icon(t.icon, 18));
        railButtons.set(t.id, btn);
        return btn;
      }));

    function renderPanel() {
      panel.replaceChildren();
      outBlock = null;
      metricsWrap = null;

      if (activePanel === 'optimize') {
        metricsWrap = el('div');
        const rules = [
          ['stripComments', 'Remove XML comments'],
          ['stripMetadata', 'Remove metadata, title, desc'],
          ['stripEditor', 'Strip editor attributes'],
          ['stripIds', 'Remove id attributes'],
          ['roundNumbers', 'Round numbers to 2 decimals'],
          ['minify', 'Minify whitespace'],
        ].map(([key, label]) => checkbox(label, opts[key], (on) => { opts[key] = on; updateSvg(); }));
        panel.append(
          el('section', { class: 'studio__section' },
            el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, 'Optimization rules')),
            el('div', { class: 'stack' }, rules)),
          el('section', { class: 'studio__section' },
            el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, 'Inspection')),
            metricsWrap),
        );
        renderOutBlock();
        return;
      }

      if (activePanel === 'code') {
        const ed = textarea({
          value: svgText,
          rows: 10,
          mono: true,
          placeholder: 'Paste <svg> markup here',
          'aria-label': 'SVG source markup',
          onInput: () => { svgText = ed.value; updateSvg(); },
        });
        outBlock = codeBlock(currentSvg);
        panel.append(
          el('section', { class: 'studio__section' },
            el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, 'Input markup')),
            field('Source SVG', ed)),
          el('section', { class: 'studio__section' },
            el('div', { class: 'studio__section-head' },
              el('span', { class: 'studio__section-title' }, 'Optimized output'),
              button('Copy SVG', () => currentSvg && copyWithToast(currentSvg), { size: 'sm', icon: 'copy' })),
            outBlock.el),
        );
        return;
      }

      panel.append(el('section', { class: 'studio__section' },
        el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, 'Stage backdrop')),
        segmented('svg-bg', [
          ['checker', 'Checker'],
          ['dark', 'Dark'],
          ['light', 'Light'],
        ], surfaceBg, (v) => { surfaceBg = v; applyZoom(); }),
        el('p', { class: 'field__hint' }, 'Scripts, foreignObject tags, and inline event handlers are automatically stripped before previewing.')));
    }

    const shell = el('div', { class: 'studio' },
      el('div', { class: 'studio__bar' },
        el('span', { class: 'studio__bar-title' }, 'SVG studio'),
        button('Example', () => { svgText = SAMPLE; renderPanel(); updateSvg(); }, { size: 'sm' }),
        button('Open SVG', () => pickFiles({ accept: '.svg,image/svg+xml' }).then(async ([f]) => {
          if (!f) return;
          svgText = await f.text();
          renderPanel();
          updateSvg();
        }), { size: 'sm', icon: 'upload' }),
        dataUriBtn, sendBtn, pngBtn, saveBtn),
      el('div', { class: 'studio__workspace' }, rail, stage, panel),
      el('div', { class: 'studio__foot' }, dimFoot, el('span', null, 'Runs in this browser · nothing uploaded')));

    root.append(shell);
    renderPanel();
    if (ctx.files?.[0]) {
      ctx.files[0].text().then((txt) => { svgText = txt; renderPanel(); updateSvg(); }).catch((e) => toast(e.message, 'error'));
    } else {
      updateSvg();
    }
  },
};
