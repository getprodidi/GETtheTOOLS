import { el } from '../lib/dom.js';
import { getPdfLib, openPdf, pdfBlob, pdfName, renderPage } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { busy, button, colorInput, download, field, numberInput, segmented, select, slider, stack, textInput } from '../ui.js';

export default {
  mount(root, ctx) {
    let pdf = null;
    let mode = 'draw';
    let inkColor = '#111111';
    let posPreset = 'bottom-right';
    let widthPct = 24;
    let typedText = 'Signed';
    let hasStroke = false;

    // Signature drawing canvas
    const padCanvas = el('canvas', {
      width: 520, height: 150,
      style: { width: '100%', maxWidth: '520px', height: '150px', background: '#ffffff', border: '1px solid var(--line-strong)', borderRadius: 'var(--r-s)', touchAction: 'none', cursor: 'crosshair' },
    });
    const padCtx = padCanvas.getContext('2d');
    let drawing = false;

    const pt = (e) => {
      const r = padCanvas.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * padCanvas.width, y: ((e.clientY - r.top) / r.height) * padCanvas.height };
    };
    padCanvas.addEventListener('pointerdown', (e) => {
      if (mode !== 'draw') return;
      padCanvas.setPointerCapture(e.pointerId);
      const p = pt(e);
      drawing = true;
      hasStroke = true;
      padCtx.strokeStyle = inkColor;
      padCtx.lineWidth = 3;
      padCtx.lineCap = 'round';
      padCtx.lineJoin = 'round';
      padCtx.beginPath();
      padCtx.moveTo(p.x, p.y);
      sync();
    });
    padCanvas.addEventListener('pointermove', (e) => {
      if (!drawing) return;
      const p = pt(e);
      padCtx.lineTo(p.x, p.y);
      padCtx.stroke();
    });
    padCanvas.addEventListener('pointerup', () => { drawing = false; });

    function drawTypedPreview() {
      padCtx.clearRect(0, 0, padCanvas.width, padCanvas.height);
      padCtx.fillStyle = inkColor;
      padCtx.font = 'italic 54px Georgia, "Times New Roman", serif';
      padCtx.textAlign = 'center';
      padCtx.textBaseline = 'middle';
      padCtx.fillText(typedText || 'Signed', padCanvas.width / 2, padCanvas.height / 2);
      hasStroke = Boolean(typedText.trim());
    }

    const modeSel = segmented('sig-mode', [['draw', 'Draw signature'], ['type', 'Type signature']], mode, (v) => {
      mode = v;
      typeRow.hidden = v !== 'type';
      clearPadBtn.hidden = v === 'type';
      if (v === 'type') drawTypedPreview();
      else { padCtx.clearRect(0, 0, padCanvas.width, padCanvas.height); hasStroke = false; }
      sync();
    }, { label: 'Signature input' });

    const typeInput = textInput(typedText, { onInput: () => { typedText = typeInput.value; if (mode === 'type') drawTypedPreview(); sync(); }, 'aria-label': 'Typed signature' });
    const typeRow = field('Signature text', typeInput);
    typeRow.hidden = true;

    const inkPick = colorInput(inkColor, ({ text, valid }) => {
      if (valid) { inkColor = text; if (mode === 'type') drawTypedPreview(); }
    });
    const clearPadBtn = button('Clear pad', () => { padCtx.clearRect(0, 0, padCanvas.width, padCanvas.height); hasStroke = false; sync(); }, { size: 'sm' });

    const targetPageIn = numberInput(1, { min: 1, max: 9999, step: 1 });
    const allPagesSel = select([['one', 'Selected page only'], ['last', 'Last page'], ['all', 'Every page']], 'one', (v) => { targetPageIn.disabled = v !== 'one'; });
    const posSel = select([
      ['bottom-right', 'Bottom right'],
      ['bottom-left', 'Bottom left'],
      ['bottom-center', 'Bottom center'],
      ['center', 'Center of page'],
    ], posPreset, (v) => { posPreset = v; });
    const sizeSlider = slider({ label: 'Signature width', min: 10, max: 50, value: widthPct, format: (v) => `${v}% of page`, onInput: (v) => { widthPct = v; } });

    const pagePreview = el('div', { class: 'preview-stage' });
    pagePreview.hidden = true;
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const signBtn = button('Sign and download PDF', applySignature, { variant: 'primary', icon: 'download' });

    function sync() {
      signBtn.disabled = !pdf || !hasStroke;
    }

    async function load(file) {
      if (!file) return;
      try {
        pdf = await openPdf(file);
        targetPageIn.max = String(pdf.pageCount);
        targetPageIn.value = '1';
        const thumb = await renderPage(pdf, 1, { maxWidth: 260 });
        pagePreview.replaceChildren(thumb);
        pagePreview.hidden = false;
        status.textContent = `${file.name} (${pdf.pageCount} pages). Draw or type your signature above.`;
        status.className = 'tool-status';
        sync();
      } catch (err) {
        status.textContent = err.message;
        status.className = 'tool-status is-error';
      }
    }

    async function applySignature() {
      if (!pdf || !hasStroke) return;
      await busy(signBtn, async () => {
        const PDFLib = await getPdfLib();
        const doc = await PDFLib.PDFDocument.load(await pdf.file.arrayBuffer(), { ignoreEncryption: true });
        const blob = await new Promise((resolve) => padCanvas.toBlob(resolve, 'image/png'));
        const pngImg = await doc.embedPng(new Uint8Array(await blob.arrayBuffer()));
        const pages = doc.getPages();

        let targets = [];
        if (allPagesSel.value === 'all') targets = pages;
        else if (allPagesSel.value === 'last') targets = [pages[pages.length - 1]];
        else {
          const idx = Math.max(0, Math.min(pages.length - 1, (Number(targetPageIn.value) || 1) - 1));
          targets = [pages[idx]];
        }

        for (const page of targets) {
          const { width: pw, height: ph } = page.getSize();
          const sw = pw * (widthPct / 100);
          const sh = sw * (padCanvas.height / padCanvas.width);
          const margin = 36;
          let x = pw - sw - margin;
          let y = margin;
          if (posPreset === 'bottom-left') x = margin;
          else if (posPreset === 'bottom-center') x = (pw - sw) / 2;
          else if (posPreset === 'center') { x = (pw - sw) / 2; y = (ph - sh) / 2; }
          page.drawImage(pngImg, { x, y, width: sw, height: sh });
        }

        download(await pdfBlob(doc), pdfName(pdf.name, 'signed'));
        status.textContent = `Signature placed on ${targets.length} ${targets.length === 1 ? 'page' : 'pages'}.`;
        status.className = 'tool-status is-ok';
      });
    }

    const drop = pdfDrop(([f]) => load(f), { multiple: false, label: 'Drop a PDF to sign locally' });
    root.append(stack(
      drop.el,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Signature pad'),
        modeSel,
        typeRow,
        el('div', { class: 'grid-2' }, field('Ink color', inkPick.el), clearPadBtn),
        padCanvas),
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Placement'),
        el('div', { class: 'grid-3' }, field('Apply to', allPagesSel), field('Page number', targetPageIn), field('Corner / position', posSel)),
        sizeSlider),
      el('div', { class: 'toolbar' }, signBtn),
      status,
      pagePreview,
    ));

    sync();
    if (ctx.files?.[0]) load(ctx.files[0]);
  },
};
