import { el } from '../lib/dom.js';
import { formatHex } from '../lib/color.js';
import { button, codeBlock, colorInput, field, segmented, slider, stack } from '../ui.js';
import { openSendTextDialog } from '../app/chain.js';

function shiftHex(hex, delta) {
  const n = parseInt(hex.slice(1, 7), 16);
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `#${clamp(r + r * delta)}${clamp(g + g * delta)}${clamp(b + b * delta)}`;
}

export default {
  mount(root) {
    const state = {
      surface: '#e0e5ec',
      shape: 'flat',
      angle: 145,
      size: 180,
      radius: 28,
      distance: 12,
      blur: 24,
      intensity: 15,
    };

    const colorPick = colorInput(state.surface, ({ color, valid }) => {
      if (valid && color) {
        state.surface = formatHex(color).slice(0, 7);
        render();
      }
    });
    const shapeSel = segmented('neu-shape', [
      ['flat', 'Flat'],
      ['concave', 'Concave'],
      ['convex', 'Convex'],
      ['pressed', 'Pressed'],
    ], state.shape, (v) => { state.shape = v; render(); }, { label: 'Surface curvature' });

    const sizeSlider = slider({ label: 'Box size', min: 100, max: 260, value: state.size, format: (v) => `${v}px`, onInput: (v) => { state.size = v; render(); } });
    const radiusSlider = slider({ label: 'Radius', min: 0, max: 80, value: state.radius, format: (v) => `${v}px`, onInput: (v) => { state.radius = v; render(); } });
    const distSlider = slider({ label: 'Distance', min: 2, max: 32, value: state.distance, format: (v) => `${v}px`, onInput: (v) => { state.distance = v; render(); } });
    const blurSlider = slider({ label: 'Blur', min: 4, max: 64, value: state.blur, format: (v) => `${v}px`, onInput: (v) => { state.blur = v; render(); } });
    const intensitySlider = slider({ label: 'Light contrast', min: 5, max: 35, value: state.intensity, format: (v) => `${v}%`, onInput: (v) => { state.intensity = v; render(); } });
    const angleSlider = slider({ label: 'Light angle', min: 0, max: 315, step: 45, value: state.angle, format: (v) => `${v}deg`, onInput: (v) => { state.angle = v; render(); } });

    const stage = el('div', {
      style: { display: 'grid', placeItems: 'center', minHeight: '280px', padding: '24px', borderRadius: 'var(--r-m)', border: '1px solid var(--line)' },
    });
    const previewCard = el('div', { style: { display: 'grid', placeItems: 'center', fontFamily: 'var(--mono)', fontSize: '12px' } }, 'Soft UI');
    stage.append(previewCard);
    const note = el('p', { class: 'muted' });
    const out = codeBlock('');

    function render() {
      const k = state.intensity / 100;
      const light = shiftHex(state.surface, k);
      const dark = shiftHex(state.surface, -k);
      const rad = (state.angle * Math.PI) / 180;
      const dx = Math.round(Math.cos(rad) * state.distance);
      const dy = Math.round(Math.sin(rad) * state.distance);
      const inset = state.shape === 'pressed' ? 'inset ' : '';
      const shadow = `${inset}${dx}px ${dy}px ${state.blur}px ${dark},\n  ${inset}${-dx}px ${-dy}px ${state.blur}px ${light}`;

      let bg = state.surface;
      if (state.shape === 'concave') bg = `linear-gradient(${state.angle}deg, ${dark}, ${light})`;
      else if (state.shape === 'convex') bg = `linear-gradient(${state.angle}deg, ${light}, ${dark})`;

      const lum = parseInt(state.surface.slice(1, 3), 16);
      note.textContent = (lum < 25 || lum > 245)
        ? 'Midtone surfaces work best for neumorphism because both highlights and dark shadows stay visible.'
        : 'Midtone highlight and shadow offsets stay balanced on this surface.';

      stage.style.background = state.surface;
      previewCard.style.width = `${state.size}px`;
      previewCard.style.height = `${state.size}px`;
      previewCard.style.borderRadius = `${state.radius}px`;
      previewCard.style.background = bg;
      previewCard.style.color = lum > 130 ? '#18181b' : '#f4f4f5';
      previewCard.style.boxShadow = shadow.replace(/\n\s+/g, ' ');

      out.pre.textContent = `.soft-surface {\n  border-radius: ${state.radius}px;\n  background: ${bg};\n  box-shadow: ${shadow};\n}`;
    }

    root.append(stack(
      stage,
      note,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Surface controls'),
        field('Base surface color', colorPick.el),
        shapeSel,
        el('div', { class: 'grid-2' }, sizeSlider, radiusSlider, distSlider, blurSlider, intensitySlider, angleSlider)),
      el('div', { class: 'toolbar' }, button('Send CSS to tool', () => openSendTextDialog(out.pre.textContent), { icon: 'arrowRight' })),
      out.el,
    ));
    render();
  },
};
