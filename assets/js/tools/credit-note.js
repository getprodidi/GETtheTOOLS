import { el } from '../lib/dom.js';
import { DOC_CURRENCIES, documentPdf, isoToday, longDate, money } from '../lib/batch36-docs.js';
import { invoiceTotals } from '../lib/finance.js';
import {
  button, busy, download, downloadText, field, numberInput, pickFiles, select, stack, textInput, textarea, toast,
} from '../ui.js';

function defaultState() {
  return {
    currency: '$',
    taxRate: 0,
    number: 'CN-001',
    date: isoToday(),
    invoiceRef: 'INV-001',
    reason: 'Returned goods',
    fromName: 'Your Business Name',
    fromDetails: '123 Market Street\nhello@example.com',
    toName: 'Client Name',
    toDetails: '456 Client Avenue\nbilling@client.example',
    notes: 'This credit note reduces the amount due on the invoice above.',
    items: [
      { description: 'Consulting services', quantity: 1, price: 120 },
    ],
  };
}

export default {
  mount(root, ctx) {
    let state = defaultState();
    let formatMoney = money(state.currency);

    const numberIn = textInput(state.number, { onInput: () => { state.number = numberIn.value; } });
    const dateIn = el('input', { class: 'input', type: 'date', value: state.date, onInput: () => { state.date = dateIn.value; } });
    const refIn = textInput(state.invoiceRef, { onInput: () => { state.invoiceRef = refIn.value; } });
    const reasonIn = textInput(state.reason, { onInput: () => { state.reason = reasonIn.value; } });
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

    const itemsBody = el('tbody');
    const summaryTable = el('table');

    const totals = () => invoiceTotals(state.items, { taxRate: state.taxRate });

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
      if (state.taxRate > 0) rows.push([`Tax (${state.taxRate}%)`, formatMoney(result.tax)]);
      rows.push([el('strong', null, 'Total credit'), el('strong', null, formatMoney(result.total))]);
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
      numberIn.value = state.number;
      dateIn.value = state.date;
      refIn.value = state.invoiceRef;
      reasonIn.value = state.reason;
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
        toast('Could not read that file as a credit note draft.', 'error');
      }
    }

    const pdfButton = button('Download PDF', () => busy(pdfButton, async () => {
      const result = totals();
      const note = [state.notes.trim(), 'A credit note records a reduction. It is not a payment receipt.'].filter(Boolean).join('\n');
      const pdf = await documentPdf({
        title: 'CREDIT NOTE',
        subtitle: `${state.number || 'Credit note'} against invoice ${state.invoiceRef || 'not stated'}`,
        meta: [
          ['Credit note number', state.number || 'Not set'],
          ['Date', state.date ? longDate(state.date) : 'Not set'],
          ['Original invoice', state.invoiceRef || 'Not set'],
          ['Reason', state.reason || 'Not set'],
        ],
        parties: [
          { label: 'From', lines: [state.fromName, ...state.fromDetails.split('\n')] },
          { label: 'Credit to', lines: [state.toName, ...state.toDetails.split('\n')] },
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
          ...(state.taxRate > 0 ? [[`Tax (${state.taxRate}%)`, formatMoney(result.tax)]] : []),
          ['Total credit', formatMoney(result.total)],
        ],
        notes: note,
        footer: 'Created in the browser with GETtheTOOLS. Check the figures before sending.',
      });
      download(pdf.blob, `${state.number || 'credit-note'}.pdf`);
      toast('PDF downloaded');
    }), { variant: 'primary', icon: 'download' });

    const toolbar = el('div', { class: 'toolbar' },
      button('Print / Save as PDF', () => window.print(), { variant: 'dark', icon: 'download' }),
      pdfButton,
      button('Save draft (JSON)', () => {
        downloadText(JSON.stringify(state, null, 2), `${state.number || 'credit-note'}-draft.json`, 'application/json');
      }, { icon: 'fileText' }),
      button('Load draft', async () => {
        const [file] = await pickFiles({ accept: '.json,application/json' });
        if (file) await loadDraft(file);
      }, { icon: 'folder' }),
      button('Reset', () => applyState(defaultState()), { icon: 'refresh' }));

    const options = el('div', { class: 'options' },
      el('h3', { class: 'options__title' }, 'Rates'),
      el('div', { class: 'grid-2' },
        field('Currency', currencySelect),
        field('Tax rate (%)', taxInput, 'Applied to the credited subtotal.')));

    const sheet = el('div', { class: 'sheet stack' },
      el('div', { class: 'grid-2' },
        el('div', { class: 'stack' },
          el('h2', { style: { fontSize: '24px', marginBottom: '4px' } }, 'CREDIT NOTE'),
          field('Credit note number', numberIn),
          el('div', { class: 'grid-2' }, field('Date', dateIn), field('Against invoice', refIn)),
          field('Reason', reasonIn)),
        el('div', { class: 'stack' },
          field('From', fromName),
          field('Address and contact', fromDetails))),
      el('div', { class: 'grid-2' },
        el('div', { class: 'stack' }, field('Credit to', toName), field('Address and contact', toDetails)),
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
