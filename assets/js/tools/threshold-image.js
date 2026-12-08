import { el } from '../lib/dom.js';
import { fileStem } from '../lib/format.js';
import { imageLab } from '../lib/image-lab.js';
import { checkbox, slider } from '../ui.js';

// A 4 x 4 Bayer matrix, used only when dithering is on.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export default {
  mount(root, ctx) {
    imageLab(root, ctx, {
      label: 'Drop a picture here to threshold it',
      hint: 'Pixels brighter than the cutoff become white, the rest become black.',
      filename: (file, extension) => `${fileStem(file.name)}-threshold.${extension}`,
      note: 'PNG keeps the two tones exact. JPEG adds slight ringing around edges, so it makes a smaller but less clean copy.',
      draw: (canvas, context, image, state) => {
        context.drawImage(image.source, 0, 0, canvas.width, canvas.height);
        const frame = context.getImageData(0, 0, canvas.width, canvas.height);
        const data = frame.data;
        for (let y = 0; y < canvas.height; y += 1) {
          for (let x = 0; x < canvas.width; x += 1) {
            const index = (y * canvas.width + x) * 4;
            const luma = 0.2126 * data[index] + 0.7152 * data[index + 1] + 0.0722 * data[index + 2];
            const value = state.dither ? luma + (BAYER[(y % 4) * 4 + (x % 4)] - 7.5) * 8 : luma;
            const light = state.invert ? value <= state.cutoff : value > state.cutoff;
            const tone = light ? 255 : 0;
            data[index] = tone;
            data[index + 1] = tone;
            data[index + 2] = tone;
          }
        }
        context.putImageData(frame, 0, 0);
      },
      controls: (state, update) => {
        Object.assign(state, { cutoff: 128, invert: false, dither: false });
        const cutoff = slider({
          label: 'Cutoff', min: 0, max: 255, step: 1, value: state.cutoff,
          format: (value) => String(value),
          onInput: (value) => {
            state.cutoff = value;
            update();
          },
        });
        const invert = checkbox('Swap black and white', state.invert, (on) => {
          state.invert = on;
          update();
        });
        const dither = checkbox('Dither the edge between the tones', state.dither, (on) => {
          state.dither = on;
          update();
        });
        return el('div', { class: 'stack' },
          cutoff,
          invert,
          dither,
          el('p', { class: 'field__hint' }, 'Brightness is measured from the pixel colour, with green counting most. Dithering mixes both tones to keep soft gradients from turning into one flat band.'));
      },
    });
  },
};
