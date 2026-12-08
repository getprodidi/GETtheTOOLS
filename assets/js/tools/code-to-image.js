import { el } from '../lib/dom.js';
import { highlight, LANGUAGES, THEMES } from '../lib/batch14-highlight.js';
import { clamp, debounce, escapeHtml as esc } from '../lib/format.js';
import { makeCanvas } from '../lib/imaging.js';
import { GRADIENT_PRESETS, SOLID_PRESETS } from '../lib/studio-core.js';
import { buildZoomBar, openStudioExportDialog } from '../lib/studio-ui.js';
import {
  button, checkbox, colorInput, downloadText, field, icon, pickFiles,
  segmented, select, slider, stack, textInput, textarea,
} from '../ui.js';

const FONT_STACK = '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
const MAX_LINES = 150;
const LINE_HEIGHT = 1.55;

const SAMPLE = `function debounce(fn, wait = 200) {
  let timer = null;

  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

const save = debounce(() => {
  console.log('saved locally');
}, 300);
`;

const RAIL_TOOLS = [
  { id: 'code', label: 'Code & language', icon: 'code' },
  { id: 'theme', label: 'Theme & chrome', icon: 'frame' },
  { id: 'backdrop', label: 'Background & padding', icon: 'palette' },
];

const merge = (spans) => {
  const out = [];
  for (const span of spans) {
    const val = span.text ?? span.char ?? '';
    const last = out[out.length - 1];
    if (last && last.cls === span.cls) last.text += val;
    else out.push({ text: val, cls: span.cls });
  }
  return out;
};

function wrapSpans(spans, columns) {
  const chars = [];
  for (const span of spans) for (const char of span.text) chars.push({ char, cls: span.cls });
  if (!chars.length) return [[]];

  const lines = [];
  let index = 0;
  while (index < chars.length) {
    let end = Math.min(chars.length, index + columns);
    if (end < chars.length) {
      const floor = index + Math.max(1, Math.floor(columns * 0.55));
      for (let i = end - 1; i >= floor; i -= 1) {
        if (chars[i].char === ' ') { end = i; break; }
      }
    }
    lines.push(merge(chars.slice(index, end)));
    index = end;
    while (chars[index]?.char === ' ') index += 1;
  }
  return lines;
}

