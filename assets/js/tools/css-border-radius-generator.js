import { el } from '../lib/dom.js';
import { button, checkbox, copyField, field, segmented, slider, stack } from '../ui.js';

const PRESETS = [
  ['Card (12px)', { unit: 'px', tl: 12, tr: 12, br: 12, bl: 12, elliptical: false }],
  ['Pill (999px)', { unit: 'px', tl: 90, tr: 90, br: 90, bl: 90, elliptical: false }],
  ['Arch', { unit: '%', tl: 50, tr: 50, br: 0, bl: 0, elliptical: false }],
  ['Leaf', { unit: '%', tl: 0, tr: 50, br: 0, bl: 50, elliptical: false }],
  ['Organic blob', { unit: '%', tl: 62, tr: 38, br: 70, bl: 30, vtl: 34, vtr: 68, vbr: 32, vbl: 66, elliptical: true }],
];

export default {
  mount(root) {
    const state = { unit: 'px', linked: false, elliptical: false, tl: 16, tr: 16, br: 16, bl: 16, vtl: 24, vtr: 24, vbr: 24, vbl: 24 };

    const preview = el('div', { class: 'radius-preview', 'aria-label': 'Border radius preview box' });
    const stage = el('div', { class: 'preview-stage' }, preview);
    const cssField = copyField('CSS');

    const keys = ['tl', 'tr', 'br', 'bl'];
    const labels = { tl: 'Top-left', tr: 'Top-right', br: 'Bottom-right', bl: 'Bottom-left' };
    const sliders = {};
    const vSliders = {};

    const syncSlider = (ctrl, val) => {
      const inp = ctrl.querySelector('input');
      const out = ctrl.querySelector('output');
      const max = state.unit === '%' ? 50 : 120;
      inp.max = String(max);
      inp.value = String(Math.min(val, max));
      out.textContent = `${Math.min(val, max)}${state.unit}`;
    };

    const setCorner = (key, val) => {
      if (state.linked) {
        keys.forEach((k) => { state[k] = val; });
      } else {
        state[key] = val;
      }
      paint();
    };

    for (const k of keys) {
      sliders[k] = slider({
        label: labels[k], min: 0, max: 120, step: 1, value: state[k],
        format: (v) => `${v}${state.unit}`,
        onInput: (v) => setCorner(k, v),
      });
      vSliders[k] = slider({
        label: `${labels[k]} (vertical)`, min: 0, max: 120, step: 1, value: state[`v${k}`],
        format: (v) => `${v}${state.unit}`,
        onInput: (v) => { state[`v${k}`] = v; paint(); },
      });
    }

    const vWrap = el('div', { class: 'grid-2' }, ...keys.map((k) => vSliders[k]));
    vWrap.hidden = true;

    const unitSeg = segmented('br-unit', [['px', 'Pixels (px)'], ['%', 'Percent (%)']], state.unit, (u) => {
      state.unit = u;
      paint();
    }, { label: 'Units' });

    const linkCheck = checkbox('Link all horizontal corners', state.linked, (on) => { state.linked = on; });
    const ellipCheck = checkbox('Elliptical 8-value radius (X / Y)', state.elliptical, (on) => {
      state.elliptical = on;
      vWrap.hidden = !on;
      paint();
    });

    function paint() {
      for (const k of keys) {
        state[k] = Math.min(state[k], state.unit === '%' ? 50 : 120);
        state[`v${k}`] = Math.min(state[`v${k}`], state.unit === '%' ? 50 : 120);
        syncSlider(sliders[k], state[k]);
        syncSlider(vSliders[k], state[`v${k}`]);
      }
      const u = state.unit;
      const horiz = state.tl === state.tr && state.tr === state.br && state.br === state.bl
        ? `${state.tl}${u}`
        : `${state.tl}${u} ${state.tr}${u} ${state.br}${u} ${state.bl}${u}`;
      const value = state.elliptical
        ? `${state.tl}${u} ${state.tr}${u} ${state.br}${u} ${state.bl}${u} / ${state.vtl}${u} ${state.vtr}${u} ${state.vbr}${u} ${state.vbl}${u}`
        : horiz;
      preview.style.borderRadius = value;
      cssField.set(`border-radius: ${value};`);
    }

    const presetRow = el('div', { class: 'chips' }, PRESETS.map(([name, cfg]) => (
      button(name, () => {
        Object.assign(state, cfg);
        unitSeg.querySelector(`input[value="${state.unit}"]`).checked = true;
        ellipCheck.checked = state.elliptical;
        vWrap.hidden = !state.elliptical;
        paint();
      }, { size: 'sm', class: 'chip' })
    )));

    root.append(stack(
      stage,
      el('div', { class: 'options' },
        el('div', { class: 'row' }, unitSeg, linkCheck, ellipCheck),
        el('div', { class: 'grid-2' }, ...keys.map((k) => sliders[k])),
        vWrap,
        el('div', { class: 'chips' }, presetRow)),
      cssField.el,
    ));
    paint();
  },
};
