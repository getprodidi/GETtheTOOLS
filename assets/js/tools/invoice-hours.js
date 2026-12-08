import { el } from '../lib/dom.js';
import { toCSV } from '../lib/csv.js';
import { formatNumber } from '../lib/format.js';
import { getPdfLib, pdfBlob } from '../lib/pdf.js';
import { button, download, downloadText, field, numberInput, stack, stats, textInput } from '../ui.js';

export default {
  mount(root) {
    const items = [
      { date: '2026-12-01', task: 'Architecture & Offline Libs', hours: 6.5, rate: 85 },
      { date: '2026-12-02', task: 'UI Controls & Accessibility QA', hours: 5.0, rate: 85 },
      { date: '2026-12-03', task: 'Playwright Verification & Docs', hours: 4.5, rate: 85 },
    ];
    let taxPct = 10;
    let currency = '$';

    const titleIn = textInput('Consulting Timesheet #TS-2026-01', { 'aria-label': 'Timesheet title' });
    const clientIn = textInput('Acme Systems Ltd', { 'aria-label': 'Client name' });
    const currIn = textInput(currency, { class: 'input input--num', onInput: () => { currency = currIn.value || '$'; paintTotals(); } });
    const taxIn = numberInput(taxPct, { min: 0, max: 50, step: 0.5, onInput: () => { taxPct = Math.max(0, Number(taxIn.value) || 0); paintTotals(); } });

    const rowsHost = el('div', { class: 'stack' });
    const statSlot = el('div');

    const money = (n) => `${currency}${formatNumber(n, 2)}`;

    function computeTotals() {
      const hours = items.reduce((s, r) => s + (Number(r.hours) || 0), 0);
      const sub = items.reduce((s, r) => s + (Number(r.hours) || 0) * (Number(r.rate) || 0), 0);
      const tax = sub * (taxPct / 100);
      return { hours, sub, tax, total: sub + tax };
    }

    function paintTotals() {
      const t = computeTotals();
      statSlot.replaceChildren(stats([
        ['Logged entries', String(items.length)],
        ['Total hours', `${formatNumber(t.hours, 2)} hrs`],
        ['Subtotal', money(t.sub)],
        [`Total (incl. ${taxPct}% tax)`, money(t.total)],
      ]));
    }

    function paintRows() {
      rowsHost.replaceChildren(...items.map((item, idx) => {
        const dIn = textInput(item.date, { 'aria-label': 'Work date', onInput: () => { item.date = dIn.value; } });
        const tIn = textInput(item.task, { placeholder: 'Task / Deliverable', 'aria-label': 'Task description', onInput: () => { item.task = tIn.value; } });
        const hIn = numberInput(item.hours, { min: 0, step: 0.25, onInput: () => { item.hours = Number(hIn.value) || 0; paintTotals(); } });
        const rIn = numberInput(item.rate, { min: 0, step: 5, onInput: () => { item.rate = Number(rIn.value) || 0; paintTotals(); } });
        const delBtn = button('Remove', () => { items.splice(idx, 1); paintRows(); paintTotals(); }, { size: 'sm' });
        return el('div', { class: 'panel stack' },
          el('div', { class: 'grid-2' }, field('Date', dIn), field('Task / Description', tIn)),
          el('div', { class: 'grid-3' }, field('Hours', hIn), field('Rate/hr', rIn), delBtn));
      }));
      paintTotals();
    }

    async function exportPdf() {
      const t = computeTotals();
      const { PDFDocument, rgb, StandardFonts } = await getPdfLib();
      const doc = await PDFDocument.create();
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const bold = await doc.embedFont(StandardFonts.HelveticaBold);
      const page = doc.addPage([595, 842]);
      let y = 785;
      const safe = (s) => String(s ?? '').replace(/[^\x20-\x7e]/g, '?');
      page.drawText(safe(titleIn.value), { x: 50, y, size: 18, font: bold, color: rgb(0.08, 0.08, 0.08) });
      y -= 24;
      page.drawText(`Client: ${safe(clientIn.value)}`, { x: 50, y, size: 11, font, color: rgb(0.3, 0.3, 0.3) });
      y -= 30;
      page.drawText('Date          Task                              Hours      Rate       Amount', { x: 50, y, size: 10, font: bold });
      y -= 16;
      for (const r of items) {
        if (y < 90) break;
        const amt = (Number(r.hours) || 0) * (Number(r.rate) || 0);
        const line = `${safe(r.date).padEnd(13)} ${safe(r.task).slice(0, 32).padEnd(34)} ${String(r.hours).padStart(5)} ${money(r.rate).padStart(10)} ${money(amt).padStart(11)}`;
        page.drawText(safe(line), { x: 50, y, size: 9.5, font });
        y -= 16;
      }
      y -= 18;
      page.drawText(safe(`Total Hours: ${formatNumber(t.hours, 2)}   |   Subtotal: ${money(t.sub)}   |   Tax: ${money(t.tax)}   |   Total Due: ${money(t.total)}`), { x: 50, y, size: 11, font: bold });
      download(await pdfBlob(doc), 'timesheet-invoice.pdf');
    }

    root.append(stack(
      el('div', { class: 'options' },
        el('div', { class: 'grid-2' }, field('Timesheet title', titleIn), field('Client name', clientIn)),
        el('div', { class: 'grid-2' }, field('Currency symbol', currIn), field('Tax rate (%)', taxIn)),
        el('div', { class: 'toolbar' },
          button('Add entry row', () => { items.push({ date: '2026-12-05', task: 'Work item', hours: 2, rate: 85 }); paintRows(); }, { size: 'sm' }),
          button('Download PDF invoice', exportPdf, { variant: 'primary', icon: 'download', size: 'sm' }),
          button('Download CSV', () => {
            const rows = items.map((r) => [r.date, r.task, r.hours, r.rate, ((Number(r.hours) || 0) * (Number(r.rate) || 0)).toFixed(2)]);
            downloadText(`${toCSV(rows, { headers: ['Date', 'Task', 'Hours', 'Rate', 'Amount'] })}\n`, 'timesheet.csv', 'text/csv;charset=utf-8');
          }, { icon: 'download', size: 'sm' }))),
      statSlot,
      rowsHost,
    ));

    paintRows();
  },
};
