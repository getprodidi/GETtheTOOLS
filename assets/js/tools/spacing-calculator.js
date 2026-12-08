import { el } from '../lib/dom.js';
import { button, codeBlock, field, numberInput, segmented, stack, stats, table } from '../ui.js';
import { openSendTextDialog } from '../app/chain.js';

const STEPS = [0.25, 0.5, 1, 1.5, 2, 3, 4, 6, 8, 10, 12, 16];

export default {
  mount(root) {
    const state = { tab: 'spacing', baseUnit: 8, rootFont: 16, pxWidth: 2480, pxHeight: 3508, dpi: 300 };

    const tabPicker = segmented('sp-tab', [
      ['spacing', 'Spacing scale (px / rem)'],
      ['dpi', 'Print DPI & size'],
    ], state.tab, (v) => { state.tab = v; render(); }, { label: 'Mode' });

    const baseIn = numberInput(state.baseUnit, { min: 1, max: 32, step: 1, onInput: () => { state.baseUnit = Math.max(1, Number(baseIn.value) || 8); render(); } });
    const rootIn = numberInput(state.rootFont, { min: 8, max: 32, step: 1, onInput: () => { state.rootFont = Math.max(8, Number(rootIn.value) || 16); render(); } });

    const pxWIn = numberInput(state.pxWidth, { min: 1, max: 50000, step: 1, onInput: () => { state.pxWidth = Math.max(1, Number(pxWIn.value) || 1); render(); } });
    const pxHIn = numberInput(state.pxHeight, { min: 1, max: 50000, step: 1, onInput: () => { state.pxHeight = Math.max(1, Number(pxHIn.value) || 1); render(); } });
    const dpiIn = numberInput(state.dpi, { min: 10, max: 2400, step: 1, onInput: () => { state.dpi = Math.max(10, Number(dpiIn.value) || 300); render(); } });

    const spacingControls = el('div', { class: 'options' },
      el('h3', { class: 'options__title' }, 'Scale base'),
      el('div', { class: 'grid-2' }, field('Base spacing unit (px)', baseIn), field('Root font size (px)', rootIn)));
    const dpiControls = el('div', { class: 'options' },
      el('h3', { class: 'options__title' }, 'Pixel & print dimensions'),
      el('div', { class: 'grid-3' }, field('Width (px)', pxWIn), field('Height (px)', pxHIn), field('Target DPI', dpiIn)),
      el('div', { class: 'toolbar', style: { marginTop: '8px' } },
        button('72 DPI (Screen)', () => { dpiIn.value = state.dpi = 72; render(); }, { size: 'sm' }),
        button('150 DPI (Draft)', () => { dpiIn.value = state.dpi = 150; render(); }, { size: 'sm' }),
        button('300 DPI (Print)', () => { dpiIn.value = state.dpi = 300; render(); }, { size: 'sm' })));

    const bodySlot = el('div', { class: 'stack' });
    const out = codeBlock('');

    function render() {
      spacingControls.hidden = state.tab !== 'spacing';
      dpiControls.hidden = state.tab !== 'dpi';

      if (state.tab === 'spacing') {
        const rows = STEPS.map((mult, idx) => {
          const px = Number((state.baseUnit * mult).toFixed(2));
          const rem = Number((px / state.rootFont).toFixed(4));
          return [`--space-${idx + 1}`, `${mult}x`, `${px}px`, `${rem}rem`, el('span', { style: { display: 'inline-block', width: `${Math.min(180, px)}px`, height: '10px', background: 'var(--ink)', borderRadius: '2px' } })];
        });
        bodySlot.replaceChildren(table(['Token', 'Step', 'Pixels', 'rem', 'Preview'], rows));
        out.pre.textContent = `:root {\n${STEPS.map((mult, idx) => {
          const px = Number((state.baseUnit * mult).toFixed(2));
          const rem = Number((px / state.rootFont).toFixed(4));
          return `  --space-${idx + 1}: ${rem}rem; /* ${px}px */`;
        }).join('\n')}\n}`;
      } else {
        const inW = state.pxWidth / state.dpi;
        const inH = state.pxHeight / state.dpi;
        const cmW = inW * 2.54;
        const cmH = inH * 2.54;
        const mp = ((state.pxWidth * state.pxHeight) / 1e6).toFixed(2);
        const dpcm = (state.dpi / 2.54).toFixed(1);
        const rows = [72, 96, 150, 300, 600].map((d) => [
          `${d} DPI`,
          `${(state.pxWidth / d).toFixed(2)} x ${(state.pxHeight / d).toFixed(2)} in`,
          `${((state.pxWidth / d) * 2.54).toFixed(1)} x ${((state.pxHeight / d) * 2.54).toFixed(1)} cm`,
          `${Math.round(((state.pxWidth / d) * 25.4))} x ${Math.round(((state.pxHeight / d) * 25.4))} mm`,
        ]);
        bodySlot.replaceChildren(
          stats([
            ['Inches', `${inW.toFixed(2)} x ${inH.toFixed(2)} in`],
            ['Centimeters', `${cmW.toFixed(1)} x ${cmH.toFixed(1)} cm`],
            ['Megapixels', `${mp} MP`],
            ['Density', `${dpcm} px/cm`],
          ]),
          table(['Density', 'Inches', 'Centimeters', 'Millimeters'], rows),
        );
        out.pre.textContent = `${state.pxWidth}x${state.pxHeight} px @ ${state.dpi} DPI = ${inW.toFixed(2)}x${inH.toFixed(2)} in (${cmW.toFixed(1)}x${cmH.toFixed(1)} cm)`;
      }
    }

    root.append(stack(
      tabPicker,
      spacingControls,
      dpiControls,
      bodySlot,
      el('div', { class: 'toolbar' }, button('Send output to tool', () => openSendTextDialog(out.pre.textContent), { icon: 'arrowRight' })),
      out.el,
    ));
    render();
  },
};
