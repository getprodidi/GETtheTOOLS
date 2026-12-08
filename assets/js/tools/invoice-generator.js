import { el } from '../lib/dom.js';
import { invoiceTotals } from '../lib/finance.js';
import { formatDate } from '../lib/time.js';
import { button, downloadText, field, numberInput, pickFiles, select, stack, textInput, textarea, toast } from '../ui.js';

const CURRENCIES = [['$', '$ (USD)'], ['€', '€ (EUR)'], ['£', '£ (GBP)'], ['¥', '¥ (JPY)'], ['Rp ', 'Rp (IDR)'], ['CHF ', 'CHF']];

function defaultState() {
  const today = new Date();
  const due = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 14);
  return {
    currency: '$',
    taxRate: 0,
    discount: 0,
    shipping: 0,
    invoiceNumber: 'INV-001',
    issueDate: formatDate(today),
    dueDate: formatDate(due),
    fromName: 'Your Business Name',
    fromDetails: '123 Market Street\nhello@example.com',
    toName: 'Client Name',
    toDetails: '456 Client Avenue\nbilling@client.example',
    notes: 'Payment due within 14 days. Thank you for your business.',
    items: [
      { description: 'Consulting services', quantity: 4, price: 120 },
      { description: 'Design review', quantity: 1, price: 250 },
    ],
  };
}

