import { el } from '../lib/dom.js';
import { formatHex } from '../lib/color.js';
import { imageLab } from '../lib/image-lab.js';
import { checkbox, colorInput, field, slider } from '../ui.js';

function roundedRect(context, x, y, width, height, radius) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + width, y, x + width, y + height, r);
  context.arcTo(x + width, y + height, x, y + height, r);
  context.arcTo(x, y + height, x, y, r);
  context.arcTo(x, y, x + width, y, r);
  context.closePath();
}

export default {
  mount(root, ctx) {
    imageLab(root, ctx, {
      label: 'Drop a picture here to frame it',
      hint: 'The border is added around the picture, never on top of it.',
      filename: (file, extension) => `${file.name.replace(/\.[^.]+$/, '')}-framed.${extension}`,
      size: (image, state) => ({
        width: image.width + 2 * (state.padding + state.border),
        height: image.height + 2 * (state.padding + state.border),
      }),
      draw: (canvas, context, image, state) => {
        const { padding, border, radius, shadow, borderColor, background } = state;
        if (background) {
          context.fillStyle = background;
          context.fillRect(0, 0, canvas.width, canvas.height);
        }
        if (shadow) {
          context.save();
          context.shadowColor = 'rgba(0, 0, 0, 0.35)';
          context.shadowBlur = 24;
          context.shadowOffsetY = 10;
          context.fillStyle = borderColor;
          roundedRect(context, padding, padding, image.width + border * 2, image.height + border * 2, radius + border);
          context.fill();
          context.restore();
        }
        if (border > 0) {
          context.fillStyle = borderColor;
          roundedRect(context, padding, padding, image.width + border * 2, image.height + border * 2, radius + border);
          context.fill();
        }
        context.save();
        roundedRect(context, padding + border, padding + border, image.width, image.height, radius);
        context.clip();
        context.drawImage(image.source, padding + border, padding + border, image.width, image.height);
        context.restore();
      },
      controls: (state, update) => {
        Object.assign(state, {
          padding: 24, border: 12, radius: 0, shadow: false, borderColor: '#ffffff', background: '#f4f4f4',
        });
        const padding = slider({
          label: 'Padding', min: 0, max: 160, step: 2, value: state.padding, format: (value) => `${value} px`,
          onInput: (value) => { state.padding = value; update(); },
        });
        const border = slider({
          label: 'Border width', min: 0, max: 80, step: 1, value: state.border, format: (value) => `${value} px`,
          onInput: (value) => { state.border = value; update(); },
        });
        const radius = slider({
          label: 'Corner radius', min: 0, max: 160, step: 1, value: state.radius, format: (value) => `${value} px`,
          onInput: (value) => { state.radius = value; update(); },
        });
        const borderPick = colorInput(state.borderColor, ({ valid, color }) => {
          if (valid) { state.borderColor = formatHex(color).slice(0, 7); update(); }
        });
        const backgroundPick = colorInput(state.background, ({ valid, color }) => {
          if (valid) { state.background = formatHex(color).slice(0, 7); update(); }
        });
        const shadow = checkbox('Soft drop shadow behind the frame', false, (on) => {
          state.shadow = on;
          update();
        });
        return el('div', { class: 'stack' },
          el('div', { class: 'grid-3' },
            field('Border colour', borderPick.el),
            field('Background', backgroundPick.el),
            shadow),
          padding, border, radius);
      },
    });
  },
};
