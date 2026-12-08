import { el } from '../lib/dom.js';
import { formatHex, inkFor, mixColors, parseColor } from '../lib/color.js';
import { checkbox, codeBlock, colorInput, field, select, segmented, slider, stack, textInput } from '../ui.js';

const VARIANTS = [['solid', 'Solid'], ['outline', 'Outline'], ['soft', 'Soft'], ['brutal', 'Neo-brutal']];
const WEIGHTS = [['400', 'Regular'], ['500', 'Medium'], ['600', 'Semibold'], ['700', 'Bold']];
const HOVERS = [['darken', 'Darken'], ['lift', 'Lift'], ['both', 'Darken and lift'], ['none', 'None']];

const rgba = ({ r, g, b }, alpha) => `rgba(${r}, ${g}, ${b}, ${alpha})`;

const rule = (selector, declarations) => {
  const lines = Object.entries(declarations)
    .filter(([, value]) => value != null)
    .map(([property, value]) => `  ${property}: ${value};`);
  return `${selector} {\n${lines.join('\n')}\n}`;
};

export default {
  mount(root) {
    const state = {
      variant: 'solid', label: 'Save changes', color: '#c2410c', radius: 10,
      padX: 22, padY: 12, fontSize: 15, weight: '600', hover: 'darken', full: false,
    };

    const buttonNode = el('button', { type: 'button', class: 'at-demo-button' }, state.label);
    const demoStyle = el('style');
    const stage = el('div', { class: 'preview-stage' },
      el('div', { style: { display: 'grid', gap: '12px', justifyItems: 'center', width: '100%' } },
        buttonNode,
        el('p', { class: 'muted', style: { margin: '0', fontSize: '12px' } }, 'Hover the preview to see the hover state.')),
      demoStyle);
    const css = codeBlock('');

    const labelInput = textInput(state.label, {
      onInput: (event) => {
        state.label = event.target.value || 'Button';
        buttonNode.textContent = state.label;
        paint();
      },
    });

    const picker = colorInput(state.color, ({ color, text, valid }) => {
      if (!valid || !color) return;
      state.color = text.slice(0, 7);
      paint();
    });

    const radiusSlider = slider({ label: 'Corner radius', min: 0, max: 40, step: 1, value: state.radius, format: (value) => `${value} px`, onInput: (value) => { state.radius = value; paint(); } });
    const padXSlider = slider({ label: 'Padding X', min: 6, max: 48, step: 1, value: state.padX, format: (value) => `${value} px`, onInput: (value) => { state.padX = value; paint(); } });
    const padYSlider = slider({ label: 'Padding Y', min: 4, max: 32, step: 1, value: state.padY, format: (value) => `${value} px`, onInput: (value) => { state.padY = value; paint(); } });
    const fontSlider = slider({ label: 'Font size', min: 11, max: 24, step: 1, value: state.fontSize, format: (value) => `${value} px`, onInput: (value) => { state.fontSize = value; paint(); } });

    const variantSwitch = segmented('button-variant', VARIANTS, state.variant, (value) => {
      state.variant = value;
      paint();
    }, { label: 'Style' });

    const weightSelect = select(WEIGHTS, state.weight, (value) => {
      state.weight = value;
      paint();
    });
    const hoverSelect = select(HOVERS, state.hover, (value) => {
      state.hover = value;
      paint();
    });
    const fullCheck = checkbox('Full width', state.full, (checked) => {
      state.full = checked;
      paint();
    });

    function declarations() {
      const color = parseColor(state.color) || { r: 194, g: 65, b: 12, a: 1 };
      const hex = state.color;
      const textColor = inkFor(color);
      const base = {
        padding: `${state.padY}px ${state.padX}px`,
        'font-family': 'inherit',
        'font-size': `${state.fontSize}px`,
        'font-weight': state.weight,
        'line-height': '1.2',
        'border-radius': `${state.radius}px`,
        cursor: 'pointer',
        transition: 'background-color 160ms ease, border-color 160ms ease, transform 160ms ease, box-shadow 160ms ease',
        width: state.full ? '100%' : null,
      };
      const hover = {};

      if (state.variant === 'solid') {
        const darker = formatHex({ ...mixColors(color, { r: 0, g: 0, b: 0 }, 0.14), a: 1 });
        base.background = hex;
        base.color = textColor;
        base.border = `1px solid ${hex}`;
        hover.background = darker;
        hover['border-color'] = darker;
      } else if (state.variant === 'outline') {
        base.background = 'transparent';
        base.color = hex;
        base.border = `2px solid ${hex}`;
        hover.background = hex;
        hover.color = textColor;
      } else if (state.variant === 'soft') {
        base.background = rgba(color, 0.12);
        base.color = hex;
        base.border = `1px solid ${rgba(color, 0.3)}`;
        hover.background = rgba(color, 0.22);
        hover['border-color'] = rgba(color, 0.45);
      } else {
        base.background = hex;
        base.color = textColor;
        base.border = '2px solid #111111';
        base['box-shadow'] = '4px 4px 0 #111111';
        hover.transform = 'translate(2px, 2px)';
        hover['box-shadow'] = '2px 2px 0 #111111';
      }

      const wantsDarken = state.hover === 'darken' || state.hover === 'both';
      const wantsLift = state.hover === 'lift' || state.hover === 'both';

      if (!wantsDarken) {
        if (state.variant === 'solid') {
          delete hover.background;
          delete hover['border-color'];
        }
        if (state.variant === 'soft') {
          delete hover.background;
          delete hover['border-color'];
        }
      }
      if (wantsLift && state.variant !== 'brutal') {
        hover.transform = 'translateY(-2px)';
        hover['box-shadow'] = '0 8px 18px rgba(0, 0, 0, 0.18)';
      }
      if (state.hover === 'none') Object.keys(hover).forEach((key) => delete hover[key]);
      return { base, hover };
    }

    function paint() {
      const { base, hover } = declarations();
      const demoBase = { ...base, appearance: 'none' };
      const demoRules = [rule('.at-demo-button', demoBase)];
      if (Object.keys(hover).length) demoRules.push(rule('.at-demo-button:hover', hover));
      demoRules.push(rule('.at-demo-button:focus-visible', { outline: '2px solid currentColor', 'outline-offset': '2px' }));
      demoStyle.textContent = demoRules.join('\n\n');

      const output = [rule('.button', base)];
      if (Object.keys(hover).length) output.push(rule('.button:hover', hover));
      output.push(rule('.button:focus-visible', { outline: '2px solid currentColor', 'outline-offset': '2px' }));
      css.pre.textContent = output.join('\n\n');
    }

    root.append(stack(
      stage,
      el('div', { class: 'options' },
        variantSwitch,
        el('div', { class: 'grid-2' },
          field('Button label', labelInput),
          field('Accent color', picker.el)),
        el('div', { class: 'grid-2' }, radiusSlider, fontSlider),
        el('div', { class: 'grid-2' }, padXSlider, padYSlider),
        el('div', { class: 'grid-2' },
          field('Font weight', weightSelect),
          field('Hover effect', hoverSelect)),
        fullCheck),
      css.el,
    ));

    paint();
  },
};
