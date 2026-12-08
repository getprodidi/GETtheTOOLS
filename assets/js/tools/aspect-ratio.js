import { el } from '../lib/dom.js';
import { formatNumber } from '../lib/format.js';
import { button, copyField, field, notice, numberInput, segmented, stack, stats } from '../ui.js';

const gcd = (a, b) => {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) [x, y] = [y, x % y];
  return x || 1;
};

function closestRatio(value, maxDenominator = 40) {
  let best = null;
  for (let q = 1; q <= maxDenominator; q += 1) {
    const p = Math.max(1, Math.round(value * q));
    const error = Math.abs(value - p / q) / value;
    if (!best || error < best.error) best = { p, q, error };
  }
  return best;
}

const dimensions = (value) => formatNumber(Number(value.toFixed(2)), 2);

const PRESETS = [
  ['16:9', 1920, 1080],
  ['4:3', 1600, 1200],
  ['3:2', 1500, 1000],
  ['1:1', 1000, 1000],
  ['21:9', 2100, 900],
  ['9:16', 1080, 1920],
];

export default {
  mount(root) {
    let mode = 'width';

    const widthInput = numberInput(1920, { min: 0.01, step: 'any', onInput: render });
    const heightInput = numberInput(1080, { min: 0.01, step: 'any', onInput: render });
    const targetInput = numberInput(1280, { min: 0.01, step: 'any', onInput: render });
    const targetField = field('New width (px)', targetInput, 'The other side follows the original ratio.');
    const targetCaption = targetField.querySelector('.field__label');

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const figures = el('div');
    const noteSlot = el('div');
    const summary = copyField('Result');

    function clear() {
      figures.replaceChildren();
      summary.set('');
      noteSlot.replaceChildren();
    }

    function render() {
      const width = Number(widthInput.value);
      const height = Number(heightInput.value);
      const target = Number(targetInput.value);
      targetCaption.textContent = mode === 'width' ? 'New width (px)' : 'New height (px)';

      if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
        status.textContent = 'Enter a width and a height above zero.';
        status.className = 'tool-status is-error';
        clear();
        return;
      }
      if (!Number.isFinite(target) || target <= 0) {
        status.textContent = mode === 'width' ? 'Enter a new width above zero.' : 'Enter a new height above zero.';
        status.className = 'tool-status is-error';
        clear();
        return;
      }

      status.textContent = '';
      status.className = 'tool-status';

      const ratio = width / height;
      const newWidth = mode === 'width' ? target : target * ratio;
      const newHeight = mode === 'width' ? target / ratio : target;

      const scaledWidth = Math.round(width * 1000);
      const scaledHeight = Math.round(height * 1000);
      const divisor = gcd(scaledWidth, scaledHeight);
      const exactLeft = scaledWidth / divisor;
      const exactRight = scaledHeight / divisor;
      const approximate = exactLeft > 100 || exactRight > 100;
      const best = approximate ? closestRatio(ratio) : null;
      const ratioText = approximate ? `≈ ${best.p}:${best.q}` : `${exactLeft}:${exactRight}`;

      figures.replaceChildren(stats([
        ['Aspect ratio', ratioText],
        ['Decimal', ratio.toFixed(4)],
        ['Scale factor', `${(newWidth / width).toFixed(3)}×`],
        ['New size', `${dimensions(newWidth)} × ${dimensions(newHeight)}`],
      ]));
      summary.set(`${dimensions(width)} × ${dimensions(height)} at ${ratioText} becomes ${dimensions(newWidth)} × ${dimensions(newHeight)}`);

      if (approximate) {
        noteSlot.append(notice(
          `The exact ratio is ${exactLeft}:${exactRight}. ${best.p}:${best.q} is the closest simple ratio, within ${(best.error * 100).toFixed(2)} percent.`,
          'info',
        ));
      }
    }

    const modeControl = segmented('ratio-mode', [['width', 'Set the width'], ['height', 'Set the height']], mode, (value) => {
      mode = value;
      render();
    }, { label: 'Which side to set' });

    const presetBar = el('div', { class: 'toolbar' },
      el('span', { class: 'field__label' }, 'Common ratios:'),
      ...PRESETS.map(([label, width, height]) => button(label, () => {
        widthInput.value = String(width);
        heightInput.value = String(height);
        targetInput.value = String(mode === 'width' ? (width >= height ? 1280 : 720) : (height >= width ? 1280 : 720));
        render();
      }, { size: 'sm' })));

    root.append(stack(
      el('div', { class: 'grid-3' },
        field('Original width (px)', widthInput),
        field('Original height (px)', heightInput),
        targetField),
      presetBar,
      modeControl,
      status,
      figures,
      summary.el,
      noteSlot,
    ));
    render();
  },
};
