import { openSendFilesDialog } from '../app/chain.js';
import { formatHex, parseColor } from '../lib/color.js';
import { el } from '../lib/dom.js';
import { clamp, fileStem } from '../lib/format.js';
import { canvasToBlob, drawToCanvas, loadImage, makeCanvas } from '../lib/imaging.js';
import { busy, button, download, field, fileDrop, notice, segmented, select, slider, stack, textarea } from '../ui.js';

// Machado et al. (2009) severity-1.0 color vision deficiency matrices in linear sRGB.
const CVD_MATRICES = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.011820, 0.042940, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.303900],
  ],
  achromatopsia: [
    [0.2126, 0.7152, 0.0722],
    [0.2126, 0.7152, 0.0722],
    [0.2126, 0.7152, 0.0722],
  ],
};

const toLinear = (c) => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

const toSrgbByte = (lin) => {
  const c = clamp(lin, 0, 1);
  const s = c <= 0.0031308 ? c * 12.92 : 1.055 * (c ** (1 / 2.4)) - 0.055;
  return Math.round(clamp(s * 255, 0, 255));
};

function blendedMatrix(kind, severityPct) {
  const target = CVD_MATRICES[kind] || CVD_MATRICES.deuteranopia;
  const t = clamp(severityPct / 100, 0, 1);
  return [
    [(1 - t) + t * target[0][0], t * target[0][1], t * target[0][2]],
    [t * target[1][0], (1 - t) + t * target[1][1], t * target[1][2]],
    [t * target[2][0], t * target[2][1], (1 - t) + t * target[2][2]],
  ];
}

function simulateRgb(r, g, b, m) {
  const lr = toLinear(r);
  const lg = toLinear(g);
  const lb = toLinear(b);
  return [
    toSrgbByte(m[0][0] * lr + m[0][1] * lg + m[0][2] * lb),
    toSrgbByte(m[1][0] * lr + m[1][1] * lg + m[1][2] * lb),
    toSrgbByte(m[2][0] * lr + m[2][1] * lg + m[2][2] * lb),
  ];
}

const SAMPLE_PALETTE = '#dc2626\n#16a34a\n#2563eb\n#f59e0b\n#9333ea\n#0a0a0a\n#fafafa';

