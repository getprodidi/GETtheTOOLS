import { el } from '../lib/dom.js';
import { randomInt } from '../lib/random.js';
import { button, field, notice, numberInput, panel, select, stack, stats } from '../ui.js';

const SIDES = [4, 6, 8, 10, 12, 20, 100];

export default {
  mount(root) {
    const countInput = numberInput(2, { min: 1, max: 20, step: 1, onInput: updateSummary });
    const sidesSelect = select(SIDES.map((sides) => [String(sides), `d${sides}`]), '6', updateSummary);

    const tagRow = el('div', { class: 'tag-list', 'aria-live': 'polite' });
    const diceFigures = el('div');
    const rollButton = button('Roll the dice', roll, { variant: 'primary', icon: 'refresh' });

    let lastRoll = [];

    function readCount() {
      const count = Math.round(Number(countInput.value));
      if (!Number.isInteger(count) || count < 1) return 1;
      return Math.min(20, count);
    }

    function updateSummary() {
      const count = readCount();
      const sides = Number(sidesSelect.value);
      diceFigures.replaceChildren(stats([
        ['Dice', `${count}d${sides}`],
        ['Last total', lastRoll.length === count ? String(lastRoll.reduce((sum, value) => sum + value, 0)) : '–'],
        ['Highest possible', String(count * sides)],
      ]));
    }

    function roll() {
      const count = readCount();
      const sides = Number(sidesSelect.value);
      const rolls = Array.from({ length: count }, () => randomInt(sides) + 1);
      lastRoll = rolls;
      const total = rolls.reduce((sum, value) => sum + value, 0);

      tagRow.replaceChildren(...rolls.map((value) => el('span', { class: 'tag' }, String(value))));
      diceFigures.replaceChildren(stats([
        ['Total', String(total)],
        ['Dice', `${count}d${sides}`],
        ['Highest possible', String(count * sides)],
      ]));
    }

    let heads = 0;
    let tails = 0;
    const coinResult = el('p', { class: 'unit-result', 'aria-live': 'polite' });
    const coinFigures = el('div');

    function paintCoin() {
      coinFigures.replaceChildren(stats([
        ['Heads', String(heads)],
        ['Tails', String(tails)],
        ['Flips', String(heads + tails)],
      ]));
    }

    function flip() {
      const isHeads = randomInt(2) === 0;
      if (isHeads) heads += 1;
      else tails += 1;
      coinResult.replaceChildren(el('strong', null, isHeads ? 'Heads' : 'Tails'));
      paintCoin();
    }

    root.append(stack(
      panel('Dice',
        el('div', { class: 'grid-2' },
          field('Number of dice', countInput, 'One to twenty.'),
          field('Die', sidesSelect)),
        el('div', { class: 'toolbar' }, rollButton),
        tagRow,
        diceFigures),
      panel('Coin flip',
        el('div', { class: 'toolbar' },
          button('Flip the coin', flip, { variant: 'dark', icon: 'refresh' }),
          button('Reset tally', () => {
            heads = 0;
            tails = 0;
            coinResult.replaceChildren();
            paintCoin();
          })),
        coinResult,
        coinFigures),
      notice('Every roll and flip is independent and uses the browser random generator. A past result does not change the next one, and the coin tally lasts only for this visit.', 'info'),
    ));

    updateSummary();
    paintCoin();
    roll();
  },
};
