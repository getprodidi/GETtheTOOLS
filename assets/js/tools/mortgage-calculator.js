import { el } from '../lib/dom.js';
import { toCSV } from '../lib/csv.js';
import { formatNumber } from '../lib/format.js';
import { mortgagePlan } from '../lib/wave3.js';
import { button, downloadText, field, numberInput, stack, stats, table } from '../ui.js';

const money = (n) => `$${formatNumber(n, 2)}`;

export default {
  mount(root) {
    const priceIn = numberInput(350000, { min: 1000, step: 5000, onInput: calc });
    const downIn = numberInput(20, { min: 0, max: 95, step: 1, onInput: calc });
    const aprIn = numberInput(6.25, { min: 0, max: 35, step: 0.125, onInput: calc });
    const yearsIn = numberInput(30, { min: 1, max: 50, step: 1, onInput: calc });
    const taxIn = numberInput(3600, { min: 0, step: 100, onInput: calc });
    const insIn = numberInput(1400, { min: 0, step: 100, onInput: calc });
    const hoaIn = numberInput(0, { min: 0, step: 25, onInput: calc });
    const extraIn = numberInput(200, { min: 0, step: 50, onInput: calc });

    const statSlot = el('div');
    const compSlot = el('div');
    const schedSlot = el('div');
    let lastPlan = null;

    const csvBtn = button('Download amortization CSV', () => {
      if (!lastPlan) return;
      const rows = lastPlan.schedule.map((r) => [r.year, r.principalPaid.toFixed(2), r.interestPaid.toFixed(2), r.remainingBalance.toFixed(2)]);
      downloadText(`${toCSV(rows, { headers: ['Year', 'Principal Paid', 'Interest Paid', 'Remaining Balance'] })}\n`, 'mortgage-schedule.csv', 'text/csv;charset=utf-8');
    }, { icon: 'download', size: 'sm' });

    function calc() {
      const p = mortgagePlan({
        homePrice: Number(priceIn.value) || 100000,
        downPaymentPct: Number(downIn.value) || 0,
        apr: Number(aprIn.value) || 0,
        years: Number(yearsIn.value) || 30,
        propertyTaxYear: Number(taxIn.value) || 0,
        insuranceYear: Number(insIn.value) || 0,
        hoaMonthly: Number(hoaIn.value) || 0,
        extraMonthly: Number(extraIn.value) || 0,
      });
      lastPlan = p;

      statSlot.replaceChildren(stats([
        ['Monthly P&I', money(p.monthlyPI)],
        ['Total PITI / mo', money(p.monthlyTotal)],
        ['Loan principal', money(p.principal)],
        ['Interest saved (extra)', `${money(p.interestSaved)} (${p.monthsSaved} mos earlier)`],
      ]));

      compSlot.replaceChildren(table(['Monthly / Lifetime breakdown', 'Amount'], [
        ['Down payment', money(p.downAmount)],
        ['Monthly Property Tax', money(p.taxMonth)],
        ['Monthly Home Insurance', money(p.insMonth)],
        ['Monthly HOA', money(p.hoaMonthly)],
        ['Total interest (standard)', money(p.baseInterest)],
        ['Total interest (with extra)', money(p.accelInterest)],
      ]));

      schedSlot.replaceChildren(table(['Year', 'Principal paid', 'Interest paid', 'Balance'], p.schedule.map((r) => [
        String(r.year), money(r.principalPaid), money(r.interestPaid), money(r.remainingBalance),
      ])));
    }

    root.append(stack(
      el('div', { class: 'options' },
        el('div', { class: 'grid-2' }, field('Home price ($)', priceIn), field('Down payment (%)', downIn)),
        el('div', { class: 'grid-2' }, field('Interest rate (APR %)', aprIn), field('Term (years)', yearsIn)),
        el('div', { class: 'grid-2' }, field('Annual property tax ($)', taxIn), field('Annual home insurance ($)', insIn)),
        el('div', { class: 'grid-2' }, field('Monthly HOA ($)', hoaIn), field('Extra principal / month ($)', extraIn)),
        el('div', { class: 'toolbar' }, csvBtn)),
      statSlot,
      compSlot,
      schedSlot,
    ));

    calc();
  },
};
