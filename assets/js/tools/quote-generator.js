import { el } from '../lib/dom.js';
import { DOC_CURRENCIES, documentPdf, isoAddDays, isoToday, longDate, money } from '../lib/batch36-docs.js';
import { busy, button, download, field, numberInput, select, stack, stats, textInput, textarea } from '../ui.js';

export default {
  mount(root) {
    const items = [
      { desc: 'Discovery & architecture review', qty: 1, price: 900 },
      { desc: 'Frontend implementation', qty: 3, price: 450 },
    ];
    let curr = '$';

    const quoteNo = textInput('QT-2026-108', { onInput: paint });
    const issueDate = el('input', { class: 'input', type: 'date', value: isoToday(), onInput: paint });
    const validUntil = el('input', { class: 'input', type: 'date', value: isoAddDays(isoToday(), 30), onInput: paint });
    const currSel = select(DOC_CURRENCIES, curr, (v) => { curr = v; paint(); });
    const discIn = numberInput(0, { min: 0, max: 100, step: 0.5, onInput: paint });
    const taxIn = numberInput(10, { min: 0, max: 100, step: 0.5, onInput: paint });
    const fromIn = textInput('Northline Studio, Leeds', { onInput: paint });
    const clientIn = textInput('Cedar Retail Corp', { onInput: paint });
    const termsIn = textarea({ value: 'Quote valid for 30 days. 50% deposit due upon acceptance.', rows: 2, onInput: paint });

    const linesSlot = el('div', { class: 'stack' });
    const statSlot = el('div');
    const pdfBtn = button('Download quote PDF', exportPdf, { variant: 'primary', icon: 'download' });

    function calc() {
      const sub = items.reduce((s, x) => s + x.qty * x.price, 0);
      const discPct = Math.max(0, Number(discIn.value) || 0);
      const discAmt = sub * (discPct / 100);
      const afterDisc = sub - discAmt;
      const taxPct = Math.max(0, Number(taxIn.value) || 0);
      const taxAmt = afterDisc * (taxPct / 100);
      return { sub, discPct, discAmt, taxPct, taxAmt, total: afterDisc + taxAmt };
    }

    function paintRows() {
      linesSlot.replaceChildren(...items.map((it, idx) => (
        el('div', { class: 'grid-3', style: { alignItems: 'end' } },
          field('Deliverable / service', textInput(it.desc, { onInput: (e) => { it.desc = e.target.value; paint(); } })),
          field('Qty', numberInput(it.qty, { min: 0.1, step: 'any', onInput: (e) => { it.qty = Math.max(0, Number(e.target.value) || 0); paint(); } })),
          el('div', { class: 'row' },
            field('Unit rate', numberInput(it.price, { min: 0, step: 0.01, onInput: (e) => { it.price = Math.max(0, Number(e.target.value) || 0); paint(); } })),
            button('Remove', () => { if (items.length > 1) { items.splice(idx, 1); paintRows(); paint(); } }, { size: 'sm', disabled: items.length <= 1 })))
      )));
    }

    function paint() {
      const m = money(curr);
      const c = calc();
      statSlot.replaceChildren(stats([
        ['Subtotal', m(c.sub)],
        ['Discount', m(c.discAmt)],
        ['Tax', m(c.taxAmt)],
        ['Quoted total', m(c.total)],
      ]));
    }

    async function exportPdf() {
      await busy(pdfBtn, async () => {
        const m = money(curr);
        const c = calc();
        const { blob, filename } = await documentPdf({
          title: 'Price Estimate / Quote',
          subtitle: `Valid until ${longDate(validUntil.value)}`,
          number: quoteNo.value,
          date: longDate(issueDate.value),
          meta: [
            ['Quote #', quoteNo.value],
            ['Issue date', longDate(issueDate.value)],
            ['Valid until', longDate(validUntil.value)],
            ['Prepared by', fromIn.value],
          ],
          parties: [
            { label: 'Prepared by', lines: [fromIn.value] },
            { label: 'Prepared for', lines: [clientIn.value] },
          ],
          table: {
            headers: ['Item', 'Qty', 'Rate', 'Amount'],
            widths: [0.5, 0.1, 0.2, 0.2],
            aligns: ['left', 'right', 'right', 'right'],
            rows: items.map((it) => [it.desc || 'Item', String(it.qty), m(it.price), m(it.qty * it.price)]),
          },
          totals: [
            ['Subtotal', m(c.sub)],
            ...(c.discPct > 0 ? [[`Discount (${c.discPct}%)`, `-${m(c.discAmt)}`]] : []),
            ...(c.taxPct > 0 ? [[`Tax (${c.taxPct}%)`, m(c.taxAmt)]] : []),
            ['Estimated Total', m(c.total)],
          ],
          notesTitle: 'Terms & Validity',
          notes: termsIn.value,
          footer: `Quote ${quoteNo.value} · Valid through ${longDate(validUntil.value)}`,
          filename: `${quoteNo.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-') || 'quote'}.pdf`,
        });
        download(blob, filename);
      });
    }

    root.append(stack(
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Quote setup'),
        el('div', { class: 'grid-3' }, field('Quote number', quoteNo), field('Issue date', issueDate), field('Valid until', validUntil)),
        el('div', { class: 'grid-2' }, field('Prepared by', fromIn), field('Client name', clientIn)),
        el('div', { class: 'grid-3' }, field('Currency', currSel), field('Discount (%)', discIn), field('Tax (%)', taxIn)),
        linesSlot,
        el('div', { class: 'toolbar', style: { marginTop: '8px' } }, button('Add quote line', () => { items.push({ desc: 'Optional item', qty: 1, price: 200 }); paintRows(); paint(); }, { size: 'sm' })),
        field('Terms & notes', termsIn)),
      el('div', { class: 'toolbar' }, pdfBtn),
      statSlot,
    ));

    paintRows();
    paint();
  },
};
