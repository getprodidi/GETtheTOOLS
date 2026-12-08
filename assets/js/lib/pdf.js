// The two PDF engines, loaded on first use: pdf-lib edits documents, pdf.js draws pages.
import { assetUrl, importVendor, loadScript } from './vendor.js';

let pdfLibPromise = null;
let pdfJsPromise = null;

const retry = (cache, err) => {
  // A failed load is not cached, so the next attempt starts clean.
  if (cache === 'lib') pdfLibPromise = null;
  else pdfJsPromise = null;
  throw err;
};

export function getPdfLib() {
  pdfLibPromise ??= loadScript('assets/vendor/pdf/pdf-lib.min.js')
    .then(() => {
      if (!globalThis.PDFLib) throw new Error('The PDF engine did not load. Check that the vendor folder is present.');
      return globalThis.PDFLib;
    })
    .catch((err) => retry('lib', err));
  return pdfLibPromise;
}

export function getPdfJs() {
  pdfJsPromise ??= importVendor('pdf/pdf.min.mjs')
    .then((module) => {
      module.GlobalWorkerOptions.workerSrc = assetUrl('assets/vendor/pdf/pdf.worker.min.mjs');
      return module;
    })
    .catch((err) => retry('js', err));
  return pdfJsPromise;
}

/** Opens a PDF for both editing (reader) and drawing (viewer). */
export async function openPdf(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const [PDFLib, pdfjs] = await Promise.all([getPdfLib(), getPdfJs()]);
  const unreadable = `${file.name} could not be read. It may be damaged or password-protected.`;

  let reader;
  try {
    reader = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
  } catch {
    throw new Error(unreadable);
  }

  let viewer;
  try {
    viewer = await pdfjs.getDocument({ data: bytes }).promise;
  } catch {
    throw new Error(unreadable);
  }

  return { file, name: file.name, bytes, reader, viewer, pageCount: reader.getPageCount() };
}

/**
 * Draws one page onto a canvas. Give either maxWidth (in CSS pixels, drawn sharply for the
 * screen) or an exact scale, where 1 is the page's size in PDF points.
 */
export async function renderPage(pdf, pageNumber, { maxWidth, scale } = {}) {
  const page = await pdf.viewer.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const ratio = scale ?? (maxWidth * Math.min(window.devicePixelRatio || 1, 2)) / base.width;
  const viewport = page.getViewport({ scale: ratio });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  if (maxWidth) {
    canvas.style.width = `${maxWidth}px`;
    canvas.style.height = 'auto';
  }
  const context = canvas.getContext('2d');
  await page.render({ canvasContext: context, canvasParams: { canvasContext: context }, viewport }).promise;
  return canvas;
}

export const pdfBlob = async (reader) => new Blob([await reader.save()], { type: 'application/pdf' });

export const pdfName = (original, suffix) => {
  const stem = String(original).replace(/\.pdf$/i, '');
  return `${stem}-${suffix}.pdf`;
};
