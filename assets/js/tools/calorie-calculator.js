import { el } from '../lib/dom.js';
import { formatNumber } from '../lib/format.js';
import { copyField, field, notice, numberInput, segmented, select, stack, stats, table } from '../ui.js';

const POUNDS_PER_KG = 2.2046226218;
const ACTIVITY = [
  ['1.2', 'Sedentary: little or no exercise'],
  ['1.375', 'Light: exercise 1 to 3 days a week'],
  ['1.55', 'Moderate: exercise 3 to 5 days a week'],
  ['1.725', 'Very active: exercise 6 or 7 days a week'],
  ['1.9', 'Extra active: hard training or a physical job'],
];

const round10 = (value) => Math.round(value / 10) * 10;
const calories = (value) => Math.max(0, round10(value)).toLocaleString('en-US');

export default {
  mount(root) {
    let system = 'metric';
    let sex = 'male';

    const ageInput = numberInput(30, { min: 15, max: 100, step: 1, onInput: render });
    const heightCm = numberInput(175, { min: 100, max: 250, step: 'any', onInput: render });
    const weightKg = numberInput(72, { min: 25, max: 300, step: 'any', onInput: render });
    const feet = numberInput(5, { min: 3, max: 8, step: 1, onInput: render });
    const inches = numberInput(9, { min: 0, max: 11.99, step: 'any', onInput: render });
    const pounds = numberInput(160, { min: 50, max: 700, step: 'any', onInput: render });
    const activitySelect = select(ACTIVITY, '1.375', render);

    const metricPanel = el('div', { class: 'grid-2' },
      field('Height (cm)', heightCm),
      field('Weight (kg)', weightKg));
    const imperialPanel = el('div', { class: 'grid-3' },
      field('Height (feet)', feet),
      field('Height (inches)', inches),
      field('Weight (lb)', pounds));

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const figures = el('div');
    const goals = el('div');
    const headline = copyField('Daily calories to maintain');
    const noteSlot = el('div');

    function clear() {
      figures.replaceChildren();
      goals.replaceChildren();
      headline.set('');
      noteSlot.replaceChildren();
    }

    function render() {
      metricPanel.hidden = system !== 'metric';
      imperialPanel.hidden = system !== 'imperial';

      const age = Number(ageInput.value);
      let metres;
      let kilograms;
      if (system === 'metric') {
        metres = Number(heightCm.value) / 100;
        kilograms = Number(weightKg.value);
      } else {
        metres = (Number(feet.value) * 12 + Number(inches.value)) * 0.0254;
        kilograms = Number(pounds.value) / POUNDS_PER_KG;
      }

      if (!Number.isInteger(age) || age < 15 || age > 100) {
        status.textContent = 'Enter an age between 15 and 100.';
        status.className = 'tool-status is-error';
        clear();
        return;
      }
      if (!Number.isFinite(metres) || metres <= 0 || !Number.isFinite(kilograms) || kilograms <= 0) {
        status.textContent = 'Enter a height and a weight above zero.';
        status.className = 'tool-status is-error';
        clear();
        return;
      }

      const height = metres * 100;
      const base = 10 * kilograms + 6.25 * height - 5 * age;
      const bmr = base + (sex === 'male' ? 5 : -161);
      const factor = Number(activitySelect.value);
      const tdee = bmr * factor;

      status.textContent = '';
      status.className = 'tool-status';
      figures.replaceChildren(stats([
        ['Resting energy (BMR)', `${calories(bmr)} kcal`],
        ['Daily total (TDEE)', `${calories(tdee)} kcal`],
        ['Activity factor', `${formatNumber(factor, 3)}×`],
      ]));
      goals.replaceChildren(table(['Goal', 'Calories a day'], [
        ['Lose about 0.5 kg a week', calories(tdee - 500)],
        ['Lose about 0.25 kg a week', calories(tdee - 250)],
        ['Stay at this weight', calories(tdee)],
        ['Gain about 0.25 kg a week', calories(tdee + 250)],
        ['Gain about 0.5 kg a week', calories(tdee + 500)],
      ]));
      headline.set(`${calories(tdee)} kcal a day`);

      noteSlot.append(notice(
        'This is an estimate from the Mifflin-St Jeor equation, not a measurement or medical advice. Activity levels are broad, and real needs vary with body composition and health.',
        'info',
      ));
      if (age < 18) {
        noteSlot.append(notice('The equation is intended for adults. For anyone under 18 this is not a suitable estimate.', 'warn'));
      }
    }

    const units = segmented('cal-units', [['metric', 'Centimeters and kilograms'], ['imperial', 'Feet, inches and pounds']], system, (value) => {
      system = value;
      render();
    }, { label: 'Units' });

    const sexControl = segmented('cal-sex', [['male', 'Male'], ['female', 'Female']], sex, (value) => {
      sex = value;
      render();
    }, { label: 'Sex used by the equation' });

    root.append(stack(
      el('div', { class: 'grid-2' }, units, sexControl),
      el('div', { class: 'grid-2' },
        field('Age (years)', ageInput),
        field('Activity', activitySelect)),
      metricPanel,
      imperialPanel,
      status,
      figures,
      goals,
      headline.el,
      noteSlot,
    ));
    render();
  },
};
