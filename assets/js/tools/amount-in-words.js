import { el } from '../lib/dom.js';
import { button, copyField, field, notice, numberInput, select, stack, stats } from '../ui.js';

const CURRENCIES = {
  usd: { label: 'US dollars (USD)', major: 'dollars', majorOne: 'dollar', minor: 'cents', minorOne: 'cent' },
  eur: { label: 'Euros (EUR)', major: 'euros', majorOne: 'euro', minor: 'cents', minorOne: 'cent' },
  gbp: { label: 'Pounds sterling (GBP)', major: 'pounds', majorOne: 'pound', minor: 'pence', minorOne: 'penny' },
  aud: { label: 'Australian dollars (AUD)', major: 'dollars', majorOne: 'dollar', minor: 'cents', minorOne: 'cent' },
  cad: { label: 'Canadian dollars (CAD)', major: 'dollars', majorOne: 'dollar', minor: 'cents', minorOne: 'cent' },
};

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const SCALES = ['', 'thousand', 'million', 'billion'];

function underThousand(value) {
  const parts = [];
  let rest = value;
  if (rest >= 100) {
    parts.push(`${ONES[Math.floor(rest / 100)]} hundred`);
    rest %= 100;
  }
  if (rest >= 20) {
    const tens = TENS[Math.floor(rest / 10)];
    parts.push(rest % 10 ? `${tens}-${ONES[rest % 10]}` : tens);
  } else if (rest > 0) {
    parts.push(ONES[rest]);
  }
  return parts.join(' ');
}

function integerToWords(value) {
  if (value === 0) return 'zero';
  const groups = [];
  let rest = value;
  while (rest > 0) {
    groups.push(rest % 1000);
    rest = Math.floor(rest / 1000);
  }
  const parts = [];
  for (let index = groups.length - 1; index >= 0; index -= 1) {
    if (!groups[index]) continue;
    const words = underThousand(groups[index]);
    parts.push(SCALES[index] ? `${words} ${SCALES[index]}` : words);
  }
  return parts.join(' ');
}

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

function readAmount(text) {
  const raw = String(text).trim();
  if (!raw) return { error: 'Enter an amount to write out.' };
  if (!/^\d{1,12}(?:\.\d{0,2})?$/.test(raw)) {
    return { error: 'Enter an amount with digits only and at most two decimal places, such as 1234.56.' };
  }
  const [integerPart, fractionPart = ''] = raw.split('.');
  const integer = Number(integerPart);
  const cents = Number(`${fractionPart}00`.slice(0, 2));
  return { integer, cents };
}

export default {
  mount(root) {
    const amountInput = numberInput(1234.56, { min: 0, step: '0.01', onInput: render });
    const currencySelect = select(Object.entries(CURRENCIES).map(([value, item]) => [value, item.label]), 'usd', render);

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const figures = el('div');
    const chequeField = copyField('Cheque line');
    const spelledField = copyField('Cents in words');
    const noteSlot = el('div');

    function clear() {
      chequeField.set('');
      spelledField.set('');
      figures.replaceChildren();
    }

    function render() {
      noteSlot.replaceChildren();
      const parsed = readAmount(amountInput.value);
      if (parsed.error) {
        status.textContent = parsed.error;
        status.className = 'tool-status is-error';
        clear();
        return;
      }

      const currency = CURRENCIES[currencySelect.value] ?? CURRENCIES.usd;
      const { integer, cents } = parsed;
      const majorWords = integerToWords(integer);
      const minorWords = integerToWords(cents);
      const fraction = String(cents).padStart(2, '0');

      status.textContent = '';
      status.className = 'tool-status';
      chequeField.set(`${capitalize(majorWords)} ${currency.major} and ${fraction}/100`);
      spelledField.set(`${capitalize(majorWords)} ${currency.major} and ${minorWords} ${currency.minor}`);
      figures.replaceChildren(stats([
        ['Amount', `${integer.toLocaleString('en-US')}.${fraction}`],
        ['Major units', `${integer.toLocaleString('en-US')} ${integer === 1 ? currency.majorOne : currency.major}`],
        ['Minor units', `${cents} ${cents === 1 ? currency.minorOne : currency.minor}`],
      ]));

      if (cents === 0) {
        noteSlot.append(notice('There are no cents, so the cheque line ends with 00/100. That is the usual form on a cheque.', 'info'));
      }
    }

    root.append(stack(
      el('div', { class: 'grid-2' },
        field('Amount', amountInput, 'Up to 999,999,999,999.99, with a dot before the cents.'),
        field('Currency', currencySelect)),
      el('div', { class: 'toolbar' },
        button('Load example', () => { amountInput.value = '1234.56'; render(); }, { size: 'sm' })),
      status,
      chequeField.el,
      spelledField.el,
      figures,
      noteSlot,
    ));
    render();
  },
};
