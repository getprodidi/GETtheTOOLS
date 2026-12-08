import { el } from '../lib/dom.js';
import { button, codeBlock, download, field, numberInput, select, slider, stack } from '../ui.js';

const BLENDS = [['overlay', 'Overlay'], ['soft-light', 'Soft light'], ['multiply', 'Multiply'], ['screen', 'Screen'], ['normal', 'Normal']];

export default {
  mount(root) {
    const state = { frequency: 0.8, octaves: 3, seed: 7, opacity: 0.35, size: 160, blend: 'overlay' };

    const grain = el('div', { style: { position: 'absolute', inset: '0' } });
    const tile = el('div', {
      style: {
        position: 'relative', width: '100%', maxWidth: '420px', aspectRatio: '4 / 3', overflow: 'hidden',
        borderRadius: 'var(--r-m)', border: '1px solid var(--line-strong)',
        background: 'linear-gradient(135deg, var(--surface-2), var(--ink))',
      },
    }, grain);
    const stage = el('div', { class: 'preview-stage' }, tile);
    const css = codeBlock('');
    const sizeNote = el('p', { class: 'muted', style: { margin: '0', fontSize: '12px' } });

    const frequencySlider = slider({
      label: 'Base frequency', min: 0.05, max: 2, step: 0.01, value: state.frequency,
      format: (value) => value.toFixed(2),
      onInput: (value) => {
        state.frequency = value;
        paint();
      },
    });

    const octaveSlider = slider({
      label: 'Octaves', min: 1, max: 5, step: 1, value: state.octaves,
      format: (value) => String(value),
      onInput: (value) => {
        state.octaves = value;
        paint();
      },
    });

    const opacitySlider = slider({
      label: 'Opacity', min: 0.05, max: 1, step: 0.01, value: state.opacity,
      format: (value) => `${Math.round(value * 100)}%`,
      onInput: (value) => {
        state.opacity = value;
        paint();
      },
    });

    const sizeSlider = slider({
      label: 'Tile size', min: 64, max: 400, step: 8, value: state.size,
      format: (value) => `${value} px`,
      onInput: (value) => {
        state.size = value;
        paint();
      },
    });

    const seedInput = numberInput(state.seed, {
      min: 1, max: 999, step: 1, 'aria-label': 'Noise seed',
      onInput: (event) => {
        state.seed = Math.max(1, Math.round(Number(event.target.value) || 1));
        paint();
      },
    });

    const blendSelect = select(BLENDS, state.blend, (value) => {
      state.blend = value;
      paint();
    });

    function buildSvg() {
      const { frequency, octaves, seed, opacity, size } = state;
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><filter id="n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${frequency}" numOctaves="${octaves}" seed="${seed}" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#n)" opacity="${opacity}"/></svg>`;
    }

    function paint() {
      const svg = buildSvg();
      const uri = `data:image/svg+xml,${encodeURIComponent(svg)}`;
      grain.style.backgroundImage = `url("${uri}")`;
      grain.style.backgroundSize = `${state.size}px ${state.size}px`;
      grain.style.mixBlendMode = state.blend;

      css.pre.textContent = `.grain {\n  position: relative;\n}\n\n.grain::after {\n  content: "";\n  position: absolute;\n  inset: 0;\n  background-image: url("${uri}");\n  background-size: ${state.size}px ${state.size}px;\n  mix-blend-mode: ${state.blend};\n  pointer-events: none;\n}`;

      const bytes = new Blob([svg]).size;
      sizeNote.textContent = `The SVG tile is ${bytes} bytes, ${uri.length} characters as a data URI.`;
    }

    root.append(stack(
      stage,
      el('div', { class: 'options' },
        frequencySlider,
        el('div', { class: 'grid-2' }, octaveSlider, sizeSlider),
        opacitySlider,
        el('div', { class: 'grid-2' },
          field('Seed', seedInput),
          field('Blend mode', blendSelect)),
        el('div', { class: 'toolbar' },
          button('Random seed', () => {
            state.seed = 1 + Math.floor(Math.random() * 999);
            seedInput.value = String(state.seed);
            paint();
          }, { size: 'sm', icon: 'refresh' }),
          button('Download SVG', () => download(new Blob([buildSvg()], { type: 'image/svg+xml' }), 'noise-tile.svg'), { size: 'sm', icon: 'download' }))),
      sizeNote,
      css.el,
    ));

    paint();
  },
};
