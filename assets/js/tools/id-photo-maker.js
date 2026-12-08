import { el } from '../lib/dom.js';
import { parseColor } from '../lib/color.js';
import { canvasToBlob, loadImage } from '../lib/imaging.js';
import {
  BG_COLORS, ID_PHOTO_PRESETS, SHEET_SIZES, computeIdCropRect, computePrintSheetLayout, mmToPt, mmToPx,
} from '../lib/idphoto.js';
import { getPdfLib, pdfBlob } from '../lib/pdf.js';
import {
  busy, button, checkbox, colorInput, download, field, numberInput, pickFiles, select, slider, stats, toast,
} from '../ui.js';

function createSamplePortraitCanvas() {
  const c = document.createElement('canvas');
  c.width = 720;
  c.height = 900;
  const g = c.getContext('2d');
  // Light backdrop so background replacement works out of the box on the demo portrait.
  g.fillStyle = '#f3f5f8';
  g.fillRect(0, 0, c.width, c.height);

  // Shoulders & blazer silhouette
  g.fillStyle = '#1d222b';
  g.beginPath();
  g.ellipse(360, 860, 270, 230, 0, Math.PI, Math.PI * 2);
  g.fill();

  // Shirt collar
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(290, 620); g.lineTo(360, 740); g.lineTo(430, 620);
  g.closePath();
  g.fill();

  // Neck
  g.fillStyle = '#d9a480';
  g.fillRect(310, 500, 100, 130);

  // Head oval
  g.fillStyle = '#e5b592';
  g.beginPath();
  g.ellipse(360, 365, 118, 152, 0, 0, Math.PI * 2);
  g.fill();

  // Hair cap
  g.fillStyle = '#1a1a1f';
  g.beginPath();
  g.ellipse(360, 290, 126, 115, 0, Math.PI, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(245, 330, 22, 0, Math.PI * 2);
  g.arc(475, 330, 22, 0, Math.PI * 2);
  g.fill();

  // Minimal facial markers for framing guide feedback
  g.fillStyle = '#222228';
  g.beginPath();
  g.arc(315, 360, 10, 0, Math.PI * 2);
  g.arc(405, 360, 10, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#995c48';
  g.lineWidth = 4;
  g.beginPath();
  g.arc(360, 428, 30, 0.15 * Math.PI, 0.85 * Math.PI);
  g.stroke();

  return c;
}

export default {
  mount(root, ctx = {}) {
    let source = null;
    let fileStemName = 'pas-foto';
    let presetId = '3x4';
    let widthMm = 30;
    let heightMm = 40;
    let sheetId = '4r';
    let zoom = 1.05;
    let panX = 0;
    let panY = -0.15;
    let bgId = 'red';
    let bgHex = '#d32f2f';
    let bgTolerance = 36;
    let bgFeather = 16;
    let showGuides = true;
    let cutMarks = true;
    let dragStart = null;

    const statusEl = el('div', { class: 'tool-status' }, 'Loaded sample portrait. Open any photo locally, adjust crop & background color, and export a 300 DPI print sheet.');
    const metricsEl = el('div');

    const singleCanvas = el('canvas', { class: 'idp-single-canvas', 'aria-label': 'Single ID photo preview (drag to pan)' });
    const sheetCanvas = el('canvas', { class: 'idp-sheet-canvas', 'aria-label': '300 DPI print sheet preview' });

    const wIn = numberInput(widthMm, { min: 10, max: 150, step: 1, 'aria-label': 'Custom width mm', onInput: (e) => { widthMm = Math.max(10, Number(e.target.value) || 30); presetId = 'custom'; presetSel.value = 'custom'; redrawAll(); } });
    const hIn = numberInput(heightMm, { min: 10, max: 200, step: 1, 'aria-label': 'Custom height mm', onInput: (e) => { heightMm = Math.max(10, Number(e.target.value) || 40); presetId = 'custom'; presetSel.value = 'custom'; redrawAll(); } });

    const presetSel = select(
      ID_PHOTO_PRESETS.map((p) => [p.id, p.label]),
      presetId,
      (val) => {
        presetId = val;
        const p = ID_PHOTO_PRESETS.find((x) => x.id === val);
        if (p && p.id !== 'custom') {
          widthMm = p.widthMm;
          heightMm = p.heightMm;
          wIn.value = String(widthMm);
          hIn.value = String(heightMm);
        }
        redrawAll();
      },
      { 'aria-label': 'ID photo size preset' },
    );

    const sheetSel = select(
      SHEET_SIZES.map((s) => [s.id, s.label]),
      sheetId,
      (val) => { sheetId = val; redrawAll(); },
      { 'aria-label': 'Print sheet paper size' },
    );

    const bgPick = colorInput(bgHex, ({ valid, text }) => {
      if (valid) {
        bgHex = text;
        bgId = 'custom';
        bgSel.value = 'custom';
        redrawAll();
      }
    });

    const bgSel = select(
      BG_COLORS.map((b) => [b.id, b.label]),
      bgId,
      (val) => {
        bgId = val;
        const found = BG_COLORS.find((b) => b.id === val);
        if (found?.hex) {
          bgHex = found.hex;
          bgPick.set(bgHex);
        }
        redrawAll();
      },
      { 'aria-label': 'Background color replacement' },
    );

    const zoomSlider = slider({ label: 'Zoom', min: 1, max: 3, step: 0.05, value: zoom, format: (v) => `${Number(v).toFixed(2)}x`, onInput: (v) => { zoom = v; redrawAll(); } });
    const panXSlider = slider({ label: 'Horizontal pan', min: -1, max: 1, step: 0.02, value: panX, format: (v) => `${Math.round(v * 100)}%`, onInput: (v) => { panX = v; redrawAll(); } });
    const panYSlider = slider({ label: 'Vertical pan', min: -1, max: 1, step: 0.02, value: panY, format: (v) => `${Math.round(v * 100)}%`, onInput: (v) => { panY = v; redrawAll(); } });
    const tolSlider = slider({ label: 'Backdrop replace tolerance', min: 5, max: 110, step: 1, value: bgTolerance, onInput: (v) => { bgTolerance = v; redrawAll(); } });
    const featherSlider = slider({ label: 'Edge softness', min: 0, max: 40, step: 1, value: bgFeather, onInput: (v) => { bgFeather = v; redrawAll(); } });

    /** Renders the crisp un-overlaid single 300 DPI ID photo onto an offscreen canvas. */
    function renderCleanPhotoCanvas() {
      const w = mmToPx(widthMm, 300);
      const h = mmToPx(heightMm, 300);
      const out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      const g = out.getContext('2d');
      const rect = computeIdCropRect(source.width, source.height, widthMm / heightMm, { zoom, panX, panY });
      g.drawImage(source.drawable, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, w, h);

      if (bgId !== 'keep') {
        const bgCol = parseColor(bgHex) || { r: 211, g: 47, b: 47 };
        const img = g.getImageData(0, 0, w, h);
        const d = img.data;
        // Sample border ring corners (top-left and top-right) as backdrop reference color.
        const sampleAt = (x, y) => {
          const o = (y * w + x) * 4;
          return [d[o], d[o + 1], d[o + 2]];
        };
        const tl = sampleAt(4, 4);
        const tr = sampleAt(Math.max(4, w - 5), 4);
        const ref = [(tl[0] + tr[0]) / 2, (tl[1] + tr[1]) / 2, (tl[2] + tr[2]) / 2];
        const tol = bgTolerance;
        const feat = Math.max(1, bgFeather);

        for (let i = 0; i < d.length; i += 4) {
          const dist = Math.hypot(d[i] - ref[0], d[i + 1] - ref[1], d[i + 2] - ref[2]);
          if (dist <= tol) {
            d[i] = bgCol.r;
            d[i + 1] = bgCol.g;
            d[i + 2] = bgCol.b;
            d[i + 3] = 255;
          } else if (dist < tol + feat) {
            const alpha = (dist - tol) / feat;
            d[i] = Math.round(d[i] * alpha + bgCol.r * (1 - alpha));
            d[i + 1] = Math.round(d[i + 1] * alpha + bgCol.g * (1 - alpha));
            d[i + 2] = Math.round(d[i + 2] * alpha + bgCol.b * (1 - alpha));
            d[i + 3] = 255;
          }
        }
        g.putImageData(img, 0, 0);
      }
      return out;
    }

    function renderPrintSheetCanvas(photoCanvas) {
      const sheet = SHEET_SIZES.find((s) => s.id === sheetId) || SHEET_SIZES[0];
      if (sheet.id === 'single') return { canvas: photoCanvas, layout: { count: 1, cols: 1, rows: 1, sheetWmm: widthMm, sheetHmm: heightMm } };
      const layout = computePrintSheetLayout({
        photoWmm: widthMm,
        photoHmm: heightMm,
        sheetWmm: sheet.widthMm,
        sheetHmm: sheet.heightMm,
        gapMm: 4,
        marginMm: 6,
        dpi: 300,
      });
      const out = document.createElement('canvas');
      out.width = layout.sheetWpx;
      out.height = layout.sheetHpx;
      const g = out.getContext('2d');
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, out.width, out.height);

      for (const slot of layout.slots) {
        g.drawImage(photoCanvas, slot.x, slot.y, slot.w, slot.h);
        if (cutMarks) {
          g.strokeStyle = 'rgba(0,0,0,0.38)';
          g.lineWidth = 2;
          g.strokeRect(slot.x, slot.y, slot.w, slot.h);
        }
      }
      return { canvas: out, layout };
    }

    let lastCleanPhoto = null;
    let lastSheet = null;
    let lastLayout = null;

    function redrawAll() {
      if (!source) return;
      lastCleanPhoto = renderCleanPhotoCanvas();

      // Draw cropped preview + optional biometric alignment guide onto visible singleCanvas.
      singleCanvas.width = lastCleanPhoto.width;
      singleCanvas.height = lastCleanPhoto.height;
      const sg = singleCanvas.getContext('2d');
      sg.drawImage(lastCleanPhoto, 0, 0);
      if (showGuides) {
        const w = singleCanvas.width;
        const h = singleCanvas.height;
        sg.save();
        sg.strokeStyle = 'rgba(56, 189, 248, 0.85)';
        sg.setLineDash([8, 6]);
        sg.lineWidth = Math.max(2, Math.round(w / 140));
        // Eye line (~42% from top), head crown (~14%), chin (~78%)
        [0.14, 0.42, 0.78].forEach((f) => {
          sg.beginPath();
          sg.moveTo(0, h * f);
          sg.lineTo(w, h * f);
          sg.stroke();
        });
        sg.beginPath();
        sg.moveTo(w * 0.5, 0);
        sg.lineTo(w * 0.5, h);
        sg.stroke();
        sg.restore();
      }

      const built = renderPrintSheetCanvas(lastCleanPhoto);
      lastSheet = built.canvas;
      lastLayout = built.layout;
      sheetCanvas.width = lastSheet.width;
      sheetCanvas.height = lastSheet.height;
      sheetCanvas.getContext('2d').drawImage(lastSheet, 0, 0);

      metricsEl.replaceChildren(stats([
        ['Photo size', `${widthMm} x ${heightMm} mm`],
        ['300 DPI px', `${lastCleanPhoto.width} x ${lastCleanPhoto.height}`],
        ['Sheet grid', `${lastLayout.cols} x ${lastLayout.rows} (${lastLayout.count} photos)`],
        ['Sheet size', `${lastLayout.sheetWmm} x ${lastLayout.sheetHmm} mm`],
      ]));
    }

    singleCanvas.addEventListener('pointerdown', (e) => {
      dragStart = { x: e.clientX, y: e.clientY, px: panX, py: panY };
      singleCanvas.setPointerCapture(e.pointerId);
    });
    singleCanvas.addEventListener('pointermove', (e) => {
      if (!dragStart) return;
      const rect = singleCanvas.getBoundingClientRect();
      panX = Math.max(-1, Math.min(1, dragStart.px + ((e.clientX - dragStart.x) / rect.width) * 1.4));
      panY = Math.max(-1, Math.min(1, dragStart.py + ((e.clientY - dragStart.y) / rect.height) * 1.4));
      redrawAll();
    });
    singleCanvas.addEventListener('pointerup', () => { dragStart = null; });

    async function loadFile(file) {
      if (!file) return;
      const loaded = await loadImage(file);
      source?.close?.();
      source = { drawable: loaded.source, width: loaded.width, height: loaded.height, close: loaded.close };
      fileStemName = file.name.replace(/\.[^.]+$/, '') || 'pas-foto';
      zoom = 1.05; panX = 0; panY = 0;
      redrawAll();
      statusEl.textContent = `Loaded ${file.name} (${loaded.width}x${loaded.height}). Drag photo preview to center eyes on guide.`;
      statusEl.className = 'tool-status is-ok';
    }

    const exportPdfBtn = button('Download Print Sheet PDF', () => busy(exportPdfBtn, async () => {
      if (!lastSheet || !lastLayout) return;
      const PDFLib = await getPdfLib();
      const doc = await PDFLib.PDFDocument.create();
      const page = doc.addPage([mmToPt(lastLayout.sheetWmm), mmToPt(lastLayout.sheetHmm)]);
      const pngBlob = await canvasToBlob(lastSheet, 'image/png', 1);
      const embedded = await doc.embedPng(new Uint8Array(await pngBlob.arrayBuffer()));
      page.drawImage(embedded, { x: 0, y: 0, width: page.getWidth(), height: page.getHeight() });
      download(await pdfBlob(doc), `${fileStemName}-${sheetId}-300dpi.pdf`);
      toast('Exported print-ready PDF');
    }), { variant: 'primary', size: 'sm', icon: 'download' });

    const topBar = el('div', { class: 'studio__bar' },
      button('Open photo', async () => {
        const [f] = await pickFiles({ accept: 'image/*' });
        if (f) loadFile(f);
      }, { variant: 'primary', size: 'sm', icon: 'upload' }),
      button('Sample portrait', () => {
        const c = createSamplePortraitCanvas();
        source?.close?.();
        source = { drawable: c, width: c.width, height: c.height };
        fileStemName = 'sample-portrait';
        bgId = 'red'; bgHex = '#d32f2f'; bgSel.value = 'red'; bgPick.set('#d32f2f');
        zoom = 1.05; panX = 0; panY = -0.15;
        redrawAll();
      }, { size: 'sm' }),
      button('Download Single PNG', async () => {
        if (!lastCleanPhoto) return;
        download(await canvasToBlob(lastCleanPhoto, 'image/png', 1), `${fileStemName}-${widthMm}x${heightMm}mm.png`);
        toast('Downloaded single 300 DPI PNG');
      }, { size: 'sm', icon: 'download' }),
      button('Download Sheet PNG', async () => {
        if (!lastSheet) return;
        download(await canvasToBlob(lastSheet, 'image/png', 1), `${fileStemName}-${sheetId}-sheet.png`);
        toast('Downloaded print sheet PNG');
      }, { size: 'sm', icon: 'download' }),
      exportPdfBtn,
    );

    const sidebar = el('div', { class: 'gmath-sidebar' },
      el('div', { class: 'gmath-sec' },
        el('h2', { class: 'gmath-h' }, 'Photo Dimensions'),
        field('Preset', presetSel),
        el('div', { class: 'grid-2' }, field('Width (mm)', wIn), field('Height (mm)', hIn)),
        field('Print sheet', sheetSel),
      ),
      el('div', { class: 'gmath-sec' },
        el('h2', { class: 'gmath-h' }, 'Framing & Guides'),
        zoomSlider,
        panXSlider,
        panYSlider,
        checkbox('Show alignment guides (preview only)', showGuides, (v) => { showGuides = v; redrawAll(); }),
        checkbox('Draw subtle cut borders on sheet', cutMarks, (v) => { cutMarks = v; redrawAll(); }),
      ),
      el('div', { class: 'gmath-sec' },
        el('h2', { class: 'gmath-h' }, 'Background Color'),
        field('Backdrop preset', bgSel),
        field('Custom backdrop hex', bgPick),
        tolSlider,
        featherSlider,
      ),
    );

    const previewPane = el('div', { class: 'idp-previews' },
      el('div', { class: 'idp-card' },
        el('div', { class: 'latex-preview-head' }, el('span', { class: 'latex-editor__file' }, 'Cropped ID Photo (drag to adjust)')),
        el('div', { class: 'idp-canvas-wrap' }, singleCanvas),
      ),
      el('div', { class: 'idp-card' },
        el('div', { class: 'latex-preview-head' }, el('span', { class: 'latex-editor__file' }, '300 DPI Print Sheet Preview')),
        el('div', { class: 'idp-canvas-wrap' }, sheetCanvas),
      ),
    );

    const shell = el('div', { class: 'studio' },
      topBar,
      el('div', { class: 'gmath-grid' }, sidebar, previewPane),
    );
    root.replaceChildren(el('div', { class: 'stack' }, shell, metricsEl, statusEl));

    if (ctx.files?.[0]) {
      loadFile(ctx.files[0]).catch((err) => { statusEl.textContent = err.message; statusEl.className = 'tool-status is-error'; });
    } else {
      const c = createSamplePortraitCanvas();
      source = { drawable: c, width: c.width, height: c.height };
      redrawAll();
    }

    return () => { source?.close?.(); };
  },
};
