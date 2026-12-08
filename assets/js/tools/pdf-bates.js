import { el } from '../lib/dom.js';
import { getPdfLib, openPdf, pdfBlob, pdfName, renderPage } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { busy, button, download, field, notice, numberInput, select, slider, stack, textInput } from '../ui.js';

const POSITIONS = [
  ['bottom-right', 'Bottom right'],
  ['bottom-center', 'Bottom center'],
  ['bottom-left', 'Bottom left'],
  ['top-right', 'Top right'],
  ['top-center', 'Top center'],
  ['top-left', 'Top left'],
];

// Helvetica covers Latin-1 only. Anything else would be drawn as empty boxes, so it is refused.
const LATIN = /^[\u0020-\u007e\u00a0-\u00ff]*$/;

export default {
  mount(root, ctx) {
    let pdf = null;
    let baseCanvas = null;
    const state = { prefix: 'ACME-', start: 1, digits: 6, position: 'bottom-right', size: 10, margin: 24 };

    const prefixInput = textInput(state.prefix, {
      placeholder: 'ACME-',
      onInput: () => { state.prefix = prefixInput.value; drawPreview(); },
      'aria-label': 'Prefix',
    });
    const startInput = numberInput(state.start, { min: 1, max: 999999999, step: 1, onInput: () => { state.start = Math.max(1, Math.round(Number(startInput.value) || 1)); drawPreview(); } });
    const digitsInput = numberInput(state.digits, { min: 1, max: 12, step: 1, onInput: () => { state.digits = Math.min(12, Math.max(1, Math.round(Number(digitsInput.value) || 1))); drawPreview(); } });
    const positionSelect = select(POSITIONS, state.position, (value) => { state.position = value; drawPreview(); });
    const sizeSlider = slider({
      label: 'Number size', min: 6, max: 24, step: 1, value: state.size,
      format: (value) => `${value} pt`,
      onInput: (value) => { state.size = value; drawPreview(); },
    });
    const marginSlider = slider({
      label: 'Distance from the edge', min: 8, max: 72, step: 2, value: state.margin,
      format: (value) => `${value} pt`,
      onInput: (value) => { state.margin = value; drawPreview(); },
    });

    const label = (pageIndex) => `${state.prefix}${String(state.start + pageIndex).padStart(state.digits, '0')}`;
    const prefixError = el('p', { class: 'tool-status' });
    const info = el('p', { class: 'muted' });
    const statusSlot = el('div');
    const preview = el('canvas', { 'aria-label': 'First page preview with the Bates number' });
    const stage = el('div', { class: 'canvas-stage' }, preview);
    stage.hidden = true;
    const nextNote = el('p', { class: 'muted' });
    const exampleBox = el('p', { class: 'input', style: { display: 'flex', alignItems: 'center' } }, label(1));
    const saveBtn = button('Add Bates numbers and download PDF', save, { variant: 'primary', icon: 'download' });
    saveBtn.disabled = true;

    function valid() {
      const ok = LATIN.test(state.prefix);
      prefixError.textContent = ok ? '' : 'Use Latin letters, digits and basic punctuation only: the standard font cannot draw other scripts.';
      prefixError.className = ok ? 'tool-status' : 'tool-status is-error';
      return ok;
    }

    const work = stack(
      info,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Numbering'),
        el('div', { class: 'grid-3' },
          field('Prefix', prefixInput, 'For example ACME- or ABC 2026-'),
          field('Start at', startInput),
          field('Digits', digitsInput, 'Zero padding, for example 000001')),
        el('div', { class: 'grid-2' },
          field('Position', positionSelect),
          field('Next number', exampleBox)),
        sizeSlider,
        marginSlider,
        prefixError),
      statusSlot,
      stage,
      nextNote,
      el('div', { class: 'toolbar' }, saveBtn),
    );
    work.hidden = true;

    function drawPreview() {
      valid();
      exampleBox.textContent = label(0);
      nextNote.textContent = pdf
        ? `This file ends at ${label(pdf.pageCount - 1)}. The next file would start at ${label(pdf.pageCount)}.`
        : '';
      saveBtn.disabled = !pdf || !LATIN.test(state.prefix);
      if (!pdf || !baseCanvas) return;

      const scale = baseCanvas.width / Number(baseCanvas.dataset.displayWidth);
      preview.width = baseCanvas.width;
      preview.height = baseCanvas.height;
      const context = preview.getContext('2d');
      context.clearRect(0, 0, preview.width, preview.height);
      context.drawImage(baseCanvas, 0, 0);

      const text = label(0);
      const px = Math.max(8, state.size * scale);
      const edge = state.margin * scale;
      context.font = `${px}px Helvetica, Arial, sans-serif`;
      context.fillStyle = '#111111';
      context.textBaseline = state.position.startsWith('top') ? 'top' : 'bottom';
      const x = state.position.endsWith('left') ? edge
        : state.position.endsWith('right') ? preview.width - edge : preview.width / 2;
      context.textAlign = state.position.endsWith('left') ? 'left'
        : state.position.endsWith('right') ? 'right' : 'center';
      context.fillText(text, x, state.position.startsWith('top') ? edge : preview.height - edge);
      stage.hidden = false;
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
      baseCanvas = await renderPage(pdf, 1, { scale: 520 / viewport.width });
      baseCanvas.dataset.displayWidth = String(viewport.width);
      statusSlot.replaceChildren();
      drawPreview();
    }

    async function save() {
      if (!pdf || !LATIN.test(state.prefix)) return;
      await busy(saveBtn, async () => {
        const PDFLib = await getPdfLib();
        const bytes = new Uint8Array(await pdf.file.arrayBuffer());
        const doc = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
        const font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
        doc.getPages().forEach((page, index) => {
          const text = label(index);
          const { width, height } = page.getSize();
          const textWidth = font.widthOfTextAtSize(text, state.size);
          const x = state.position.endsWith('left') ? state.margin
            : state.position.endsWith('right') ? Math.max(state.margin, width - state.margin - textWidth)
              : Math.max(state.margin, (width - textWidth) / 2);
          const y = state.position.startsWith('top') ? height - state.margin - state.size : state.margin;
          page.drawText(text, { x, y, size: state.size, font, color: PDFLib.rgb(0.07, 0.07, 0.07) });
        });
        download(await pdfBlob(doc), pdfName(pdf.name, 'bates'));
      });
      drawPreview();
    }

    const drop = pdfDrop(([file]) => load(file), { multiple: false, label: 'Drop a PDF here to add Bates numbers' });
    root.append(stack(drop.el, work));
    ctx.onCleanup(() => pdf?.viewer.destroy());
    if (ctx.files.length) load(ctx.files[0]);
  },
};