export default {
  mount(root, ctx) {
    let sourceImg = null;
    let sourceName = 'sample.png';
    const state = { tab: 'picture', deficiency: 'deuteranopia', severity: 100 };

    const defSel = select([
      ['deuteranopia', 'Deuteranopia (red-green, green weakness)'],
      ['protanopia', 'Protanopia (red-green, red weakness)'],
      ['tritanopia', 'Tritanopia (blue-yellow)'],
      ['achromatopsia', 'Achromatopsia (no color)'],
    ], state.deficiency, (v) => { state.deficiency = v; render(); });

    const sevSlider = slider({ label: 'Severity', min: 0, max: 100, step: 5, value: state.severity, format: (v) => `${v}%`, onInput: (v) => { state.severity = v; render(); } });

    const origCanvas = el('canvas', { style: { maxWidth: '100%', height: 'auto', borderRadius: 'var(--r-s)', border: '1px solid var(--line)' }, 'aria-label': 'Original image' });
    const simCanvas = el('canvas', { style: { maxWidth: '100%', height: 'auto', borderRadius: 'var(--r-s)', border: '1px solid var(--line-strong)' }, 'aria-label': 'Simulated image' });
    const saveBtn = button('Download simulated PNG', saveImage, { variant: 'primary', icon: 'download' });
    const sendBtn = button('Send to tool', sendImage, { icon: 'arrowRight' });
    const warnSlot = el('div');

    const drop = fileDrop({
      accept: 'image/*', multiple: false, compact: true,
      label: 'Drop a picture or UI screenshot here',
      onFiles: ([file]) => loadPicture(file),
    });

    const picPane = stack(
      drop.el,
      el('div', { class: 'toolbar' },
        button('Load color test chart', loadSampleChart),
        saveBtn,
        sendBtn),
      warnSlot,
      el('div', { class: 'grid-2' },
        field('Original', el('div', { class: 'preview-stage' }, origCanvas)),
        field('Simulated', el('div', { class: 'preview-stage' }, simCanvas))),
    );

    const paletteIn = textarea({ value: SAMPLE_PALETTE, rows: 5, mono: true, placeholder: 'One color per line (#hex, rgb(), hsl(), or CSS name)', onInput: render });
    const paletteGrid = el('div', { class: 'swatches' });
    const palPane = stack(
      field('Palette colors (one per line or comma)', paletteIn),
      paletteGrid,
    );
    palPane.hidden = true;

    const tabSeg = segmented('cvd-tab', [['picture', 'Picture preview'], ['palette', 'Palette swatches']], state.tab, (v) => {
      state.tab = v;
      picPane.hidden = v !== 'picture';
      palPane.hidden = v !== 'palette';
      render();
    }, { label: 'Source' });

    function paintSimulationCanvas() {
      if (!sourceImg) return;
      const preview = drawToCanvas(sourceImg.source, sourceImg.width, sourceImg.height, { maxWidth: 680 });
      origCanvas.width = preview.width;
      origCanvas.height = preview.height;
      origCanvas.getContext('2d').drawImage(preview, 0, 0);

      simCanvas.width = preview.width;
      simCanvas.height = preview.height;
      const sctx = simCanvas.getContext('2d');
      sctx.drawImage(preview, 0, 0);
      const imgData = sctx.getImageData(0, 0, simCanvas.width, simCanvas.height);
      const d = imgData.data;
      const m = blendedMatrix(state.deficiency, state.severity);
      for (let i = 0; i < d.length; i += 4) {
        const [r, g, b] = simulateRgb(d[i], d[i + 1], d[i + 2], m);
        d[i] = r; d[i + 1] = g; d[i + 2] = b;
      }
      sctx.putImageData(imgData, 0, 0);
      saveBtn.disabled = false;
      sendBtn.disabled = false;
    }

    function paintPalette() {
      const tokens = paletteIn.value.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);
      const m = blendedMatrix(state.deficiency, state.severity);
      const cards = [];
      for (const tok of tokens) {
        const parsed = parseColor(tok);
        if (!parsed) continue;
        const origHex = formatHex({ ...parsed, a: 1 });
        const [sr, sg, sb] = simulateRgb(parsed.r, parsed.g, parsed.b, m);
        const simHex = formatHex({ r: sr, g: sg, b: sb, a: 1 });
        cards.push(el('div', { class: 'swatch-card' },
          el('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px' } },
            el('div', { class: 'swatch-card__color', style: { background: origHex }, title: `Original ${origHex}` }),
            el('div', { class: 'swatch-card__color', style: { background: simHex }, title: `Simulated ${simHex}` })),
          el('span', { class: 'swatch-card__hex' }, simHex),
          el('span', { class: 'swatch-card__meta' }, `from ${origHex}`)));
      }
      paletteGrid.replaceChildren(...(cards.length ? cards : [el('p', { class: 'empty' }, 'Enter at least one valid color above.')]));
    }

    function render() {
      if (state.tab === 'picture') paintSimulationCanvas();
      else paintPalette();
    }

    async function loadPicture(file) {
      warnSlot.replaceChildren();
      try {
        const loaded = await loadImage(file);
        sourceImg?.close();
        sourceImg = loaded;
        sourceName = file.name;
        render();
      } catch (err) {
        warnSlot.replaceChildren(notice(err.message, 'error'));
      }
    }

    function loadSampleChart() {
      const c = makeCanvas(560, 240);
      const x = c.getContext('2d');
      x.fillStyle = '#171717';
      x.fillRect(0, 0, 560, 240);
      const cols = ['#ef4444', '#22c55e', '#3b82f6', '#eab308', '#a855f7', '#ec4899'];
      cols.forEach((hex, idx) => {
        x.fillStyle = hex;
        x.fillRect(20 + idx * 88, 28, 76, 130);
        x.fillStyle = '#ffffff';
        x.font = 'bold 14px sans-serif';
        x.fillText(hex, 24 + idx * 88, 184);
      });
      sourceImg?.close();
      sourceImg = { source: c, width: 560, height: 240, close() {} };
      sourceName = 'color-chart.png';
      render();
    }

    async function exportFullCanvasBlob() {
      const full = makeCanvas(sourceImg.width, sourceImg.height);
      const ctx2d = full.getContext('2d');
      ctx2d.drawImage(sourceImg.source, 0, 0);
      const data = ctx2d.getImageData(0, 0, full.width, full.height);
      const m = blendedMatrix(state.deficiency, state.severity);
      for (let i = 0; i < data.data.length; i += 4) {
        const [r, g, b] = simulateRgb(data.data[i], data.data[i + 1], data.data[i + 2], m);
        data.data[i] = r; data.data[i + 1] = g; data.data[i + 2] = b;
      }
      ctx2d.putImageData(data, 0, 0);
      const blob = await canvasToBlob(full, 'image/png');
      const name = `${fileStem(sourceName)}-${state.deficiency}.png`;
      return { blob, name };
    }

    async function saveImage() {
      if (!sourceImg) return;
      await busy(saveBtn, async () => {
        const { blob, name } = await exportFullCanvasBlob();
        download(blob, name);
      });
    }

    async function sendImage() {
      if (!sourceImg) return;
      await busy(sendBtn, async () => {
        const { blob, name } = await exportFullCanvasBlob();
        openSendFilesDialog([new File([blob], name, { type: 'image/png' })]);
      });
    }

    ctx.onCleanup(() => sourceImg?.close());

    root.append(stack(
      tabSeg,
      el('div', { class: 'options' },
        field('Color vision type', defSel),
        sevSlider),
      picPane,
      palPane,
    ));

    if (ctx.files.length) loadPicture(ctx.files[0]);
    else loadSampleChart();
  },
};
