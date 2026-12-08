import { el } from '../lib/dom.js';
import { formatHex, parseColor } from '../lib/color.js';
import { button, checkbox, codeBlock, colorInput, field, segmented, slider, stack, textInput } from '../ui.js';
import { openSendTextDialog } from '../app/chain.js';

export default {
  mount(root) {
    const state = {
      mode: 'layered',
      text: 'Designed cleanly in CSS',
      x: 4,
      y: 6,
      blur: 14,
      layers: 5,
      color: '#171717',
      opacity: 35,
      textColor: '#fafafa',
      bgColor: '#1f2937',
    };

    const sampleInput = textInput(state.text, {
      onInput: (e) => { state.text = e.target.value || 'Preview'; render(); },
      'aria-label': 'Sample text',
    });
    const modePicker = segmented('ts-mode', [
      ['layered', 'Soft layered'],
      ['extrude', '3D extrude'],
      ['hard', 'Hard offset'],
    ], state.mode, (v) => { state.mode = v; render(); }, { label: 'Style' });

    const xSlider = slider({ label: 'Offset X', min: -30, max: 30, value: state.x, format: (v) => `${v}px`, onInput: (v) => { state.x = v; render(); } });
    const ySlider = slider({ label: 'Offset Y', min: -30, max: 30, value: state.y, format: (v) => `${v}px`, onInput: (v) => { state.y = v; render(); } });
    const blurSlider = slider({ label: 'Blur', min: 0, max: 40, value: state.blur, format: (v) => `${v}px`, onInput: (v) => { state.blur = v; render(); } });
    const layersSlider = slider({ label: 'Layers / Depth', min: 1, max: 12, value: state.layers, onInput: (v) => { state.layers = v; render(); } });
    const opacitySlider = slider({ label: 'Shadow opacity', min: 5, max: 100, value: state.opacity, format: (v) => `${v}%`, onInput: (v) => { state.opacity = v; render(); } });

    const shadowColor = colorInput(state.color, ({ color, valid }) => { if (valid && color) { state.color = formatHex(color); render(); } });
    const textColor = colorInput(state.textColor, ({ color, valid }) => { if (valid && color) { state.textColor = formatHex(color); render(); } });
    const bgColor = colorInput(state.bgColor, ({ color, valid }) => { if (valid && color) { state.bgColor = formatHex(color); render(); } });

    const stageText = el('div', {
      style: {
        padding: '48px 24px',
        borderRadius: 'var(--r-m)',
        border: '1px solid var(--line)',
        textAlign: 'center',
        fontSize: 'clamp(28px, 5vw, 52px)',
        fontWeight: '700',
        lineHeight: '1.15',
        overflowWrap: 'anywhere',
      },
    });
    const out = codeBlock('');

    function buildShadowCss() {
      const c = parseColor(state.color) || { r: 0, g: 0, b: 0 };
      const rgba = (a) => `rgba(${c.r}, ${c.g}, ${c.b}, ${Number(a.toFixed(3))})`;
      const shadows = [];
      if (state.mode === 'hard') {
        const dx = state.x;
        const dy = state.y;
        const count = Math.max(1, Math.min(4, state.layers));
        for (let i = 1; i <= count; i += 1) {
          shadows.push(`${dx * i}px ${dy * i}px 0px ${rgba(state.opacity / 100)}`);
        }
      } else if (state.mode === 'extrude') {
        const steps = Math.max(1, state.layers);
        const sx = state.x === 0 ? 1 : Math.sign(state.x);
        const sy = state.y === 0 ? 1 : Math.sign(state.y);
        for (let i = 1; i <= steps; i += 1) {
          shadows.push(`${i * sx}px ${i * sy}px 0px ${rgba(Math.max(0.15, state.opacity / 100 - i * 0.03))}`);
        }
        if (state.blur > 0) shadows.push(`${steps * sx + 2}px ${steps * sy + 4}px ${state.blur}px ${rgba(0.28)}`);
      } else {
        for (let i = 1; i <= state.layers; i += 1) {
          const k = i / state.layers;
          shadows.push(`${Math.round(state.x * k)}px ${Math.round(state.y * k)}px ${Math.round(state.blur * k)}px ${rgba((state.opacity / 100) * (1.15 - k * 0.7))}`);
        }
      }
      return shadows.join(',\n    ');
    }

    function render() {
      const cssValue = buildShadowCss();
      stageText.textContent = state.text;
      stageText.style.color = state.textColor;
      stageText.style.background = state.bgColor;
      stageText.style.textShadow = cssValue.replace(/\n\s+/g, ' ');
      out.pre.textContent = `.heading {\n  color: ${state.textColor};\n  text-shadow:\n    ${cssValue};\n}`;
    }

    const sendBtn = button('Send CSS to tool', () => openSendTextDialog(out.pre.textContent), { icon: 'arrowRight' });
    root.append(stack(
      stageText,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Text shadow controls'),
        field('Preview text', sampleInput),
        modePicker,
        el('div', { class: 'grid-2' }, xSlider, ySlider, blurSlider, layersSlider, opacitySlider),
        el('div', { class: 'grid-3' }, field('Shadow color', shadowColor.el), field('Text color', textColor.el), field('Canvas fill', bgColor.el))),
      el('div', { class: 'toolbar' }, sendBtn),
      out.el,
    ));
    render();
  },
};
