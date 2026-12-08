import { el } from '../lib/dom.js';
import { button, field, numberInput, select, stack, stats, textInput } from '../ui.js';

const UNITS = [
  ['g', 'grams (g)', 'mass', 1],
  ['kg', 'kilograms (kg)', 'mass', 1000],
  ['oz', 'ounces (oz)', 'mass', 28.3495],
  ['lb', 'pounds (lb)', 'mass', 453.592],
  ['ml', 'milliliters (ml)', 'vol', 1],
  ['L', 'liters (L)', 'vol', 1000],
  ['pc', 'pieces / units', 'count', 1],
];

export default {
  mount(root) {
    const items = [
      { label: 'Regular pack', price: 3.5, qty: 250, unit: 'g' },
      { label: 'Family pack', price: 11.2, qty: 1, unit: 'kg' },
      { label: 'Twin bundle', price: 6.4, qty: 500, unit: 'g' },
    ];
    const rowsSlot = el('div', { class: 'stack' });
    const summarySlot = el('div');

    function factorOf(u) { return UNITS.find((x) => x[0] === u)?.[3] || 1; }
    function kindOf(u) { return UNITS.find((x) => x[0] === u)?.[2] || 'count'; }

    function renderRows() {
      rowsSlot.replaceChildren(...items.map((it, idx) => (
        el('div', { class: 'grid-3', style: { alignItems: 'end', borderBottom: '1px solid var(--line)', paddingBottom: '10px' } },
          field('Option label', textInput(it.label, { onInput: (e) => { it.label = e.target.value; compute(); } })),
          field('Total price', numberInput(it.price, { min: 0, step: 0.01, onInput: (e) => { it.price = Math.max(0, Number(e.target.value) || 0); compute(); } })),
          el('div', { class: 'row' },
            field('Qty', numberInput(it.qty, { min: 0.001, step: 'any', onInput: (e) => { it.qty = Math.max(0.0001, Number(e.target.value) || 1); compute(); } })),
            field('Unit', select(UNITS.map(([v, lbl]) => [v, lbl]), it.unit, (v) => { it.unit = v; compute(); })),
            button('Remove', () => { if (items.length > 2) { items.splice(idx, 1); renderRows(); compute(); } }, { size: 'sm', disabled: items.length <= 2 })))
      )));
    }

    function compute() {
      const scored = items.map((it) => {
        const baseQty = it.qty * factorOf(it.unit);
        const perBase = baseQty > 0 ? it.price / baseQty : Infinity;
        const per100 = perBase * 100;
        return { it, kind: kindOf(it.unit), perBase, per100 };
      });
      const valid = scored.filter((x) => Number.isFinite(x.perBase));
      valid.sort((a, b) => a.perBase - b.perBase);
      const best = valid[0];
      const worst = valid[valid.length - 1];
      const baseLabel = best?.kind === 'mass' ? '100 g' : best?.kind === 'vol' ? '100 ml' : 'unit';
      const mult = best?.kind === 'count' ? 1 : 100;
      const savePct = worst && best && worst.perBase > 0 ? ((worst.perBase - best.perBase) / worst.perBase) * 100 : 0;

      summarySlot.replaceChildren(stats([
        ['Best value', best ? best.it.label || 'Option' : '-'],
        [`Best cost / ${baseLabel}`, best ? `$${(best.perBase * mult).toFixed(3)}` : '-'],
        ['Savings vs worst', `${savePct.toFixed(1)}%`],
      ]));
    }

    root.append(stack(
      el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Compare packs & sizes'), rowsSlot,
        el('div', { class: 'toolbar', style: { marginTop: '8px' } },
          button('Add option', () => { items.push({ label: `Option ${items.length + 1}`, price: 5, qty: 400, unit: items[0].unit }); renderRows(); compute(); }, { size: 'sm' }))),
      summarySlot,
    ));

    renderRows();
    compute();
  },
};
