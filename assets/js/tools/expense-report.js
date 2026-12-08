import { el } from '../lib/dom.js';
import { DOC_CURRENCIES, documentPdf, isoToday, longDate, money } from '../lib/batch36-docs.js';
import {
  button, busy, download, downloadText, field, numberInput, pickFiles, select, textInput, textarea, toast,
} from '../ui.js';

const CATEGORIES = ['Travel', 'Meals', 'Lodging', 'Supplies', 'Software', 'Other'];

function defaultState() {
  const today = isoToday();
  return {
    currency: '$',
    employee: 'Alex Morgan',
    department: 'Operations',
    approver: '',
    from: `${today.slice(0, 7)}-01`,
    to: today,
    purpose: 'Client visit, Rotterdam',
    notes: 'Receipts are attached to each line.',
    items: [
      { date: today, category: 'Travel', description: 'Train, return ticket', amount: 84.5 },
      { date: today, category: 'Meals', description: 'Lunch with the client team', amount: 46.2 },
      { date: today, category: 'Supplies', description: 'Printed sample folders', amount: 32 },
    ],
  };
}

export default {
  mount(root, ctx) {
    let state = defaultState();
    let formatMoney = money(state.currency);

    const employeeIn = textInput(state.employee, { onInput: () => { state.employee = employeeIn.value; } });
    const departmentIn = textInput(state.department, { onInput: () => { state.department = departmentIn.value; } });
    const approverIn = textInput(state.approver, { placeholder: 'Name of the approver', onInput: () => { state.approver = approverIn.value; } });
    const fromIn = el('input', { class: 'input', type: 'date', value: state.from, onInput: () => { state.from = fromIn.value; } });
    const toIn = el('input', { class: 'input', type: 'date', value: state.to, onInput: () => { state.to = toIn.value; } });
    const purposeIn = textInput(state.purpose, { onInput: () => { state.purpose = purposeIn.value; } });
    const notesIn = textarea({ value: state.notes, rows: 3, onInput: () => { state.notes = notesIn.value; } });

    const currencySelect = select(DOC_CURRENCIES, state.currency, (value) => {
      state.currency = value;
      formatMoney = money(value);
      paintItems();
      paintTotals();
    });

    const itemsBody = el('tbody');
    const summaryTable = el('table');

    const total = () => state.items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

    const categoryTotals = () => CATEGORIES
      .map((category) => [category, state.items
        .filter((item) => item.category === category)
        .reduce((sum, item) => sum + (Number(item.amount) || 0), 0)])
      .filter(([, amount]) => amount > 0);

    function paintItems() {
      itemsBody.replaceChildren(...state.items.map((item, index) => {
        const date = el('input', {
          class: 'input', type: 'date', value: item.date, 'aria-label': `Item ${index + 1} date`,
          onInput: () => { item.date = date.value; },
        });
        const category = select(CATEGORIES.map((name) => [name, name]), item.category, (value) => {
          item.category = value;
          paintTotals();
        });
        category.setAttribute('aria-label', `Item ${index + 1} category`);
        const desc = textInput(item.description, {
          placeholder: 'What was bought', 'aria-label': `Item ${index + 1} description`,
          onInput: () => { item.description = desc.value; },
        });
        const amount = numberInput(item.amount, {
          min: 0, step: 'any', 'aria-label': `Item ${index + 1} amount`, style: { width: '7rem' },
          onInput: () => {
            item.amount = Math.max(0, Number(amount.value) || 0);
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

        return el('tr', null,
          el('td', { style: { minWidth: '9.5rem' } }, date),
          el('td', { style: { minWidth: '8rem' } }, category),
          el('td', null, desc),
          el('td', { class: 'num' }, amount),
          remove);
      }));
    }

    function paintTotals() {
      const rows = categoryTotals().map(([category, amount]) => [category, formatMoney(amount)]);
      rows.push([el('strong', null, 'Total claimed'), el('strong', null, formatMoney(total()))]);
      summaryTable.replaceChildren(el('tbody', null, rows.map(([label, amount]) => (
        el('tr', null, el('td', null, label), el('td', { class: 'num' }, amount))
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
      employeeIn.value = state.employee;
      departmentIn.value = state.department;
      approverIn.value = state.approver;
      fromIn.value = state.from;
      toIn.value = state.to;
      purposeIn.value = state.purpose;
      notesIn.value = state.notes;
      paintItems();
      paintTotals();
    }

    async function loadDraft(file) {
      try {
        applyState(JSON.parse(await file.text()));
        toast('Draft loaded');
      } catch {
        toast('Could not read that file as an expense report draft.', 'error');
      }
    }

    const pdfButton = button('Download PDF', () => busy(pdfButton, async () => {
      const period = `${state.from ? longDate(state.from) : 'not set'} to ${state.to ? longDate(state.to) : 'not set'}`;
      const rows = state.items.map((item) => [
        item.date ? longDate(item.date) : 'No date',
        item.category,
        item.description || 'Expense',
        formatMoney(item.amount),
      ]);
      const pdf = await documentPdf({
        title: 'EXPENSE REPORT',
        subtitle: `${state.employee || 'Employee'}${state.department ? `, ${state.department}` : ''}`,
        meta: [
          ['Employee', state.employee || 'Not set'],
          ['Department', state.department || 'Not set'],
          ['Period', period],
          ['Purpose', state.purpose || 'Not set'],
        ],
        parties: [
          { label: 'Submitted by', lines: [state.employee || 'Name', state.department || 'Department'] },
          { label: 'Approved by', lines: [state.approver || 'Pending approval', 'Signature and date'] },
        ],
        table: {
          headers: ['Date', 'Category', 'Description', 'Amount'],
          widths: [0.2, 0.18, 0.42, 0.2],
          aligns: ['left', 'left', 'left', 'right'],
          rows,
        },
        totals: [
          ...categoryTotals().map(([category, amount]) => [category, formatMoney(amount)]),
          ['Total claimed', formatMoney(total())],
        ],
        notes: state.notes,
        footer: 'Expense report. Attach the original receipts before submitting.',
      });
      download(pdf.blob, `expense-report-${state.to || 'draft'}.pdf`);
      toast('PDF downloaded');
    }), { variant: 'primary', icon: 'download' });

    const toolbar = el('div', { class: 'toolbar' },
      button('Print / Save as PDF', () => window.print(), { variant: 'dark', icon: 'download' }),
      pdfButton,
      button('Save draft (JSON)', () => {
        downloadText(JSON.stringify(state, null, 2), `expense-report-${state.to || 'draft'}.json`, 'application/json');
      }, { icon: 'fileText' }),
      button('Load draft', async () => {
        const [file] = await pickFiles({ accept: '.json,application/json' });
        if (file) await loadDraft(file);
      }, { icon: 'folder' }),
      button('Reset', () => applyState(defaultState()), { icon: 'refresh' }));

    const options = el('div', { class: 'options' },
      el('h3', { class: 'options__title' }, 'Rates'),

      field('Currency', currencySelect));

    const sheet = el('div', { class: 'sheet stack' },
      el('div', { class: 'grid-2' },
        el('div', { class: 'stack' },
          el('h2', { style: { fontSize: '24px', marginBottom: '4px' } }, 'EXPENSE REPORT'),
          field('Employee', employeeIn),
          el('div', { class: 'grid-2' }, field('Department', departmentIn), field('Approved by', approverIn))),
        el('div', { class: 'stack' },
          el('div', { class: 'grid-2' }, field('Period from', fromIn), field('Period to', toIn)),
          field('Purpose', purposeIn))),
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('thead', null, el('tr', null,
            el('th', null, 'Date'),
            el('th', null, 'Category'),
            el('th', null, 'Description'),
            el('th', { class: 'num' }, 'Amount'),
            el('th', { class: 'no-print' }, ''))),
          itemsBody)),
      el('div', { class: 'toolbar no-print' },
        button('Add line', () => {
          state.items.push({ date: isoToday(), category: 'Other', description: '', amount: 0 });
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
