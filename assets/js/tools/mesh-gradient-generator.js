import { el } from '../lib/dom.js';
import { formatHex, harmonies } from '../lib/color.js';
import { canvasToBlob } from '../lib/imaging.js';
import { button, copyField, download, downloadText, field, numberInput, select, slider, stack } from '../ui.js';

function randomInt(min, max) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

export default {
  mount(root) {
    const state = {
      width: 1200,
      height: 800,
      base: '#0f172a',
      grain: 6,
      nodes: [
        { x: 18, y: 24, r: 58, color: '#4f46e5' },
        { x: 80, y: 20, r: 54, color: '#06b6d4' },
        { x: 75, y: 80, r: 62, color: '#ec4899' },
        { x: 22, y: 78, r: 52, color: '#f59e0b' },
      ],
    };

    const canvas = el('canvas', { class: 'preview-canvas', width: state.width, height: state.height });
    const stage = el('div', { class: 'preview-stage' }, canvas);
    const wIn = numberInput(state.width, { min: 128, max: 4096, step: 16, onInput: () => { state.width = Math.max(128, Math.min(4096, Number(wIn.value) || 1200)); render(); } });
    const hIn = numberInput(state.height, { min: 128, max: 4096, step: 16, onInput: () => { state.height = Math.max(128, Math.min(4096, Number(hIn.value) || 800)); render(); } });
    const grainSlider = slider({ label: 'Subtle film grain', min: 0, max: 24, step: 1, value: state.grain, format: (v) => `${v}%`, onInput: (v) => { state.grain = v; render(); } });
    const baseSel = select([
      ['#0f172a', 'Midnight Slate'],
      ['#18181b', 'Charcoal'],
      ['#fafaf9', 'Warm Paper'],
      ['#1e1b4b', 'Deep Indigo'],
    ], state.base, (v) => { state.base = v; render(); });

    const cssField = copyField('CSS background', { multiline: true });
    const nodesHost = el('div', { class: 'grid-2' });

    function buildCss() {
      const layers = state.nodes.map((n) => `radial-gradient(at ${n.x}% ${n.y}%, ${n.color} 0px, transparent ${n.r}%)`);
      return `background-color: ${state.base};\nbackground-image:\n  ${layers.join(',\n  ')};`;
    }

    function buildSvg() {
      const defs = state.nodes.map((n, i) => (
        `    <radialGradient id="g${i}" cx="${n.x}%" cy="${n.y}%" r="${n.r}%"><stop offset="0%" stop-color="${n.color}" stop-opacity="0.92"/><stop offset="100%" stop-color="${n.color}" stop-opacity="0"/></radialGradient>`
      )).join('\n');
      const rects = state.nodes.map((_n, i) => `  <rect width="100%" height="100%" fill="url(#g${i})"/>`).join('\n');
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${state.width} ${state.height}" width="${state.width}" height="${state.height}">\n  <defs>\n${defs}\n  </defs>\n  <rect width="100%" height="100%" fill="${state.base}"/>\n${rects}\n</svg>`;
    }

    function renderNodeControls() {
      nodesHost.replaceChildren(...state.nodes.map((n, idx) => {
        const colIn = el('input', {
          type: 'color', value: n.color, 'aria-label': `Color stop ${idx + 1}`,
          onInput: () => { n.color = colIn.value; render(); },
        });
        const xIn = numberInput(n.x, { min: 0, max: 100, step: 1, onInput: () => { n.x = Number(xIn.value) || 0; render(); } });
        const yIn = numberInput(n.y, { min: 0, max: 100, step: 1, onInput: () => { n.y = Number(yIn.value) || 0; render(); } });
        return el('div', { class: 'panel stack' },
          el('div', { class: 'row' }, el('strong', null, `Stop ${idx + 1}`), colIn),
          el('div', { class: 'grid-2' }, field('X (%)', xIn), field('Y (%)', yIn)));
      }));
    }

    function render() {
      canvas.width = state.width;
      canvas.height = state.height;
      const c = canvas.getContext('2d');
      c.fillStyle = state.base;
      c.fillRect(0, 0, state.width, state.height);

      for (const n of state.nodes) {
        const cx = (n.x / 100) * state.width;
        const cy = (n.y / 100) * state.height;
        const rad = (n.r / 100) * Math.max(state.width, state.height);
        const grad = c.createRadialGradient(cx, cy, 0, cx, cy, rad);
        grad.addColorStop(0, `${n.color}ee`);
        grad.addColorStop(0.55, `${n.color}77`);
        grad.addColorStop(1, `${n.color}00`);
        c.fillStyle = grad;
        c.fillRect(0, 0, state.width, state.height);
      }

      if (state.grain > 0) {
        const img = c.getImageData(0, 0, state.width, state.height);
        const d = img.data;
        const amp = state.grain * 1.4;
        for (let i = 0; i < d.length; i += 4) {
          const delta = (Math.random() - 0.5) * amp;
          d[i] = Math.max(0, Math.min(255, d[i] + delta));
          d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + delta));
          d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + delta));
        }
        c.putImageData(img, 0, 0);
      }

      cssField.set(buildCss());
    }

    function randomize() {
      const h = randomInt(0, 359);
      const pal = harmonies({ r: 0, g: 0, b: 0, a: 1, h, s: 78, l: 55 });
      const hexes = (pal?.tetradic || []).map((c) => formatHex(c).slice(0, 7));
      state.nodes.forEach((n, i) => {
        n.x = randomInt(10, 90);
        n.y = randomInt(10, 90);
        n.r = randomInt(46, 72);
        if (hexes[i]) n.color = hexes[i];
      });
      renderNodeControls();
      render();
    }

    const randBtn = button('Randomize mesh', randomize, { variant: 'primary' });
    const pngBtn = button('Download PNG', async () => download(await canvasToBlob(canvas, 'image/png', 1), 'mesh-gradient.png'), { icon: 'download' });
    const svgBtn = button('Download SVG', () => downloadText(buildSvg(), 'mesh-gradient.svg', 'image/svg+xml;charset=utf-8'), { icon: 'download' });

    root.append(stack(
      el('div', { class: 'options' },
        el('div', { class: 'toolbar' }, randBtn, pngBtn, svgBtn),
        el('div', { class: 'grid-2' }, field('Width (px)', wIn), field('Height (px)', hIn)),
        el('div', { class: 'grid-2' }, field('Backdrop base', baseSel), grainSlider),
        nodesHost),
      stage,
      cssField.el,
    ));

    renderNodeControls();
    render();
  },
};
