// Pure-JS math and layout helpers for ID photos and 300 DPI print sheets.

export const ID_PHOTO_PRESETS = [
  { id: '3x4', label: '3 x 4 cm (Indonesia ID)', widthMm: 30, heightMm: 40 },
  { id: '4x6', label: '4 x 6 cm (Official / Visa)', widthMm: 40, heightMm: 60 },
  { id: '2x3', label: '2 x 3 cm (Small ID)', widthMm: 20, heightMm: 30 },
  { id: 'passport', label: 'Passport 35 x 45 mm', widthMm: 35, heightMm: 45 },
  { id: 'us-visa', label: 'US / India Visa 2 x 2 in', widthMm: 50.8, heightMm: 50.8 },
  { id: 'custom', label: 'Custom size (mm)', widthMm: 35, heightMm: 45 },
];

export const SHEET_SIZES = [
  { id: '4r', label: '4R Photo (102 x 152 mm)', widthMm: 101.6, heightMm: 152.4 },
  { id: 'a4', label: 'A4 Sheet (210 x 297 mm)', widthMm: 210, heightMm: 297 },
  { id: 'single', label: 'Single Cropped Photo', widthMm: 0, heightMm: 0 },
];

export const BG_COLORS = [
  { id: 'keep', label: 'Keep original', hex: '' },
  { id: 'red', label: 'Pass Red (#d32f2f)', hex: '#d32f2f' },
  { id: 'blue', label: 'Official Blue (#0b57d0)', hex: '#0b57d0' },
  { id: 'white', label: 'Passport White (#ffffff)', hex: '#ffffff' },
  { id: 'light', label: 'Studio Gray (#f1f5f9)', hex: '#f1f5f9' },
  { id: 'custom', label: 'Custom color', hex: '#d32f2f' },
];

export const mmToPx = (mm, dpi = 300) => Math.max(1, Math.round((Number(mm) / 25.4) * dpi));
export const mmToPt = (mm) => (Number(mm) * 72) / 25.4;

/** Computes the centered cover crop source rectangle inside an image given pan (-1..1) and zoom (>=1). */
export function computeIdCropRect(imgW, imgH, targetAspect, { zoom = 1, panX = 0, panY = 0 } = {}) {
  const safeZoom = Math.max(1, Math.min(4, Number(zoom) || 1));
  const srcAspect = imgW / imgH;
  let baseW, baseH;
  if (srcAspect > targetAspect) {
    baseH = imgH;
    baseW = imgH * targetAspect;
  } else {
    baseW = imgW;
    baseH = imgW / targetAspect;
  }
  const cropW = baseW / safeZoom;
  const cropH = baseH / safeZoom;
  const slackX = Math.max(0, (imgW - cropW) / 2);
  const slackY = Math.max(0, (imgH - cropH) / 2);
  const sx = Math.max(0, Math.min(imgW - cropW, (imgW - cropW) / 2 - (Number(panX) || 0) * slackX));
  const sy = Math.max(0, Math.min(imgH - cropH, (imgH - cropH) / 2 - (Number(panY) || 0) * slackY));
  return { sx, sy, sw: cropW, sh: cropH };
}

/** Computes an auto-centered tile grid (and rotated orientation if it fits more photos) on a print sheet. */
export function computePrintSheetLayout({ photoWmm, photoHmm, sheetWmm, sheetHmm, gapMm = 4, marginMm = 6, dpi = 300 }) {
  const tryOrient = (sW, sH) => {
    const usableW = Math.max(1, sW - marginMm * 2);
    const usableH = Math.max(1, sH - marginMm * 2);
    const cols = Math.max(0, Math.floor((usableW + gapMm) / (photoWmm + gapMm)));
    const rows = Math.max(0, Math.floor((usableH + gapMm) / (photoHmm + gapMm)));
    return { sW, sH, cols, rows, count: cols * rows };
  };
  const normal = tryOrient(sheetWmm, sheetHmm);
  const rotated = tryOrient(sheetHmm, sheetWmm);
  const best = rotated.count > normal.count ? rotated : normal;
  const cellW = mmToPx(photoWmm, dpi);
  const cellH = mmToPx(photoHmm, dpi);
  const gapPx = Math.round((gapMm / 25.4) * dpi);
  const sheetWpx = mmToPx(best.sW, dpi);
  const sheetHpx = mmToPx(best.sH, dpi);
  const gridW = best.cols * cellW + Math.max(0, best.cols - 1) * gapPx;
  const gridH = best.rows * cellH + Math.max(0, best.rows - 1) * gapPx;
  const startX = Math.round((sheetWpx - gridW) / 2);
  const startY = Math.round((sheetHpx - gridH) / 2);

  const slots = [];
  for (let r = 0; r < best.rows; r += 1) {
    for (let c = 0; c < best.cols; c += 1) {
      slots.push({
        x: startX + c * (cellW + gapPx),
        y: startY + r * (cellH + gapPx),
        w: cellW,
        h: cellH,
      });
    }
  }
  return {
    sheetWmm: best.sW,
    sheetHmm: best.sH,
    sheetWpx,
    sheetHpx,
    cellW,
    cellH,
    cols: best.cols,
    rows: best.rows,
    count: best.count,
    slots,
  };
}