export default {
  mount(root, ctx) {
    const cfg = {
      language: 'js',
      theme: 'midnight',
      fontSize: 16,
      cardPad: 28,
      maxCols: 80,
      lineNumbers: true,
      chrome: 'macos',
      title: 'debounce.js',
      bgType: 'gradient',
      gradPreset: 'dusk',
      gradStart: '#7c3aed',
      gradEnd: '#06b6d4',
      gradAngle: 135,
      solidColor: '#171717',
      outerPad: 44,
      shadow: 50,
      radius: 14,
    };

    let activePanel = 'code';
    let zoomFactor = null;
    let codeText = SAMPLE;

    const previewCanvas = el('canvas', { 'aria-label': 'Code screenshot preview' });
    const frameBox = el('div', { class: 'studio__frame' }, previewCanvas);
    const viewport = el('div', { class: 'studio__viewport' }, frameBox);
    const zoomBar = buildZoomBar({
      onZoomOut: () => { zoomFactor = clamp((zoomFactor || 1) / 1.25, 0.25, 3); paint(); },
      onPreset: (f) => { zoomFactor = f; paint(); },
      onZoomIn: () => { zoomFactor = clamp((zoomFactor || 1) * 1.25, 0.25, 3); paint(); },
      onFit: () => { zoomFactor = null; paint(); },
    });
    const stage = el('div', { class: 'studio__stage' }, viewport, zoomBar.el);
    const panel = el('aside', { class: 'studio__panel', 'aria-label': 'Code screenshot inspector' });
    const dimFoot = el('span', { class: 'studio__foot-status' });
    const barTitle = el('span', { class: 'studio__bar-title' }, cfg.title);

    function computeMetrics(measureCtx) {
      const theme = THEMES.find((item) => item.id === cfg.theme) ?? THEMES[0];
      const sourceLines = highlight(codeText, cfg.language);
      const wrapped = sourceLines.flatMap((line) => wrapSpans(line, cfg.maxCols));
      const lines = wrapped.slice(0, MAX_LINES);
      const font = `500 ${cfg.fontSize}px ${FONT_STACK}`;
      measureCtx.font = font;
      const charWidth = measureCtx.measureText('M').width || cfg.fontSize * 0.6;
      const longest = Math.max(1, ...lines.map((ln) => ln.reduce((s, sp) => s + sp.text.length, 0)));
      const columns = Math.min(cfg.maxCols, Math.max(36, longest));
      const lineHeight = Math.round(cfg.fontSize * LINE_HEIGHT);
      const chromeHeight = cfg.chrome === 'none' ? 0 : 38;
      const gutter = cfg.lineNumbers ? String(lines.length).length * charWidth + 20 : 0;
      const cardW = Math.ceil(cfg.cardPad * 2 + gutter + columns * charWidth);
      const cardH = Math.ceil(cfg.cardPad * 2 + chromeHeight + Math.max(1, lines.length) * lineHeight);
      const pad = cfg.bgType === 'none' ? 0 : cfg.outerPad;
      return {
        theme,
        lines,
        font,
        charWidth,
        lineHeight,
        chromeHeight,
        gutter,
        cardW,
        cardH,
        pad,
        outW: cardW + pad * 2,
        outH: cardH + pad * 2,
        clipped: wrapped.length > MAX_LINES,
      };
    }

    function renderComposite(scale = 2) {
      const probe = makeCanvas(8, 8).getContext('2d');
      const m = computeMetrics(probe);
      const out = makeCanvas(Math.max(1, Math.round(m.outW * scale)), Math.max(1, Math.round(m.outH * scale)));
      const c = out.getContext('2d');
      c.scale(scale, scale);

      if (cfg.bgType === 'gradient') {
        const rad = (cfg.gradAngle * Math.PI) / 180;
        const dx = Math.cos(rad) * m.outW * 0.5;
        const dy = Math.sin(rad) * m.outH * 0.5;
        const g = c.createLinearGradient(m.outW / 2 - dx, m.outH / 2 - dy, m.outW / 2 + dx, m.outH / 2 + dy);
        g.addColorStop(0, cfg.gradStart);
        g.addColorStop(1, cfg.gradEnd);
        c.fillStyle = g;
        c.fillRect(0, 0, m.outW, m.outH);
      } else if (cfg.bgType === 'solid') {
        c.fillStyle = cfg.solidColor;
        c.fillRect(0, 0, m.outW, m.outH);
      }

      const cx = m.pad;
      const cy = m.pad;
      c.save();
      if (cfg.shadow > 0 && cfg.bgType !== 'none') {
        c.shadowColor = `rgba(0, 0, 0, ${(cfg.shadow / 100) * 0.55})`;
        c.shadowBlur = Math.round(m.outW * 0.05 * (cfg.shadow / 100) + 8);
        c.shadowOffsetY = Math.round(m.outW * 0.018 * (cfg.shadow / 100) + 4);
      }
      c.fillStyle = m.theme.bg;
      c.beginPath();
      c.roundRect(cx, cy, m.cardW, m.cardH, cfg.radius);
      c.fill();
      c.restore();

      c.save();
      c.beginPath();
      c.roundRect(cx, cy, m.cardW, m.cardH, cfg.radius);
      c.clip();

      if (cfg.chrome !== 'none') {
        c.fillStyle = m.theme.chrome;
        c.fillRect(cx, cy, m.cardW, m.chromeHeight);
        if (cfg.chrome === 'macos') {
          ['#ff5f57', '#febc2e', '#28c840'].forEach((dotCol, idx) => {
            c.beginPath();
            c.arc(cx + 20 + idx * 18, cy + m.chromeHeight / 2, 5.5, 0, Math.PI * 2);
            c.fillStyle = dotCol;
            c.fill();
          });
        } else if (cfg.chrome === 'windows') {
          c.strokeStyle = m.theme.chromeText;
          c.lineWidth = 1.4;
          const wy = Math.round(cy + m.chromeHeight / 2);
          const rx = Math.round(cx + m.cardW - 18);
          c.beginPath();
          c.moveTo(rx - 4, wy - 4); c.lineTo(rx + 4, wy + 4);
          c.moveTo(rx + 4, wy - 4); c.lineTo(rx - 4, wy + 4);
          c.stroke();
          c.strokeRect(rx - 28, wy - 4, 8, 8);
          c.beginPath();
          c.moveTo(rx - 52, wy + 1); c.lineTo(rx - 44, wy + 1);
          c.stroke();
        }
        c.fillStyle = m.theme.chromeText;
        c.font = `500 ${Math.max(11, Math.round(cfg.fontSize * 0.78))}px ${FONT_STACK}`;
        c.textBaseline = 'middle';
        c.textAlign = cfg.chrome === 'macos' ? 'center' : 'left';
        const titleX = cfg.chrome === 'macos' ? cx + m.cardW / 2 : cx + 16;
        c.fillText((cfg.title || 'snippet').slice(0, 48), titleX, cy + m.chromeHeight / 2);
      }

      c.font = m.font;
      c.textBaseline = 'middle';
      let y = cy + cfg.cardPad + m.chromeHeight + m.lineHeight / 2;
      m.lines.forEach((line, idx) => {
        if (cfg.lineNumbers) {
          c.fillStyle = m.theme.gutter;
          c.textAlign = 'right';
          c.fillText(String(idx + 1), cx + cfg.cardPad + m.gutter - 10, y);
        }
        c.textAlign = 'left';
        let x = cx + cfg.cardPad + m.gutter;
        for (const span of line) {
          c.fillStyle = (span.cls === 'kw' ? m.theme.key : m.theme[span.cls]) ?? m.theme.plain;
          c.fillText(span.text, x, y);
          x += span.text.length * m.charWidth;
        }
        y += m.lineHeight;
      });
      c.restore();

      c.strokeStyle = m.theme.border;
      c.lineWidth = 1;
      c.beginPath();
      c.roundRect(cx + 0.5, cy + 0.5, m.cardW - 1, m.cardH - 1, cfg.radius);
      c.stroke();

      return { canvas: out, logicalW: m.outW, logicalH: m.outH, lines: m.lines.length, clipped: m.clipped };
    }

    function buildCodeSvg() {
      const m = computeMetrics(makeCanvas(8, 8).getContext('2d'));
      const gid = 'code-bg-grad';
      const defs = cfg.bgType === 'gradient'
        ? `<defs><linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${esc(cfg.gradStart)}"/><stop offset="100%" stop-color="${esc(cfg.gradEnd)}"/></linearGradient></defs>`
        : '';
      const bgRect = cfg.bgType === 'gradient'
        ? `<rect width="${m.outW}" height="${m.outH}" fill="url(#${gid})"/>`
        : cfg.bgType === 'solid'
          ? `<rect width="${m.outW}" height="${m.outH}" fill="${esc(cfg.solidColor)}"/>`
          : '';
      const rows = m.lines.map((line, idx) => {
        const y = Math.round(m.pad + cfg.cardPad + m.chromeHeight + m.lineHeight / 2 + idx * m.lineHeight);
        const num = cfg.lineNumbers
          ? `<text x="${Math.round(m.pad + cfg.cardPad + m.gutter - 10)}" y="${y}" text-anchor="end" fill="${esc(m.theme.gutter)}" font-family="monospace" font-size="${cfg.fontSize}">${idx + 1}</text>`
          : '';
        let x = Math.round(m.pad + cfg.cardPad + m.gutter);
        const spans = line.map((sp) => {
          const fill = (sp.cls === 'kw' ? m.theme.key : m.theme[sp.cls]) ?? m.theme.plain;
          const node = `<tspan x="${Math.round(x)}" fill="${esc(fill)}">${esc(sp.text)}</tspan>`;
          x += sp.text.length * m.charWidth;
          return node;
        }).join('');
        return `${num}<text y="${y}" font-family="monospace" font-size="${cfg.fontSize}" dominant-baseline="middle" xml:space="preserve">${spans}</text>`;
      }).join('');
      const bar = cfg.chrome !== 'none'
        ? `<rect x="${m.pad}" y="${m.pad}" width="${m.cardW}" height="${m.chromeHeight}" rx="${cfg.radius}" fill="${esc(m.theme.chrome)}"/>`
        : '';
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${m.outW}" height="${m.outH}" viewBox="0 0 ${m.outW} ${m.outH}">${defs}${bgRect}<rect x="${m.pad}" y="${m.pad}" width="${m.cardW}" height="${m.cardH}" rx="${cfg.radius}" fill="${esc(m.theme.bg)}" stroke="${esc(m.theme.border)}"/>${bar}${rows}</svg>`;
    }

    function paint() {
      const rendered = renderComposite(2);
      previewCanvas.width = rendered.canvas.width;
      previewCanvas.height = rendered.canvas.height;
      previewCanvas.getContext('2d').drawImage(rendered.canvas, 0, 0);

      const maxW = Math.max(200, viewport.clientWidth - 32);
      const maxH = Math.max(200, Math.min(540, window.innerHeight * 0.62));
      const fitScale = Math.min(1, maxW / rendered.logicalW, maxH / rendered.logicalH);
      const scale = zoomFactor ?? fitScale;
      previewCanvas.style.width = `${Math.max(1, Math.round(rendered.logicalW * scale))}px`;
      previewCanvas.style.height = `${Math.max(1, Math.round(rendered.logicalH * scale))}px`;

      barTitle.textContent = cfg.title || 'snippet';
      zoomBar.setLabel(`${Math.round(scale * 100)}%`);
      dimFoot.textContent = `${rendered.logicalW} x ${rendered.logicalH} (2x preview) · ${rendered.lines} lines${rendered.clipped ? ' · clipped at 150 lines' : ''}`;
    }

    const schedulePaint = debounce(paint, 80);

    const railButtons = new Map();
    const rail = el('div', { class: 'studio__rail', role: 'toolbar', 'aria-label': 'Code studio tools' },
      RAIL_TOOLS.map((t) => {
        const btn = el('button', {
          type: 'button',
          class: `studio__tool${t.id === activePanel ? ' is-active' : ''}`,
          'aria-label': t.label,
          title: t.label,
          'aria-pressed': String(t.id === activePanel),
          onClick: () => setPanel(t.id),
        }, icon(t.icon, 18));
        railButtons.set(t.id, btn);
        return btn;
      }));

    function setPanel(next) {
      activePanel = next;
      for (const [id, btn] of railButtons) {
        const on = id === next;
        btn.classList.toggle('is-active', on);
        btn.setAttribute('aria-pressed', String(on));
      }
      renderPanel();
    }

    function renderPanel() {
      panel.replaceChildren();
      if (activePanel === 'code') {
        const langSel = select(LANGUAGES, cfg.language, (v) => { cfg.language = v; paint(); });
        const codeArea = textarea({
          value: codeText,
          rows: 13,
          mono: true,
          placeholder: 'Paste or write code here',
          'aria-label': 'Source code',
          onInput: () => { codeText = codeArea.value; schedulePaint(); },
        });
        const colsSl = slider({ label: 'Wrap column', min: 48, max: 110, step: 2, value: cfg.maxCols, format: (v) => `${v} ch`, onInput: (v) => { cfg.maxCols = v; paint(); } });
        const numChk = checkbox('Line numbers', cfg.lineNumbers, (on) => { cfg.lineNumbers = on; paint(); });
        panel.append(el('section', { class: 'studio__section' },
          el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, 'Code')),
          field('Language', langSel),
          field('Snippet', codeArea),
          colsSl,
          numChk));
        return;
      }

      if (activePanel === 'theme') {
        const themeSel = select(THEMES.map((item) => [item.id, item.name]), cfg.theme, (v) => { cfg.theme = v; paint(); });
        const chromeSeg = segmented('c2i-chrome', [
          ['macos', 'macOS'],
          ['windows', 'Windows'],
          ['minimal', 'Title'],
          ['none', 'None'],
        ], cfg.chrome, (v) => { cfg.chrome = v; renderPanel(); paint(); });
        const titleIn = textInput(cfg.title, { 'aria-label': 'Window title', onInput: () => { cfg.title = titleIn.value; paint(); } });
        const sizeSl = slider({ label: 'Font size', min: 11, max: 28, step: 1, value: cfg.fontSize, format: (v) => `${v}px`, onInput: (v) => { cfg.fontSize = v; paint(); } });
        const cpadSl = slider({ label: 'Card padding', min: 12, max: 64, step: 4, value: cfg.cardPad, format: (v) => `${v}px`, onInput: (v) => { cfg.cardPad = v; paint(); } });
        panel.append(el('section', { class: 'studio__section' },
          el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, 'Theme & window')),
          field('Syntax theme', themeSel),
          field('Window bar', chromeSeg),
          cfg.chrome !== 'none' && field('Title', titleIn),
          sizeSl,
          cpadSl));
        return;
      }

      const bgSeg = segmented('c2i-bg', [
        ['gradient', 'Gradient'],
        ['solid', 'Solid'],
        ['none', 'Transparent'],
      ], cfg.bgType, (v) => { cfg.bgType = v; renderPanel(); paint(); });
      const sub = el('div', { class: 'stack' });
      if (cfg.bgType === 'gradient') {
        sub.append(el('div', { class: 'studio__swatches' },
          GRADIENT_PRESETS.map((p) => el('button', {
            type: 'button',
            class: `studio__swatch${cfg.gradPreset === p.id ? ' is-active' : ''}`,
            style: { background: `linear-gradient(${p.angle}deg, ${p.start}, ${p.end})` },
            'aria-label': `${p.label} gradient`,
            onClick: () => { cfg.gradPreset = p.id; cfg.gradStart = p.start; cfg.gradEnd = p.end; cfg.gradAngle = p.angle; renderPanel(); paint(); },
          }))));
        sub.append(
          field('Start', colorInput(cfg.gradStart, ({ text, valid }) => { if (valid) { cfg.gradPreset = ''; cfg.gradStart = text; paint(); } }).el),
          field('End', colorInput(cfg.gradEnd, ({ text, valid }) => { if (valid) { cfg.gradPreset = ''; cfg.gradEnd = text; paint(); } }).el),
          slider({ label: 'Angle', min: 0, max: 360, step: 5, value: cfg.gradAngle, format: (v) => `${v}°`, onInput: (v) => { cfg.gradAngle = v; paint(); } }),
        );
      } else if (cfg.bgType === 'solid') {
        sub.append(el('div', { class: 'studio__swatches' },
          SOLID_PRESETS.map((hex) => el('button', {
            type: 'button',
            class: `studio__swatch${cfg.solidColor.toLowerCase() === hex ? ' is-active' : ''}`,
            style: { background: hex },
            'aria-label': `Solid color ${hex}`,
            onClick: () => { cfg.solidColor = hex; renderPanel(); paint(); },
          }))));
        sub.append(field('Color', colorInput(cfg.solidColor, ({ text, valid }) => { if (valid) { cfg.solidColor = text; paint(); } }).el));
      }
      const padSl = slider({ label: 'Outer padding', min: 0, max: 96, step: 4, value: cfg.outerPad, format: (v) => `${v}px`, onInput: (v) => { cfg.outerPad = v; paint(); } });
      const radSl = slider({ label: 'Corner radius', min: 0, max: 32, step: 1, value: cfg.radius, format: (v) => `${v}px`, onInput: (v) => { cfg.radius = v; paint(); } });
      const shadSl = slider({ label: 'Shadow', min: 0, max: 100, step: 5, value: cfg.shadow, format: (v) => `${v}`, onInput: (v) => { cfg.shadow = v; paint(); } });
      panel.append(el('section', { class: 'studio__section' },
        el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, 'Background & layout')),
        bgSeg,
        sub,
        padSl,
        radSl,
        shadSl));
    }

    const openFileBtn = button('Open file', () => pickFiles({ accept: '.js,.ts,.py,.html,.css,.json,.sql,.sh,.md,text/*' }).then(async ([f]) => {
      if (!f) return;
      codeText = await f.text();
      cfg.title = f.name;
      renderPanel();
      paint();
    }), { size: 'sm', icon: 'upload' });

    const exampleBtn = button('Load example', () => {
      codeText = SAMPLE;
      cfg.title = 'debounce.js';
      cfg.language = 'js';
      renderPanel();
      paint();
    }, { size: 'sm' });

    const svgDownload = () => {
      const name = (cfg.title || 'code').replace(/[^\w.-]+/g, '-').replace(/\.\w+$/, '') || 'code';
      downloadText(buildCodeSvg(), `${name}-code.svg`, 'image/svg+xml;charset=utf-8');
    };

    const exportBtn = button('Export', () => {
      const base = (cfg.title || 'code').replace(/[^\w.-]+/g, '-').replace(/\.\w+$/, '') || 'code';
      openStudioExportDialog({
        renderFullCanvas: () => renderComposite(2).canvas,
        baseName: `${base}-code`,
        onDownloadSvg: svgDownload,
      });
    }, { size: 'sm', variant: 'primary', icon: 'download' });

    const shell = el('div', { class: 'studio' },
      el('div', { class: 'studio__bar' }, barTitle, exampleBtn, openFileBtn, button('SVG', svgDownload, { size: 'sm', icon: 'code' }), exportBtn),
      el('div', { class: 'studio__workspace' }, rail, stage, panel),
      el('div', { class: 'studio__foot' }, dimFoot, el('span', null, 'Runs in this browser · nothing uploaded')));

    root.append(shell);

    const ro = new ResizeObserver(() => paint());
    ro.observe(viewport);
    ctx.onCleanup(() => ro.disconnect());

    if (ctx.text) codeText = ctx.text;
    else if (ctx.files?.[0]) {
      ctx.files[0].text().then((text) => {
        codeText = text;
        cfg.title = ctx.files[0].name;
        renderPanel();
        paint();
      });
    }

    renderPanel();
    paint();
    document.fonts?.ready.then(paint);
  },
};
