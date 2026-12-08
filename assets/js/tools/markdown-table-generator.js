import { parseCSV } from '../lib/csv.js';
import { buildMarkdownTable } from '../lib/codefmt.js';
import { el } from '../lib/dom.js';
import { button, field, resultActions, select, stack, textarea } from '../ui.js';

export default {
  mount(root, ctx) {
    let headers = ['Feature', 'Free', 'Pro'];
    let alignments = ['left', 'center', 'right'];
    let rows = [
      ['Local processing', 'Yes', 'Yes'],
      ['Export formats', '2', '6'],
      ['Storage used', '0 KB', '48 KB'],
    ];

    const gridSlot = el('div');
    const output = textarea({ rows: 8, mono: true, readOnly: true, 'aria-label': 'Generated Markdown table' });
    const actions = resultActions({ getText: () => output.value, filename: 'table.md', mime: 'text/markdown;charset=utf-8' });
    const previewSlot = el('div', { class: 'preview' });

    function syncOutput() {
      const md = buildMarkdownTable(headers, rows, alignments);
      output.value = md;
      actions.sync();
      renderPreview();
    }

    function renderPreview() {
      previewSlot.replaceChildren(el('table', null,
        el('thead', null, el('tr', null, headers.map((h, ci) => el('th', { style: { textAlign: alignments[ci] || 'left' } }, h)))),
        el('tbody', null, rows.map((row) => el('tr', null, row.map((cell, ci) => el('td', { style: { textAlign: alignments[ci] || 'left' } }, cell)))))));
    }

    function paintGrid() {
      gridSlot.replaceChildren(el('div', { class: 'table-wrap' },
        el('table', { class: 'table' },
          el('thead', null,
            el('tr', null,
              headers.map((h, ci) => el('th', null,
                el('div', { class: 'stack', style: { gap: '6px' } },
                  el('input', {
                    class: 'input', value: h, 'aria-label': `Header column ${ci + 1}`,
                    onInput: (e) => { headers[ci] = e.target.value; syncOutput(); },
                  }),
                  select([['left', 'Align left'], ['center', 'Align center'], ['right', 'Align right']], alignments[ci], (v) => {
                    alignments[ci] = v;
                    syncOutput();
                  })))),
              el('th', null, 'Row'))),
          el('tbody', null,
            rows.map((row, ri) => el('tr', null,
              headers.map((_, ci) => el('td', null,
                el('input', {
                  class: 'input', value: row[ci] ?? '', 'aria-label': `Row ${ri + 1} column ${ci + 1}`,
                  onInput: (e) => { rows[ri][ci] = e.target.value; syncOutput(); },
                }))),
              el('td', null,
                button('', () => {
                  if (rows.length <= 1) return;
                  rows.splice(ri, 1);
                  paintGrid();
                }, { size: 'sm', icon: 'trash', title: 'Remove row', 'aria-label': `Remove row ${ri + 1}`, disabled: rows.length <= 1 }))))))));
      syncOutput();
    }

    function openImportCsvDialog() {
      const box = textarea({ rows: 8, mono: true, placeholder: 'Paste CSV or TSV text with a header row' });
      const dlg = el('dialog', { class: 'dialog' },
        el('h2', null, 'Import from CSV or TSV'),
        el('p', { class: 'muted' }, 'Turns spreadsheet text into an editable Markdown table.'),
        box,
        el('div', { class: 'dialog__actions' },
          button('Cancel', () => dlg.close()),
          button('Import table', () => {
            const parsed = parseCSV(box.value, { hasHeader: true });
            if (parsed.headers.length) {
              headers = parsed.headers;
              alignments = headers.map(() => 'left');
              rows = parsed.rows.length ? parsed.rows : [headers.map(() => '')];
              paintGrid();
            }
            dlg.close();
          }, { variant: 'primary' })));
      dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
      dlg.addEventListener('close', () => dlg.remove());
      document.body.append(dlg);
      dlg.showModal();
      box.focus();
    }

    if (ctx.text?.trim()) {
      const parsed = parseCSV(ctx.text, { hasHeader: true });
      if (parsed.headers.length) {
        headers = parsed.headers;
        alignments = headers.map(() => 'left');
        rows = parsed.rows.length ? parsed.rows : [headers.map(() => '')];
      }
    }

    root.append(stack(
      el('div', { class: 'toolbar' },
        button('Add row', () => { rows.push(headers.map(() => '')); paintGrid(); }, { icon: 'plus' }),
        button('Add column', () => {
          headers.push(`Column ${headers.length + 1}`);
          alignments.push('left');
          rows.forEach((r) => r.push(''));
          paintGrid();
        }, { icon: 'plus' }),
        button('Remove last column', () => {
          if (headers.length <= 1) return;
          headers.pop();
          alignments.pop();
          rows.forEach((r) => r.pop());
          paintGrid();
        }, { icon: 'minus' }),
        button('Import CSV / TSV', openImportCsvDialog),
        actions.el),
      gridSlot,
      field('Markdown output', output),
      field('Rendered table preview', previewSlot),
    ));
    paintGrid();
  },
};
