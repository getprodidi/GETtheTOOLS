import { el } from '../lib/dom.js';
import { formatHex, inkFor } from '../lib/color.js';
import { button, checkbox, codeBlock, colorInput, field, slider, stack, textInput } from '../ui.js';
import { openSendTextDialog } from '../app/chain.js';

export default {
  mount(root) {
    const state = {
      label: 'Deploy Build',
      surface: '#fef08a',
      border: '#111111',
      shadow: '#111111',
      borderWidth: 3,
      radius: 4,
      offsetX: 6,
      offsetY: 6,
      interactive: true,
    };

    const labelInput = textInput(state.label, {
      onInput: (e) => { state.label = e.target.value || 'Button'; render(); },
      'aria-label': 'Element label',
    });
    const surfacePick = colorInput(state.surface, ({ color, valid }) => { if (valid && color) { state.surface = formatHex(color); render(); } });
    const borderPick = colorInput(state.border, ({ color, valid }) => { if (valid && color) { state.border = formatHex(color); render(); } });
    const shadowPick = colorInput(state.shadow, ({ color, valid }) => { if (valid && color) { state.shadow = formatHex(color); render(); } });

    const bwSlider = slider({ label: 'Border thickness', min: 1, max: 8, value: state.borderWidth, format: (v) => `${v}px`, onInput: (v) => { state.borderWidth = v; render(); } });
    const radSlider = slider({ label: 'Corner radius', min: 0, max: 24, value: state.radius, format: (v) => `${v}px`, onInput: (v) => { state.radius = v; render(); } });
    const xSlider = slider({ label: 'Shadow offset X', min: 2, max: 16, value: state.offsetX, format: (v) => `${v}px`, onInput: (v) => { state.offsetX = v; render(); } });
    const ySlider = slider({ label: 'Shadow offset Y', min: 2, max: 16, value: state.offsetY, format: (v) => `${v}px`, onInput: (v) => { state.offsetY = v; render(); } });
    const pressCheck = checkbox('Include tactile :hover / :active press state', state.interactive, (v) => { state.interactive = v; render(); });

    const stage = el('div', {
      style: { display: 'grid', placeItems: 'center', minHeight: '220px', padding: '24px', borderRadius: 'var(--r-m)', background: '#f5f5f4', border: '1px solid var(--line)' },
    });
    const demo = el('button', { type: 'button', style: { padding: '14px 26px', fontSize: '16px', fontWeight: '700', cursor: 'pointer', transition: 'transform 120ms ease, box-shadow 120ms ease' } });
    stage.append(demo);
    const out = codeBlock('');

    function syncDemoState(pressed) {
      if (!state.interactive || !pressed) {
        demo.style.transform = 'translate(0, 0)';
        demo.style.boxShadow = `${state.offsetX}px ${state.offsetY}px 0px ${state.shadow}`;
      } else {
        demo.style.transform = `translate(${state.offsetX}px, ${state.offsetY}px)`;
        demo.style.boxShadow = `0px 0px 0px ${state.shadow}`;
      }
    }
    demo.addEventListener('pointerdown', () => syncDemoState(true));
    demo.addEventListener('pointerup', () => syncDemoState(false));
    demo.addEventListener('pointerleave', () => syncDemoState(false));

    function render() {
      demo.textContent = state.label;
      demo.style.background = state.surface;
      demo.style.color = inkFor(state.surface);
      demo.style.border = `${state.borderWidth}px solid ${state.border}`;
      demo.style.borderRadius = `${state.radius}px`;
      syncDemoState(false);

      const pressCss = state.interactive
        ? `\n.brutal-box:hover {\n  transform: translate(-1px, -1px);\n  box-shadow: ${state.offsetX + 1}px ${state.offsetY + 1}px 0px ${state.shadow};\n}\n.brutal-box:active {\n  transform: translate(${state.offsetX}px, ${state.offsetY}px);\n  box-shadow: 0px 0px 0px ${state.shadow};\n}`
        : '';

      out.pre.textContent = `.brutal-box {\n  background: ${state.surface};\n  color: ${inkFor(state.surface)};\n  border: ${state.borderWidth}px solid ${state.border};\n  border-radius: ${state.radius}px;\n  box-shadow: ${state.offsetX}px ${state.offsetY}px 0px ${state.shadow};\n}${pressCss}`;
    }

    root.append(stack(
      stage,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Hard edge style'),
        field('Preview label', labelInput),
        el('div', { class: 'grid-3' }, field('Surface', surfacePick.el), field('Border', borderPick.el), field('Hard shadow', shadowPick.el)),
        el('div', { class: 'grid-2' }, bwSlider, radSlider, xSlider, ySlider),
        pressCheck),
      el('div', { class: 'toolbar' }, button('Send CSS to tool', () => openSendTextDialog(out.pre.textContent), { icon: 'arrowRight' })),
      out.el,
    ));
    render();
  },
};
