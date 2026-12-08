import { el } from '../lib/dom.js';
import { formatRgb, parseColor } from '../lib/color.js';
import { getPdfLib, openPdf, pdfBlob, pdfName, renderPage } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { busy, button, checkbox, colorInput, download, field, notice, numberInput, select, slider, stack } from '../ui.js';

function formatPageLabel(pattern, num, total) {
  if (pattern === 'n-of-total') return `${num} / ${total}`;
  if (pattern === 'page-n') return `Page ${num}`;
  if (pattern === 'page-n-of-total') return `Page ${num} of ${total}`;
  return String(num);
}

export default {
  mount(root, ctx) {
    let pdf = null;
    let baseCanvas = null;
    const state = {
      position: 'bottom-center',
      format: 'n-of-total',
      startAt: 1,
      skipFirst: false,
      fontSize: 12,
      margin: 28,
      color: parseColor('#1d1b17'),
    };

    const posSel = select([
      ['bottom-center', 'Bottom center'],
      ['bottom-right', 'Bottom right'],
      ['bottom-left', 'Bottom left'],
      ['top-center', 'Top center'],
      ['top-right', 'Top right'],
      ['top-left', 'Top left'],
    ], state.position, (v) => { state.position = v; drawPreview(); });

    const fmtSel = select([
      ['n', '1, 2, 3'],
      ['n-of-total', '1 / 10'],
      ['page-n', 'Page 1'],
      ['page-n-of-total', 'Page 1 of 10'],
    ], state.format, (v) => { state.format = v; drawPreview(); });

    const startInput = numberInput(state.startAt, {
      min: 1, max: 9999, step: 1,
      onInput: () => {
        state.startAt = Math.max(1, Math.round(Number(startInput.value) || 1));
        drawPreview();
      },
    });

    const skipCheck = checkbox('Skip numbering page 1 (cover page)', state.skipFirst, (on) => {
      state.skipFirst = on;
      drawPreview();
    });

    const sizeSlider = slider({
      label: 'Font size', min: 8, max: 28, step: 1, value: state.fontSize,
      format: (v) => `${v} pt`,
      onInput: (v) => { state.fontSize = v; drawPreview(); },
    });

    const marginSlider = slider({
      label: 'Edge margin', min: 12, max: 72, step: 2, value: state.margin,
      format: (v) => `${v} pt`,
      onInput: (v) => { state.margin = v; drawPreview(); },
    });

    const colorPick = colorInput('#1d1b17', ({ color, valid }) => {
      if (valid && color) {
        state.color = color;
        drawPreview();
      }
    });

    const info = el('p', { class: 'muted' });
    const statusSlot = el('div');
    const previewCanvas = el('canvas', { 'aria-label': 'First page preview with page number' });
    const previewStage = el('div', { class: 'canvas-stage' }, previewCanvas);
    const saveBtn = button('Add page numbers and download PDF', save, { variant: 'primary', icon: 'download' });
    saveBtn.disabled = true;

    const work = stack(
      info,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Page number formatting'),
        el('div', { class: 'grid-3' },
          field('Position', posSel),
          field('Format', fmtSel),
          field('Start number', startInput)),
        el('div', { class: 'grid-2' },
          field('Text color', colorPick.el),
          skipCheck),
        sizeSlider,
        marginSlider),
      statusSlot,
      previewStage,
      el('div', { class: 'toolbar' }, saveBtn),
    );
    work.hidden = true;

    function drawPreview() {
      saveBtn.disabled = !pdf;
      if (!baseCanvas || !pdf) return;
      previewCanvas.width = baseCanvas.width;
      previewCanvas.height = baseCanvas.height;
      const ctx2d = previewCanvas.getContext('2d');
      ctx2d.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
      ctx2d.drawImage(baseCanvas, 0, 0);
      if (state.skipFirst) return;

      const label = formatPageLabel(state.format, state.startAt, pdf.pageCount);
      const scale = previewCanvas.width / 595;
      const px = Math.max(10, state.fontSize * scale);
      const m = state.margin * scale;
      ctx2d.font = `${px}px sans-serif`;
      ctx2d.fillStyle = formatRgb({ ...state.color, a: 1 });
      ctx2d.textBaseline = state.position.startsWith('top') ? 'top' : 'bottom';
      const y = state.position.startsWith('top') ? m : previewCanvas.height - m;
      if (state.position.endsWith('left')) {
        ctx2d.textAlign = 'left';
        ctx2d.fillText(label, m, y);
      } else if (state.position.endsWith('right')) {
        ctx2d.textAlign = 'right';
        ctx2d.fillText(label, previewCanvas.width - m, y);
      } else {
        ctx2d.textAlign = 'center';
        ctx2d.fillText(label, previewCanvas.width / 2, y);
      }
    }

    async function load(file) {
      pdf?.viewer.destroy();
      pdf = null;
      baseCanvas = null;
      work.hidden = false;
      saveBtn.disabled = true;
      statusSlot.replaceChildren(el('p', { class: 'busy' }, el('span', { class: 'spinner' }), `Opening ${file.name}…`));
      try {
        pdf = await openPdf(file);
        info.textContent = `${pdf.name} (${pdf.pageCount} ${pdf.pageCount === 1 ? 'page' : 'pages'}).`;
        baseCanvas = await renderPage(pdf, 1, { maxWidth: 520 });
        statusSlot.replaceChildren();
        drawPreview();
      } catch (err) {
        statusSlot.replaceChildren(notice(err.message, 'error'));
      }
    }

    async function save() {
      if (!pdf) return;
      await busy(saveBtn, async () => {
        const PDFLib = await getPdfLib();
        // Always read fresh bytes from the File, since openPdf passes pdf.bytes to pdf.js and detaches its buffer.
        const freshBytes = new Uint8Array(await pdf.file.arrayBuffer());
        const doc = await PDFLib.PDFDocument.load(freshBytes, { ignoreEncryption: true });
        const font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
        const rgb = PDFLib.rgb(state.color.r / 255, state.color.g / 255, state.color.b / 255);
        const pages = doc.getPages();
        const numberedTotal = state.skipFirst ? Math.max(1, pages.length - 1) : pages.length;

        pages.forEach((page, index) => {
          if (state.skipFirst && index === 0) return;
          const displayNum = state.startAt + index - (state.skipFirst ? 1 : 0);
          const totalDisplay = state.startAt + numberedTotal - 1;
          const label = formatPageLabel(state.format, displayNum, totalDisplay);
          const { width, height } = page.getSize();
          const textW = font.widthOfTextAtSize(label, state.fontSize);
          const y = state.position.startsWith('top') ? height - state.margin - state.fontSize : state.margin;
          const x = state.position.endsWith('left')
            ? state.margin
            : state.position.endsWith('right')
              ? Math.max(state.margin, width - state.margin - textW)
              : (width - textW) / 2;
          page.drawText(label, { x, y, size: state.fontSize, font, color: rgb });
        });

        download(await pdfBlob(doc), pdfName(pdf.name, 'numbered'));
      });
    }

    ctx.onCleanup(() => pdf?.viewer.destroy());
    const drop = pdfDrop(([file]) => load(file), { multiple: false, label: 'Drop a PDF here to add page numbers' });
    root.append(stack(drop.el, work));
    if (ctx.files.length) load(ctx.files[0]);
  },
};
