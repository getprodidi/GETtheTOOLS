import { el } from '../lib/dom.js';
import { button, copyField, field, notice, numberInput, segmented, stack, stats } from '../ui.js';

const POUNDS_PER_KG = 2.2046226218;

const categoryFor = (bmi) => {
  if (bmi < 18.5) return 'Underweight';
  if (bmi < 25) return 'Normal weight';
  if (bmi < 30) return 'Overweight';
  return 'Obese';
};

export default {
  mount(root) {
    let system = 'metric';

    const heightCm = numberInput(175, { min: 1, step: 'any', onInput: render });
    const weightKg = numberInput(72, { min: 1, step: 'any', onInput: render });
    const feet = numberInput(5, { min: 0, max: 9, step: 1, onInput: render });
    const inches = numberInput(9, { min: 0, max: 11.99, step: 'any', onInput: render });
    const pounds = numberInput(160, { min: 1, step: 'any', onInput: render });

    const metricPanel = el('div', { class: 'grid-2' },
      field('Height (cm)', heightCm),
      field('Weight (kg)', weightKg));
    const imperialPanel = el('div', { class: 'grid-3' },
      field('Height (feet)', feet),
      field('Height (inches)', inches),
      field('Weight (lb)', pounds));

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const figures = el('div');
    const summary = copyField('Result');
    const noteSlot = el('div');

    function render() {
      metricPanel.hidden = system !== 'metric';
      imperialPanel.hidden = system !== 'imperial';

      let metres;
      let kilograms;
      if (system === 'metric') {
        const cm = Number(heightCm.value);
        kilograms = Number(weightKg.value);
        metres = cm / 100;
      } else {
        const totalInches = Number(feet.value) * 12 + Number(inches.value);
        metres = totalInches * 0.0254;
        kilograms = Number(pounds.value) / POUNDS_PER_KG;
      }

      if (!Number.isFinite(metres) || metres <= 0 || !Number.isFinite(kilograms) || kilograms <= 0) {
        status.textContent = 'Enter a height and a weight above zero.';
        status.className = 'tool-status is-error';
        figures.replaceChildren();
        summary.set('');
        noteSlot.replaceChildren();
        return;
      }

      const bmi = kilograms / (metres * metres);
      const low = 18.5 * metres * metres;
      const high = 24.9 * metres * metres;
      const range = system === 'metric'
        ? `${low.toFixed(1)} to ${high.toFixed(1)} kg`
        : `${(low * POUNDS_PER_KG).toFixed(1)} to ${(high * POUNDS_PER_KG).toFixed(1)} lb`;
      const category = categoryFor(bmi);

      status.textContent = '';
      status.className = 'tool-status';
      figures.replaceChildren(stats([
        ['BMI', bmi.toFixed(1)],
        ['Category', category],
        ['Healthy weight', range],
        ['BMI prime', (bmi / 25).toFixed(2)],
      ]));
      summary.set(`BMI ${bmi.toFixed(1)}, ${category.toLowerCase()}, healthy weight ${range}`);
      noteSlot.replaceChildren(notice(
        'BMI is a screening number for adults, not a diagnosis. It cannot tell muscle from fat, and the bands do not fit children, pregnant people or athletes with a lot of muscle.',
        'info',
      ));
    }

    const units = segmented('bmi-units', [['metric', 'Centimeters and kilograms'], ['imperial', 'Feet, inches and pounds']], system, (value) => {
      system = value;
      render();
    }, { label: 'Units' });

    root.append(stack(
      units,
      metricPanel,
      imperialPanel,
      status,
      figures,
      summary.el,
      noteSlot,
      el('div', { class: 'toolbar' },
        button('Load example', () => {
          system = 'metric';
          heightCm.value = '175';
          weightKg.value = '72';
          units.querySelectorAll('input').forEach((radio) => { radio.checked = radio.value === 'metric'; });
          render();
        }, { size: 'sm' })),
    ));
    render();
  },
};
