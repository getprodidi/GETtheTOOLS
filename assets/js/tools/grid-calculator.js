import { el } from '../lib/dom.js';
import { button, copyField, field, notice, numberInput, segmented, slider, stack, stats } from '../ui.js';

const fmt = (value) => String(Math.round(value * 100) / 100);

export default {
  mount(root) {
    const state = { grid: 8, value: 26, mode: 'nearest', rem: 16 };

    const bars = el('div', { class: 'stack', style: { width: '100%', maxWidth: '440px', gap: '4px' } });
    const stage = el('div', { class: 'preview-stage' }, bars);
    const figures = el('div');
    const css = copyField('CSS');
    const error = el('div');
    const chips = el('div', { class: 'chips' });

    const valueInput = numberInput(state.value, {
      min: 0, max: 4000, step: 1, 'aria-label': 'Size in pixels',
      onInput: (event) => {
        state.value = Number(event.target.value);
        paint();
      },
    });

    const remInput = numberInput(state.rem, {
      min: 8, max: 32, step: 1, 'aria-label': 'Rem base in pixels',
      onInput: (event) => {
        state.rem = Math.max(1, Number(event.target.value) || 16);
        paint();
      },
    });

    const gridSlider = slider({
      label: 'Grid step', min: 2, max: 64, step: 1, value: state.grid,
      format: (value) => `${value} px`,
      onInput: (value) => {
        state.grid = value;
        paintChips();
        paint();
      },
    });

    const rounding = segmented('grid-rounding', [['nearest', 'Nearest'], ['up', 'Round up'], ['down', 'Round down']], state.mode, (value) => {
      state.mode = value;
      paint();
    }, { label: 'Rounding' });

    function paintChips() {
      chips.replaceChildren(...Array.from({ length: 12 }, (_, index) => {
        const value = (index + 1) * state.grid;
        return button(`${value} px`, () => {
          state.value = value;
          valueInput.value = String(value);
          paint();
        }, { size: 'sm', class: 'chip' });
      }));
    }

    function paint() {
      error.replaceChildren();
      const { grid, mode, value, rem } = state;
      if (!Number.isFinite(value) || value <= 0) {
        bars.replaceChildren();
        figures.replaceChildren();
        css.set('');
        error.append(notice('Enter a size above 0 pixels to see the snapped value.', 'error'));
        return;
      }

      const steps = value / grid;
      const snappedSteps = mode === 'up' ? Math.ceil(steps - 1e-9) : mode === 'down' ? Math.floor(steps + 1e-9) : Math.round(steps);
      const snapped = snappedSteps * grid;
      const delta = snapped - value;

      const nearby = [];
      for (let step = snappedSteps - 2; step <= snappedSteps + 2; step += 1) {
        if (step >= 0) nearby.push(step * grid);
      }
      const top = Math.max(...nearby, grid);
      bars.replaceChildren(...nearby.map((size) => {
        const chosen = size === snapped;
        return el('div', { class: 'row', style: { gap: '10px', alignItems: 'center', opacity: chosen ? '1' : '0.7' } },
          el('span', { style: { flex: '0 0 62px', fontFamily: 'var(--font-mono)', fontSize: '12px', textAlign: 'right', color: 'var(--ink-2)' } }, `${fmt(size)} px`),
          el('span', { style: { flex: '1', height: '12px', display: 'block', background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: '999px' } },
            el('span', { style: { display: 'block', height: '100%', width: `${Math.max(3, (size / top) * 100)}%`, background: chosen ? 'var(--ink)' : 'var(--line-strong)', borderRadius: '999px' } })),
          el('span', { style: { flex: '0 0 58px', fontSize: '12px', color: 'var(--muted)' } }, chosen ? 'snapped' : ''));
      }));

      figures.replaceChildren(stats([
        ['Snapped', `${fmt(snapped)} px`],
        ['Difference', `${delta > 0 ? '+' : ''}${fmt(delta)} px`],
        ['Grid steps', fmt(snappedSteps)],
        ['In rem', `${(snapped / rem).toFixed(3)} rem`],
      ]));

      css.set(`--size: ${fmt(snapped)}px; /* ${(snapped / rem).toFixed(3)}rem */`);
    }

    root.append(stack(
      stage,
      figures,
      el('div', { class: 'options' },
        gridSlider,
        el('div', { class: 'grid-3' },
          field('Size to snap (px)', valueInput),
          field('Rem base (px)', remInput),
          rounding),
        el('h3', { class: 'options__title' }, 'Grid steps'),
        chips,
        error),
      css.el,
    ));

    paintChips();
    paint();
  },
};
