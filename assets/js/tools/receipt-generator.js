import { el } from '../lib/dom.js';
import { DOC_CURRENCIES, documentPdf, isoToday, longDate, money } from '../lib/batch36-docs.js';
import { busy, button, download, field, numberInput, select, stack, stats, textInput } from '../ui.js';

export default {
  mount(root) {
    const items = [
      { desc: 'Design consultation session', qty: 2, price: 150 },
      { desc: 'Asset package export', qty: 1, price: 95 },
    ];
    let curr = '$';

    const rcpNo = textInput('RCP-2026-041', { onInput: paint });
    const rcpDate = el('input', { class: 'input', type: 'date', value: isoToday(), onInput: paint });
    const methodSel = select([['Bank transfer', 'Bank transfer'], ['Card', 'Card'], ['Cash', 'Cash'], ['Check', 'Check']], 'Bank transfer', paint);
    const currSel = select(DOC_CURRENCIES, curr, (v) => { curr = v; paint(); });
    const sellerIn = textInput('Northline Studio\n12 Bridge Street, Leeds', { onInput: paint });
    const payerIn = textInput('Harbor Systems Ltd', { onInput: paint });
    const taxIn = numberInput(0, { min: 0, max: 100, step: 0.5, onInput: paint });

    const linesSlot = el('div', { class: 'stack' });
    const statSlot = el('div');
    const pdfBtn = button('Download receipt PDF', exportPdf, { variant: 'primary', icon: 'download' });

    function calc() {
      const sub = items.reduce((s, x) => s + x.qty * x.price, 0);
      const taxPct = Math.max(0, Number(taxIn.value) || 0);
      const taxAmt = sub * (taxPct / 100);
      return { sub, taxPct, taxAmt, total: sub + taxAmt };
    }

    function paintRows() {
      linesSlot.replaceChildren(...items.map((it, idx) => (
        el('div', { class: 'grid-3', style: { alignItems: 'end' } },
          field('Description', textInput(it.desc, { onInput: (e) => { it.desc = e.target.value; paint(); } })),
          field('Qty', numberInput(it.qty, { min: 0.1, step: 'any', onInput: (e) => { it.qty = Math.max(0, Number(e.target.value) || 0); paint(); } })),
          el('div', { class: 'row' },
            field('Unit price', numberInput(it.price, { min: 0, step: 0.01, onInput: (e) => { it.price = Math.max(0, Number(e.target.value) || 0); paint(); } })),
            button('Remove', () => { if (items.length > 1) { items.splice(idx, 1); paintRows(); paint(); } }, { size: 'sm', disabled: items.length <= 1 })))
      )));
    }

    function paint() {
      const m = money(curr);
      const c = calc();
      statSlot.replaceChildren(stats([
        ['Status', 'PAID'],
        ['Subtotal', m(c.sub)],
        ['Tax', m(c.taxAmt)],
        ['Total paid', m(c.total)],
      ]));
    }

    async function exportPdf() {
      await busy(pdfBtn, async () => {
        const m = money(curr);
        const c = calc();
        const { blob, filename } = await documentPdf({
          title: 'Payment Receipt',
          subtitle: 'PAID IN FULL',
          number: rcpNo.value,
          date: longDate(rcpDate.value),
          meta: [
            ['Receipt #', rcpNo.value],
            ['Payment date', longDate(rcpDate.value)],
            ['Payment method', methodSel.value],
            ['Status', 'Paid'],
          ],
          parties: [
            { label: 'Issued by', lines: sellerIn.value.split('\n') },
            { label: 'Received from', lines: payerIn.value.split('\n') },
          ],
          table: {
            headers: ['Description', 'Qty', 'Price', 'Line total'],
            widths: [0.48, 0.12, 0.2, 0.2],
            aligns: ['left', 'right', 'right', 'right'],
            rows: items.map((it) => [it.desc || 'Item', String(it.qty), m(it.price), m(it.qty * it.price)]),
          },
          totals: [
            ['Subtotal', m(c.sub)],
            ...(c.taxPct > 0 ? [[`Tax (${c.taxPct}%)`, m(c.taxAmt)]] : []),
            ['Total Paid', m(c.total)],
          ],
          notesTitle: 'Confirmation',
          notes: `Thank you for your payment via ${methodSel.value}.`,
          footer: `Receipt ${rcpNo.value}`,
          filename: `${rcpNo.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-') || 'receipt'}.pdf`,
        });
        download(blob, filename);
      });
    }

    root.append(stack(
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Receipt details'),
        el('div', { class: 'grid-3' }, field('Receipt number', rcpNo), field('Date', rcpDate), field('Payment method', methodSel)),
        el('div', { class: 'grid-3' }, field('Issued by', sellerIn), field('Received from', payerIn), field('Currency', currSel)),
        field('Tax (%)', taxIn),
        linesSlot,
        el('div', { class: 'toolbar', style: { marginTop: '8px' } }, button('Add line item', () => { items.push({ desc: 'Line item', qty: 1, price: 50 }); paintRows(); paint(); }, { size: 'sm' }))),
      el('div', { class: 'toolbar' }, pdfBtn),
      statSlot,
    ));

    paintRows();
    paint();
  },
};
