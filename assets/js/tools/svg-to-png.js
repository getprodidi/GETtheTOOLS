import { el } from '../lib/dom.js';
import { FORMATS, encodeCanvas, supportsWebp } from '../lib/imaging.js';
import { button, download, field, fileDrop, select, stack, textarea } from '../ui.js';

const SAMPLE = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
  <rect width="256" height="256" rx="32" fill="#171717" />
  <circle cx="128" cy="128" r="76" fill="none" stroke="#fafafa" stroke-width="10" />
  <path d="M96 128l22 22 46-46" fill="none" stroke="#4ade80" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" />
</svg>`;

function stripDangerousSvg(source) {
  const doc = new DOMParser().parseFromString(source, 'image/svg+xml');
  if (doc.querySelector('parsererror')) throw new Error('Invalid SVG XML markup.');
  const svg = doc.documentElement;
  if (!svg || svg.tagName.toLowerCase() !== 'svg') throw new Error('Expected a root <svg> tag.');
  for (const elBad of [...svg.querySelectorAll('script, iframe, object, embed, foreignObject')]) elBad.remove();
  for (const node of [svg, ...svg.querySelectorAll('*')]) {
    for (const attr of [...node.attributes]) {
      if (attr.name.toLowerCase().startsWith('on')) node.removeAttribute(attr.name);
    }
  }
  const vb = svg.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
  const w = parseFloat(svg.getAttribute('width')) || (vb?.length === 4 ? vb[2] : 512) || 512;
  const h = parseFloat(svg.getAttribute('height')) || (vb?.length === 4 ? vb[3] : 512) || 512;
  if (!svg.getAttribute('width')) svg.setAttribute('width', String(w));
  if (!svg.getAttribute('height')) svg.setAttribute('height', String(h));
  return { markup: new XMLSerializer().serializeToString(svg), baseW: Math.max(1, w), baseH: Math.max(1, h) };
}

export default {
  mount(root, ctx) {
    const input = textarea({ value: ctx.text || SAMPLE, rows: 8, mono: true, placeholder: 'Paste SVG markup or open an .svg file', 'aria-label': 'SVG source', onInput: render });
    const scaleSel = select([['1', '1x'], ['2', '2x'], ['3', '3x'], ['4', '4x']], '2', render);
    const fmts = [['png', 'PNG'], ['jpeg', 'JPEG']];
    if (supportsWebp()) fmts.push(['webp', 'WebP']);
    const fmtSel = select(fmts, 'png');
    const bgSel = select([['transparent', 'Transparent'], ['#ffffff', 'White'], ['#0a0a0a', 'Black']], 'transparent', render);

    const canvas = el('canvas', { class: 'preview-canvas' });
    const stage = el('div', { class: 'preview-stage preview-stage--checker' }, canvas);
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const saveBtn = button('Download PNG', saveOut, { variant: 'primary', icon: 'download' });
    const sendBtn = button('Send to tool', sendOut, { icon: 'arrowRight' });
    let ready = false;

    async function render() {
      const raw = input.value.trim();
      if (!raw) {
        ready = false;
        stage.hidden = true;
        saveBtn.disabled = sendBtn.disabled = true;
        status.textContent = 'Paste SVG markup or drop an .svg file.';
        status.className = 'tool-status';
        return;
      }
      try {
        const { markup, baseW, baseH } = stripDangerousSvg(raw);
        const scale = Number(scaleSel.value) || 1;
        const w = Math.min(4096, Math.round(baseW * scale));
        const h = Math.min(4096, Math.round(baseH * scale));
        const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        try {
          const img = new Image();
          await new Promise((resolve, reject) => {
            img.onload = resolve;
            img.onerror = () => reject(new Error('Browser could not rasterize this SVG.'));
            img.src = url;
          });
          canvas.width = w;
          canvas.height = h;
          const c = canvas.getContext('2d');
          c.clearRect(0, 0, w, h);
          if (bgSel.value !== 'transparent') {
            c.fillStyle = bgSel.value;
            c.fillRect(0, 0, w, h);
          }
          c.drawImage(img, 0, 0, w, h);
          ready = true;
          stage.hidden = false;
          saveBtn.disabled = sendBtn.disabled = false;
          status.textContent = `Rendered ${w} × ${h} px (${scale}x).`;
          status.className = 'tool-status is-ok';
        } finally {
          URL.revokeObjectURL(url);
        }
      } catch (err) {
        ready = false;
        stage.hidden = true;
        saveBtn.disabled = sendBtn.disabled = true;
        status.textContent = err.message;
        status.className = 'tool-status is-error';
      }
    }

    async function saveOut() {
      if (!ready) return;
      const fmt = fmtSel.value;
      const blob = await encodeCanvas(canvas, { format: fmt, quality: 0.92 });
      download(blob, `rasterized.${FORMATS[fmt].ext}`);
    }

    async function sendOut() {
      if (!ready) return;
      const fmt = fmtSel.value;
      const blob = await encodeCanvas(canvas, { format: fmt, quality: 0.92 });
      const { openSendFilesDialog } = await import('../app/chain.js');
      openSendFilesDialog([new File([blob], `rasterized.${FORMATS[fmt].ext}`, { type: blob.type })]);
    }

    fmtSel.addEventListener('change', () => {
      if (saveBtn.lastChild) saveBtn.lastChild.textContent = `Download ${FORMATS[fmtSel.value].ext.toUpperCase()}`;
    });

    const drop = fileDrop({
      accept: '.svg,image/svg+xml', multiple: false, compact: true, label: 'Drop an .svg file here',
      onFiles: async ([f]) => { input.value = await f.text(); render(); },
    });

    root.append(stack(
      drop.el,
      input,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Rasterize options'),
        el('div', { class: 'grid-3' }, field('Scale factor', scaleSel), field('Output format', fmtSel), field('Background', bgSel))),
      el('div', { class: 'toolbar' }, saveBtn, sendBtn, button('Load example', () => { input.value = SAMPLE; render(); })),
      status,
      stage,
    ));

    if (ctx.files?.[0]) ctx.files[0].text().then((t) => { input.value = t; render(); });
    else render();
  },
};
