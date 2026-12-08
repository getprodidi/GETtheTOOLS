import { el } from '../lib/dom.js';
import { formatHex, formatHsl, formatRgb, harmonies, parseColor, randomColor, shades } from '../lib/color.js';
import { button, colorInput, copyWithToast, field, resultActions, segmented, stack, textarea } from '../ui.js';

const MODES = [
  ['analogous', 'Analogous'],
  ['complementary', 'Complementary'],
  ['triadic', 'Triadic'],
  ['monochromatic', 'Monochromatic'],
  ['shades', 'Shades'],
];

export default {
  mount(root, ctx) {
    let base = parseColor('#c2410c');
    let mode = 'analogous';
    let format = 'css';

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const grid = el('div', { class: 'swatches' });
    const exportArea = textarea({ readOnly: true, rows: 7, class: 'textarea textarea--output textarea--mono', 'aria-label': 'Palette export' });
    const actions = resultActions({
      getText: () => exportArea.value,
      filename: () => `palette-${mode}.${format === 'json' ? 'json' : format === 'css' ? 'css' : 'txt'}`,
    });

    const picker = colorInput('#c2410c', ({ color, valid }) => {
      if (!valid || !color) {
        status.textContent = 'Enter a valid color such as #c2410c or tomato.';
        status.className = 'tool-status is-error';
        grid.replaceChildren();
        exportArea.value = '';
        actions.sync();
        return;
      }
      base = color;
      render();
    });

    function buildExport(colors) {
      const hexes = colors.map((c) => formatHex({ ...c, a: 1 }));
      if (format === 'json') {
        return JSON.stringify(colors.map((c, index) => ({
          name: `color-${index + 1}`,
          hex: hexes[index],
          rgb: formatRgb({ ...c, a: 1 }),
          hsl: formatHsl({ ...c, a: 1 }),
        })), null, 2);
      }
      if (format === 'hex') return hexes.join('\n');
      return `:root {\n${hexes.map((hex, index) => `  --color-${index + 1}: ${hex};`).join('\n')}\n}`;
    }

    function render() {
      status.textContent = '';
      status.className = 'tool-status';
      const colors = mode === 'shades' ? shades(base) : harmonies(base)[mode];
      grid.replaceChildren(...colors.map((color) => {
        const hex = formatHex({ ...color, a: 1 });
        return el('button', {
          type: 'button',
          class: 'swatch-card',
          onClick: () => copyWithToast(hex),
        },
        el('span', { class: 'swatch-card__color', style: { background: hex } }),
        el('span', { class: 'swatch-card__hex' }, hex),
        el('span', { class: 'swatch-card__meta' }, formatRgb({ ...color, a: 1 })));
      }));
      exportArea.value = buildExport(colors);
      actions.sync();
    }

    root.append(stack(
      el('div', { class: 'row', style: { alignItems: 'end' } },
        el('div', { style: { flex: '1 1 240px' } }, field('Base color', picker.el)),
        button('Random color', () => picker.set(formatHex(randomColor())), { icon: 'refresh' })),
      segmented('palette-mode', MODES, mode, (value) => { mode = value; render(); }, { label: 'Harmony' }),
      status,
      grid,
      el('p', { class: 'field__hint' }, 'Click any swatch to copy its hex value.'),
      segmented('palette-export', [['css', 'CSS variables'], ['json', 'JSON'], ['hex', 'Hex list']], format, (value) => {
        format = value;
        render();
      }, { label: 'Export format' }),
      field('Export', exportArea),
      actions.el,
    ));

    if (ctx.text && parseColor(ctx.text.trim())) {
      picker.set(ctx.text.trim());
    } else {
      render();
    }
  },
};
