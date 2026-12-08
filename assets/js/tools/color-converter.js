import { el, qs } from '../lib/dom.js';
import { formatHex, formatHsl, formatRgb, inkFor, parseColor, rgbToHsv, shades } from '../lib/color.js';
import { clamp } from '../lib/format.js';
import { colorInput, copyField, copyWithToast, field, slider, stack } from '../ui.js';

export default {
  mount(root, ctx) {
    let current = parseColor('#c2410c');
    let syncing = false;

    const preview = el('div', { class: 'contrast-sample' },
      el('strong', null, 'Sample text on this color'),
      el('span', { style: { fontSize: '14px' } }, 'Click any shade below to copy its hex value.'));
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    const outputs = {
      hex: copyField('HEX'),
      rgb: copyField('RGB'),
      hsl: copyField('HSL'),
      hsv: copyField('HSV'),
      css: copyField('CSS variable'),
    };
    const swatchGrid = el('div', { class: 'swatches' });

    const alphaSlider = slider({
      label: 'Opacity', min: 0, max: 100, step: 1, value: 100,
      format: (value) => `${value}%`,
      onInput: (value) => {
        current = { ...current, a: clamp(value / 100, 0, 1) };
        syncing = true;
        qs('input[type="text"]', colorBox.el).value = formatHex(current);
        syncing = false;
        renderOutputs();
      },
    });

    const colorBox = colorInput('#c2410c', ({ color, valid }) => {
      if (syncing) return;
      if (!valid || !color) {
        status.textContent = 'Enter a color such as #c2410c, rgb(194, 65, 12), hsl(18, 88%, 40%) or tomato.';
        status.className = 'tool-status is-error';
        for (const item of Object.values(outputs)) item.set('');
        swatchGrid.replaceChildren();
        return;
      }
      current = color;
      const pct = Math.round((current.a ?? 1) * 100);
      qs('input', alphaSlider).value = pct;
      qs('output', alphaSlider).textContent = `${pct}%`;
      renderOutputs();
    });

    function renderOutputs() {
      status.textContent = '';
      status.className = 'tool-status';
      const hex = formatHex(current);
      const rgb = formatRgb(current);
      const hsl = formatHsl(current);
      const hsv = rgbToHsv(current);
      const hsvText = `hsv(${Math.round(hsv.h)}, ${Math.round(hsv.s)}%, ${Math.round(hsv.v)}%)`;

      preview.style.background = rgb;
      preview.style.color = (current.a ?? 1) < 0.4 ? 'var(--ink)' : inkFor(current);

      outputs.hex.set(hex);
      outputs.rgb.set(rgb);
      outputs.hsl.set(hsl);
      outputs.hsv.set(hsvText);
      outputs.css.set(`--color: ${hex};`);

      const list = shades(current);
      const labels = ['60% darker', '30% darker', 'Base', '30% lighter', '60% lighter'];
      swatchGrid.replaceChildren(...list.map((shade, index) => {
        const shadeHex = formatHex(shade);
        return el('button', {
          type: 'button',
          class: 'swatch-card',
          onClick: () => copyWithToast(shadeHex),
        },
        el('span', { class: 'swatch-card__color', style: { background: shadeHex } }),
        el('span', { class: 'swatch-card__hex' }, shadeHex),
        el('span', { class: 'swatch-card__meta' }, labels[index]));
      }));
    }

    root.append(stack(
      el('div', { class: 'grid-2' }, field('Color', colorBox.el, 'Supports HEX, RGB, HSL and CSS color names.'), alphaSlider),
      status,
      preview,
      el('div', { class: 'stack' }, ...Object.values(outputs).map((item) => item.el)),
      el('h3', { class: 'options__title' }, 'Tints and shades'),
      swatchGrid,
    ));

    if (ctx.text && parseColor(ctx.text.trim())) {
      colorBox.set(ctx.text.trim());
    } else {
      renderOutputs();
    }
  },
};
