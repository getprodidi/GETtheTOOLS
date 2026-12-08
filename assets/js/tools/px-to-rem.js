import { el } from '../lib/dom.js';
import { copyField, field, numberInput, stack, stats, table } from '../ui.js';

const PRESET_PX = [12, 14, 16, 18, 20, 24, 32, 48, 64];

export default {
  mount(root) {
    const pxIn = numberInput(24, { min: 0, max: 10000, step: 0.5, onInput: () => syncFromPx() });
    const remIn = numberInput(1.5, { min: 0, max: 1000, step: 0.0625, onInput: () => syncFromRem() });
    const rootIn = numberInput(16, { min: 6, max: 64, step: 1, onInput: () => syncFromPx() });
    const vwWidthIn = numberInput(1440, { min: 200, max: 8000, step: 10, onInput: () => syncFromPx() });
    const vhHeightIn = numberInput(900, { min: 200, max: 8000, step: 10, onInput: () => syncFromPx() });

    const cssOut = copyField('CSS units summary');
    const statSlot = el('div');
    const tableSlot = el('div');

    function syncFromPx() {
      const rootPx = Math.max(6, Number(rootIn.value) || 16);
      const px = Number(pxIn.value) || 0;
      remIn.value = String(Number((px / rootPx).toFixed(4)));
      renderOutputs(px, rootPx);
    }

    function syncFromRem() {
      const rootPx = Math.max(6, Number(rootIn.value) || 16);
      const rem = Number(remIn.value) || 0;
      const px = rem * rootPx;
      pxIn.value = String(Number(px.toFixed(3)));
      renderOutputs(px, rootPx);
    }

    function renderOutputs(px, rootPx) {
      const rem = px / rootPx;
      const vwBase = Math.max(200, Number(vwWidthIn.value) || 1440);
      const vhBase = Math.max(200, Number(vhHeightIn.value) || 900);
      const vw = (px / vwBase) * 100;
      const vh = (px / vhBase) * 100;
      const pt = px * 0.75;

      const remTxt = `${Number(rem.toFixed(4))}rem`;
      const vwTxt = `${Number(vw.toFixed(3))}vw`;
      cssOut.set(`${Number(px.toFixed(2))}px | ${remTxt} | ${vwTxt}`);

      statSlot.replaceChildren(stats([
        ['Pixels', `${Number(px.toFixed(2))}px`],
        ['rem / em', `${Number(rem.toFixed(4))}rem`],
        ['Viewport width', vwTxt],
        ['Viewport height', `${Number(vh.toFixed(3))}vh`],
        ['Print points', `${Number(pt.toFixed(2))}pt`],
      ]));

      tableSlot.replaceChildren(table(
        ['Pixels', 'rem (at root)', 'Viewport vw', 'Print pt'],
        PRESET_PX.map((p) => [
          `${p}px`,
          `${Number((p / rootPx).toFixed(4))}rem`,
          `${Number(((p / vwBase) * 100).toFixed(3))}vw`,
          `${Number((p * 0.75).toFixed(2))}pt`,
        ]),
      ));
    }

    root.append(stack(
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Bidirectional converter'),
        el('div', { class: 'grid-2' }, field('Pixels (px)', pxIn), field('rem / em', remIn)),
        el('div', { class: 'grid-3' }, field('Root font-size (px)', rootIn), field('Viewport width (px)', vwWidthIn), field('Viewport height (px)', vhHeightIn))),
      cssOut.el,
      statSlot,
      tableSlot,
    ));

    syncFromPx();
  },
};
