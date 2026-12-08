import { el } from '../lib/dom.js';
import { DOC_CURRENCIES, documentPdf, isoAddDays, isoToday, longDate, money } from '../lib/batch36-docs.js';
import { busy, button, download, field, numberInput, select, stack, stats, textInput } from '../ui.js';

export default {
  mount(root) {
    const items = [
      { sku: 'HW-401', desc: 'Aluminum Desk Rail (Matte)', qty: 10, price: 42 },
      { sku: 'CB-012', desc: 'Braided USB-C Cable 2m', qty: 25, price: 11.5 },
    ];
    let curr = '$';

    const poNo = textInput('PO-2026-509', { onInput: paint });
    const poDate = el('input', { class: 'input', type: 'date', value: isoToday(), onInput: paint });
    const deliverDate = el('input', { class: 'input', type: 'date', value: isoAddDays(isoToday(), 14), onInput: paint });
    const currSel = select(DOC_CURRENCIES, curr, (v) => { curr = v; paint(); });
    const buyerIn = textInput('Northline Warehouse\nDock 4, Leeds LS1', { onInput: paint });
    const vendorIn = textInput('Pacific Supply Ltd\nVendor ID #882', { onInput: paint });
    const shipIn = numberInput(35, { min: 0, step: 1, onInput: paint });
    const termsIn = textInput('Net 30 days', { onInput: paint });

    const linesSlot = el('div', { class: 'stack' });
    const statSlot = el('div');
    const pdfBtn = button('Download purchase order PDF', exportPdf, { variant: 'primary', icon: 'download' });

    function calc() {
      const sub = items.reduce((s, x) => s + x.qty * x.price, 0);
      const ship = Math.max(0, Number(shipIn.value) || 0);
      return { sub, ship, total: sub + ship };
    }

    function paintRows() {
      linesSlot.replaceChildren(...items.map((it, idx) => (
        el('div', { class: 'grid-3', style: { alignItems: 'end' } },
          el('div', { class: 'grid-2' },
            field('SKU / Code', textInput(it.sku, { onInput: (e) => { it.sku = e.target.value; paint(); } })),
            field('Item description', textInput(it.desc, { onInput: (e) => { it.desc = e.target.value; paint(); } }))),
          field('Qty', numberInput(it.qty, { min: 1, step: 1, onInput: (e) => { it.qty = Math.max(0, Number(e.target.value) || 0); paint(); } })),
          el('div', { class: 'row' },
            field('Unit price', numberInput(it.price, { min: 0, step: 0.01, onInput: (e) => { it.price = Math.max(0, Number(e.target.value) || 0); paint(); } })),
            button('Remove', () => { if (items.length > 1) { items.splice(idx, 1); paintRows(); paint(); } }, { size: 'sm', disabled: items.length <= 1 })))
      )));
    }

    function paint() {
      const m = money(curr);
      const c = calc();
      statSlot.replaceChildren(stats([
        ['Line items', String(items.length)],
        ['Merchandise subtotal', m(c.sub)],
        ['Shipping', m(c.ship)],
        ['Order total', m(c.total)],
      ]));
    }

    async function exportPdf() {
      await busy(pdfBtn, async () => {
        const m = money(curr);
        const c = calc();
        const { blob, filename } = await documentPdf({
          title: 'Purchase Order',
          subtitle: `Payment terms: ${termsIn.value}`,
          number: poNo.value,
          date: longDate(poDate.value),
          meta: [
            ['PO number', poNo.value],
            ['Order date', longDate(poDate.value)],
            ['Expected delivery', longDate(deliverDate.value)],
            ['Terms', termsIn.value],
          ],
          parties: [
            { label: 'Vendor / Supplier', lines: vendorIn.value.split('\n') },
            { label: 'Ship to', lines: buyerIn.value.split('\n') },
          ],
          table: {
            headers: ['SKU', 'Item description', 'Qty', 'Unit cost', 'Total'],
            widths: [0.16, 0.4, 0.1, 0.16, 0.18],
            aligns: ['left', 'left', 'right', 'right', 'right'],
            rows: items.map((it) => [it.sku || '-', it.desc || 'Item', String(it.qty), m(it.price), m(it.qty * it.price)]),
          },
          totals: [
            ['Subtotal', m(c.sub)],
            ['Shipping', m(c.ship)],
            ['Total PO Amount', m(c.total)],
          ],
          notesTitle: 'Receiving instructions',
          notes: `Please reference ${poNo.value} on all packing slips and invoices.`,
          footer: `Purchase Order ${poNo.value}`,
          filename: `${poNo.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-') || 'purchase-order'}.pdf`,
        });
        download(blob, filename);
      });
    }

    root.append(stack(
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Purchase order details'),
        el('div', { class: 'grid-3' }, field('PO number', poNo), field('Order date', poDate), field('Expected delivery', deliverDate)),
        el('div', { class: 'grid-2' }, field('Vendor / Supplier', vendorIn), field('Ship-to address', buyerIn)),
        el('div', { class: 'grid-3' }, field('Currency', currSel), field('Shipping fee', shipIn), field('Payment terms', termsIn)),
        linesSlot,
        el('div', { class: 'toolbar', style: { marginTop: '8px' } }, button('Add order line', () => { items.push({ sku: 'ITEM', desc: 'New SKU', qty: 1, price: 25 }); paintRows(); paint(); }, { size: 'sm' }))),
      el('div', { class: 'toolbar' }, pdfBtn),
      statSlot,
    ));

    paintRows();
    paint();
  },
};
