import { openSendTextDialog } from '../app/chain.js';
import { el } from '../lib/dom.js';
import { fileStem } from '../lib/format.js';
import { getPdfJs } from '../lib/pdf.js';
import { assetUrl, loadScript } from '../lib/vendor.js';
import {
  button, checkbox, copyWithToast, downloadText, fileDrop, select, stack, textarea, toast,
} from '../ui.js';

let tesseractPromise = null;
function getTesseract() {
  tesseractPromise ??= loadScript('assets/vendor/tesseract/tesseract.min.js')
    .then(() => {
      if (!globalThis.Tesseract) throw new Error('Tesseract OCR engine did not initialize.');
      return globalThis.Tesseract;
    })
    .catch((err) => {
      tesseractPromise = null;
      throw err;
    });
  return tesseractPromise;
}

function preprocessCanvas(sourceCanvas, enhance) {
  const out = document.createElement('canvas');
  out.width = sourceCanvas.width;
  out.height = sourceCanvas.height;
  const ctx = out.getContext('2d');
  ctx.drawImage(sourceCanvas, 0, 0);
  if (!enhance) return out;
  const img = ctx.getImageData(0, 0, out.width, out.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const boosted = Math.max(0, Math.min(255, (lum - 128) * 1.65 + 128));
    d[i] = boosted;
    d[i + 1] = boosted;
    d[i + 2] = boosted;
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

function makeSampleImageCanvas() {
  const c = document.createElement('canvas');
  c.width = 960;
  c.height = 420;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#111111';
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.fillText('GETtheTOOLS Local OCR Receipt Sample', 48, 76);
  ctx.font = '24px Arial, sans-serif';
  ctx.fillText('Invoice #INV-2026-0412   Date: 2026-12-06', 48, 138);
  ctx.fillText('Customer: Nadia Pratama - Jakarta, Indonesia', 48, 184);
  ctx.fillText('Item 1: Mechanical Keyboard 75% ...... USD 89.00', 48, 242);
  ctx.fillText('Item 2: USB-C 8-in-1 Dock ............. USD 42.00', 48, 286);
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.fillText('Total Paid: USD 131.00 (Processed 100% offline)', 48, 354);
  return c;
}

export default {
  mount(root, ctx) {
    let lang = 'eng';
    let enhanceContrast = false;
    let showBoxes = true;
    let running = false;
    let activeWorker = null;
    let activeWorkerLang = '';
    let sourceName = 'ocr-result';
    let sourceCanvases = []; // Array of { label, canvas }
    let lastWords = [];

    const langSel = select(
      [
        ['eng', 'Language: English'],
        ['ind', 'Language: Indonesian'],
        ['ind+eng', 'Language: Indonesian + English'],
      ],
      lang,
      (val) => { lang = val; },
      { 'aria-label': 'OCR language' },
    );

    const progressBar = el('div', { class: 'ocr-progress__fill' });
    const progressText = el('span', { class: 'muted' }, 'Drop an image or PDF, paste a screenshot (Ctrl+V), or try the sample.');
    const progressWrap = el('div', { class: 'ocr-progress', hidden: true },
      el('div', { class: 'ocr-progress__track' }, progressBar),
      progressText);

    const previewCanvas = el('canvas', { class: 'ocr-canvas', hidden: true });
    const previewNote = el('p', { class: 'muted ocr-placeholder' }, 'Preview of your image or scanned PDF page will appear here.');

    const outputArea = textarea({
      value: '',
      rows: 14,
      placeholder: 'Extracted text will appear here...',
      'aria-label': 'Extracted OCR text',
    });

    const statsLine = el('span', { class: 'studio__foot-status' }, 'Ready · 0 words');
    const statusRight = el('span', null, 'Local Tesseract WASM · zero files uploaded');

    function setProgress(pct, label) {
      progressWrap.hidden = false;
      progressBar.style.width = `${Math.max(0, Math.min(100, Math.round(pct)))}%`;
      progressText.textContent = label;
    }

    function drawPreview(canvas, words = []) {
      previewCanvas.hidden = false;
      previewNote.hidden = true;
      previewCanvas.width = canvas.width;
      previewCanvas.height = canvas.height;
      const g = previewCanvas.getContext('2d');
      g.drawImage(canvas, 0, 0);
      if (showBoxes && words.length) {
        g.strokeStyle = 'rgba(37, 99, 235, 0.72)';
        g.lineWidth = Math.max(1.5, Math.round(canvas.width / 550));
        for (const w of words) {
          const b = w.bbox;
          if (!b) continue;
          g.strokeRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
        }
      }
    }

    async function ensureWorker(targetLang) {
      if (activeWorker && activeWorkerLang === targetLang) return activeWorker;
      if (activeWorker) {
        await activeWorker.terminate().catch(() => {});
        activeWorker = null;
        activeWorkerLang = '';
      }
      setProgress(8, `Loading local OCR model (${targetLang})...`);
      const Tesseract = await getTesseract();
      activeWorker = await Tesseract.createWorker(targetLang, 1, {
        workerPath: assetUrl('assets/vendor/tesseract/worker.min.js'),
        corePath: assetUrl('assets/vendor/tesseract/tesseract-core-lstm.wasm.js'),
        langPath: assetUrl('assets/vendor/tesseract/lang'),
        workerBlobURL: false,
        logger: (m) => {
          if (m && typeof m.progress === 'number') {
            setProgress(Math.round(m.progress * 100), `${m.status || 'Recognizing'} (${Math.round(m.progress * 100)}%)`);
          }
        },
      });
      activeWorkerLang = targetLang;
      return activeWorker;
    }

    async function runOcr() {
      if (running || !sourceCanvases.length) return;
      running = true;
      lastWords = [];
      const t0 = performance.now();
      try {
        const worker = await ensureWorker(lang);
        const pageTexts = [];
        let confSum = 0;
        let confCount = 0;

        for (let idx = 0; idx < sourceCanvases.length; idx += 1) {
          const item = sourceCanvases[idx];
          const prep = preprocessCanvas(item.canvas, enhanceContrast);
          drawPreview(prep);
          setProgress((idx / sourceCanvases.length) * 100, `Reading ${item.label} (${idx + 1}/${sourceCanvases.length})...`);
          const result = await worker.recognize(prep);
          const text = String(result?.data?.text || '').trim();
          const words = result?.data?.words || [];
          if (idx === sourceCanvases.length - 1) {
            lastWords = words;
            drawPreview(prep, words);
          }
          if (typeof result?.data?.confidence === 'number') {
            confSum += result.data.confidence;
            confCount += 1;
          }
          pageTexts.push(sourceCanvases.length > 1 ? `--- ${item.label} ---\n${text}` : text);
        }

        const combined = pageTexts.join('\n\n').trim();
        outputArea.value = combined;
        const wordCount = combined ? combined.split(/\s+/).length : 0;
        const avgConf = confCount ? Math.round(confSum / confCount) : 0;
        const sec = ((performance.now() - t0) / 1000).toFixed(1);
        setProgress(100, `Done in ${sec}s · ${wordCount} words · avg confidence ${avgConf}%`);
        statsLine.textContent = `${wordCount} words · ${combined.length} chars · ${avgConf}% confidence · ${sec}s`;
        toast('OCR complete');
      } catch (err) {
        setProgress(0, `OCR error: ${err.message}`);
        toast(err.message || 'OCR failed.', 'error');
      } finally {
        running = false;
      }
    }

    async function loadFile(file) {
      sourceName = fileStem(file.name) || 'ocr-result';
      sourceCanvases = [];
      if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') {
        setProgress(5, `Rendering PDF pages from ${file.name}...`);
        const pdfjs = await getPdfJs();
        const bytes = new Uint8Array(await file.arrayBuffer());
        const doc = await pdfjs.getDocument({ data: bytes }).promise;
        const maxPages = Math.min(doc.numPages, 15);
        for (let p = 1; p <= maxPages; p += 1) {
          const page = await doc.getPage(p);
          const vp = page.getViewport({ scale: 2 });
          const c = document.createElement('canvas');
          c.width = Math.ceil(vp.width);
          c.height = Math.ceil(vp.height);
          await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
          sourceCanvases.push({ label: `Page ${p}`, canvas: c });
        }
        if (doc.numPages > maxPages) toast(`Processing first ${maxPages} of ${doc.numPages} PDF pages.`, 'warning');
      } else {
        const img = new Image();
        const url = URL.createObjectURL(file);
        try {
          await new Promise((resolve, reject) => {
            img.onload = resolve;
            img.onerror = () => reject(new Error(`Could not decode image ${file.name}.`));
            img.src = url;
          });
          const c = document.createElement('canvas');
          c.width = img.naturalWidth || img.width;
          c.height = img.naturalHeight || img.height;
          c.getContext('2d').drawImage(img, 0, 0);
          sourceCanvases.push({ label: file.name, canvas: c });
        } finally {
          URL.revokeObjectURL(url);
        }
      }
      if (sourceCanvases.length) {
        drawPreview(sourceCanvases[0].canvas);
        await runOcr();
      }
    }

    const onPaste = (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            loadFile(file);
            return;
          }
        }
      }
    };
    document.addEventListener('paste', onPaste);

    const drop = fileDrop({
      accept: 'image/*,.pdf,application/pdf',
      multiple: false,
      compact: true,
      label: 'Drop an image or scanned PDF (or press Ctrl+V to paste)',
      hint: 'PNG, JPG, WebP, or PDF up to 15 pages',
      buttonLabel: 'Choose image or PDF',
      onFiles: (files) => files.length && loadFile(files[0]),
    });

    const topBar = el('div', { class: 'studio__bar' },
      langSel,
      checkbox('High contrast', enhanceContrast, (on) => {
        enhanceContrast = on;
        if (sourceCanvases.length) drawPreview(preprocessCanvas(sourceCanvases[sourceCanvases.length - 1].canvas, enhanceContrast), lastWords);
      }),
      checkbox('Word boxes', showBoxes, (on) => {
        showBoxes = on;
        if (sourceCanvases.length) drawPreview(preprocessCanvas(sourceCanvases[sourceCanvases.length - 1].canvas, enhanceContrast), lastWords);
      }),
      button('Try sample', () => {
        sourceName = 'sample-receipt';
        sourceCanvases = [{ label: 'Sample Receipt', canvas: makeSampleImageCanvas() }];
        drawPreview(sourceCanvases[0].canvas);
        runOcr();
      }, { size: 'sm' }),
      el('span', { class: 'toolbar__spacer' }),
      button('Run OCR', runOcr, { size: 'sm', variant: 'primary', icon: 'play' }),
      button('Copy', () => (outputArea.value ? copyWithToast(outputArea.value) : toast('No text yet.', 'error')), { size: 'sm', icon: 'copy' }),
      button('TXT', () => (outputArea.value ? downloadText(outputArea.value, `${sourceName}.txt`, 'text/plain') : toast('No text yet.', 'error')), { size: 'sm', icon: 'download' }),
      button('Send to...', () => (outputArea.value ? openSendTextDialog(outputArea.value) : toast('No text yet.', 'error')), { size: 'sm', icon: 'arrowRight' }),
    );

    const ocrGrid = el('div', { class: 'ocr-grid' },
      el('section', { class: 'ocr-preview-pane', 'aria-label': 'Source preview' },
        drop,
        progressWrap,
        el('div', { class: 'ocr-canvas-box' }, previewNote, previewCanvas)),
      el('section', { class: 'ocr-output-pane', 'aria-label': 'Extracted text' },
        el('div', { class: 'latex-side-head' }, el('span', null, 'Extracted Text')),
        outputArea));

    const shell = el('div', { class: 'studio ocr-studio' },
      topBar,
      ocrGrid,
      el('div', { class: 'studio__foot' }, statsLine, statusRight));

    root.append(stack(shell));

    if (ctx.files && ctx.files.length) loadFile(ctx.files[0]);

    return () => {
      document.removeEventListener('paste', onPaste);
      if (activeWorker) {
        activeWorker.terminate().catch(() => {});
        activeWorker = null;
      }
    };
  },
};