export default {
  mount(root, ctx) {
    let state = defaultState();

    const formatMoney = (value) => `${state.currency}${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    const currencySelect = select(CURRENCIES, state.currency, (v) => { state.currency = v; paintTotals(); paintItems(); });
    const taxInput = numberInput(state.taxRate, { min: 0, max: 100, step: 'any', onInput: () => { state.taxRate = Math.max(0, Number(taxInput.value) || 0); paintTotals(); } });
    const discountInput = numberInput(state.discount, { min: 0, max: 100, step: 'any', onInput: () => { state.discount = Math.max(0, Number(discountInput.value) || 0); paintTotals(); } });
    const shippingInput = numberInput(state.shipping, { min: 0, step: 'any', onInput: () => { state.shipping = Math.max(0, Number(shippingInput.value) || 0); paintTotals(); } });

    const invNum = textInput(state.invoiceNumber, { onInput: () => { state.invoiceNumber = invNum.value; } });
    const issueIn = el('input', { class: 'input', type: 'date', value: state.issueDate, onInput: () => { state.issueDate = issueIn.value; } });
    const dueIn = el('input', { class: 'input', type: 'date', value: state.dueDate, onInput: () => { state.dueDate = dueIn.value; } });
    const fromName = textInput(state.fromName, { onInput: () => { state.fromName = fromName.value; } });
    const fromDetails = textarea({ value: state.fromDetails, rows: 3, onInput: () => { state.fromDetails = fromDetails.value; } });
    const toName = textInput(state.toName, { onInput: () => { state.toName = toName.value; } });
    const toDetails = textarea({ value: state.toDetails, rows: 3, onInput: () => { state.toDetails = toDetails.value; } });
    const notesIn = textarea({ value: state.notes, rows: 3, onInput: () => { state.notes = notesIn.value; } });

    const itemsBody = el('tbody');
    const summaryTable = el('table');

    function paintItems() {
      itemsBody.replaceChildren(...state.items.map((item, index) => {
        const desc = textInput(item.description, {
          placeholder: 'Item description', 'aria-label': `Item ${index + 1} description`,
          onInput: () => { item.description = desc.value; },
        });
        const qty = numberInput(item.quantity, {
          min: 0, step: 'any', 'aria-label': `Item ${index + 1} quantity`,
          style: { width: '5.5rem' },
          onInput: () => {
            item.quantity = Math.max(0, Number(qty.value) || 0);
            lineTotal.textContent = formatMoney(item.quantity * item.price);
            paintTotals();
          },
        });
        const price = numberInput(item.price, {
          min: 0, step: 'any', 'aria-label': `Item ${index + 1} unit price`,
          style: { width: '7.5rem' },
          onInput: () => {
            item.price = Math.max(0, Number(price.value) || 0);
            lineTotal.textContent = formatMoney(item.quantity * item.price);
            paintTotals();
          },
        });
        const lineTotal = el('td', { class: 'num' }, formatMoney((Number(item.quantity) || 0) * (Number(item.price) || 0)));
        const removeCell = el('td', { class: 'no-print' },
          button('', () => {
            if (state.items.length <= 1) return;
            state.items.splice(index, 1);
            paintItems();
            paintTotals();
          }, { size: 'sm', icon: 'trash', title: 'Remove line item', 'aria-label': `Remove item ${index + 1}`, disabled: state.items.length <= 1 }));

        return el('tr', null, el('td', null, desc), el('td', null, qty), el('td', null, price), lineTotal, removeCell);
      }));
    }

    function paintTotals() {
      const totals = invoiceTotals(state.items, { taxRate: state.taxRate, discount: state.discount, shipping: state.shipping });
      const rows = [
        ['Subtotal', formatMoney(totals.subtotal)],
      ];
      if (state.discount > 0) rows.push([`Discount (${state.discount}%)`, `−${formatMoney(totals.discount)}`]);
      if (state.shipping > 0) rows.push(['Shipping', formatMoney(totals.shipping)]);
      if (state.taxRate > 0) rows.push([`Tax (${state.taxRate}%)`, formatMoney(totals.tax)]);
      rows.push([el('strong', null, 'Total due'), el('strong', null, formatMoney(totals.total))]);

      summaryTable.replaceChildren(el('tbody', null, rows.map(([label, val]) => (
        el('tr', null, el('td', null, label), el('td', { class: 'num' }, val))
      ))));
    }

    function applyState(next) {
      state = { ...defaultState(), ...next, items: Array.isArray(next.items) && next.items.length ? next.items : defaultState().items };
      currencySelect.value = state.currency;
      taxInput.value = String(state.taxRate);
      discountInput.value = String(state.discount);
      shippingInput.value = String(state.shipping);
      invNum.value = state.invoiceNumber;
      issueIn.value = state.issueDate;
      dueIn.value = state.dueDate;
      fromName.value = state.fromName;
      fromDetails.value = state.fromDetails;
      toName.value = state.toName;
      toDetails.value = state.toDetails;
      notesIn.value = state.notes;
      paintItems();
      paintTotals();
    }

    async function loadDraftFile(file) {
      try {
        const data = JSON.parse(await file.text());
        applyState(data);
        toast('Draft loaded');
      } catch {
        toast('Could not read that draft file as invoice JSON.', 'error');
      }
    }

    const toolbar = el('div', { class: 'toolbar no-print' },
      button('Print / Save as PDF', () => window.print(), { variant: 'primary', icon: 'download' }),
      button('Save draft (JSON)', () => {
        downloadText(JSON.stringify(state, null, 2), `${state.invoiceNumber || 'invoice'}-draft.json`, 'application/json');
      }, { icon: 'fileText' }),
      button('Load draft', async () => {
        const [file] = await pickFiles({ accept: '.json,application/json' });
        if (file) await loadDraftFile(file);
      }, { icon: 'folder' }),
      button('Reset', () => applyState(defaultState()), { icon: 'refresh' }));

    const controls = el('div', { class: 'options no-print' },
      el('h3', { class: 'options__title' }, 'Rates and currency'),
      el('div', { class: 'grid-2' },
        field('Currency', currencySelect),
        field('Tax rate (%)', taxInput),
        field('Discount (%)', discountInput),
        field('Shipping', shippingInput)));

    const sheet = el('div', { class: 'sheet stack' },
      el('div', { class: 'grid-2' },
        el('div', { class: 'stack' },
          el('h2', { style: { fontSize: '26px', marginBottom: '4px' } }, 'INVOICE'),
          field('Invoice number', invNum),
          el('div', { class: 'grid-2' }, field('Issue date', issueIn), field('Due date', dueIn))),
        el('div', { class: 'stack' },
          field('From', fromName),
          field('Sender address and contact', fromDetails))),
      el('div', { class: 'grid-2' },
        el('div', { class: 'stack' }, field('Bill to', toName), field('Client address and contact', toDetails)),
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
        button('Add line item', () => {
          state.items.push({ description: '', quantity: 1, price: 0 });
          paintItems();
          paintTotals();
        }, { size: 'sm', icon: 'plus' })),
      el('div', { style: { maxWidth: '22rem', marginLeft: 'auto', width: '100%' } }, summaryTable),
      field('Notes', notesIn));

    root.append(stack(toolbar, controls, sheet));
    paintItems();
    paintTotals();

    if (ctx.files.length) loadDraftFile(ctx.files[0]);
  },
};
