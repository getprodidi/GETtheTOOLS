import { el } from '../lib/dom.js';
import { openPdf, renderPage } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { button, downloadText, field, notice, segmented, slider, stack } from '../ui.js';

const SCALE = 1.2;

const blank = (width, height) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  return canvas;
};

const pixels = (canvas) => canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height);

/** Compares two same-size canvases. With `map` on, also paints the changed pixels red. */
function compare(a, b, threshold, { map = false } = {}) {
  const width = a.width;
  const height = a.height;
  const first = pixels(a).data;
  const second = pixels(b).data;
  let changed = 0;
  const output = map ? document.createElement('canvas') : null;
  if (output) {
    output.width = width;
    output.height = height;
  }
  const context = output?.getContext('2d');
  const image = context?.createImageData(width, height);
  for (let index = 0; index < first.length; index += 4) {
    const difference = Math.max(
      Math.abs(first[index] - second[index]),
      Math.abs(first[index + 1] - second[index + 1]),
      Math.abs(first[index + 2] - second[index + 2]),
    );
    const different = difference > threshold;
    if (different) changed += 1;
    if (image) {
      image.data[index] = different ? 214 : 246;
      image.data[index + 1] = different ? 38 : 246;
      image.data[index + 2] = different ? 38 : 246;
      image.data[index + 3] = 255;
    }
  }
  if (image) context.putImageData(image, 0, 0);
  return { percent: (changed / (width * height)) * 100, changed, canvas: output };
}

