import { el } from '../lib/dom.js';
import { button, codeBlock, field, select, slider, stack, textInput } from '../ui.js';

const STACKS = [
  ['"Geist", system-ui, -apple-system, sans-serif', 'Geist (bundled geometric sans)'],
  ['system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif', 'System UI Sans'],
  ['Georgia, "Times New Roman", Times, serif', 'Editorial Serif (Georgia)'],
  ['"Palatino Linotype", "Book Antiqua", Palatino, serif', 'Classic Book Serif (Palatino)'],
  ['"Geist Mono", ui-monospace, "Cascadia Code", Consolas, monospace', 'Geist Mono (technical monospace)'],
  ['Verdana, Geneva, Tahoma, sans-serif', 'Wide Readable Sans (Verdana)'],
];

const RATIOS = [
  ['1.2', '1.200 (Minor third)'],
  ['1.25', '1.250 (Major third)'],
  ['1.333', '1.333 (Perfect fourth)'],
  ['1.414', '1.414 (Augmented fourth)'],
  ['1.5', '1.500 (Perfect fifth)'],
];

const WEIGHTS = [['400', '400 Regular'], ['500', '500 Medium'], ['600', '600 Semibold'], ['700', '700 Bold']];

export default {
  mount(root) {
    const state = {
      headStack: STACKS[2][0],
      bodyStack: STACKS[0][0],
      headWeight: 700,
      bodyWeight: 400,
      baseSize: 16,
      ratio: 1.333,
      tracking: -0.02,
      headline: 'Built in plain ES modules, running entirely on your machine.',
      bodyText: 'Good typographic hierarchy depends on clear contrast in scale, proportion, and spacing rather than decorative effects. Edit either sentence above to judge rhythm at multiple sizes.',
    };

    const headSel = select(STACKS, state.headStack, (v) => { state.headStack = v; render(); });
    const bodySel = select(STACKS, state.bodyStack, (v) => { state.bodyStack = v; render(); });
    const headWt = select(WEIGHTS, String(state.headWeight), (v) => { state.headWeight = Number(v); render(); });
    const bodyWt = select(WEIGHTS, String(state.bodyWeight), (v) => { state.bodyWeight = Number(v); render(); });
    const ratioSel = select(RATIOS, String(state.ratio), (v) => { state.ratio = Number(v); render(); });

    const baseSlider = slider({ label: 'Body base size', min: 14, max: 22, step: 1, value: state.baseSize, format: (v) => `${v} px`, onInput: (v) => { state.baseSize = v; render(); } });
    const trackSlider = slider({ label: 'Heading tracking', min: -0.05, max: 0.08, step: 0.005, value: state.tracking, format: (v) => `${v.toFixed(3)} em`, onInput: (v) => { state.tracking = v; render(); } });

    const headIn = textInput(state.headline, { onInput: () => { state.headline = headIn.value || 'Headline'; render(); } });
    const bodyIn = textInput(state.bodyText, { onInput: () => { state.bodyText = bodyIn.value || 'Body text'; render(); } });

    const specimen = el('div', { class: 'panel stack' });
    const cssOut = codeBlock('');

    function swapStacks() {
      const tmp = state.headStack;
      state.headStack = state.bodyStack;
      state.bodyStack = tmp;
      headSel.value = state.headStack;
      bodySel.value = state.bodyStack;
      render();
    }

    function render() {
      const h1Px = state.baseSize * (state.ratio ** 3);
      const h2Px = state.baseSize * (state.ratio ** 2);
      const smallPx = Math.max(12, state.baseSize * 0.875);

      specimen.replaceChildren(
        el('div', { class: 'stack', style: { gap: '6px' } },
          el('span', { class: 'type-row__meta' }, `H1 · ${h1Px.toFixed(1)}px · weight ${state.headWeight}`),
          el('h3', {
            style: { fontFamily: state.headStack, fontSize: `${h1Px.toFixed(1)}px`, fontWeight: String(state.headWeight), letterSpacing: `${state.tracking}em`, lineHeight: '1.15' },
          }, state.headline)),
        el('div', { class: 'stack', style: { gap: '6px' } },
          el('span', { class: 'type-row__meta' }, `H2 · ${h2Px.toFixed(1)}px · weight ${state.headWeight}`),
          el('p', {
            style: { fontFamily: state.headStack, fontSize: `${h2Px.toFixed(1)}px`, fontWeight: String(state.headWeight), letterSpacing: `${state.tracking}em`, lineHeight: '1.25' },
          }, 'Clear labels make multi-step workflows effortless.')),
        el('div', { class: 'stack', style: { gap: '6px' } },
          el('span', { class: 'type-row__meta' }, `Body · ${state.baseSize}px · weight ${state.bodyWeight}`),
          el('p', {
            style: { fontFamily: state.bodyStack, fontSize: `${state.baseSize}px`, fontWeight: String(state.bodyWeight), lineHeight: '1.65', color: 'var(--ink-2)', maxWidth: '62ch' },
          }, state.bodyText)),
        el('div', { class: 'stack', style: { gap: '6px' } },
          el('span', { class: 'type-row__meta' }, `Caption · ${smallPx.toFixed(1)}px`),
          el('p', {
            style: { fontFamily: state.bodyStack, fontSize: `${smallPx.toFixed(1)}px`, color: 'var(--muted)' },
          }, 'Rendered locally using available device font families.')),
      );

      cssOut.pre.textContent = [
        ':root {',
        `  --font-heading: ${state.headStack};`,
        `  --font-body: ${state.bodyStack};`,
        `  --text-base: ${state.baseSize}px;`,
        `  --text-h1: ${(h1Px / state.baseSize).toFixed(3)}rem; /* ${h1Px.toFixed(1)}px */`,
        `  --text-h2: ${(h2Px / state.baseSize).toFixed(3)}rem; /* ${h2Px.toFixed(1)}px */`,
        '}',
        '',
        'h1, h2, h3 {',
        '  font-family: var(--font-heading);',
        `  font-weight: ${state.headWeight};`,
        `  letter-spacing: ${state.tracking}em;`,
        '}',
        '',
        'body {',
        '  font-family: var(--font-body);',
        '  font-size: var(--text-base);',
        `  font-weight: ${state.bodyWeight};`,
        '}',
      ].join('\n');
    }

    root.append(stack(
      el('div', { class: 'options' },
        el('div', { class: 'grid-2' },
          field('Heading font stack', headSel),
          field('Body font stack', bodySel)),
        el('div', { class: 'grid-3' },
          field('Heading weight', headWt),
          field('Body weight', bodyWt),
          field('Modular scale', ratioSel)),
        el('div', { class: 'grid-2' }, baseSlider, trackSlider),
        el('div', { class: 'grid-2' },
          field('Sample headline', headIn),
          field('Sample paragraph', bodyIn)),
        el('div', { class: 'toolbar' }, button('Swap heading and body stacks', swapStacks, { icon: 'swap' }))),
      specimen,
      field('Pairing CSS', cssOut.el),
    ));
    render();
  },
};
