import { el } from '../lib/dom.js';
import { getPdfLib, openPdf, pdfBlob, pdfName, renderPage } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { button, busy, download, field, notice, numberInput, select, stack } from '../ui.js';

// Points per unit. Margins are stored in the unit on screen and converted when drawing.
const UNITS = { mm: 72 / 25.4, in: 72, pt: 1 };
const SIDES = ['top', 'right', 'bottom', 'left'];

// A page turned by 90 or 270 degrees shows its own left edge at the top of the screen. This maps
// the stored margins into the orientation the reader sees, so the preview and the saved file agree.
function displayMargins(margin, angle) {
  const turn = ((Math.round(angle / 90) * 90) % 360 + 360) % 360;
  if (turn === 90) return { top: margin.left, right: margin.bottom, bottom: margin.right, left: margin.top };
  if (turn === 180) return { top: margin.bottom, right: margin.left, bottom: margin.top, left: margin.right };
  if (turn === 270) return { top: margin.right, right: margin.top, bottom: margin.left, left: margin.bottom };
  return margin;
}

export default {
  mount(root, ctx) {
    let pdf = null;
    let baseCanvas = null;
    const state = { unit: 'mm', top: 10, right: 10, bottom: 10, left: 10 };

    const info = el('p', { class: 'muted' });
    const statusSlot = el('div');
    const sizeNote = el('p', { class: 'muted' });
    const preview = el('canvas', { 'aria-label': 'Preview of the first page with the new margins' });
    const stage = el('div', { class: 'canvas-stage' }, preview);
    stage.hidden = true;
    const saveBtn = button('Add margins and download PDF', save, { variant: 'primary', icon: 'download' });
    saveBtn.disabled = true;

    const inputs = {};
    const read = () => {
      for (const side of SIDES) {
        const value = Number(inputs[side].value);
        state[side] = Number.isFinite(value) ? Math.max(0, value) : 0;
      }
    };

    const marginFields = SIDES.map((side) => {
      const input = numberInput(state[side], {
        min: 0, max: 200, step: 0.5,
        onInput: () => { read(); drawPreview(); },
        'aria-label': `${side[0].toUpperCase()}${side.slice(1)} margin`,
      });
      inputs[side] = input;
      return field(`${side[0].toUpperCase()}${side.slice(1)}`, input);
    });

    const unitSelect = select([['mm', 'Millimetres'], ['in', 'Inches'], ['pt', 'Points']], state.unit, (value) => {
      const from = UNITS[state.unit];
      for (const side of SIDES) {
        const points = state[side] * from;
        state[side] = Math.round((points / UNITS[value]) * 100) / 100;
        inputs[side].value = String(state[side]);
      }
      state.unit = value;
      drawPreview();
    });

    const rounded = (points) => (state.unit === 'pt' ? Math.round(points * 10) / 10 : Math.round((points / UNITS[state.unit]) * 10) / 10);

    const work = stack(
      info,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Margins'),
        el('div', { class: 'grid-3' }, field('Unit', unitSelect), marginFields[0], marginFields[1]),
        el('div', { class: 'grid-2' }, marginFields[2], marginFields[3]),
        el('p', { class: 'field__hint' }, 'Every page is enlarged by these amounts. A page that is stored sideways keeps its rotation, so its margins follow the page, not the screen.')),
      statusSlot,
      stage,
      sizeNote,
      el('div', { class: 'toolbar' }, saveBtn),
    );
    work.hidden = true;

    const points = () => ({ top: state.top * UNITS[state.unit], right: state.right * UNITS[state.unit], bottom: state.bottom * UNITS[state.unit], left: state.left * UNITS[state.unit] });

    function drawPreview() {
      saveBtn.disabled = !pdf;
      if (!pdf || !baseCanvas) return;
      const page = pdf.reader.getPage(0);
      const { width, height } = page.getSize();
      const angle = page.getRotation().angle;
      const margin = points();
      const shown = displayMargins(margin, angle);
      const scale = baseCanvas.width / baseCanvas.dataset.displayWidth;

      preview.width = Math.round(baseCanvas.width + (margin.left + margin.right) * scale);
      preview.height = Math.round(baseCanvas.height + (margin.top + margin.bottom) * scale);
      const context = preview.getContext('2d');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, preview.width, preview.height);
      context.drawImage(baseCanvas, shown.left * scale, shown.top * scale);
      stage.hidden = false;

      const mediaWidth = width + margin.left + margin.right;
      const mediaHeight = height + margin.top + margin.bottom;
      sizeNote.textContent = `New page size: ${rounded(mediaWidth)} x ${rounded(mediaHeight)} ${state.unit} (was ${rounded(width)} x ${rounded(height)}).`;
    }

    async function load(file) {
      pdf?.viewer.destroy();
      pdf = null;
      baseCanvas = null;
      work.hidden = false;
      stage.hidden = true;
      saveBtn.disabled = true;
      statusSlot.replaceChildren(el('p', { class: 'busy' }, el('span', { class: 'spinner' }), `Opening ${file.name}`));
      try {
        pdf = await openPdf(file);
      } catch (err) {
        statusSlot.replaceChildren(notice(err.message, 'error'));
        return;
      }
      info.textContent = `${pdf.name}, ${pdf.pageCount} ${pdf.pageCount === 1 ? 'page' : 'pages'}.`;
      const first = await pdf.viewer.getPage(1);
      const viewport = first.getViewport({ scale: 1 });
      const scale = 520 / viewport.width;
      baseCanvas = await renderPage(pdf, 1, { scale });
      baseCanvas.dataset.displayWidth = String(viewport.width);
      statusSlot.replaceChildren();
      drawPreview();
    }

    async function save() {
      if (!pdf) return;
      const margin = points();
      const total = margin.left + margin.right + margin.top + margin.bottom;
      if (total <= 0) {
        statusSlot.replaceChildren(notice('Set at least one margin above zero.', 'warn'));
        return;
      }
      await busy(saveBtn, async () => {
        const PDFLib = await getPdfLib();
        const bytes = new Uint8Array(await pdf.file.arrayBuffer());
        const source = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
        const output = await PDFLib.PDFDocument.create();
        output.setTitle(pdf.name.replace(/\.pdf$/i, ''));

        for (const page of source.getPages()) {
          const { width, height } = page.getSize();
          if (width + margin.left + margin.right <= 0 || height + margin.top + margin.bottom <= 0) continue;
          const embedded = await output.embedPage(page);
          const target = output.addPage([width + margin.left + margin.right, height + margin.top + margin.bottom]);
          target.drawPage(embedded, { x: margin.left, y: margin.bottom, width, height });
          target.setRotation(page.getRotation());
        }
        download(await pdfBlob(output), pdfName(pdf.name, 'margins'));
      });
    }

    const drop = pdfDrop(([file]) => load(file), { multiple: false, label: 'Drop a PDF here to add margins' });
    root.append(stack(drop.el, work));
    ctx.onCleanup(() => pdf?.viewer.destroy());
    if (ctx.files.length) load(ctx.files[0]);
  },
};
