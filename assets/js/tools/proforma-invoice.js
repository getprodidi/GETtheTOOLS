import { el } from '../lib/dom.js';
import { DOC_CURRENCIES, documentPdf, isoAddDays, isoToday, longDate, money } from '../lib/batch36-docs.js';
import { invoiceTotals } from '../lib/finance.js';
import {
  button, busy, download, downloadText, field, numberInput, pickFiles, select, textInput, textarea, toast,
} from '../ui.js';

function defaultState() {
  const today = isoToday();
  return {
    currency: '$',
    taxRate: 0,
    shipping: 0,
    number: 'PI-001',
    date: today,
    validUntil: isoAddDays(today, 30),
    terms: '50% deposit with the order, balance before shipment.',
    fromName: 'Your Business Name',
    fromDetails: '123 Market Street\nhello@example.com',
    toName: 'Client Name',
    toDetails: '456 Client Avenue\nbilling@client.example',
    notes: 'This proforma invoice is a quotation for approval and customs. It is not a tax invoice and no payment is due until a final invoice is issued.',
    items: [
      { description: 'Sample order, 200 units', quantity: 200, price: 12.5 },
      { description: 'Freight to Rotterdam', quantity: 1, price: 340 },
    ],
  };
}

export default {
  mount(root, ctx) {
    let state = defaultState();
    let formatMoney = money(state.currency);

    const numberIn = textInput(state.number, { onInput: () => { state.number = numberIn.value; } });
    const dateIn = el('input', { class: 'input', type: 'date', value: state.date, onInput: () => { state.date = dateIn.value; } });
    const validIn = el('input', { class: 'input', type: 'date', value: state.validUntil, onInput: () => { state.validUntil = validIn.value; } });
    const termsIn = textInput(state.terms, { onInput: () => { state.terms = termsIn.value; } });
    const fromName = textInput(state.fromName, { onInput: () => { state.fromName = fromName.value; } });
    const fromDetails = textarea({ value: state.fromDetails, rows: 3, onInput: () => { state.fromDetails = fromDetails.value; } });
    const toName = textInput(state.toName, { onInput: () => { state.toName = toName.value; } });
    const toDetails = textarea({ value: state.toDetails, rows: 3, onInput: () => { state.toDetails = toDetails.value; } });
    const notesIn = textarea({ value: state.notes, rows: 3, onInput: () => { state.notes = notesIn.value; } });

    const currencySelect = select(DOC_CURRENCIES, state.currency, (value) => {
      state.currency = value;
      formatMoney = money(value);
      paintItems();
      paintTotals();
    });
    const taxInput = numberInput(state.taxRate, {
      min: 0, max: 100, step: 'any',
      onInput: () => {
        state.taxRate = Math.max(0, Math.min(100, Number(taxInput.value) || 0));
        paintTotals();
      },
    });
    const shippingInput = numberInput(state.shipping, {
      min: 0, step: 'any',
      onInput: () => {
        state.shipping = Math.max(0, Number(shippingInput.value) || 0);
        paintTotals();
      },
    });

    const itemsBody = el('tbody');
    const summaryTable = el('table');

    const totals = () => invoiceTotals(state.items, { taxRate: state.taxRate, shipping: state.shipping });

    function paintItems() {
      itemsBody.replaceChildren(...state.items.map((item, index) => {
        const desc = textInput(item.description, {
          placeholder: 'Item description', 'aria-label': `Item ${index + 1} description`,
          onInput: () => { item.description = desc.value; },
        });
        const qty = numberInput(item.quantity, {
          min: 0, step: 'any', 'aria-label': `Item ${index + 1} quantity`, style: { width: '5.5rem' },
          onInput: () => {
            item.quantity = Math.max(0, Number(qty.value) || 0);
            amount.textContent = formatMoney(item.quantity * item.price);
            paintTotals();
          },
        });
        const price = numberInput(item.price, {
          min: 0, step: 'any', 'aria-label': `Item ${index + 1} unit price`, style: { width: '7.5rem' },
          onInput: () => {
            item.price = Math.max(0, Number(price.value) || 0);
            amount.textContent = formatMoney(item.quantity * item.price);
            paintTotals();
          },
        });
        const amount = el('td', { class: 'num' }, formatMoney((Number(item.quantity) || 0) * (Number(item.price) || 0)));
        const remove = el('td', { class: 'no-print' },
          button('', () => {
            if (state.items.length <= 1) return;
            state.items.splice(index, 1);
            paintItems();
            paintTotals();
          }, { size: 'sm', icon: 'trash', title: 'Remove line', 'aria-label': `Remove item ${index + 1}`, disabled: state.items.length <= 1 }));

        return el('tr', null, el('td', null, desc), el('td', null, qty), el('td', null, price), amount, remove);
      }));
    }

    function paintTotals() {
      const result = totals();
      const rows = [['Subtotal', formatMoney(result.subtotal)]];
      if (state.shipping > 0) rows.push(['Shipping', formatMoney(state.shipping)]);
      if (state.taxRate > 0) rows.push([`Tax (${state.taxRate}%)`, formatMoney(result.tax)]);
      rows.push([el('strong', null, 'Proforma total'), el('strong', null, formatMoney(result.total))]);
      summaryTable.replaceChildren(el('tbody', null, rows.map(([label, value]) => (
        el('tr', null, el('td', null, label), el('td', { class: 'num' }, value))
      ))));
    }

    function applyState(next) {
      state = {
        ...defaultState(),
        ...next,
        items: Array.isArray(next.items) && next.items.length ? next.items : defaultState().items,
      };
      formatMoney = money(state.currency);
      currencySelect.value = state.currency;
      taxInput.value = String(state.taxRate);
      shippingInput.value = String(state.shipping);
      numberIn.value = state.number;
      dateIn.value = state.date;
      validIn.value = state.validUntil;
      termsIn.value = state.terms;
      fromName.value = state.fromName;
      fromDetails.value = state.fromDetails;
      toName.value = state.toName;
      toDetails.value = state.toDetails;
      notesIn.value = state.notes;
      paintItems();
      paintTotals();
    }

    async function loadDraft(file) {
      try {
        applyState(JSON.parse(await file.text()));
        toast('Draft loaded');
      } catch {
        toast('Could not read that file as a proforma draft.', 'error');
      }
    }

    const pdfButton = button('Download PDF', () => busy(pdfButton, async () => {
      const result = totals();
      const pdf = await documentPdf({
        title: 'PROFORMA INVOICE',
        subtitle: `${state.number || 'Proforma'} for ${state.toName || 'the buyer'}`,
        meta: [
          ['Proforma number', state.number || 'Not set'],
          ['Date', state.date ? longDate(state.date) : 'Not set'],
          ['Valid until', state.validUntil ? longDate(state.validUntil) : 'Not set'],
          ['Payment terms', state.terms || 'Not set'],
        ],
        parties: [
          { label: 'From', lines: [state.fromName, ...state.fromDetails.split('\n')] },
          { label: 'To', lines: [state.toName, ...state.toDetails.split('\n')] },
        ],
        table: {
          headers: ['Description', 'Qty', 'Unit price', 'Amount'],
          widths: [0.52, 0.12, 0.18, 0.18],
          aligns: ['left', 'right', 'right', 'right'],
          rows: state.items.map((item) => [
            item.description || 'Item',
            String(item.quantity),
            formatMoney(item.price),
            formatMoney(item.quantity * item.price),
          ]),
        },
        totals: [
          ['Subtotal', formatMoney(result.subtotal)],
          ...(state.shipping > 0 ? [['Shipping', formatMoney(state.shipping)]] : []),
          ...(state.taxRate > 0 ? [[`Tax (${state.taxRate}%)`, formatMoney(result.tax)]] : []),
          ['Proforma total', formatMoney(result.total)],
        ],
        notes: state.notes,
        footer: 'Proforma invoice. Not a tax invoice and not a request for payment.',
      });
      download(pdf.blob, `${state.number || 'proforma-invoice'}.pdf`);
      toast('PDF downloaded');
    }), { variant: 'primary', icon: 'download' });

    const toolbar = el('div', { class: 'toolbar' },
      button('Print / Save as PDF', () => window.print(), { variant: 'dark', icon: 'download' }),
      pdfButton,
      button('Save draft (JSON)', () => {
        downloadText(JSON.stringify(state, null, 2), `${state.number || 'proforma'}-draft.json`, 'application/json');
      }, { icon: 'fileText' }),
      button('Load draft', async () => {
        const [file] = await pickFiles({ accept: '.json,application/json' });
        if (file) await loadDraft(file);
      }, { icon: 'folder' }),
      button('Reset', () => applyState(defaultState()), { icon: 'refresh' }));

    const options = el('div', { class: 'options' },
      el('h3', { class: 'options__title' }, 'Rates'),
      el('div', { class: 'grid-3' },
        field('Currency', currencySelect),
        field('Tax rate (%)', taxInput),
        field('Shipping', shippingInput)));

    const sheet = el('div', { class: 'sheet stack' },
      el('div', { class: 'grid-2' },
        el('div', { class: 'stack' },
          el('h2', { style: { fontSize: '24px', marginBottom: '4px' } }, 'PROFORMA INVOICE'),
          field('Proforma number', numberIn),
          el('div', { class: 'grid-2' }, field('Date', dateIn), field('Valid until', validIn)),
          field('Payment terms', termsIn)),
        el('div', { class: 'stack' },
          field('From', fromName),
          field('Address and contact', fromDetails))),
      el('div', { class: 'grid-2' },
        el('div', { class: 'stack' }, field('To', toName), field('Address and contact', toDetails)),
        el('div')),
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('thead', null, el('tr', null,
            el('th', null, 'Description'),
            el('th', null, 'Qty'),
            el('th', null, 'Unit price'),
            el('th', { class: 'num' }, 'Amount'),
            el('th', { class: 'no-print' }, ''))),
          itemsBody)),
      el('div', { class: 'toolbar no-print' },
        button('Add line', () => {
          state.items.push({ description: '', quantity: 1, price: 0 });
          paintItems();
          paintTotals();
        }, { size: 'sm', icon: 'plus' })),
      el('div', { style: { maxWidth: '22rem', marginLeft: 'auto', width: '100%' } }, summaryTable),
      field('Notes', notesIn));

    root.append(el('div', { class: 'stack no-print' }, toolbar, options), sheet);
    paintItems();
    paintTotals();

    if (ctx.files.length) loadDraft(ctx.files[0]);
  },
};
