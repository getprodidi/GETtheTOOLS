// Social canvas makers with platform safe-area guides, Open Graph maker, DPI print & CSS viewport calculators.
import { el } from '../lib/dom.js';
import { formatNumber } from '../lib/format.js';
import { canvasToBlob, loadImage } from '../lib/imaging.js';
import { button, checkbox, colorInput, copyField, download, field, fileDrop, numberInput, select, slider, stack, stats, table, textInput } from '../ui.js';

function makeSocialCanvasTool({ w, h, label, defaultTitle, safeNote, guideFn }) {
  return {
    mount(root, ctx) {
      let photo = null;
      let bg1 = '#0f172a'; let bg2 = '#4338ca'; let fg = '#ffffff';
      let title = defaultTitle; let subtitle = 'Run locally inside your browser · 0 uploads';
      let dim = 38; let showGuide = true;

      const canvas = el('canvas', { class: 'preview-canvas' });
      const stage = el('div', { class: 'preview-stage' }, canvas);
      const titleIn = textInput(title, { 'aria-label': 'Headline', onInput: () => { title = titleIn.value; render(); } });
      const subIn = textInput(subtitle, { 'aria-label': 'Subtitle', onInput: () => { subtitle = subIn.value; render(); } });
      const bg1Pick = colorInput(bg1, ({ text, valid }) => { if (valid) { bg1 = text; render(); } });
      const bg2Pick = colorInput(bg2, ({ text, valid }) => { if (valid) { bg2 = text; render(); } });
      const fgPick = colorInput(fg, ({ text, valid }) => { if (valid) { fg = text; render(); } });
      const dimSlider = slider({ label: 'Photo overlay dim', min: 0, max: 85, step: 5, value: dim, format: (v) => `${v}%`, onInput: (v) => { dim = v; render(); } });
      const guideCheck = checkbox(`Preview safe-area guide (${safeNote})`, showGuide, (v) => { showGuide = v; render(); });

      function wrap(c, text, maxW, maxLines) {
        const words = String(text || '').split(/\s+/).filter(Boolean);
        const lines = []; let cur = '';
        for (const wd of words) {
          const cand = cur ? `${cur} ${wd}` : wd;
          if (c.measureText(cand).width <= maxW) cur = cand;
          else { if (cur) lines.push(cur); cur = wd; if (lines.length >= maxLines - 1) break; }
        }
        if (cur && lines.length < maxLines) lines.push(cur);
        return lines;
      }

      function paintScene(drawGuides) {
        canvas.width = w; canvas.height = h;
        const c = canvas.getContext('2d');
        const g = c.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, bg1); g.addColorStop(1, bg2);
        c.fillStyle = g; c.fillRect(0, 0, w, h);

        if (photo) {
          const s = Math.max(w / photo.width, h / photo.height);
          const dw = photo.width * s; const dh = photo.height * s;
          c.drawImage(photo.source ?? photo, (w - dw) / 2, (h - dh) / 2, dw, dh);
          if (dim > 0) { c.fillStyle = `rgba(0,0,0,${dim / 100})`; c.fillRect(0, 0, w, h); }
        }

        const base = Math.min(w, h);
        const tSize = Math.max(22, Math.round(base * 0.082));
        c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.font = `700 ${tSize}px sans-serif`;
        const lines = wrap(c, title, w * 0.78, 3);
        const lh = tSize * 1.2;
        const startY = h / 2 - ((lines.length - 1) * lh) / 2 - (subtitle ? tSize * 0.35 : 0);
        lines.forEach((ln, idx) => c.fillText(ln, w / 2, startY + idx * lh));
        if (subtitle) {
          c.font = `500 ${Math.round(tSize * 0.45)}px sans-serif`;
          c.globalAlpha = 0.88;
          c.fillText(subtitle, w / 2, startY + lines.length * lh + tSize * 0.25);
          c.globalAlpha = 1;
        }
        if (drawGuides && guideFn) guideFn(c, w, h);
      }

      const render = () => paintScene(showGuide);

      async function savePng() {
        paintScene(false);
        download(await canvasToBlob(canvas, 'image/png', 1), `${label}-${w}x${h}.png`);
        paintScene(showGuide);
      }

      async function openBg(file) {
        if (!file) return;
        photo?.close?.();
        photo = await loadImage(file);
        render();
      }

      root.append(stack(
        fileDrop({ accept: 'image/*', label: 'Optional background photo (or use gradient)', onFiles: ([f]) => f && openBg(f) }).el,
        el('div', { class: 'options' },
          el('div', { class: 'grid-2' }, field('Headline text', titleIn), field('Subtitle / Handle', subIn)),
          el('div', { class: 'grid-3' }, field('Gradient start', bg1Pick.el), field('Gradient end', bg2Pick.el), field('Text color', fgPick.el)),
          dimSlider,
          guideCheck,
          el('div', { class: 'toolbar' },
            button(`Download ${w}x${h} PNG`, savePng, { variant: 'primary', icon: 'download' }),
            button('Clear photo', () => { photo?.close?.(); photo = null; render(); }, { size: 'sm' }))),
        el('p', { class: 'tool-status is-ok' }, `Canvas locked at ${w} × ${h} px (${safeNote}).`),
        stage,
      ));
      if (ctx.files?.[0]) openBg(ctx.files[0]);
      else render();
    },
  };
}

