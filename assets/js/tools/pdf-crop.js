import { el } from '../lib/dom.js';
import { getPdfLib, openPdf, pdfBlob, pdfName, renderPage } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { button, busy, download, field, notice, numberInput, segmented, slider, stack } from '../ui.js';

const MM = 72 / 25.4;
const SCALE = 1.4;
const SIDES = ['top', 'right', 'bottom', 'left'];

/**
 * Finds the box that holds the ink on a rendered page. Rows and columns with only a few dark pixels
 * are ignored, so scanner dust does not defeat the trim.
 */
function inkBox(canvas) {
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const { width, height } = canvas;
  const { data } = context.getImageData(0, 0, width, height);
  const minRow = Math.max(1, Math.round(width * 0.002));
  const minColumn = Math.max(1, Math.round(height * 0.002));

  const rowCounts = new Uint32Array(height);
  const columnCounts = new Uint32Array(width);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      const dark = data[index] < 244 || data[index + 1] < 244 || data[index + 2] < 244;
      if (dark) {
        rowCounts[y] += 1;
        columnCounts[x] += 1;
      }
    }
  }

  let top = -1;
  let bottom = -1;
  for (let y = 0; y < height; y += 1) {
    if (rowCounts[y] >= minRow) {
      if (top < 0) top = y;
      bottom = y;
    }
  }
  let left = -1;
  let right = -1;
  for (let x = 0; x < width; x += 1) {
    if (columnCounts[x] >= minColumn) {
      if (left < 0) left = x;
      right = x;
    }
  }
  if (top < 0 || left < 0) return { x: 0, y: 0, width, height, blank: true };
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1, blank: false };
}

