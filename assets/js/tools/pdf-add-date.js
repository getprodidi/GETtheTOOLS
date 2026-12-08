import { el } from '../lib/dom.js';
import { formatHex, parseColor } from '../lib/color.js';
import { getPdfLib, openPdf, pdfBlob, pdfName, renderPage } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { busy, button, colorInput, download, field, notice, numberInput, select, slider, stack } from '../ui.js';

const POSITIONS = [
  ['bottom-right', 'Bottom right'],
  ['bottom-left', 'Bottom left'],
  ['bottom-center', 'Bottom center'],
  ['top-right', 'Top right'],
  ['top-left', 'Top left'],
  ['top-center', 'Top center'],
];

function isoToday() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function formatDate(iso, style) {
  const [year, month, day] = iso.split('-').map(Number);
  if (!year || !month || !day) return iso;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (style === 'long') return `${day} ${months[month - 1]} ${year}`;
  if (style === 'us') return `${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')}/${year}`;
  if (style === 'eu') return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export default {
  mount(root, ctx) {
    let pdf = null;
    let baseCanvas = null;
    const state = {
      date: isoToday(), style: 'long', position: 'bottom-right', pages: 'all',
      fontSize: 10, margin: 28, color: '#1d1b17',
    };

    const dateInput = el('input', {
      class: 'input', type: 'date', value: state.date,
      onInput: () => { state.date = dateInput.value || isoToday(); paint(); },
    });
    const styleSelect = select([['long', '5 Dec 2026'], ['iso', '2026-12-05'], ['us', '12/05/2026'], ['eu', '05/12/2026']],
      state.style, (value) => { state.style = value; paint(); });
    const position = select(POSITIONS, state.position, (value) => { state.position = value; paint(); });
    const pages = select([['all', 'Every page'], ['first', 'First page only'], ['last', 'Last page only'], ['skip-first', 'All pages except the first']],
      state.pages, (value) => { state.pages = value; refreshPreview(); });
    const size = slider({
      label: 'Font size', min: 6, max: 24, step: 1, value: state.fontSize, format: (value) => `${value} pt`,
      onInput: (value) => { state.fontSize = value; paint(); },
    });
    const margin = slider({
      label: 'Edge margin', min: 10, max: 72, step: 2, value: state.margin, format: (value) => `${value} pt`,
      onInput: (value) => { state.margin = value; paint(); },
    });
    const colorPick = colorInput(state.color, ({ valid, color }) => {
      if (valid) { state.color = formatHex(color).slice(0, 7); paint(); }
    });

    const info = el('p', { class: 'muted' });
    const status = el('div');
    const preview = el('canvas', { 'aria-label': 'First page preview with the date' });
    const stage = el('div', { class: 'canvas-stage' }, preview);
    const save = button('Add date and download PDF', saveFile, { variant: 'primary', icon: 'download' });
    save.disabled = true;
    const work = stack(
      info,
      el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Date and placement'),
        el('div', { class: 'grid-3' }, field('Date', dateInput), field('Format', styleSelect), field('Pages', pages)),
        el('div', { class: 'grid-2' }, field('Position', position), field('Text colour', colorPick.el)),
        size, margin),
      stage,
      el('div', { class: 'toolbar' }, save),
      status,
    );
    work.hidden = true;

    function paint() {
      save.disabled = !pdf;
      if (!baseCanvas || !pdf) return;
      const label = formatDate(state.date, state.style);
      const previewPage = state.pages === 'last' ? pdf.pageCount : 1;
      preview.width = baseCanvas.width;
      preview.height = baseCanvas.height;
      const context = preview.getContext('2d');
      context.clearRect(0, 0, preview.width, preview.height);
      context.drawImage(baseCanvas, 0, 0);
      if (state.pages === 'skip-first' && previewPage === 1) return;
      const scale = preview.width / 595;
      const px = Math.max(8, state.fontSize * scale);
      const edge = state.margin * scale;
      context.font = `${px}px sans-serif`;
      context.fillStyle = state.color;
      context.textBaseline = state.position.startsWith('top') ? 'top' : 'bottom';
      const y = state.position.startsWith('top') ? edge : preview.height - edge;
      const x = state.position.endsWith('left') ? edge
        : state.position.endsWith('right') ? preview.width - edge : preview.width / 2;
      context.textAlign = state.position.endsWith('left') ? 'left'
        : state.position.endsWith('right') ? 'right' : 'center';
      context.fillText(label, x, y);
    }

    async function refreshPreview() {
      if (!pdf) return;
      const pageNumber = state.pages === 'last' ? pdf.pageCount : 1;
      baseCanvas = await renderPage(pdf, pageNumber, { maxWidth: 520 });
      paint();
    }

    async function load(file) {
      pdf?.viewer.destroy();
      pdf = null;
      baseCanvas = null;
      work.hidden = false;
      save.disabled = true;
      status.replaceChildren(el('p', { class: 'busy' }, el('span', { class: 'spinner' }), `Opening ${file.name}…`));
      try {
        pdf = await openPdf(file);
        info.textContent = `${pdf.name} (${pdf.pageCount} ${pdf.pageCount === 1 ? 'page' : 'pages'}).`;
        baseCanvas = await renderPage(pdf, 1, { maxWidth: 520 });
        status.replaceChildren(notice('The preview shows the page the stamp lands on. Every page you selected gets the same date.', 'info'));
        await refreshPreview();
      } catch (error) {
        status.replaceChildren(notice(error.message, 'error'));
      }
    }

    async function saveFile() {
      if (!pdf) return;
      await busy(save, async () => {
        const PDFLib = await getPdfLib();
        const bytes = new Uint8Array(await pdf.file.arrayBuffer());
        const doc = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
        const font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
        const parsed = parseColor(state.color) || { r: 29, g: 27, b: 23 };
        const rgb = PDFLib.rgb(parsed.r / 255, parsed.g / 255, parsed.b / 255);
        const label = formatDate(state.date, state.style);
        const docPages = doc.getPages();
        docPages.forEach((page, index) => {
          const first = index === 0;
          const last = index === docPages.length - 1;
          if (state.pages === 'first' && !first) return;
          if (state.pages === 'last' && !last) return;
          if (state.pages === 'skip-first' && first) return;
          const { width, height } = page.getSize();
          const textWidth = font.widthOfTextAtSize(label, state.fontSize);
          const x = state.position.endsWith('left') ? state.margin
            : state.position.endsWith('right') ? Math.max(state.margin, width - state.margin - textWidth)
              : (width - textWidth) / 2;
          const y = state.position.startsWith('top') ? height - state.margin - state.fontSize : state.margin;
          page.drawText(label, { x, y, size: state.fontSize, font, color: rgb });
        });
        download(await pdfBlob(doc), pdfName(pdf.name, 'dated'));
      });
    }

    ctx.onCleanup(() => pdf?.viewer.destroy());
    const drop = pdfDrop(([file]) => load(file), { multiple: false, label: 'Drop a PDF here to add a date' });
    root.append(stack(drop.el, work));
    if (ctx.files.length) load(ctx.files[0]);
  },
};