export default {
  mount(root, ctx) {
    const state = {
      view: 'side', page: 1, threshold: 24, opacity: 50, scores: new Map(), scanning: false,
    };
    let left = null;
    let right = null;
    let blinkTimer = 0;
    let paintToken = 0;

    const info = el('p', { class: 'muted' });
    const leftInfo = el('div', { class: 'muted' }, 'No file yet.');
    const rightInfo = el('div', { class: 'muted' }, 'No file yet.');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const pageLabel = el('span', { class: 'field__label' }, 'Page 1');
    const stage = el('div', { class: 'canvas-stage' });
    const controls = el('div');
    const tableSlot = el('div');
    const scanButton = button('Scan every page', scanAll, { icon: 'refresh' });
    const stopButton = button('Stop', () => { state.scanning = false; }, { size: 'sm' });
    stopButton.hidden = true;
    const prevButton = button('Previous', () => go(-1), { size: 'sm' });
    const nextButton = button('Next', () => go(1), { size: 'sm' });
    const reportButton = button('Download report', saveReport, { icon: 'download', size: 'sm' });
    reportButton.disabled = true;

    const opacitySlider = slider({
      label: 'Second page opacity', min: 0, max: 100, step: 5, value: state.opacity,
      format: (value) => `${value}%`,
      onInput: (value) => { state.opacity = value; paint(); },
    });
    const thresholdSlider = slider({
      label: 'Pixel difference threshold', min: 0, max: 100, step: 2, value: state.threshold,
      format: (value) => String(value),
      onInput: (value) => { state.threshold = value; state.scores.clear(); paint(); renderTable(); },
    });

    const viewSwitch = segmented('compare-view', [
      ['side', 'Side by side'], ['overlay', 'Overlay'], ['blink', 'Blink'], ['difference', 'Difference'],
    ], state.view, (value) => { state.view = value; paint(); }, { label: 'Comparison view' });

    function clearBlink() {
      clearInterval(blinkTimer);
      blinkTimer = 0;
    }

    const go = (delta) => {
      state.page = Math.max(1, state.page + delta);
      paint();
    };

    const totalPages = () => Math.max(left?.pdf.pageCount ?? 0, right?.pdf.pageCount ?? 0);

    function syncControls() {
      const total = totalPages();
      const ready = !!left?.pdf && !!right?.pdf;
      controls.hidden = !left?.pdf && !right?.pdf;
      scanButton.disabled = !ready || state.scanning;
      reportButton.disabled = !state.scores.size;
      prevButton.disabled = state.page <= 1;
      nextButton.disabled = state.page >= total;
      pageLabel.textContent = total ? `Page ${state.page} of ${total}` : 'Page 1';
      opacitySlider.hidden = state.view !== 'overlay';
      if (left?.pdf && right?.pdf && left.pdf.pageCount !== right.pdf.pageCount) {
        info.textContent = `The files have different lengths: ${left.pdf.pageCount} and ${right.pdf.pageCount} pages. Pages without a partner are listed in the table.`;
      } else if (left?.pdf && right?.pdf) {
        info.textContent = `Both files have ${left.pdf.pageCount} ${left.pdf.pageCount === 1 ? 'page' : 'pages'}.`;
      } else {
        info.textContent = 'Add both PDFs to compare them.';
      }
    }

    async function loadCanvas(side, number) {
      const doc = side === 'left' ? left : right;
      if (!doc?.pdf || number > doc.pdf.pageCount) return null;
      return renderPage(doc.pdf, number, { scale: SCALE });
    }

    async function paint() {
      clearBlink();
      syncControls();
      if (!left?.pdf && !right?.pdf) {
        stage.replaceChildren();
        return;
      }
      const token = ++paintToken;
      const number = state.page;
      status.className = 'tool-status';
      status.textContent = 'Drawing page.';
      const [a, b] = await Promise.all([loadCanvas('left', number), loadCanvas('right', number)]);
      if (token !== paintToken) return;
      if (!a && !b) {
        stage.replaceChildren(notice('There is no page at this number in either file.', 'warn'));
        status.textContent = '';
        return;
      }

      const width = Math.max(a?.width ?? 0, b?.width ?? 0);
      const height = Math.max(a?.height ?? 0, b?.height ?? 0);
      const first = a ? blank(width, height) : null;
      if (first) first.getContext('2d').drawImage(a, 0, 0);
      const second = b ? blank(width, height) : null;
      if (second) second.getContext('2d').drawImage(b, 0, 0);

      const score = first && second ? compare(first, second, state.threshold, { map: state.view === 'difference' }) : null;
      if (score) {
        state.scores.set(number, { percent: score.percent, threshold: state.threshold });
        reportButton.disabled = false;
      }

      if (state.view === 'side') {
        stage.replaceChildren(el('div', { class: 'grid-2', style: { width: '100%' } },
          frame('Original', first, number, left),
          frame('Revised', second, number, right)));
      } else if (state.view === 'overlay') {
        const layer = blank(width, height);
        const context = layer.getContext('2d');
        if (first) context.drawImage(first, 0, 0);
        if (second) {
          context.globalAlpha = state.opacity / 100;
          context.drawImage(second, 0, 0);
          context.globalAlpha = 1;
        }
        stage.replaceChildren(layer);
      } else if (state.view === 'blink') {
        const layer = blank(width, height);
        const context = layer.getContext('2d');
        const draw = (showSecond) => {
          context.fillStyle = '#ffffff';
          context.fillRect(0, 0, width, height);
          const source = showSecond ? second : first;
          if (source) context.drawImage(source, 0, 0);
        };
        draw(false);
        stage.replaceChildren(layer);
        if (first && second) {
          let showSecond = false;
          blinkTimer = setInterval(() => {
            showSecond = !showSecond;
            draw(showSecond);
          }, 800);
        }
      } else {
        stage.replaceChildren(score?.canvas ?? notice('Both files need a page here to show a difference map.', 'warn'));
      }

      status.textContent = score
        ? `Page ${number}: ${score.percent.toFixed(2)}% of pixels differ (${score.changed.toLocaleString('en-US')} of ${(width * height).toLocaleString('en-US')}).`
        : a ? `Page ${number} exists only in the original file.` : `Page ${number} exists only in the revised file.`;
      if (left?.pdf && right?.pdf) renderTable();
      reportButton.disabled = state.scores.size === 0;
    }

    function frame(label, canvas, number, doc) {
      const cell = el('div', { class: 'stack' },
        el('span', { class: 'field__label' }, `${label}, page ${number}`),
        canvas ?? el('p', { class: 'muted' }, doc?.pdf ? 'This file has no page here.' : 'No file loaded.'));
      return cell;
    }

    function renderTable() {
      const total = totalPages();
      if (!total || !left?.pdf || !right?.pdf) {
        tableSlot.replaceChildren();
        return;
      }
      const rows = [];
      for (let number = 1; number <= total; number += 1) {
        const inLeft = number <= left.pdf.pageCount;
        const inRight = number <= right.pdf.pageCount;
        const score = state.scores.get(number);
        let stateText;
        let value = '';
        if (!inLeft) {
          stateText = 'Only in the revised file';
        } else if (!inRight) {
          stateText = 'Only in the original file';
        } else if (!score) {
          stateText = 'Not scanned yet';
        } else {
          value = `${score.percent.toFixed(2)}%`;
          stateText = score.percent === 0 ? 'No visible change' : score.percent < 1 ? 'Small change' : score.percent < 10 ? 'Changed' : 'Very different';
        }
        rows.push(el('tr', null,
          el('td', null, String(number)),
          el('td', null, value),
          el('td', null, stateText),
          el('td', null, button('View', () => { state.page = number; paint(); }, { size: 'sm' }))));
      }
      tableSlot.replaceChildren(el('div', { class: 'table-wrap' },
        el('table', { class: 'table' },
          el('thead', null, el('tr', null,
            el('th', { scope: 'col' }, 'Page'),
            el('th', { scope: 'col' }, 'Pixels changed'),
            el('th', { scope: 'col' }, 'Result'),
            el('th', { scope: 'col' }, ''))),
          el('tbody', null, rows))));
    }

    async function scanAll() {
      if (!left?.pdf || !right?.pdf || state.scanning) return;
      state.scanning = true;
      stopButton.hidden = false;
      scanButton.disabled = true;
      const total = totalPages();
      for (let number = 1; number <= total && state.scanning; number += 1) {
        status.className = 'tool-status';
        status.textContent = `Comparing page ${number} of ${total}.`;
        const [a, b] = await Promise.all([loadCanvas('left', number), loadCanvas('right', number)]);
        if (a && b) {
          const width = Math.max(a.width, b.width);
          const height = Math.max(a.height, b.height);
          const first = blank(width, height);
          first.getContext('2d').drawImage(a, 0, 0);
          const second = blank(width, height);
          second.getContext('2d').drawImage(b, 0, 0);
          const score = compare(first, second, state.threshold);
          state.scores.set(number, { percent: score.percent, threshold: state.threshold });
        }
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
      state.scanning = false;
      stopButton.hidden = true;
      status.textContent = state.scores.size ? 'Scan finished. Open a page from the table to look at it.' : 'The scan was stopped.';
      syncControls();
      renderTable();
      reportButton.disabled = state.scores.size === 0;
    }

    function saveReport() {
      const total = totalPages();
      const lines = [['page', 'pixels changed percent', 'result', 'original pages', 'revised pages'].join(',')];
      for (let number = 1; number <= total; number += 1) {
        const score = state.scores.get(number);
        const inLeft = number <= (left?.pdf.pageCount ?? 0);
        const inRight = number <= (right?.pdf.pageCount ?? 0);
        const result = !inLeft ? 'only in revised' : !inRight ? 'only in original' : !score ? 'not scanned' : score.percent === 0 ? 'no visible change' : 'changed';
        lines.push([number, score && inLeft && inRight ? score.percent.toFixed(2) : '', result, inLeft ? 'yes' : 'no', inRight ? 'yes' : 'no'].join(','));
      }
      const stem = (left?.name || 'comparison').replace(/\.pdf$/i, '');
      downloadText(lines.join('\n'), `${stem}-comparison.csv`, 'text/csv;charset=utf-8');
    }

    async function load(side, file) {
      const slot = side === 'left' ? left : right;
      slot?.pdf?.viewer.destroy();
      const holder = side === 'left' ? leftInfo : rightInfo;
      holder.textContent = `Opening ${file.name}`;
      try {
        const pdf = await openPdf(file);
        if (side === 'left') left = { name: file.name, pdf };
        else right = { name: file.name, pdf };
        holder.textContent = `${file.name}, ${pdf.pageCount} ${pdf.pageCount === 1 ? 'page' : 'pages'}.`;
      } catch (err) {
        if (side === 'left') left = null;
        else right = null;
        holder.replaceChildren(notice(err.message, 'error'));
      }
      state.scores.clear();
      state.page = 1;
      tableSlot.replaceChildren();
      if (left?.pdf || right?.pdf) {
        paint();
      } else {
        status.textContent = 'Add the second PDF to compare.';
        stage.replaceChildren();
      }
      syncControls();
      renderTable();
    }

    const leftDrop = pdfDrop(([file]) => load('left', file), { multiple: false, label: 'Original PDF' });
    const rightDrop = pdfDrop(([file]) => load('right', file), { multiple: false, label: 'Revised PDF' });

    controls.append(
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Comparison'),
        viewSwitch,
        opacitySlider,
        thresholdSlider),
      el('div', { class: 'toolbar' }, prevButton, pageLabel, nextButton, scanButton, stopButton),
    );
    controls.hidden = true;

    root.append(stack(
      el('div', { class: 'grid-2' }, stack(leftDrop.el, leftInfo), stack(rightDrop.el, rightInfo)),
      info,
      controls,
      status,
      stage,
      el('div', { class: 'toolbar' }, reportButton),
      tableSlot,
    ));

    syncControls();
    ctx.onCleanup(() => {
      clearBlink();
      state.scanning = false;
      left?.pdf.viewer.destroy();
      right?.pdf.viewer.destroy();
    });
    if (ctx.files.length) load('left', ctx.files[0]);
    if (ctx.files.length > 1) load('right', ctx.files[1]);
  },
};
