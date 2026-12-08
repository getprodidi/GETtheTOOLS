import { el } from '../lib/dom.js';
import { codeBlock, field, numberInput, select, stack, textInput } from '../ui.js';

const RATIOS = [
  ['1.125', '1.125 (Major second)'],
  ['1.2', '1.200 (Minor third)'],
  ['1.25', '1.250 (Major third)'],
  ['1.333', '1.333 (Perfect fourth)'],
  ['1.414', '1.414 (Augmented fourth)'],
  ['1.5', '1.500 (Perfect fifth)'],
  ['1.618', '1.618 (Golden ratio)'],
];

const STEP_NAMES = ['xs', 'sm', 'base', 'md', 'lg', 'xl', '2xl', '3xl', '4xl'];

export default {
  mount(root, ctx) {
    const state = {
      base: 16,
      ratio: 1.25,
      stepsUp: 5,
      stepsDown: 2,
      sample: ctx.text?.trim().split('\n')[0] || 'Typography sets the rhythm of a page.',
    };

    const baseIn = numberInput(state.base, { min: 10, max: 32, step: 1, onInput: () => { state.base = Math.max(10, Number(baseIn.value) || 16); render(); } });
    const ratioSel = select(RATIOS, '1.25', (v) => { state.ratio = Number(v); customRatioIn.value = v; render(); });
    const customRatioIn = numberInput(state.ratio, { min: 1.02, max: 3, step: 0.005, onInput: () => { state.ratio = Math.max(1.02, Number(customRatioIn.value) || 1.25); render(); } });
    const upIn = numberInput(state.stepsUp, { min: 1, max: 8, step: 1, onInput: () => { state.stepsUp = Math.min(8, Math.max(1, Math.round(Number(upIn.value) || 5))); render(); } });
    const downIn = numberInput(state.stepsDown, { min: 0, max: 3, step: 1, onInput: () => { state.stepsDown = Math.min(3, Math.max(0, Math.round(Number(downIn.value) || 2))); render(); } });
    const sampleIn = textInput(state.sample, { placeholder: 'Sample heading or sentence', onInput: () => { state.sample = sampleIn.value || 'Typography'; render(); } });

    const specimens = el('div', { class: 'panel' });
    const cssOut = codeBlock('');

    function render() {
      const steps = [];
      for (let i = state.stepsUp; i >= -state.stepsDown; i -= 1) {
        const px = state.base * (state.ratio ** i);
        const rem = px / state.base;
        const nameIdx = i + 2;
        const token = STEP_NAMES[nameIdx] || `step-${i}`;
        steps.push({ step: i, token, px, rem });
      }

      specimens.replaceChildren(...steps.map((s) => (
        el('div', { class: 'type-row' },
          el('div', { class: 'type-row__meta' },
            el('span', null, `--text-${s.token}`),
            el('span', null, `${s.px.toFixed(2)}px`),
            el('span', null, `${s.rem.toFixed(3)}rem`)),
          el('p', {
            style: { fontSize: `${Math.min(96, Math.max(11, s.px)).toFixed(2)}px`, lineHeight: s.px > 28 ? '1.15' : '1.45', fontWeight: s.px > 22 ? '600' : '400', overflowWrap: 'anywhere' },
          }, state.sample))
      )));

      cssOut.pre.textContent = `:root {\n${[...steps].reverse().map((s) => `  --text-${s.token}: ${s.rem.toFixed(3)}rem; /* ${s.px.toFixed(1)}px */`).join('\n')}\n}`;
    }

    root.append(stack(
      el('div', { class: 'options' },
        el('div', { class: 'grid-3' },
          field('Base size (px)', baseIn),
          field('Scale preset', ratioSel),
          field('Custom ratio', customRatioIn)),
        el('div', { class: 'grid-3' },
          field('Steps above base', upIn),
          field('Steps below base', downIn),
          field('Preview text', sampleIn))),
      specimens,
      field('CSS custom properties', cssOut.el),
    ));
    render();
  },
};
