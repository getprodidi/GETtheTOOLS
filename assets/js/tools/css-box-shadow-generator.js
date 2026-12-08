import { el, qs } from '../lib/dom.js';
import { formatRgb, parseColor } from '../lib/color.js';
import { button, checkbox, codeBlock, colorInput, field, slider, stack } from '../ui.js';

const PRESETS = {
  Subtle: [{ x: 0, y: 2, blur: 6, spread: 0, color: '#1d1b17', opacity: 12, inset: false }],
  Card: [{ x: 0, y: 8, blur: 24, spread: -4, color: '#1d1b17', opacity: 14, inset: false }],
  Floating: [
    { x: 0, y: 16, blur: 40, spread: 0, color: '#1d1b17', opacity: 16, inset: false },
    { x: 0, y: 2, blur: 8, spread: 0, color: '#1d1b17', opacity: 8, inset: false },
  ],
  Deep: [{ x: 0, y: 24, blur: 60, spread: -12, color: '#000000', opacity: 30, inset: false }],
  Inset: [{ x: 0, y: 2, blur: 8, spread: 0, color: '#1d1b17', opacity: 18, inset: true }],
};

export default {
  mount(root) {
    let layers = structuredClone(PRESETS.Floating);
    let active = 0;
    let boxColor = '#ffffff';
    let stageColor = '#f6f4ef';
    let radius = 10;

    const previewBox = el('div', { class: 'preview-shape' });
    const stage = el('div', { class: 'preview-stage' }, previewBox);
    const layerBar = el('div', { class: 'toolbar' });
    const cssBlock = codeBlock();

    const sliders = {};
    const makeLayerSlider = (key, label, min, max, unit) => {
      const node = slider({
        label, min, max, step: 1, value: layers[0][key],
        format: (value) => `${value}${unit}`,
        onInput: (value) => {
          layers[active][key] = value;
          render();
        },
      });
      sliders[key] = { node, unit };
      return node;
    };

    const xSlider = makeLayerSlider('x', 'Horizontal offset', -50, 50, 'px');
    const ySlider = makeLayerSlider('y', 'Vertical offset', -50, 50, 'px');
    const blurSlider = makeLayerSlider('blur', 'Blur radius', 0, 100, 'px');
    const spreadSlider = makeLayerSlider('spread', 'Spread radius', -50, 50, 'px');
    const opacitySlider = makeLayerSlider('opacity', 'Opacity', 0, 100, '%');
    const insetBox = checkbox('Inset shadow', false, (on) => {
      layers[active].inset = on;
      render();
    });
    const shadowColor = colorInput(layers[0].color, ({ color, valid }) => {
      if (!valid || !color) return;
      layers[active].color = `#${[color.r, color.g, color.b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
      render();
    });

    const boxColorInput = colorInput(boxColor, ({ color, valid }) => {
      if (!valid || !color) return;
      boxColor = formatRgb(color);
      render();
    });
    const stageColorInput = colorInput(stageColor, ({ color, valid }) => {
      if (!valid || !color) return;
      stageColor = formatRgb(color);
      render();
    });
    const radiusSlider = slider({
      label: 'Corner radius', min: 0, max: 64, step: 1, value: radius,
      format: (value) => `${value}px`,
      onInput: (value) => { radius = value; render(); },
    });

    function syncControls() {
      const layer = layers[active];
      for (const [key, entry] of Object.entries(sliders)) {
        qs('input', entry.node).value = layer[key];
        qs('output', entry.node).textContent = `${layer[key]}${entry.unit}`;
      }
      insetBox.checked = layer.inset;
      shadowColor.set(layer.color);
    }

    function shadowCss(layer) {
      const parsed = parseColor(layer.color) ?? { r: 0, g: 0, b: 0 };
      const rgba = formatRgb({ r: parsed.r, g: parsed.g, b: parsed.b, a: layer.opacity / 100 });
      return `${layer.inset ? 'inset ' : ''}${layer.x}px ${layer.y}px ${layer.blur}px ${layer.spread}px ${rgba}`;
    }

    function paintLayerBar() {
      const chips = layers.map((_, index) => button(`Layer ${index + 1}`, () => {
        active = index;
        syncControls();
        paintLayerBar();
      }, { size: 'sm', 'aria-pressed': String(index === active) }));

      layerBar.replaceChildren(
        ...chips,
        button('Add layer', () => {
          if (layers.length >= 6) return;
          layers.push({ x: 0, y: 6, blur: 16, spread: 0, color: '#1d1b17', opacity: 12, inset: false });
          active = layers.length - 1;
          syncControls();
          render();
        }, { size: 'sm', icon: 'plus', disabled: layers.length >= 6 }),
        button('Remove layer', () => {
          if (layers.length <= 1) return;
          layers.splice(active, 1);
          active = Math.min(active, layers.length - 1);
          syncControls();
          render();
        }, { size: 'sm', icon: 'trash', disabled: layers.length <= 1 }),
      );
    }

    function render() {
      paintLayerBar();
      const value = layers.map(shadowCss).join(',\n  ');
      const inline = layers.map(shadowCss).join(', ');
      stage.style.background = stageColor;
      previewBox.style.background = boxColor;
      previewBox.style.borderRadius = `${radius}px`;
      previewBox.style.boxShadow = inline;
      cssBlock.pre.textContent = layers.length > 1 ? `box-shadow:\n  ${value};` : `box-shadow: ${inline};`;
    }

    const presetButtons = el('div', { class: 'toolbar' },
      el('span', { class: 'field__label' }, 'Presets:'),
      ...Object.entries(PRESETS).map(([name, list]) => button(name, () => {
        layers = structuredClone(list);
        active = 0;
        syncControls();
        render();
      }, { size: 'sm' })));

    root.append(stack(
      presetButtons,
      stage,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Shadow layers'),
        layerBar,
        xSlider, ySlider, blurSlider, spreadSlider, opacitySlider,
        el('div', { class: 'row' }, field('Shadow color', shadowColor.el), insetBox)),
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Preview surface'),
        el('div', { class: 'grid-2' }, field('Box color', boxColorInput.el), field('Background color', stageColorInput.el)),
        radiusSlider),
      cssBlock.el,
    ));
    syncControls();
    render();
  },
};
