import { el } from '../lib/dom.js';
import { parseColor } from '../lib/color.js';
import { checkbox, codeBlock, colorInput, field, notice, select, slider, stack } from '../ui.js';

export default {
  mount(root) {
    const state = { blur: 16, tint: '#ffffff', alpha: 0.28, saturate: 140, radius: 18, borderAlpha: 0.35, shadow: true, text: 'light' };

    const card = el('div', { style: { position: 'relative', zIndex: '1', width: '100%', maxWidth: '320px', padding: '24px' } },
      el('h3', { style: { margin: '0 0 8px', fontSize: '20px', lineHeight: '1.2' } }, 'Glass card'),
      el('p', { style: { margin: '0', fontSize: '14px', lineHeight: '1.5' } }, 'Backdrop blur samples the shapes behind this card.'));

    const scene = el('div', {
      style: {
        position: 'relative', width: '100%', maxWidth: '520px', minHeight: '320px', padding: '24px',
        display: 'grid', placeItems: 'center', overflow: 'hidden', borderRadius: 'var(--r-m)',
        background: 'linear-gradient(135deg, #312e81, #7c3aed 45%, #ec4899 75%, #f59e0b)',
      },
    });
    [
      { size: 120, left: '6%', top: '8%', color: '#22d3ee' },
      { size: 150, left: '58%', top: '-4%', color: '#f43f5e' },
      { size: 90, left: '72%', top: '66%', color: '#a3e635' },
      { size: 64, left: '18%', top: '72%', color: '#fde047' },
    ].forEach((shape) => {
      scene.append(el('div', {
        style: {
          position: 'absolute', left: shape.left, top: shape.top, width: `${shape.size}px`, height: `${shape.size}px`,
          borderRadius: '50%', background: shape.color,
        },
      }));
    });
    scene.append(card);
    const stage = el('div', { class: 'preview-stage' }, scene);
    const css = codeBlock('');

    const blurSlider = slider({ label: 'Blur', min: 0, max: 40, step: 1, value: state.blur, format: (value) => `${value} px`, onInput: (value) => { state.blur = value; paint(); } });
    const saturationSlider = slider({ label: 'Saturation', min: 100, max: 220, step: 5, value: state.saturate, format: (value) => `${value}%`, onInput: (value) => { state.saturate = value; paint(); } });
    const alphaSlider = slider({ label: 'Tint opacity', min: 0, max: 0.9, step: 0.01, value: state.alpha, format: (value) => `${Math.round(value * 100)}%`, onInput: (value) => { state.alpha = value; paint(); } });
    const radiusSlider = slider({ label: 'Corner radius', min: 0, max: 40, step: 1, value: state.radius, format: (value) => `${value} px`, onInput: (value) => { state.radius = value; paint(); } });
    const borderSlider = slider({ label: 'Border opacity', min: 0, max: 1, step: 0.01, value: state.borderAlpha, format: (value) => `${Math.round(value * 100)}%`, onInput: (value) => { state.borderAlpha = value; paint(); } });

    const picker = colorInput(state.tint, ({ color, text, valid }) => {
      if (!valid || !color) return;
      state.tint = text;
      paint();
    });

    const textSelect = select([['light', 'Light'], ['dark', 'Dark']], state.text, (value) => {
      state.text = value;
      paint();
    });

    const shadowCheck = checkbox('Soft shadow', state.shadow, (checked) => {
      state.shadow = checked;
      paint();
    });

    function paint() {
      const tint = parseColor(state.tint) || { r: 255, g: 255, b: 255 };
      const tintRgba = (alpha) => `rgba(${tint.r}, ${tint.g}, ${tint.b}, ${alpha})`;
      const textColor = state.text === 'dark' ? '#111111' : '#ffffff';
      const shadow = state.shadow ? '0 18px 40px rgba(0, 0, 0, 0.28)' : 'none';

      card.style.background = tintRgba(state.alpha.toFixed(2));
      card.style.border = `1px solid ${tintRgba(state.borderAlpha.toFixed(2))}`;
      card.style.borderRadius = `${state.radius}px`;
      card.style.boxShadow = shadow;
      card.style.color = textColor;
      card.style.webkitBackdropFilter = `blur(${state.blur}px) saturate(${state.saturate}%)`;
      card.style.backdropFilter = `blur(${state.blur}px) saturate(${state.saturate}%)`;

      const lines = [
        '.glass {',
        `  background: ${tintRgba(state.alpha.toFixed(2))};`,
        `  -webkit-backdrop-filter: blur(${state.blur}px) saturate(${state.saturate}%);`,
        `  backdrop-filter: blur(${state.blur}px) saturate(${state.saturate}%);`,
        `  border: 1px solid ${tintRgba(state.borderAlpha.toFixed(2))};`,
        `  border-radius: ${state.radius}px;`,
      ];
      if (state.shadow) lines.push('  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.28);');
      lines.push(`  color: ${textColor};`);
      lines.push('}');
      css.pre.textContent = lines.join('\n');
    }

    root.append(stack(
      stage,
      el('div', { class: 'options' },
        el('div', { class: 'grid-2' },
          field('Tint color', picker.el),
          field('Text color', textSelect)),
        blurSlider,
        saturationSlider,
        el('div', { class: 'grid-2' }, alphaSlider, radiusSlider),
        borderSlider,
        shadowCheck,
        notice('The blur needs something behind the card. In a browser without backdrop-filter, only the tint and border remain.', 'info')),
      css.el,
    ));

    paint();
  },
};
