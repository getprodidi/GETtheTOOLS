import { el } from '../lib/dom.js';
import {
  BEZIER_PRESETS, formatCubicBezier, generateKeyframesCss, generateLayoutCss, sampleCubicBezier,
} from '../lib/cssstudio.js';
import {
  button, copyWithToast, field, numberInput, select, slider, textInput, toast,
} from '../ui.js';

export default {
  mount(root) {
    let tab = 'bezier'; // 'bezier' | 'keyframes' | 'layout'
    const statusEl = el('div', { class: 'tool-status' }, 'Drag control handles P1/P2 or tweak stops, then copy production CSS.');

    // Tab 1: Cubic-Bezier Easing Editor
    let p1 = { x: 0.16, y: 1.0 };
    let p2 = { x: 0.3, y: 1.0 };
    let durMs = 700;
    let dragHandle = null;
    let raceToggle = false;

    const bezCanvas = el('canvas', { class: 'css-bez-canvas', width: 380, height: 380, 'aria-label': 'Interactive cubic-bezier handle editor' });
    const bezCodeOut = el('pre', { class: 'output', style: 'max-height:7rem;' });
    const raceStage = el('div', { class: 'css-race-stage' });
    const raceCustom = el('div', { class: 'css-race-puck' }, 'Custom');
    const raceLinear = el('div', { class: 'css-race-puck css-race-puck--muted' }, 'linear');
    raceStage.append(raceCustom, raceLinear);

    const PAD = 56;
    const BOX = 268; // fits cleanly inside 380x380 while leaving room for overshoot Y (-0.4..1.4)
    const toPx = (x, y) => [PAD + x * BOX, 380 - PAD - y * BOX];
    const fromPx = (px, py) => [
      Math.max(0, Math.min(1, (px - PAD) / BOX)),
      Math.max(-0.5, Math.min(1.5, (380 - PAD - py) / BOX)),
    ];

    function drawBezier() {
      const g = bezCanvas.getContext('2d');
      const isLight = document.documentElement.dataset.theme === 'light';
      const bg = isLight ? '#ffffff' : '#0b0b0e';
      const grid = isLight ? 'rgba(11,11,14,0.08)' : 'rgba(255,255,255,0.08)';
      const axis = isLight ? 'rgba(11,11,14,0.34)' : 'rgba(255,255,255,0.34)';
      const curveCol = isLight ? '#111115' : '#eceef2';

      g.fillStyle = bg;
      g.fillRect(0, 0, 380, 380);

      // Unit [0..1] box outline & diagonals
      g.strokeStyle = grid;
      g.lineWidth = 1;
      for (let i = 0; i <= 4; i += 1) {
        const [gx] = toPx(i / 4, 0);
        const [, gy] = toPx(0, i / 4);
        g.beginPath(); g.moveTo(gx, PAD - 30); g.lineTo(gx, 380 - PAD + 30); g.stroke();
        g.beginPath(); g.moveTo(PAD, gy); g.lineTo(PAD + BOX, gy); g.stroke();
      }
      g.strokeStyle = axis;
      g.strokeRect(PAD, 380 - PAD - BOX, BOX, BOX);
      g.beginPath();
      const [sx, sy] = toPx(0, 0);
      const [ex, ey] = toPx(1, 1);
      g.setLineDash([4, 4]);
      g.moveTo(sx, sy); g.lineTo(ex, ey);
      g.stroke();
      g.setLineDash([]);

      // Control arms
      const [h1x, h1y] = toPx(p1.x, p1.y);
      const [h2x, h2y] = toPx(p2.x, p2.y);
      g.strokeStyle = '#38bdf8';
      g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(sx, sy); g.lineTo(h1x, h1y); g.moveTo(ex, ey); g.lineTo(h2x, h2y); g.stroke();

      // Bezier curve
      const pts = sampleCubicBezier(p1.x, p1.y, p2.x, p2.y, 72);
      g.strokeStyle = curveCol;
      g.lineWidth = 3;
      g.beginPath();
      pts.forEach((pt, idx) => {
        const [cx, cy] = toPx(pt.x, pt.y);
        if (idx === 0) g.moveTo(cx, cy); else g.lineTo(cx, cy);
      });
      g.stroke();

      // P1 / P2 handles
      [[h1x, h1y, 'P1', '#38bdf8'], [h2x, h2y, 'P2', '#34d399']].forEach(([hx, hy, lbl, col]) => {
        g.fillStyle = col;
        g.beginPath(); g.arc(hx, hy, 8, 0, Math.PI * 2); g.fill();
        g.strokeStyle = bg; g.lineWidth = 2; g.stroke();
        g.fillStyle = curveCol;
        g.font = '700 11px ui-monospace, monospace';
        g.fillText(lbl, hx + 11, hy + 4);
      });

      const fn = formatCubicBezier(p1.x, p1.y, p2.x, p2.y);
      bezCodeOut.textContent = `transition: transform ${durMs}ms ${fn};`;
    }

    function playRace() {
      raceToggle = !raceToggle;
      const fn = formatCubicBezier(p1.x, p1.y, p2.x, p2.y);
      raceCustom.style.transition = `transform ${durMs}ms ${fn}`;
      raceLinear.style.transition = `transform ${durMs}ms linear`;
      raceStage.classList.toggle('is-at-end', raceToggle);
    }

    bezCanvas.addEventListener('pointerdown', (e) => {
      const r = bezCanvas.getBoundingClientRect();
      const px = ((e.clientX - r.left) / r.width) * 380;
      const py = ((e.clientY - r.top) / r.height) * 380;
      const [h1x, h1y] = toPx(p1.x, p1.y);
      const [h2x, h2y] = toPx(p2.x, p2.y);
      const d1 = Math.hypot(px - h1x, py - h1y);
      const d2 = Math.hypot(px - h2x, py - h2y);
      dragHandle = d1 <= d2 ? 'p1' : 'p2';
      bezCanvas.setPointerCapture(e.pointerId);
      const [nx, ny] = fromPx(px, py);
      if (dragHandle === 'p1') p1 = { x: nx, y: ny };
      else p2 = { x: nx, y: ny };
      drawBezier();
    });
    bezCanvas.addEventListener('pointermove', (e) => {
      if (!dragHandle) return;
      const r = bezCanvas.getBoundingClientRect();
      const [nx, ny] = fromPx(((e.clientX - r.left) / r.width) * 380, ((e.clientY - r.top) / r.height) * 380);
      if (dragHandle === 'p1') p1 = { x: nx, y: ny };
      else p2 = { x: nx, y: ny };
      drawBezier();
    });
    bezCanvas.addEventListener('pointerup', () => { dragHandle = null; });

    const bezierPane = el('div', { class: 'stack', style: 'padding:16px;' },
      el('div', { class: 'toolbar' },
        select(BEZIER_PRESETS.map((b) => [b.id, b.label]), BEZIER_PRESETS[0].id, (id) => {
          const hit = BEZIER_PRESETS.find((b) => b.id === id);
          if (hit) {
            p1 = { x: hit.p[0], y: hit.p[1] };
            p2 = { x: hit.p[2], y: hit.p[3] };
            drawBezier();
          }
        }, { 'aria-label': 'Easing preset' }),
        button('Test motion', playRace, { variant: 'primary', size: 'sm', icon: 'play' }),
        button('Copy CSS', () => copyWithToast(bezCodeOut.textContent), { size: 'sm', icon: 'copy' }),
      ),
      el('div', { class: 'grid-2' },
        el('div', { class: 'preview-stage' }, bezCanvas),
        el('div', { class: 'stack' },
          slider({ label: 'Duration (ms)', min: 150, max: 2000, step: 50, value: durMs, format: (v) => `${v}ms`, onInput: (v) => { durMs = Number(v); drawBezier(); } }),
          el('span', { class: 'gmath-h' }, 'Side-by-side Speed Comparison'),
          raceStage,
          bezCodeOut,
        ),
      ),
    );

    // Tab 2: @keyframes Studio
    let kfName = 'chromeFloat';
    let kfDur = 1400;
    const kfStops = [
      { pct: 0, tx: 0, ty: 0, scale: 1, rotate: 0, opacity: 1, radius: 12 },
      { pct: 50, tx: 36, ty: -14, scale: 1.08, rotate: 6, opacity: 0.9, radius: 22 },
      { pct: 100, tx: 0, ty: 0, scale: 1, rotate: 0, opacity: 1, radius: 12 },
    ];
    let kfPlaying = true;
    const kfTarget = el('div', { class: 'css-kf-demo' }, 'Keyframe Box');
    const kfOut = el('pre', { class: 'output', style: 'max-height:13rem;' });
    const kfStopsList = el('div', { class: 'stack' });
    const kfStyleTag = el('style');

    function updateKeyframes() {
      const timing = formatCubicBezier(p1.x, p1.y, p2.x, p2.y);
      const css = generateKeyframesCss({ name: kfName, durationMs: kfDur, timing, iteration: 'infinite', direction: 'normal', stops: kfStops });
      kfOut.textContent = css;
      kfStyleTag.textContent = css;
      kfTarget.style.animationName = kfName;
      kfTarget.style.animationDuration = `${kfDur}ms`;
      kfTarget.style.animationTimingFunction = timing;
      kfTarget.style.animationIterationCount = 'infinite';
      kfTarget.style.animationPlayState = kfPlaying ? 'running' : 'paused';
    }

    function renderKfStops() {
      kfStopsList.replaceChildren(
        ...kfStops.map((s) => el('div', { class: 'gmath-expr-card' },
          el('strong', null, `Stop ${s.pct}%`),
          el('div', { class: 'grid-2' },
            field('Translate X (px)', numberInput(s.tx, { step: 2, onInput: (e) => { s.tx = Number(e.target.value) || 0; updateKeyframes(); } })),
            field('Translate Y (px)', numberInput(s.ty, { step: 2, onInput: (e) => { s.ty = Number(e.target.value) || 0; updateKeyframes(); } })),
            field('Scale', numberInput(s.scale, { step: 0.05, min: 0.2, max: 2.5, onInput: (e) => { s.scale = Number(e.target.value) || 1; updateKeyframes(); } })),
            field('Rotate (deg)', numberInput(s.rotate, { step: 5, onInput: (e) => { s.rotate = Number(e.target.value) || 0; updateKeyframes(); } })),
          ),
        )),
      );
    }

    const keyframesPane = el('div', { class: 'stack', style: 'padding:16px;', hidden: true },
      kfStyleTag,
      el('div', { class: 'toolbar' },
        textInput(kfName, { placeholder: 'Keyframes name', 'aria-label': 'Keyframes name', onInput: (e) => { kfName = e.target.value; updateKeyframes(); } }),
        button('Play / Pause', () => { kfPlaying = !kfPlaying; updateKeyframes(); }, { size: 'sm' }),
        button('Copy @keyframes CSS', () => copyWithToast(kfOut.textContent), { variant: 'primary', size: 'sm', icon: 'copy' }),
      ),
      el('div', { class: 'grid-2' },
        kfStopsList,
        el('div', { class: 'stack' },
          el('div', { class: 'preview-stage', style: 'min-height:220px;' }, kfTarget),
          kfOut,
        ),
      ),
    );

    // Tab 3: CSS Grid & Flexbox Builder
    const lay = { mode: 'grid', cols: 3, rows: 2, gap: 12, direction: 'row', wrap: 'wrap', justify: 'flex-start', align: 'stretch', itemCount: 6 };
    const layPreview = el('div', { class: 'css-lay-preview' });
    const layCssOut = el('pre', { class: 'output', style: 'max-height:11rem;' });
    const layHtmlOut = el('pre', { class: 'output', style: 'max-height:9rem;' });

    function updateLayout() {
      const { css, html } = generateLayoutCss(lay);
      layCssOut.textContent = css;
      layHtmlOut.textContent = html;
      layPreview.style.display = lay.mode;
      layPreview.style.gap = `${lay.gap}px`;
      if (lay.mode === 'grid') {
        layPreview.style.gridTemplateColumns = `repeat(${lay.cols}, minmax(0, 1fr))`;
        layPreview.style.gridTemplateRows = `repeat(${lay.rows}, minmax(54px, auto))`;
      } else {
        layPreview.style.flexDirection = lay.direction;
        layPreview.style.flexWrap = lay.wrap;
        layPreview.style.justifyContent = lay.justify;
        layPreview.style.alignItems = lay.align;
      }
      layPreview.replaceChildren(
        ...Array.from({ length: lay.itemCount }, (_, i) => el('div', { class: 'css-lay-item' }, String(i + 1))),
      );
    }

    const layoutPane = el('div', { class: 'stack', style: 'padding:16px;', hidden: true },
      el('div', { class: 'toolbar' },
        select([['grid', 'Mode: CSS Grid'], ['flex', 'Mode: Flexbox']], lay.mode, (v) => { lay.mode = v; updateLayout(); }, { 'aria-label': 'Layout mode' }),
        button('Copy CSS', () => copyWithToast(layCssOut.textContent), { variant: 'primary', size: 'sm', icon: 'copy' }),
        button('Copy HTML', () => copyWithToast(layHtmlOut.textContent), { size: 'sm', icon: 'copy' }),
      ),
      el('div', { class: 'grid-2' },
        el('div', { class: 'stack' },
          el('div', { class: 'grid-2' },
            field('Grid columns', numberInput(lay.cols, { min: 1, max: 8, step: 1, onInput: (e) => { lay.cols = Math.max(1, Number(e.target.value) || 3); updateLayout(); } })),
            field('Grid rows', numberInput(lay.rows, { min: 1, max: 6, step: 1, onInput: (e) => { lay.rows = Math.max(1, Number(e.target.value) || 2); updateLayout(); } })),
            field('Gap (px)', numberInput(lay.gap, { min: 0, max: 48, step: 2, onInput: (e) => { lay.gap = Math.max(0, Number(e.target.value) || 0); updateLayout(); } })),
            field('Items count', numberInput(lay.itemCount, { min: 1, max: 12, step: 1, onInput: (e) => { lay.itemCount = Math.max(1, Math.min(12, Number(e.target.value) || 6)); updateLayout(); } })),
          ),
          el('div', { class: 'grid-2' },
            field('Flex direction', select([['row', 'row'], ['column', 'column'], ['row-reverse', 'row-reverse']], lay.direction, (v) => { lay.direction = v; updateLayout(); })),
            field('Justify content', select([['flex-start', 'flex-start'], ['center', 'center'], ['space-between', 'space-between'], ['space-around', 'space-around'], ['flex-end', 'flex-end']], lay.justify, (v) => { lay.justify = v; updateLayout(); })),
          ),
        ),
        el('div', { class: 'stack' },
          layPreview,
          layCssOut,
          layHtmlOut,
        ),
      ),
    );

    const tabBtns = {
      bezier: button('Cubic-Bezier Easing', () => switchTab('bezier'), { variant: 'primary', size: 'sm' }),
      keyframes: button('Keyframes Animator', () => switchTab('keyframes'), { size: 'sm' }),
      layout: button('Grid & Flexbox Builder', () => switchTab('layout'), { size: 'sm' }),
    };

    function switchTab(next) {
      tab = next;
      bezierPane.hidden = tab !== 'bezier';
      keyframesPane.hidden = tab !== 'keyframes';
      layoutPane.hidden = tab !== 'layout';
      for (const [k, btn] of Object.entries(tabBtns)) btn.classList.toggle('btn--primary', k === tab);
      if (tab === 'bezier') drawBezier();
    }

    const shell = el('div', { class: 'studio' },
      el('div', { class: 'studio__bar' }, tabBtns.bezier, tabBtns.keyframes, tabBtns.layout),
      bezierPane,
      keyframesPane,
      layoutPane,
    );
    root.replaceChildren(el('div', { class: 'stack' }, shell, statusEl));

    drawBezier();
    renderKfStops();
    updateKeyframes();
    updateLayout();

    const themeObs = new MutationObserver(() => { if (tab === 'bezier') drawBezier(); });
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => themeObs.disconnect();
  },
};
