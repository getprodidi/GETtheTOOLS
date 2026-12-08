import { el } from '../lib/dom.js';
import { codeBlock, field, notice, numberInput, segmented, slider, stack, stats } from '../ui.js';

const fmt = (value, digits = 3) => String(+value.toFixed(digits));

export default {
  mount(root, ctx) {
    const state = { minSize: 16, maxSize: 40, minVw: 360, maxVw: 1440, rem: 16, unit: 'rem', viewport: 1024 };

    const sample = el('p', { style: { margin: '0', fontWeight: '600', lineHeight: '1.15', letterSpacing: '-0.01em', wordBreak: 'break-word' } }, 'Fluid type grows with the viewport');
    const caption = el('p', { class: 'muted', style: { margin: '0', fontSize: '12px' } });
    const stage = el('div', { class: 'preview-stage' },
      el('div', { style: { width: '100%', maxWidth: '560px', display: 'grid', gap: '10px', justifyItems: 'center' } }, sample, caption));

    const chart = el('canvas', { width: 1120, height: 300, style: { width: '100%', height: 'auto', display: 'block' } });
    const figures = el('div');
    const css = codeBlock('');
    const error = el('div');

    const minSizeIn = numberInput(state.minSize, { min: 1, max: 400, step: 1, 'aria-label': 'Minimum size in pixels', onInput: (event) => { state.minSize = Number(event.target.value); paint(); } });
    const maxSizeIn = numberInput(state.maxSize, { min: 1, max: 400, step: 1, 'aria-label': 'Maximum size in pixels', onInput: (event) => { state.maxSize = Number(event.target.value); paint(); } });
    const remIn = numberInput(state.rem, { min: 8, max: 32, step: 1, 'aria-label': 'Rem base in pixels', onInput: (event) => { state.rem = Math.max(1, Number(event.target.value) || 16); paint(); } });
    const minVwIn = numberInput(state.minVw, { min: 200, max: 4000, step: 10, 'aria-label': 'Minimum viewport in pixels', onInput: (event) => { state.minVw = Number(event.target.value); paint(); } });
    const maxVwIn = numberInput(state.maxVw, { min: 200, max: 4000, step: 10, 'aria-label': 'Maximum viewport in pixels', onInput: (event) => { state.maxVw = Number(event.target.value); paint(); } });

    const unitSwitch = segmented('clamp-unit', [['rem', 'rem'], ['px', 'px']], state.unit, (value) => {
      state.unit = value;
      paint();
    }, { label: 'Output unit' });

    const viewportSlider = slider({
      label: 'Viewport width', min: 320, max: 2560, step: 10, value: state.viewport,
      format: (value) => `${value} px`,
      onInput: (value) => {
        state.viewport = value;
        paint();
      },
    });

    function curveAt(viewport) {
      const slope = (state.maxSize - state.minSize) / (state.maxVw - state.minVw);
      return Math.min(state.maxSize, Math.max(state.minSize, state.minSize + slope * (viewport - state.minVw)));
    }

    function drawChart(currentSize) {
      const context = chart.getContext('2d');
      const { width, height } = chart;
      context.clearRect(0, 0, width, height);
      const styles = getComputedStyle(document.documentElement);
      const ink = styles.getPropertyValue('--ink').trim() || '#111111';
      const line = styles.getPropertyValue('--line-strong').trim() || '#aaaaaa';
      const muted = styles.getPropertyValue('--muted').trim() || '#666666';

      const pad = { left: 62, right: 20, top: 20, bottom: 40 };
      const xMin = Math.min(320, state.minVw, state.maxVw);
      const xMax = Math.max(2560, state.minVw, state.maxVw);
      const yMax = Math.max(state.maxSize * 1.15, 8);
      const plotWidth = width - pad.left - pad.right;
      const plotHeight = height - pad.top - pad.bottom;
      const xOf = (vw) => pad.left + ((vw - xMin) / (xMax - xMin)) * plotWidth;
      const yOf = (size) => height - pad.bottom - (size / yMax) * plotHeight;

      context.lineWidth = 1;
      context.strokeStyle = line;
      context.fillStyle = muted;
      context.font = '13px ui-monospace, monospace';
      for (let i = 0; i <= 2; i += 1) {
        const size = (yMax / 2) * i;
        const y = yOf(size);
        context.beginPath();
        context.moveTo(pad.left, y);
        context.lineTo(width - pad.right, y);
        context.stroke();
        context.textAlign = 'right';
        context.fillText(`${Math.round(size)} px`, pad.left - 10, y + 4);
      }
      context.textAlign = 'center';
      context.fillText(`${xMin} px`, pad.left, height - 12);
      context.fillText(`${xMax} px`, width - pad.right, height - 12);

      context.setLineDash([4, 4]);
      context.strokeStyle = line;
      [state.minVw, state.maxVw].forEach((vw) => {
        const x = xOf(vw);
        context.beginPath();
        context.moveTo(x, pad.top);
        context.lineTo(x, height - pad.bottom);
        context.stroke();
      });
      context.setLineDash([]);

      context.strokeStyle = ink;
      context.lineWidth = 2;
      context.beginPath();
      const steps = 160;
      for (let i = 0; i <= steps; i += 1) {
        const vw = xMin + ((xMax - xMin) * i) / steps;
        const x = xOf(vw);
        const y = yOf(curveAt(vw));
        if (i === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.stroke();

      const pointX = xOf(state.viewport);
      const pointY = yOf(currentSize);
      context.fillStyle = ink;
      context.beginPath();
      context.arc(pointX, pointY, 5, 0, Math.PI * 2);
      context.fill();
    }

    function fail(message) {
      error.replaceChildren(notice(message, 'error'));
      figures.replaceChildren();
      css.pre.textContent = '';
      sample.style.fontSize = '16px';
      caption.textContent = 'Check the values above.';
      const context = chart.getContext('2d');
      context.clearRect(0, 0, chart.width, chart.height);
    }

    function paint() {
      error.replaceChildren();
      const { minSize, maxSize, minVw, maxVw, rem, unit } = state;

      if (![minSize, maxSize, minVw, maxVw].every((value) => Number.isFinite(value) && value > 0)) {
        fail('Every size and viewport must be a number above 0.');
        return;
      }
      if (maxVw <= minVw) {
        fail('The maximum viewport must be wider than the minimum viewport.');
        return;
      }
      if (maxSize < minSize) {
        fail('The maximum size cannot be smaller than the minimum size.');
        return;
      }

      const slope = (maxSize - minSize) / (maxVw - minVw);
      const intercept = minSize - slope * minVw;
      const unitSize = (px) => (unit === 'rem' ? `${fmt(px / rem)}rem` : `${fmt(px)}px`);
      const preferred = unit === 'rem'
        ? `calc(${fmt(intercept / rem)}rem + ${fmt(slope * 100, 4)}vw)`
        : `calc(${fmt(intercept)}px + ${fmt(slope * 100, 4)}vw)`;
      const value = `clamp(${unitSize(minSize)}, ${preferred}, ${unitSize(maxSize)})`;

      const currentSize = curveAt(state.viewport);
      sample.style.fontSize = `${currentSize.toFixed(2)}px`;
      caption.textContent = `At a ${state.viewport} px viewport the size is ${currentSize.toFixed(2)} px.`;
      drawChart(currentSize);

      figures.replaceChildren(stats([
        [`At ${minVw} px`, `${minSize} px`],
        [`At ${maxVw} px`, `${maxSize} px`],
        ['Growth', `${fmt(maxSize / minSize, 2)}x`],
        ['Slope', `${fmt(slope * 100, 2)} px per 100 px`],
      ]));

      css.pre.textContent = `/* ${fmt(minSize)}px at ${minVw}px, ${fmt(maxSize)}px at ${maxVw}px */\nh1 {\n  font-size: ${value};\n}`;
    }

    root.append(stack(
      stage,
      chart,
      figures,
      el('div', { class: 'options' },
        el('div', { class: 'grid-3' },
          field('Min size (px)', minSizeIn),
          field('Max size (px)', maxSizeIn),
          field('Rem base (px)', remIn)),
        el('div', { class: 'grid-3' },
          field('Min viewport (px)', minVwIn),
          field('Max viewport (px)', maxVwIn),
          unitSwitch),
        viewportSlider,
        error),
      css.el,
    ));

    paint();

    if (typeof MutationObserver === 'function') {
      const observer = new MutationObserver(() => paint());
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
      ctx.onCleanup?.(() => observer.disconnect());
    }
  },
};
