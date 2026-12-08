import { el } from '../lib/dom.js';
import { documentPdf, isoToday, longDate } from '../lib/batch36-docs.js';
import {
  button, busy, download, downloadText, field, numberInput, pickFiles, textInput, textarea, toast,
} from '../ui.js';

function defaultState() {
  return {
    number: 'PS-001',
    date: isoToday(),
    orderRef: 'SO-1042',
    carrier: 'DHL Express',
    fromName: 'Your Warehouse',
    fromDetails: '12 Industrial Road\nUnit 4',
    toName: 'Client Name',
    toDetails: '456 Client Avenue\nRotterdam',
    notes: 'No prices are printed on this slip. Check the unit count before signing.',
    items: [
      { sku: 'SKU-100', description: 'Cotton tote bag', quantity: 40 },
      { sku: 'SKU-204', description: 'Packing tape, 50 mm', quantity: 12 },
    ],
  };
}

export default {
  mount(root, ctx) {
    let state = defaultState();

    const numberIn = textInput(state.number, { onInput: () => { state.number = numberIn.value; } });
    const dateIn = el('input', { class: 'input', type: 'date', value: state.date, onInput: () => { state.date = dateIn.value; } });
    const orderIn = textInput(state.orderRef, { onInput: () => { state.orderRef = orderIn.value; } });
    const carrierIn = textInput(state.carrier, { onInput: () => { state.carrier = carrierIn.value; } });
    const fromName = textInput(state.fromName, { onInput: () => { state.fromName = fromName.value; } });
    const fromDetails = textarea({ value: state.fromDetails, rows: 3, onInput: () => { state.fromDetails = fromDetails.value; } });
    const toName = textInput(state.toName, { onInput: () => { state.toName = toName.value; } });
    const toDetails = textarea({ value: state.toDetails, rows: 3, onInput: () => { state.toDetails = toDetails.value; } });
    const notesIn = textarea({ value: state.notes, rows: 3, onInput: () => { state.notes = notesIn.value; } });

    const itemsBody = el('tbody');
    const summaryTable = el('table');

    const totals = () => ({
      lines: state.items.length,
      units: state.items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0),
    });

    function paintItems() {
      itemsBody.replaceChildren(...state.items.map((item, index) => {
        const sku = textInput(item.sku, {
          placeholder: 'SKU', 'aria-label': `Item ${index + 1} SKU`, style: { width: '8.5rem' },
          onInput: () => { item.sku = sku.value; },
        });
        const desc = textInput(item.description, {
          placeholder: 'Item description', 'aria-label': `Item ${index + 1} description`,
          onInput: () => { item.description = desc.value; },
        });
        const qty = numberInput(item.quantity, {
          min: 0, step: 1, 'aria-label': `Item ${index + 1} quantity`, style: { width: '6rem' },
          onInput: () => {
            item.quantity = Math.max(0, Math.round(Number(qty.value) || 0));
            paintTotals();
          },
        });
        const remove = el('td', { class: 'no-print' },
          button('', () => {
            if (state.items.length <= 1) return;
            state.items.splice(index, 1);
            paintItems();
            paintTotals();
          }, { size: 'sm', icon: 'trash', title: 'Remove line', 'aria-label': `Remove item ${index + 1}`, disabled: state.items.length <= 1 }));

        return el('tr', null, el('td', null, sku), el('td', null, desc), el('td', { class: 'num' }, qty), remove);
      }));
    }

    function paintTotals() {
      const result = totals();
      summaryTable.replaceChildren(el('tbody', null,
        el('tr', null, el('td', null, 'Lines'), el('td', { class: 'num' }, String(result.lines))),
        el('tr', null,
          el('td', null, el('strong', null, 'Total units')),
          el('td', { class: 'num' }, el('strong', null, result.units.toLocaleString('en-US'))))));
    }

    function applyState(next) {
      state = {
        ...defaultState(),
        ...next,
        items: Array.isArray(next.items) && next.items.length ? next.items : defaultState().items,
      };
      numberIn.value = state.number;
      dateIn.value = state.date;
      orderIn.value = state.orderRef;
      carrierIn.value = state.carrier;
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
        toast('Could not read that file as a packing slip draft.', 'error');
      }
    }

    const pdfButton = button('Download PDF', () => busy(pdfButton, async () => {
      const result = totals();
      const pdf = await documentPdf({
        title: 'PACKING SLIP',
        subtitle: `${state.number || 'Packing slip'} for order ${state.orderRef || 'not stated'}`,
        meta: [
          ['Slip number', state.number || 'Not set'],
          ['Date', state.date ? longDate(state.date) : 'Not set'],
          ['Order reference', state.orderRef || 'Not set'],
          ['Carrier', state.carrier || 'Not set'],
        ],
        parties: [
          { label: 'Ship from', lines: [state.fromName, ...state.fromDetails.split('\n')] },
          { label: 'Ship to', lines: [state.toName, ...state.toDetails.split('\n')] },
        ],
        table: {
          headers: ['SKU', 'Description', 'Qty'],
          widths: [0.22, 0.58, 0.2],
          aligns: ['left', 'left', 'right'],
          rows: state.items.map((item) => [
            item.sku || 'No SKU',
            item.description || 'Item',
            (Number(item.quantity) || 0).toLocaleString('en-US'),
          ]),
        },
        totals: [
          ['Lines', String(result.lines)],
          ['Total units', result.units.toLocaleString('en-US')],
        ],
        notes: state.notes,
        footer: 'Packing slip. No prices are shown on this document.',
      });
      download(pdf.blob, `${state.number || 'packing-slip'}.pdf`);
      toast('PDF downloaded');
    }), { variant: 'primary', icon: 'download' });

    const toolbar = el('div', { class: 'toolbar' },
      button('Print / Save as PDF', () => window.print(), { variant: 'dark', icon: 'download' }),
      pdfButton,
      button('Save draft (JSON)', () => {
        downloadText(JSON.stringify(state, null, 2), `${state.number || 'packing-slip'}-draft.json`, 'application/json');
      }, { icon: 'fileText' }),
      button('Load draft', async () => {
        const [file] = await pickFiles({ accept: '.json,application/json' });
        if (file) await loadDraft(file);
      }, { icon: 'folder' }),
      button('Reset', () => applyState(defaultState()), { icon: 'refresh' }));

    const sheet = el('div', { class: 'sheet stack' },
      el('div', { class: 'grid-2' },
        el('div', { class: 'stack' },
          el('h2', { style: { fontSize: '24px', marginBottom: '4px' } }, 'PACKING SLIP'),
          field('Slip number', numberIn),
          el('div', { class: 'grid-2' }, field('Date', dateIn), field('Order reference', orderIn)),
          field('Carrier', carrierIn)),
        el('div', { class: 'stack' },
          field('Ship from', fromName),
          field('Address', fromDetails))),
      el('div', { class: 'grid-2' },
        el('div', { class: 'stack' }, field('Ship to', toName), field('Address', toDetails)),
        el('div')),
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('thead', null, el('tr', null,
            el('th', null, 'SKU'),
            el('th', null, 'Description'),
            el('th', { class: 'num' }, 'Qty'),
            el('th', { class: 'no-print' }, ''))),
          itemsBody)),
      el('div', { class: 'toolbar no-print' },
        button('Add line', () => {
          state.items.push({ sku: '', description: '', quantity: 1 });
          paintItems();
          paintTotals();
        }, { size: 'sm', icon: 'plus' })),
      el('div', { style: { maxWidth: '22rem', marginLeft: 'auto', width: '100%' } }, summaryTable),
      field('Notes', notesIn));

    root.append(el('div', { class: 'stack no-print' }, toolbar), sheet);
    paintItems();
    paintTotals();

    if (ctx.files.length) loadDraft(ctx.files[0]);
  },
};
