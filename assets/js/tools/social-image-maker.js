import { el } from '../lib/dom.js';
import { wrapLines } from '../lib/batch-01-imagekit.js';
import { FORMATS, encodeCanvas, loadImage, supportsWebp } from '../lib/imaging.js';
import { button, checkbox, colorInput, download, field, fileDrop, select, slider, stack, textInput } from '../ui.js';

const PRESETS = [
  ['ig-post', 'Instagram Post (1080 × 1080)', 1080, 1080, { safePad: 90 }],
  ['ig-story', 'Instagram Story / Reels (1080 × 1920)', 1080, 1920, { safeTop: 250, safeBot: 320 }],
  ['x-post', 'X / Twitter Post (1600 × 900)', 1600, 900, { safePad: 64 }],
  ['x-header', 'X / Twitter Header (1500 × 500)', 1500, 500, { avatarBottomLeft: true }],
  ['li-post', 'LinkedIn Post / Cover (1200 × 627)', 1200, 627, { safePad: 60 }],
  ['li-banner', 'LinkedIn Banner (1584 × 396)', 1584, 396, { avatarBottomLeft: true }],
  ['yt-thumb', 'YouTube Thumbnail (1280 × 720)', 1280, 720, { safePad: 56 }],
  ['yt-banner', 'YouTube Channel Art (2560 × 1440)', 2560, 1440, { ytCenter: [1546, 423] }],
  ['og-card', 'Open Graph Link Image (1200 × 630)', 1200, 630, { safePad: 64 }],
];