export const instagramPostImage = makeSocialCanvasTool({ w: 1080, h: 1080, label: 'ig-post', defaultTitle: 'Square Highlight Card', safeNote: '1:1 Feed Post', guideFn: (c, w, h) => { c.strokeStyle = 'rgba(255,255,255,0.45)'; c.setLineDash([8, 6]); c.lineWidth = 2; c.strokeRect(54, 54, w - 108, h - 108); c.setLineDash([]); } });
export const instagramStoryImage = makeSocialCanvasTool({ w: 1080, h: 1920, label: 'ig-story', defaultTitle: 'Story Feature Update', safeNote: 'Top/Bottom 250px UI Safe Zone', guideFn: (c, w, h) => { c.fillStyle = 'rgba(239,68,68,0.22)'; c.fillRect(0, 0, w, 250); c.fillRect(0, h - 250, w, 250); } });
export const xPostImage = makeSocialCanvasTool({ w: 1600, h: 900, label: 'x-post', defaultTitle: 'Clean 16:9 In-Feed Card', safeNote: '16:9 Timeline Ratio', guideFn: (c, w, h) => { c.strokeStyle = 'rgba(255,255,255,0.45)'; c.strokeRect(64, 48, w - 128, h - 96); } });
export const xHeaderImage = makeSocialCanvasTool({ w: 1500, h: 500, label: 'x-header', defaultTitle: 'Profile Header Banner', safeNote: 'Bottom-left avatar overlap zone', guideFn: (c) => { c.fillStyle = 'rgba(239,68,68,0.32)'; c.beginPath(); c.arc(170, 440, 120, 0, Math.PI * 2); c.fill(); } });
export const linkedinPostImage = makeSocialCanvasTool({ w: 1200, h: 627, label: 'linkedin-post', defaultTitle: 'Article & Feed Preview', safeNote: '1.91:1 LinkedIn Feed', guideFn: (c, w, h) => { c.strokeStyle = 'rgba(255,255,255,0.4)'; c.strokeRect(48, 48, w - 96, h - 96); } });
export const linkedinBannerImage = makeSocialCanvasTool({ w: 1584, h: 396, label: 'linkedin-banner', defaultTitle: 'Engineering & Product Studio', safeNote: 'Profile photo covers bottom-left', guideFn: (c) => { c.fillStyle = 'rgba(239,68,68,0.32)'; c.beginPath(); c.arc(190, 340, 130, 0, Math.PI * 2); c.fill(); } });
export const youtubeThumbnailImage = makeSocialCanvasTool({ w: 1280, h: 720, label: 'yt-thumb', defaultTitle: 'HOW IT WORKS LOCALLY', safeNote: 'Bottom-right timestamp overlay area', guideFn: (c, w, h) => { c.fillStyle = 'rgba(239,68,68,0.35)'; c.fillRect(w - 220, h - 90, 200, 70); } });
export const youtubeBannerImage = makeSocialCanvasTool({ w: 2560, h: 1440, label: 'yt-banner', defaultTitle: 'Channel Art Studio', safeNote: 'Center 1546x423 all-device safe zone', guideFn: (c, w, h) => { c.strokeStyle = '#fbbf24'; c.lineWidth = 4; c.strokeRect((w - 1546) / 2, (h - 423) / 2, 1546, 423); } });
export const ogImageMaker = makeSocialCanvasTool({ w: 1200, h: 630, label: 'og-preview', defaultTitle: 'Open Graph Link Card', safeNote: '1200x630 Open Graph Standard', guideFn: (c, w, h) => { c.strokeStyle = 'rgba(255,255,255,0.35)'; c.strokeRect(48, 48, w - 96, h - 96); } });