export default {
  mount(root, ctx) {
    let pdf = null;
    const cache = new Map();
    let previewToken = 0;
    const state = { mode: 'auto', margin: 3, page: 1, top: 0, right: 0, bottom: 0, left: 0 };

    const info = el('p', { class: 'muted' });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const pageLabel = el('span', { class: 'field__label' }, 'Page 1');
    const caption = el('p', { class: 'muted' });
    const preview = el('canvas', { 'aria-label': 'First page with the crop box' });
    const stage = el('div', { class: 'canvas-stage' }, preview);
    stage.hidden = true;
    const saveBtn = button('Crop and download PDF', save, { variant: 'primary', icon: 'download' });
    saveBtn.disabled = true;
    const prevButton = button('Previous', () => turn(-1), { size: 'sm' });
    const nextButton = button('Next', () => turn(1), { size: 'sm' });

    const marginSlider = slider({
      label: 'Keep margin around the content', min: 0, max: 20, step: 0.5, value: state.margin,
      format: (value) => `${value} mm`,
      onInput: (value) => { state.margin = value; drawPreview(); },
    });

    const manualInputs = {};
    const manualGrid = el('div', { class: 'grid-3' },
      SIDES.map((side) => {
        const input = numberInput(state[side], {
          min: 0, max: 200, step: 1,
          onInput: () => {
            state[side] = Math.max(0, Number(input.value) || 0);
            drawPreview();
          },
          'aria-label': `${side[0].toUpperCase()}${side.slice(1)} trim`,
        });
        manualInputs[side] = input;
        return field(`${side[0].toUpperCase()}${side.slice(1)} trim`, input);
      }));
    manualGrid.hidden = true;

    const modeSwitch = segmented('crop-mode', [['auto', 'Auto trim'], ['manual', 'Fixed margins']], state.mode, (value) => {
      state.mode = value;
      manualGrid.hidden = value !== 'manual';
      marginSlider.hidden = value !== 'auto';
      drawPreview();
    }, { label: 'How the crop box is chosen' });

    const work = stack(
      info,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Crop box'),
        modeSwitch,
        marginSlider,
        manualGrid,
        el('p', { class: 'field__hint' }, 'Auto trim measures the ink on each page separately. Fixed margins trim the same amount from every page.')),
      el('div', { class: 'toolbar' }, prevButton, pageLabel, nextButton, saveBtn),
      status,
      stage,
      caption,
    );
    work.hidden = true;

    function pageView(number) {
      return pdf.viewer.getPage(number).then((page) => page.getViewport({ scale: 1 }));
    }

    /** The crop box in display points for one page, before clamping. */
    async function autoBox(number) {
      if (cache.has(number)) return cache.get(number);
      const canvas = await renderPage(pdf, number, { scale: SCALE });
      const ink = inkBox(canvas);
      const box = {
        x: ink.x / SCALE,
        y: ink.y / SCALE,
        width: ink.width / SCALE,
        height: ink.height / SCALE,
        blank: ink.blank,
      };
      cache.set(number, box);
      return box;
    }

    function manualBox(viewport) {
      const width = viewport.width;
      const height = viewport.height;
      const left = Math.min(state.left * MM, width - 12);
      const top = Math.min(state.top * MM, height - 12);
      return {
        x: Math.max(0, left),
        y: Math.max(0, top),
        width: Math.max(12, width - (state.left + state.right) * MM),
        height: Math.max(12, height - (state.top + state.bottom) * MM),
      };
    }

    async function boxForPage(number) {
      const viewport = await pageView(number);
      if (state.mode === 'manual') return manualBox(viewport);
      const raw = await autoBox(number);
      const pad = state.margin * MM;
      if (raw.blank) return { x: 0, y: 0, width: viewport.width, height: viewport.height };
      const x = Math.max(0, raw.x - pad);
      const y = Math.max(0, raw.y - pad);
      return {
        x,
        y,
        width: Math.min(viewport.width - x, raw.width + pad * 2),
        height: Math.min(viewport.height - y, raw.height + pad * 2),
      };
    }

    async function drawPreview() {
      if (!pdf) return;
      const token = ++previewToken;
      const number = state.page;
      prevButton.disabled = number <= 1;
      nextButton.disabled = number >= pdf.pageCount;
      pageLabel.textContent = `Page ${number} of ${pdf.pageCount}`;
      const box = await boxForPage(number);
      const canvas = await renderPage(pdf, number, { scale: SCALE });
      if (token !== previewToken) return;

      preview.width = canvas.width;
      preview.height = canvas.height;
      const context = preview.getContext('2d');
      context.drawImage(canvas, 0, 0);

      const x = Math.max(0, Math.round(box.x * SCALE));
      const y = Math.max(0, Math.round(box.y * SCALE));
      const width = Math.max(1, Math.round(box.width * SCALE));
      const height = Math.max(1, Math.round(box.height * SCALE));
      context.fillStyle = 'rgba(17, 17, 17, 0.45)';
      if (y > 0) context.fillRect(0, 0, preview.width, y);
      if (y + height < preview.height) context.fillRect(0, y + height, preview.width, preview.height - y - height);
      if (x > 0) context.fillRect(0, y, x, height);
      if (x + width < preview.width) context.fillRect(x + width, y, preview.width - x - width, height);
      context.strokeStyle = '#ffffff';
      context.lineWidth = 4;
      context.strokeRect(x, y, width, height);
      context.strokeStyle = '#111111';
      context.lineWidth = 2;
      context.strokeRect(x, y, width, height);

      stage.hidden = false;
      const viewport = await pageView(number);
      const keep = (box.width / viewport.width) * (box.height / viewport.height) * 100;
      caption.textContent = `Keep ${Math.round(box.width / MM)} x ${Math.round(box.height / MM)} mm of ${Math.round(viewport.width / MM)} x ${Math.round(viewport.height / MM)} mm, about ${Math.round(keep)}% of the page area.`;
      saveBtn.disabled = false;
    }

    function turn(delta) {
      state.page = Math.min(pdf.pageCount, Math.max(1, state.page + delta));
      drawPreview();
    }

    async function load(file) {
      pdf?.viewer.destroy();
      pdf = null;
      cache.clear();
      state.page = 1;
      work.hidden = false;
      stage.hidden = true;
      saveBtn.disabled = true;
      status.replaceChildren(el('p', { class: 'busy' }, el('span', { class: 'spinner' }), `Opening ${file.name}`));
      try {
        pdf = await openPdf(file);
      } catch (err) {
        status.replaceChildren(notice(err.message, 'error'));
        return;
      }
      info.textContent = `${pdf.name}, ${pdf.pageCount} ${pdf.pageCount === 1 ? 'page' : 'pages'}.`;
      status.replaceChildren();
      caption.textContent = '';
      drawPreview();
    }

    async function save() {
      if (!pdf) return;
      await busy(saveBtn, async () => {
        const PDFLib = await getPdfLib();
        const bytes = new Uint8Array(await pdf.file.arrayBuffer());
        const doc = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
        const pages = doc.getPages();
        for (let index = 0; index < pages.length; index += 1) {
          status.textContent = `Cropping page ${index + 1} of ${pages.length}.`;
          const box = await boxForPage(index + 1);
          const viewerPage = await pdf.viewer.getPage(index + 1);
          const viewport = viewerPage.getViewport({ scale: 1 });
          const [ax, ay] = viewport.convertToPdfPoint(box.x, box.y);
          const [bx, by] = viewport.convertToPdfPoint(box.x + box.width, box.y + box.height);
          const x = Math.min(ax, bx);
          const y = Math.min(ay, by);
          const width = Math.abs(bx - ax);
          const height = Math.abs(by - ay);
          if (width < 12 || height < 12) continue; // a crop that small would hide the page
          pages[index].setMediaBox(x, y, width, height);
          pages[index].setCropBox(x, y, width, height);
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
        status.textContent = '';
        download(await pdfBlob(doc), pdfName(pdf.name, 'cropped'));
      });
      drawPreview();
    }

    const drop = pdfDrop(([file]) => load(file), { multiple: false, label: 'Drop a PDF here to crop it' });
    root.append(stack(drop.el, work));
    ctx.onCleanup(() => pdf?.viewer.destroy());
    if (ctx.files.length) load(ctx.files[0]);
  },
};