export default {
  mount(root, ctx) {
    let photo = null;
    const state = {
      preset: 'ig-post',
      title: 'Local-first tools for modern creators',
      subtitle: 'Zero server uploads · Open source architecture',
      bgA: '#111827',
      bgB: '#312e81',
      fg: '#ffffff',
      photoDim: 45,
      showGuides: true,
    };

    const presetSel = select(PRESETS.map(([k, lbl]) => [k, lbl]), state.preset, (v) => { state.preset = v; redraw(state.showGuides); });
    const titleIn = textInput(state.title, { onInput: () => { state.title = titleIn.value; redraw(state.showGuides); }, 'aria-label': 'Headline text' });
    const subIn = textInput(state.subtitle, { onInput: () => { state.subtitle = subIn.value; redraw(state.showGuides); }, 'aria-label': 'Subtitle text' });
    const bgAPick = colorInput(state.bgA, ({ text, valid }) => { if (valid) { state.bgA = text; redraw(state.showGuides); } });
    const bgBPick = colorInput(state.bgB, ({ text, valid }) => { if (valid) { state.bgB = text; redraw(state.showGuides); } });
    const fgPick = colorInput(state.fg, ({ text, valid }) => { if (valid) { state.fg = text; redraw(state.showGuides); } });
    const dimSlider = slider({ label: 'Photo dim overlay', min: 0, max: 85, value: state.photoDim, format: (v) => `${v}%`, onInput: (v) => { state.photoDim = v; redraw(state.showGuides); } });
    const guidesBox = checkbox('Show platform safe-zone overlay in preview (hidden on download)', state.showGuides, (v) => { state.showGuides = v; redraw(v); });

    const canvas = el('canvas', { class: 'preview-canvas' });
    const stage = el('div', { class: 'preview-stage' }, canvas);
    const fmts = [['png', 'PNG'], ['jpeg', 'JPEG']];
    if (supportsWebp()) fmts.push(['webp', 'WebP']);
    const fmtSel = select(fmts, 'png');
    const saveBtn = button('Download image', saveOut, { variant: 'primary', icon: 'download' });
    const clearPhotoBtn = button('Remove photo', () => { photo?.close?.(); photo = null; redraw(state.showGuides); });

    function redraw(withGuides) {
      const [, , w, h, rule] = PRESETS.find(([k]) => k === state.preset) || PRESETS[0];
      canvas.width = w;
      canvas.height = h;
      const c = canvas.getContext('2d');

      const grad = c.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, state.bgA);
      grad.addColorStop(1, state.bgB);
      c.fillStyle = grad;
      c.fillRect(0, 0, w, h);

      if (photo) {
        const s = Math.max(w / photo.width, h / photo.height);
        const dw = photo.width * s;
        const dh = photo.height * s;
        c.drawImage(photo.source ?? photo, (w - dw) / 2, (h - dh) / 2, dw, dh);
        if (state.photoDim > 0) {
          c.fillStyle = `rgba(0,0,0,${state.photoDim / 100})`;
          c.fillRect(0, 0, w, h);
        }
      }

      const base = Math.min(w, h);
      const tSize = Math.max(28, Math.round(base * 0.085));
      const sSize = Math.max(16, Math.round(base * 0.038));
      const maxW = Math.max(200, w * 0.8);

      c.fillStyle = state.fg;
      c.textAlign = 'center';
      c.textBaseline = 'middle';

      c.font = `700 ${tSize}px sans-serif`;
      const lines = state.title.trim() ? wrapLines(c, state.title.trim(), maxW).slice(0, 4) : [];
      const lineH = tSize * 1.18;
      const blockH = lines.length * lineH + (state.subtitle.trim() ? sSize * 2.2 : 0);
      let curY = h / 2 - blockH / 2 + lineH / 2;

      for (const l of lines) {
        c.fillText(l, w / 2, curY);
        curY += lineH;
      }
      if (state.subtitle.trim()) {
        c.globalAlpha = 0.85;
        c.font = `500 ${sSize}px sans-serif`;
        c.fillText(state.subtitle.trim(), w / 2, curY + sSize * 0.6);
        c.globalAlpha = 1;
      }

      if (withGuides) {
        c.save();
        c.strokeStyle = 'rgba(255, 255, 255, 0.72)';
        c.lineWidth = Math.max(2, Math.round(w / 450));
        c.setLineDash([10, 8]);
        if (rule.safePad) {
          const p = rule.safePad;
          c.strokeRect(p, p, w - p * 2, h - p * 2);
        } else if (rule.safeTop) {
          c.strokeRect(48, rule.safeTop, w - 96, h - rule.safeTop - rule.safeBot);
        } else if (rule.avatarBottomLeft) {
          c.beginPath();
          c.arc(Math.round(w * 0.12), h - Math.round(h * 0.14), Math.round(h * 0.28), 0, Math.PI * 2);
          c.stroke();
        } else if (rule.ytCenter) {
          const [sw, sh] = rule.ytCenter;
          c.strokeRect((w - sw) / 2, (h - sh) / 2, sw, sh);
        }
        c.restore();
      }
      clearPhotoBtn.disabled = !photo;
    }

    async function saveOut() {
      redraw(false);
      const fmt = fmtSel.value;
      const blob = await encodeCanvas(canvas, { format: fmt, quality: 0.92 });
      download(blob, `${state.preset}.${FORMATS[fmt].ext}`);
      redraw(state.showGuides);
    }

    const drop = fileDrop({
      accept: 'image/*', multiple: false, compact: true, label: 'Optional: drop a background photo',
      onFiles: async ([f]) => { photo?.close?.(); photo = await loadImage(f); redraw(state.showGuides); },
    });

    root.append(stack(
      drop.el,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Canvas & copy'),
        field('Platform size preset', presetSel),
        el('div', { class: 'grid-2' }, field('Headline', titleIn), field('Subtitle', subIn)),
        el('div', { class: 'grid-3' }, field('Gradient start', bgAPick.el), field('Gradient end', bgBPick.el), field('Text color', fgPick.el)),
        dimSlider,
        guidesBox),
      el('div', { class: 'toolbar' }, field('Format', fmtSel), saveBtn, clearPhotoBtn),
      stage,
    ));

    if (ctx.files?.[0]) loadImage(ctx.files[0]).then((im) => { photo = im; redraw(state.showGuides); });
    else redraw(state.showGuides);

    return () => photo?.close?.();
  },
};