export const dpiCalculator = {
  mount(root) {
    const pxWIn = numberInput(2400, { min: 1, step: 10, onInput: calc });
    const pxHIn = numberInput(3000, { min: 1, step: 10, onInput: calc });
    const dpiIn = numberInput(300, { min: 36, max: 2400, step: 1, onInput: calc });
    const statSlot = el('div');
    const tableSlot = el('div');

    function calc() {
      const pw = Math.max(1, Number(pxWIn.value) || 2400);
      const ph = Math.max(1, Number(pxHIn.value) || 3000);
      const dpi = Math.max(1, Number(dpiIn.value) || 300);
      const wIn = pw / dpi; const hIn = ph / dpi;
      statSlot.replaceChildren(stats([
        ['Print size (inches)', `${formatNumber(wIn, 2)} x ${formatNumber(hIn, 2)} in`],
        ['Print size (cm / mm)', `${formatNumber(wIn * 2.54, 1)} x ${formatNumber(hIn * 2.54, 1)} cm`],
        ['Megapixels', `${((pw * ph) / 1e6).toFixed(2)} MP`],
        ['Viewing quality @ 300 DPI', dpi >= 300 ? 'Sharp photo print' : dpi >= 150 ? 'Good poster/banner' : 'Low-res draft'],
      ]));
      const standards = [['4 x 6 in (Photo)', 4, 6], ['5 x 7 in', 5, 7], ['8 x 10 in', 8, 10], ['A4 (8.27 x 11.69 in)', 8.27, 11.69], ['A3 (11.69 x 16.54 in)', 11.69, 16.54]];
      tableSlot.replaceChildren(table(['Standard Print', 'Size @ DPI (px)', 'Fits current pixels?'], standards.map(([nm, iw, ih]) => {
        const reqW = Math.round(iw * dpi); const reqH = Math.round(ih * dpi);
        const fits = (pw >= reqW && ph >= reqH) || (pw >= reqH && ph >= reqW);
        return [nm, `${reqW} x ${reqH}`, fits ? 'Yes' : 'No (needs more px)'];
      })));
    }
    root.append(stack(el('div', { class: 'options' }, el('div', { class: 'grid-3' }, field('Width (px)', pxWIn), field('Height (px)', pxHIn), field('Target DPI / PPI', dpiIn))), statSlot, tableSlot));
    calc();
  },
};

export const viewportCalculator = {
  mount(root) {
    const pxIn = numberInput(24, { min: 0, step: 1, onInput: calc });
    const vwIn = numberInput(1440, { min: 200, max: 7680, step: 10, onInput: calc });
    const vhIn = numberInput(900, { min: 200, max: 4320, step: 10, onInput: calc });
    const statSlot = el('div');
    const vwField = copyField('CSS vw value');
    const vhField = copyField('CSS vh value');

    function calc() {
      const px = Math.max(0, Number(pxIn.value) || 0);
      const vw = Math.max(1, Number(vwIn.value) || 1440);
      const vh = Math.max(1, Number(vhIn.value) || 900);
      const vmin = Math.min(vw, vh); const vmax = Math.max(vw, vh);
      const rVw = `${((px / vw) * 100).toFixed(4)}vw`;
      const rVh = `${((px / vh) * 100).toFixed(4)}vh`;
      statSlot.replaceChildren(stats([
        ['vw (width %)', rVw],
        ['vh (height %)', rVh],
        ['vmin', `${((px / vmin) * 100).toFixed(4)}vmin`],
        ['vmax', `${((px / vmax) * 100).toFixed(4)}vmax`],
      ]));
      vwField.set(rVw); vhField.set(rVh);
    }
    root.append(stack(el('div', { class: 'options' }, el('div', { class: 'grid-3' }, field('Size in pixels (px)', pxIn), field('Viewport width (px)', vwIn), field('Viewport height (px)', vhIn))), statSlot, vwField.el, vhField.el));
    calc();
  },
};
