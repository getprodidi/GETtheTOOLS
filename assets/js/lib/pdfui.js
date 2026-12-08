// Shared parts of the PDF tools: a drop area, a file list with page thumbnails, drag to reorder,
// and a grid of pages to pick from.
import { el } from './dom.js';
import { formatBytes, randomId } from './format.js';
import { openPdf, renderPage } from './pdf.js';
import { button, fileDrop, icon } from '../ui.js';

export const pdfDrop = (onFiles, { multiple = true, label = 'Drop PDF files here' } = {}) => fileDrop({
  accept: '.pdf,application/pdf',
  multiple,
  label,
  hint: 'Only .pdf files. Password-protected PDFs cannot be opened here.',
  buttonLabel: 'Choose PDF files',
  onFiles,
});

// Thumbnails are drawn at twice their display size; the stylesheet decides how large they appear.
const thumb = (canvas) => {
  canvas.className = 'thumb';
  canvas.style.removeProperty('width');
  canvas.style.removeProperty('height');
  return canvas;
};

/**
 * Opens files one at a time. Each entry is { id, file, pdf, error, thumb }. `onAdd` receives all
 * entries at once, before any has loaded; `onChange` runs after each file finishes.
 */
export function openEntries(files, { onAdd, onChange }) {
  const entries = files.map((file) => ({ id: randomId(), file, pdf: null, error: null, thumb: null }));
  onAdd(entries);
  (async () => {
    for (const entry of entries) {
      try {
        entry.pdf = await openPdf(entry.file);
        entry.thumb = thumb(await renderPage(entry.pdf, 1, { maxWidth: 88 }));
      } catch (err) {
        entry.error = err.message;
      }
      onChange();
    }
  })();
  return entries;
}

/** One file in a list: thumbnail, name, page count and size, followed by action buttons. */
export function entryRow(entry, actions) {
  const meta = entry.error ? entry.error
    : entry.pdf ? `${entry.pdf.pageCount} ${entry.pdf.pageCount === 1 ? 'page' : 'pages'} · ${formatBytes(entry.file.size)}`
      : 'Opening…';
  return el('li', { class: `file-row${entry.error ? ' is-error' : ''}`, 'data-id': entry.id },
    entry.thumb ?? el('span', { class: 'thumb thumb--blank' }, icon('fileText', 20)),
    el('div', { class: 'file-row__body' },
      el('span', { class: 'file-row__name' }, entry.file.name),
      el('span', { class: 'file-row__meta' }, meta)),
    actions && el('div', { class: 'file-row__actions' }, actions));
}

/** Drag and drop to reorder the children of a list. Calls onReorder with the new order of ids. */
export function makeSortable(list, onReorder) {
  let from = null;
  const position = (event) => [...list.children].indexOf(event.target.closest('li'));
  const clear = () => [...list.children].forEach((item) => item.classList.remove('drop-target'));

  list.addEventListener('dragstart', (event) => {
    const item = event.target.closest('li');
    if (!item) return;
    from = [...list.children].indexOf(item);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', ''); // Firefox starts no drag without data
  });
  list.addEventListener('dragover', (event) => {
    if (from === null) return;
    event.preventDefault();
    const target = position(event);
    [...list.children].forEach((item, index) => item.classList.toggle('drop-target', index === target));
  });
  list.addEventListener('drop', (event) => {
    event.preventDefault();
    clear();
    const to = position(event);
    if (from === null || to < 0 || from === to) {
      from = null;
      return;
    }
    const items = [...list.children];
    const [moved] = items.splice(from, 1);
    items.splice(to, 0, moved);
    list.replaceChildren(...items);
    from = null;
    onReorder(items.map((item) => item.dataset.id));
  });
  list.addEventListener('dragend', () => {
    from = null;
    clear();
  });
}

/** Thumbnails of every page, each with a checkbox. `selected` is a Set of page numbers, from 1. */
export function pagePicker(pdf, selected, onChange) {
  const grid = el('div', { class: 'thumb-grid' });
  const cards = new Map();
  let stopped = false;

  const paint = () => {
    for (const [number, card] of cards) {
      const on = selected.has(number);
      card.classList.toggle('is-selected', on);
      card.querySelector('input').checked = on;
    }
  };

  (async () => {
    for (let number = 1; number <= pdf.pageCount && !stopped; number += 1) {
      const card = el('label', { class: 'thumb-card' },
        el('input', {
          type: 'checkbox',
          onChange: (event) => {
            if (event.target.checked) selected.add(number);
            else selected.delete(number);
            card.classList.toggle('is-selected', event.target.checked);
            onChange();
          },
        }),
        el('span', null, `Page ${number}`));
      grid.append(card);
      cards.set(number, card);
      paint();
      try {
        card.prepend(thumb(await renderPage(pdf, number, { maxWidth: 200 })));
      } catch {
        // A page that cannot be drawn can still be chosen by its number.
      }
    }
  })();

  return { el: grid, paint, destroy: () => { stopped = true; } };
}
