import { el } from '../lib/dom.js';
import { fractionArithmetic, gcd, isPrime, lcm, primeFactors, solveQuadratic } from '../lib/calc.js';
import { copyField, field, numberInput, segmented, select, stack, stats } from '../ui.js';

export default {
  mount(root) {
    let tab = 'fraction';
    const tabSel = segmented('ms-tab', [
      ['fraction', 'Fractions'],
      ['prime', 'Prime & GCD / LCM'],
      ['quadratic', 'Quadratic (ax²+bx+c)'],
    ], tab, (v) => {
      tab = v;
      fracPane.hidden = v !== 'fraction';
      primePane.hidden = v !== 'prime';
      quadPane.hidden = v !== 'quadratic';
    }, { label: 'Solver module' });

    // 1. Fraction calculator
    const aNum = numberInput(3, { step: 1, onInput: calcFrac });
    const aDen = numberInput(4, { step: 1, onInput: calcFrac });
    const fOp = select([['+', 'Add (+)'], ['-', 'Subtract (-)'], ['*', 'Multiply (x)'], ['/', 'Divide (/)']], '+', calcFrac);
    const bNum = numberInput(1, { step: 1, onInput: calcFrac });
    const bDen = numberInput(6, { step: 1, onInput: calcFrac });
    const fracStat = el('div');
    const fracOut = copyField('Reduced fraction');
    const fracErr = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    function calcFrac() {
      try {
        const res = fractionArithmetic(
          Math.trunc(Number(aNum.value) || 0),
          Math.trunc(Number(aDen.value) || 0),
          fOp.value,
          Math.trunc(Number(bNum.value) || 0),
          Math.trunc(Number(bDen.value) || 0),
        );
        fracOut.set(res.den === 1 ? String(res.num) : `${res.num}/${res.den}`);
        fracStat.replaceChildren(stats([
          ['Exact fraction', `${res.num}/${res.den}`],
          ['Mixed number', res.mixed],
          ['Decimal', Number(res.decimal.toFixed(8)).toString()],
        ]));
        fracErr.textContent = '';
      } catch (err) {
        fracOut.set(''); fracStat.replaceChildren();
        fracErr.textContent = err.message; fracErr.className = 'tool-status is-error';
      }
    }

    const fracPane = el('div', { class: 'stack' },
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Fraction arithmetic'),
        el('div', { class: 'grid-3' }, field('Numerator A', aNum), field('Denominator A', aDen), field('Operation', fOp)),
        el('div', { class: 'grid-2' }, field('Numerator B', bNum), field('Denominator B', bDen))),
      fracErr,
      fracOut.el,
      fracStat);

    // 2. Prime + GCD/LCM
    const pIn = numberInput(360, { min: 1, max: 1e12, step: 1, onInput: calcPrime });
    const gA = numberInput(48, { min: 0, max: 1e12, step: 1, onInput: calcPrime });
    const gB = numberInput(180, { min: 0, max: 1e12, step: 1, onInput: calcPrime });
    const primeStat = el('div');
    const primeOut = copyField('Prime factorization');

    function calcPrime() {
      const n = Math.max(1, Math.min(1e12, Math.floor(Number(pIn.value) || 1)));
      const factors = primeFactors(n);
      const primeFlag = isPrime(n);
      const x = Math.floor(Math.abs(Number(gA.value) || 0));
      const y = Math.floor(Math.abs(Number(gB.value) || 0));
      primeOut.set(factors.length ? `${n} = ${factors.join(' × ')}` : `${n} has no prime factors`);
      primeStat.replaceChildren(stats([
        ['Is prime?', primeFlag ? 'Yes (prime)' : 'No (composite)'],
        ['GCD(A, B)', String(gcd(x, y))],
        ['LCM(A, B)', String(lcm(x, y))],
        ['Remainder A mod B', y ? String(((x % y) + y) % y) : '-'],
      ]));
    }

    const primePane = el('div', { class: 'stack' },
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Prime check & GCD/LCM'),
        el('div', { class: 'grid-3' }, field('Number to factorize', pIn), field('Integer A (GCD/LCM)', gA), field('Integer B (GCD/LCM)', gB))),
      primeOut.el,
      primeStat);
    primePane.hidden = true;

    // 3. Quadratic solver
    const qaIn = numberInput(1, { step: 'any', onInput: calcQuad });
    const qbIn = numberInput(-5, { step: 'any', onInput: calcQuad });
    const qcIn = numberInput(6, { step: 'any', onInput: calcQuad });
    const quadOut = copyField('Roots');
    const quadStat = el('div');
    const quadErr = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    function calcQuad() {
      try {
        const res = solveQuadratic(Number(qaIn.value), Number(qbIn.value), Number(qcIn.value));
        const fmt = res.roots.map((r) => (typeof r === 'number' ? Number(r.toFixed(6)).toString() : r)).join(' , ');
        quadOut.set(fmt);
        quadStat.replaceChildren(stats([
          ['Discriminant (b² - 4ac)', Number(res.discriminant.toFixed(4)).toString()],
          ['Root kind', res.kind],
          ['Vertex x', Number((-(Number(qbIn.value) / (2 * Number(qaIn.value)))).toFixed(4)).toString()],
        ]));
        quadErr.textContent = '';
      } catch (err) {
        quadOut.set(''); quadStat.replaceChildren();
        quadErr.textContent = err.message; quadErr.className = 'tool-status is-error';
      }
    }

    const quadPane = el('div', { class: 'stack' },
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Solve ax² + bx + c = 0'),
        el('div', { class: 'grid-3' }, field('a', qaIn), field('b', qbIn), field('c', qcIn))),
      quadErr,
      quadOut.el,
      quadStat);
    quadPane.hidden = true;

    root.append(stack(tabSel, fracPane, primePane, quadPane));
    calcFrac();
    calcPrime();
    calcQuad();
  },
};
