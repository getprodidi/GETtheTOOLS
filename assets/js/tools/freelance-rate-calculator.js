import { el } from '../lib/dom.js';
import { copyField, field, numberInput, select, stack, stats, table } from '../ui.js';

const CURRENCIES = [['$', '$ (USD)'], ['€', '€ (EUR)'], ['£', '£ (GBP)'], ['¥', '¥ (JPY)'], ['Rp ', 'Rp (IDR)'], ['CHF ', 'CHF']];
const HOUR_LADDER = [10, 15, 20, 25, 30, 35, 40];

export default {
  mount(root) {
    let currency = '$';
    const money = (value, digits = 2) => `${currency}${(Number(value) || 0).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;

    const currencySelect = select(CURRENCIES, currency, (value) => {
      currency = value;
      render();
    });
    const goalInput = numberInput(60000, { min: 0, step: 'any', onInput: render });
    const taxInput = numberInput(25, { min: 0, max: 90, step: 'any', onInput: render });
    const expensesInput = numberInput(6000, { min: 0, step: 'any', onInput: render });
    const hoursInput = numberInput(25, { min: 0.5, step: 'any', onInput: render });
    const weeksInput = numberInput(46, { min: 1, max: 52, step: 1, onInput: render });
    const adminInput = numberInput(20, { min: 0, max: 90, step: 'any', onInput: render });
    const dayInput = numberInput(8, { min: 1, max: 24, step: 'any', onInput: render });

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const cards = el('div');
    const formula = el('p', { class: 'field__hint' });
    const ladder = el('div');
    const hourlyField = copyField('Hourly rate');
    const dailyField = copyField('Day rate');

    function render() {
      const goal = Number(goalInput.value);
      const tax = Number(taxInput.value);
      const expenses = Number(expensesInput.value);
      const hours = Number(hoursInput.value);
      const weeks = Number(weeksInput.value);
      const admin = Number(adminInput.value);
      const dayHours = Number(dayInput.value);

      const invalid = [goal, tax, expenses, hours, weeks, admin, dayHours].some((value) => !Number.isFinite(value))
        || goal < 0 || tax < 0 || tax > 90 || expenses < 0 || hours <= 0 || weeks < 1 || weeks > 52
        || admin < 0 || admin > 90 || dayHours <= 0 || dayHours > 24;
      if (invalid) {
        status.textContent = 'Enter a goal and expenses of zero or more, a tax rate up to 90%, 1 to 52 working weeks, an admin share up to 90%, and positive hours.';
        status.className = 'tool-status is-error';
        cards.replaceChildren();
        ladder.replaceChildren();
        formula.textContent = '';
        hourlyField.set('');
        dailyField.set('');
        return;
      }

      const billablePerWeek = hours * (1 - admin / 100);
      if (billablePerWeek <= 0) {
        status.textContent = 'The admin share leaves no billable hours. Lower the share or raise the hours per week.';
        status.className = 'tool-status is-error';
        cards.replaceChildren();
        ladder.replaceChildren();
        formula.textContent = '';
        hourlyField.set('');
        dailyField.set('');
        return;
      }

      status.textContent = '';
      status.className = 'tool-status';

      const gross = goal / (1 - tax / 100) + expenses;
      const billableHours = billablePerWeek * weeks;
      const hourly = gross / billableHours;
      const daily = hourly * dayHours;
      const taxAmount = gross - expenses - goal;

      cards.replaceChildren(stats([
        ['Hourly rate', money(hourly)],
        [`Day rate (${dayHours} h)`, money(daily)],
        ['Gross revenue needed', money(gross)],
        ['Billable hours per year', billableHours.toLocaleString('en-US', { maximumFractionDigits: 0 })],
        ['Tax and expenses cover', money(taxAmount + expenses)],
      ]));

      formula.textContent = `${money(goal)} after ${tax}% tax needs ${money(gross)} in revenue once ${money(expenses)} of expenses is added. Spread over ${billableHours.toLocaleString('en-US', { maximumFractionDigits: 0 })} billable hours, that is ${money(hourly)} per hour.`;
      hourlyField.set(money(hourly));
      dailyField.set(money(daily));

      ladder.replaceChildren(
        el('h2', { class: 'options__title' }, `Hourly rate at other billable hours per week (${weeks} weeks)`),
        table(['Hours per week', 'Hourly rate'], HOUR_LADDER.map((weekly) => [
          weekly.toString(),
          money(gross / (weekly * weeks)),
        ])),
      );
    }

    root.append(stack(
      el('div', { class: 'grid-2' },
        field('Currency', currencySelect),
        field('Income goal per year, after tax', goalInput, 'What you want to take home.')),
      el('div', { class: 'grid-2' },
        field('Tax rate (%)', taxInput, 'An estimate for income tax and contributions.'),
        field('Business expenses per year', expensesInput, 'Software, insurance, equipment, accounting.')),
      el('div', { class: 'grid-3' },
        field('Billable hours per week', hoursInput),
        field('Working weeks per year', weeksInput),
        field('Admin and sales share (%)', adminInput, 'Share of the week that cannot be billed.')),
      field('Hours in a billable day', dayInput),
      status,
      cards,
      formula,
      hourlyField.el,
      dailyField.el,
      ladder,
      el('p', { class: 'field__hint' }, 'The rate covers tax and business expenses only. It does not include savings, pension, holiday pay, sick days or unpaid leave beyond the weeks you entered.'),
    ));
    render();
  },
};
