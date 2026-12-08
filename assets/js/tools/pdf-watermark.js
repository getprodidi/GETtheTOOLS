import { el } from '../lib/dom.js';
import { formatRgb, parseColor } from '../lib/color.js';
import { canvasToBlob, makeCanvas } from '../lib/imaging.js';
import { getPdfLib, openPdf, pdfBlob, pdfName, renderPage } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { button, busy, colorInput, download, field, notice, select, slider, stack, textInput } from '../ui.js';

export default {
  mount(root, ctx) {
    let pdf = null;
    let baseCanvas = null;
    const state = {
      text: 'CONFIDENTIAL',
      size: 48,
      opacity: 25,
      angle: -45,
      color: parseColor('#c2410c'),
      position: 'center',
    };

    const textIn = textInput(state.text, { placeholder: 'Watermark text', onInput: () => { state.text = textIn.value; drawPreview(); } });
    const sizeSlider = slider({
      label: 'Font size', min: 16, max: 120, step: 2, value: state.size, format: (v) => `${v} pt`,
      onInput: (v) => { state.size = v; drawPreview(); },
    });
    const opacitySlider = slider({
      label: 'Opacity', min: 5, max: 80, step: 1, value: state.opacity, format: (v) => `${v}%`,
      onInput: (v) => { state.opacity = v; drawPreview(); },
    });
    const angleSlider = slider({
      label: 'Angle', min: -90, max: 90, step: 5, value: state.angle, format: (v) => `${v}°`,
      onInput: (v) => { state.angle = v; drawPreview(); },
    });
    const colorPick = colorInput('#c2410c', ({ color, valid }) => {
      if (valid && color) {
        state.color = color;
        drawPreview();
      }
    });
    const posSel = select([
      ['center', 'Center'],
      ['top', 'Top'],
      ['bottom', 'Bottom'],
      ['tile', 'Tile across page'],
    ], state.position, (v) => { state.position = v; drawPreview(); });

    const previewCanvas = el('canvas', { 'aria-label': 'First page preview with watermark' });
    const previewStage = el('div', { class: 'canvas-stage' }, previewCanvas);
    const info = el('p', { class: 'muted' });
    const statusSlot = el('div');
    const saveBtn = button('Apply watermark and download PDF', save, { variant: 'primary', icon: 'download' });

    const work = stack(
      info,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Watermark'),
        el('div', { class: 'grid-3' },
          field('Text', textIn),
          field('Position', posSel),
          field('Color', colorPick.el)),
        sizeSlider,
        opacitySlider,
        angleSlider),
      statusSlot,
      previewStage,
      el('div', { class: 'toolbar' }, saveBtn),
    );
    work.hidden = true;

    function placements(width, height) {
      if (state.position === 'top') return [[width / 2, height * 0.85]];
      if (state.position === 'bottom') return [[width / 2, height * 0.15]];
      if (state.position === 'tile') {
        const pts = [];
        for (const xf of [0.22, 0.5, 0.78]) {
          for (const yf of [0.2, 0.5, 0.8]) pts.push([width * xf, height * yf]);
        }
        return pts;
      }
      return [[width / 2, height / 2]];
    }

    function drawPreview() {
      saveBtn.disabled = !pdf || !state.text.trim();
      if (!baseCanvas || !pdf) return;
      previewCanvas.width = baseCanvas.width;
      previewCanvas.height = baseCanvas.height;
      const ctx2d = previewCanvas.getContext('2d');
      ctx2d.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
      ctx2d.drawImage(baseCanvas, 0, 0);

      const text = state.text.trim();
      if (!text) return;

      const page = pdf.reader.getPage(0);
      const { width: pdfW } = page.getSize();
      const pxPerPt = previewCanvas.width / pdfW;
      const fontSize = state.size * pxPerPt;
      const rad = (-state.angle * Math.PI) / 180; // PDF +angle is CCW; canvas +angle is CW

      ctx2d.save();
      ctx2d.font = `700 ${fontSize}px Helvetica, Arial, sans-serif`;
      ctx2d.fillStyle = formatRgb({ ...state.color, a: state.opacity / 100 });
      ctx2d.textAlign = 'center';
      ctx2d.textBaseline = 'middle';

      for (const [px, pyPdf] of placements(pdfW, page.getSize().height)) {
        const cx = px * pxPerPt;
        const cy = previewCanvas.height - pyPdf * pxPerPt;
        ctx2d.save();
        ctx2d.translate(cx, cy);
        ctx2d.rotate(rad);
        ctx2d.fillText(text, 0, 0);
        ctx2d.restore();
      }
      ctx2d.restore();
    }

    async function makeTextStamp(doc, text, size) {
      const scale = 2;
      const probe = makeCanvas(10, 10).getContext('2d');
      probe.font = `700 ${size * scale}px sans-serif`;
      const metrics = probe.measureText(text);
      const w = Math.max(4, Math.ceil(metrics.width + 24));
      const h = Math.max(4, Math.ceil(size * scale * 1.4));
      const stamp = makeCanvas(w, h);
      const sctx = stamp.getContext('2d');
      sctx.font = `700 ${size * scale}px sans-serif`;
      sctx.fillStyle = formatRgb({ ...state.color, a: 1 });
      sctx.textAlign = 'center';
      sctx.textBaseline = 'middle';
      sctx.fillText(text, w / 2, h / 2);
      const png = await canvasToBlob(stamp, 'image/png');
      const image = await doc.embedPng(new Uint8Array(await png.arrayBuffer()));
      return { image, width: w / scale, height: h / scale };
    }

    async function load(file) {
      pdf?.viewer.destroy();
      pdf = null;
      baseCanvas = null;
      statusSlot.replaceChildren();
      work.hidden = false;
      info.textContent = `Opening ${file.name}…`;
      saveBtn.disabled = true;
      try {
        pdf = await openPdf(file);
        baseCanvas = await renderPage(pdf, 1, { maxWidth: 520 });
      } catch (err) {
        statusSlot.replaceChildren(notice(err.message, 'error'));
        return;
      }
      info.textContent = `${pdf.name} · ${pdf.pageCount} ${pdf.pageCount === 1 ? 'page' : 'pages'}. Preview shows page 1; the watermark is added to every page.`;
      drawPreview();
    }

    async function save() {
      const text = state.text.trim();
      if (!pdf || !text) return;
      await busy(saveBtn, async () => {
        const PDFLib = await getPdfLib();
        const bytes = new Uint8Array(await pdf.file.arrayBuffer());
        const doc = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
        const opacity = state.opacity / 100;
        const rad = (state.angle * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);

        let font = null;
        let canWinAnsi = false;
        try {
          font = await doc.embedFont(PDFLib.StandardFonts.HelveticaBold);
          font.encodeText(text);
          canWinAnsi = true;
        } catch {
          canWinAnsi = false;
        }

        const stamp = canWinAnsi ? null : await makeTextStamp(doc, text, state.size);
        const rgbColor = PDFLib.rgb(state.color.r / 255, state.color.g / 255, state.color.b / 255);

        for (const page of doc.getPages()) {
          const { width, height } = page.getSize();
          for (const [cx, cy] of placements(width, height)) {
            if (canWinAnsi) {
              const tw = font.widthOfTextAtSize(text, state.size);
              const th = font.heightAtSize(state.size);
              const dx = -tw / 2;
              const dy = -th * 0.32;
              page.drawText(text, {
                x: cx + dx * cos - dy * sin,
                y: cy + dx * sin + dy * cos,
                size: state.size,
                font,
                color: rgbColor,
                opacity,
                rotate: PDFLib.degrees(state.angle),
              });
            } else {
              const dx = -stamp.width / 2;
              const dy = -stamp.height / 2;
              page.drawImage(stamp.image, {
                x: cx + dx * cos - dy * sin,
                y: cy + dx * sin + dy * cos,
                width: stamp.width,
                height: stamp.height,
                opacity,
                rotate: PDFLib.degrees(state.angle),
              });
            }
          }
        }
        download(await pdfBlob(doc), pdfName(pdf.name, 'watermarked'));
      });
    }

    const drop = pdfDrop(([file]) => load(file), { multiple: false, label: 'Drop a PDF here to add a watermark' });
    root.append(stack(drop.el, work));
    ctx.onCleanup(() => pdf?.viewer.destroy());
    if (ctx.files.length) load(ctx.files[0]);
  },
};
