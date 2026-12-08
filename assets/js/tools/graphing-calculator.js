import { el } from '../lib/dom.js';
import {
  compileMathExpression, findRoots, formatMatrix, matrixAdd, matrixDeterminant,
  matrixEigen2x2, matrixInverse, matrixMultiply, matrixRref, matrixTranspose,
  numericDerivative, parseMatrixText, simpsonIntegral,
} from '../lib/graphmath.js';
import {
  button, copyWithToast, download, downloadText, field, numberInput, select,
  slider, textInput, textarea, toast,
} from '../ui.js';

const CURVE_COLORS = ['#eceef2', '#38bdf8', '#34d399', '#f59e0b', '#fb7185', '#a78bfa'];

const PRESETS = {
  wave: {
    label: 'Damped wave & envelope',
    items: [
      { id: 1, mode: 'cartesian', expr: 'a * sin(b * x) * exp(-0.15 * abs(x))', color: '#38bdf8', visible: true },
      { id: 2, mode: 'cartesian', expr: 'a * exp(-0.15 * abs(x))', color: '#34d399', visible: true },
      { id: 3, mode: 'cartesian', expr: '0.25 * x^2 - c', color: '#f59e0b', visible: true },
    ],
  },
  polar: {
    label: 'Polar rose & cardioid',
    items: [
      { id: 1, mode: 'polar', expr: 'a * cos(b * t)', color: '#fb7185', visible: true },
      { id: 2, mode: 'polar', expr: 'c * (1 + cos(t))', color: '#38bdf8', visible: true },
    ],
  },
  parametric: {
    label: 'Lissajous curve',
    items: [
      { id: 1, mode: 'parametric', expr: 'a * sin(3*t); b * sin(2*t + c)', color: '#a78bfa', visible: true },
    ],
  },
};

export default {
  mount(root) {
    let tab = 'graph'; // 'graph' | 'matrix'
    let nextId = 10;
    let expressions = PRESETS.wave.items.map((x) => ({ ...x }));
    const params = { a: 2.5, b: 2.0, c: 1.5 };
    let view = { xMin: -10, xMax: 10, yMin: -6, yMax: 6 };
    let hover = null;
    let dragging = false;
    let dragLast = null;

    const statusEl = el('div', { class: 'tool-status' }, 'Ready. Drag canvas to pan, scroll wheel to zoom.');

    // Top mode switcher and toolbar.
    const graphTabBtn = button('Graphing plot', () => switchTab('graph'), { variant: 'primary', size: 'sm' });
    const matrixTabBtn = button('Matrix lab', () => switchTab('matrix'), { size: 'sm' });
    const presetSel = select(
      Object.entries(PRESETS).map(([k, v]) => [k, v.label]),
      'wave',
      (key) => {
        expressions = PRESETS[key].items.map((x) => ({ ...x, id: nextId++ }));
        view = { xMin: -10, xMax: 10, yMin: -6, yMax: 6 };
        renderExprList();
        drawPlot();
      },
      { 'aria-label': 'Graph preset' },
    );

    const topBar = el('div', { class: 'studio__bar' },
      graphTabBtn,
      matrixTabBtn,
      el('span', { class: 'studio__rail-sep', 'aria-hidden': 'true' }),
      presetSel,
      button('Zoom in', () => zoomBy(0.75), { size: 'sm' }),
      button('Zoom out', () => zoomBy(1.33), { size: 'sm' }),
      button('Reset view', () => { view = { xMin: -10, xMax: 10, yMin: -6, yMax: 6 }; drawPlot(); }, { size: 'sm' }),
      button('Export PNG', exportPng, { size: 'sm', icon: 'download' }),
      button('Export SVG', exportSvg, { size: 'sm', icon: 'download' }),
    );

    // Graph view elements.
    const exprListEl = el('div', { class: 'stack' });
    const paramBox = el('div', { class: 'stack' });
    const calcOut = el('div', { class: 'output', style: 'max-height:11rem;font-size:12px;' }, 'Add an explicit f(x) curve to compute roots, derivative, and definite integral.');
    const intAIn = numberInput(-3, { step: 0.5, 'aria-label': 'Integral lower bound a' });
    const intBIn = numberInput(3, { step: 0.5, 'aria-label': 'Integral upper bound b' });
    const evalXIn = numberInput(1, { step: 0.25, 'aria-label': 'Evaluate at x' });

    const canvas = el('canvas', { class: 'gmath-canvas', width: 920, height: 560, 'aria-label': 'Interactive function graph canvas' });
    const coordReadout = el('div', { class: 'gmath-coords' }, 'x: 0.000   y: 0.000');

    function syncParamsUI() {
      paramBox.replaceChildren(
        ...['a', 'b', 'c'].map((k) => slider({
          label: `Parameter ${k}`,
          min: -10,
          max: 10,
          step: 0.1,
          value: params[k],
          format: (v) => Number(v).toFixed(1),
          onInput: (v) => {
            params[k] = Number(v);
            drawPlot();
            updateCalculus();
          },
        })),
      );
    }

    function renderExprList() {
      exprListEl.replaceChildren(
        ...expressions.map((item, idx) => {
          const modeSel = select(
            [['cartesian', 'y = f(x)'], ['polar', 'r = f(t)'], ['parametric', '(x(t); y(t))']],
            item.mode,
            (val) => { item.mode = val; drawPlot(); updateCalculus(); },
            { 'aria-label': `Curve ${idx + 1} mode` },
          );
          const exprIn = textInput(item.expr, {
            placeholder: item.mode === 'parametric' ? 'cos(t); sin(t)' : 'sin(x)',
            'aria-label': `Curve ${idx + 1} expression`,
            onInput: (e) => { item.expr = e.target.value; drawPlot(); updateCalculus(); },
          });
          const toggleBtn = button(item.visible ? 'Hide' : 'Show', () => {
            item.visible = !item.visible;
            renderExprList();
            drawPlot();
          }, { size: 'sm' });
          const delBtn = button('Remove', () => {
            expressions = expressions.filter((e) => e.id !== item.id);
            renderExprList();
            drawPlot();
            updateCalculus();
          }, { size: 'sm' });

          return el('div', { class: 'gmath-expr-card' },
            el('div', { class: 'row', style: 'justify-content:space-between;' },
              el('span', { class: 'row', style: 'gap:6px;' },
                el('span', { class: 'gmath-swatch', style: `background:${item.color};` }),
                el('strong', null, `f${idx + 1}`),
              ),
              el('div', { class: 'row', style: 'gap:4px;' }, toggleBtn, expressions.length > 1 ? delBtn : null),
            ),
            modeSel,
            exprIn,
          );
        }),
        button('Add equation', () => {
          expressions.push({
            id: nextId++,
            mode: 'cartesian',
            expr: 'cos(x)',
            color: CURVE_COLORS[expressions.length % CURVE_COLORS.length],
            visible: true,
          });
          renderExprList();
          drawPlot();
        }, { size: 'sm', icon: 'plus' }),
      );
    }

    function compileActiveCurves() {
      const errors = [];
      const compiled = [];
      for (let i = 0; i < expressions.length; i++) {
        const item = expressions[i];
        if (!item.visible || !item.expr.trim()) continue;
        try {
          if (item.mode === 'parametric') {
            const parts = item.expr.split(';');
            if (parts.length < 2) throw new Error('Use "x(t); y(t)" separated by semicolon');
            compiled.push({
              ...item,
              fx: compileMathExpression(parts[0]),
              fy: compileMathExpression(parts[1]),
            });
          } else {
            compiled.push({ ...item, fn: compileMathExpression(item.expr) });
          }
        } catch (err) {
          errors.push(`f${i + 1}: ${err.message}`);
        }
      }
      return { compiled, errors };
    }

    function updateCalculus() {
      const firstCart = expressions.find((e) => e.visible && e.mode === 'cartesian' && e.expr.trim());
      if (!firstCart) {
        calcOut.textContent = 'Add an explicit y = f(x) curve to evaluate roots, f\'(x), and integral.';
        return;
      }
      try {
        const c = compileMathExpression(firstCart.expr);
        const fn = (x) => c.evaluate({ x, ...params });
        const x0 = Number(evalXIn.value) || 0;
        const a = Number(intAIn.value) || 0;
        const b = Number(intBIn.value) || 0;
        const fx0 = fn(x0);
        const dfx0 = numericDerivative(fn, x0);
        const area = simpsonIntegral(fn, a, b, 240);
        const roots = findRoots(fn, view.xMin, view.xMax, 500).slice(0, 8);
        const fmt = (n) => (Number.isFinite(n) ? Number(n.toFixed(5)).toString() : 'undefined');
        calcOut.textContent = [
          `Active f(x) = ${firstCart.expr}`,
          `f(${x0})       = ${fmt(fx0)}`,
          `f'(${x0})      = ${fmt(dfx0)}`,
          `Integral [${a}, ${b}] = ${fmt(area)}`,
          `Roots in view: ${roots.length ? roots.map((r) => fmt(r)).join(', ') : 'none detected'}`,
        ].join('\n');
      } catch (err) {
        calcOut.textContent = `Calculus error: ${err.message}`;
      }
    }

    function niceStep(span) {
      const raw = span / 8;
      const pow = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1e-9))));
      const norm = raw / pow;
      if (norm < 1.5) return pow;
      if (norm < 3.5) return 2 * pow;
      if (norm < 7.5) return 5 * pow;
      return 10 * pow;
    }

    function drawPlot() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(300, Math.round(rect.width || 720));
      const cssH = Math.max(300, Math.round(rect.height || 500));
      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const isLight = document.documentElement.dataset.theme === 'light';
      const bg = isLight ? '#ffffff' : '#0b0b0e';
      const gridCol = isLight ? 'rgba(11,11,14,0.08)' : 'rgba(255,255,255,0.07)';
      const axisCol = isLight ? 'rgba(11,11,14,0.52)' : 'rgba(255,255,255,0.42)';
      const labelCol = isLight ? '#5c5c66' : '#9a9aa8';

      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, cssW, cssH);

      const toPxX = (x) => ((x - view.xMin) / (view.xMax - view.xMin)) * cssW;
      const toPxY = (y) => cssH - ((y - view.yMin) / (view.yMax - view.yMin)) * cssH;

      // Grid lines.
      const stepX = niceStep(view.xMax - view.xMin);
      const stepY = niceStep(view.yMax - view.yMin);
      ctx.lineWidth = 1;
      ctx.strokeStyle = gridCol;
      ctx.fillStyle = labelCol;
      ctx.font = '11px ui-monospace, monospace';

      const x0Px = toPxX(0);
      const y0Px = toPxY(0);
      const xAxisLabelY = Math.max(14, Math.min(cssH - 6, y0Px + 14));
      const yAxisLabelX = Math.max(6, Math.min(cssW - 38, x0Px + 6));

      ctx.beginPath();
      for (let x = Math.ceil(view.xMin / stepX) * stepX; x <= view.xMax; x += stepX) {
        const px = toPxX(x);
        ctx.moveTo(px, 0); ctx.lineTo(px, cssH);
        if (Math.abs(x) > 1e-9) ctx.fillText(Number(x.toFixed(4)).toString(), px + 3, xAxisLabelY);
      }
      for (let y = Math.ceil(view.yMin / stepY) * stepY; y <= view.yMax; y += stepY) {
        const py = toPxY(y);
        ctx.moveTo(0, py); ctx.lineTo(cssW, py);
        if (Math.abs(y) > 1e-9) ctx.fillText(Number(y.toFixed(4)).toString(), yAxisLabelX, py - 3);
      }
      ctx.stroke();

      // Axes.
      ctx.strokeStyle = axisCol;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (x0Px >= 0 && x0Px <= cssW) { ctx.moveTo(x0Px, 0); ctx.lineTo(x0Px, cssH); }
      if (y0Px >= 0 && y0Px <= cssH) { ctx.moveTo(0, y0Px); ctx.lineTo(cssW, y0Px); }
      ctx.stroke();

      // Curves.
      const { compiled, errors } = compileActiveCurves();
      statusEl.textContent = errors.length
        ? errors.join(' | ')
        : `Plotting ${compiled.length} curve(s). Drag to pan, wheel to zoom.`;
      statusEl.className = `tool-status${errors.length ? ' is-error' : ''}`;

      for (const c of compiled) {
        ctx.strokeStyle = isLight && c.color === '#eceef2' ? '#111115' : c.color;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        let penDown = false;

        if (c.mode === 'cartesian') {
          const samples = Math.min(1600, cssW * 2);
          let prevPy = null;
          for (let i = 0; i <= samples; i++) {
            const x = view.xMin + (i / samples) * (view.xMax - view.xMin);
            const y = c.fn.evaluate({ x, ...params });
            if (!Number.isFinite(y) || Math.abs(y) > 1e6) { penDown = false; prevPy = null; continue; }
            const px = toPxX(x);
            const py = toPxY(y);
            if (prevPy !== null && Math.abs(py - prevPy) > cssH * 0.9) penDown = false;
            if (!penDown) { ctx.moveTo(px, py); penDown = true; } else { ctx.lineTo(px, py); }
            prevPy = py;
          }
        } else if (c.mode === 'polar') {
          const samples = 900;
          for (let i = 0; i <= samples; i++) {
            const t = (i / samples) * Math.PI * 2;
            const r = c.fn.evaluate({ t, theta: t, x: t, ...params });
            if (!Number.isFinite(r)) { penDown = false; continue; }
            const px = toPxX(r * Math.cos(t));
            const py = toPxY(r * Math.sin(t));
            if (!penDown) { ctx.moveTo(px, py); penDown = true; } else { ctx.lineTo(px, py); }
          }
        } else {
          const samples = 900;
          for (let i = 0; i <= samples; i++) {
            const t = (i / samples) * Math.PI * 2;
            const x = c.fx.evaluate({ t, ...params });
            const y = c.fy.evaluate({ t, ...params });
            if (!Number.isFinite(x) || !Number.isFinite(y)) { penDown = false; continue; }
            const px = toPxX(x);
            const py = toPxY(y);
            if (!penDown) { ctx.moveTo(px, py); penDown = true; } else { ctx.lineTo(px, py); }
          }
        }
        ctx.stroke();
      }

      // Crosshair overlay.
      if (hover) {
        ctx.save();
        ctx.strokeStyle = axisCol;
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(hover.px, 0); ctx.lineTo(hover.px, cssH);
        ctx.moveTo(0, hover.py); ctx.lineTo(cssW, hover.py);
        ctx.stroke();
        ctx.restore();
      }
    }

    function zoomBy(factor, cxFrac = 0.5, cyFrac = 0.5) {
      const cx = view.xMin + (view.xMax - view.xMin) * cxFrac;
      const cy = view.yMax - (view.yMax - view.yMin) * cyFrac;
      const w = (view.xMax - view.xMin) * factor;
      const h = (view.yMax - view.yMin) * factor;
      view = { xMin: cx - w * cxFrac, xMax: cx + w * (1 - cxFrac), yMin: cy - h * (1 - cyFrac), yMax: cy + h * cyFrac };
      drawPlot();
      updateCalculus();
    }

    function exportPng() {
      canvas.toBlob((blob) => {
        if (blob) { download(blob, 'graph-plot.png'); toast('Exported PNG plot'); }
      }, 'image/png');
    }

    function exportSvg() {
      const w = 960, h = 600;
      const { compiled } = compileActiveCurves();
      const toX = (x) => ((x - view.xMin) / (view.xMax - view.xMin)) * w;
      const toY = (y) => h - ((y - view.yMin) / (view.yMax - view.yMin)) * h;
      const paths = compiled.map((c) => {
        const pts = [];
        const samples = 600;
        for (let i = 0; i <= samples; i++) {
          let x, y;
          if (c.mode === 'cartesian') {
            x = view.xMin + (i / samples) * (view.xMax - view.xMin);
            y = c.fn.evaluate({ x, ...params });
          } else if (c.mode === 'polar') {
            const t = (i / samples) * Math.PI * 2;
            const r = c.fn.evaluate({ t, theta: t, x: t, ...params });
            x = r * Math.cos(t); y = r * Math.sin(t);
          } else {
            const t = (i / samples) * Math.PI * 2;
            x = c.fx.evaluate({ t, ...params }); y = c.fy.evaluate({ t, ...params });
          }
          if (Number.isFinite(x) && Number.isFinite(y) && Math.abs(y) < 1e4) {
            pts.push(`${pts.length ? 'L' : 'M'}${toX(x).toFixed(1)},${toY(y).toFixed(1)}`);
          }
        }
        return `<path d="${pts.join(' ')}" fill="none" stroke="${c.color}" stroke-width="2.2"/>`;
      }).join('');
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="#0b0b0e"/><line x1="${toX(0)}" y1="0" x2="${toX(0)}" y2="${h}" stroke="#666676"/><line x1="0" y1="${toY(0)}" x2="${w}" y2="${toY(0)}" stroke="#666676"/>${paths}</svg>`;
      downloadText(svg, 'graph-plot.svg', 'image/svg+xml;charset=utf-8');
      toast('Exported SVG plot');
    }

    canvas.addEventListener('pointerdown', (e) => {
      dragging = true;
      dragLast = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      if (dragging && dragLast) {
        const dx = ((e.clientX - dragLast.x) / rect.width) * (view.xMax - view.xMin);
        const dy = ((e.clientY - dragLast.y) / rect.height) * (view.yMax - view.yMin);
        view = { xMin: view.xMin - dx, xMax: view.xMax - dx, yMin: view.yMin + dy, yMax: view.yMax + dy };
        dragLast = { x: e.clientX, y: e.clientY };
      }
      const wx = view.xMin + (px / rect.width) * (view.xMax - view.xMin);
      const wy = view.yMax - (py / rect.height) * (view.yMax - view.yMin);
      hover = { px, py };
      coordReadout.textContent = `x: ${wx.toFixed(3)}   y: ${wy.toFixed(3)}`;
      drawPlot();
    });
    canvas.addEventListener('pointerup', () => { dragging = false; dragLast = null; updateCalculus(); });
    canvas.addEventListener('pointerleave', () => { hover = null; dragging = false; drawPlot(); });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      zoomBy(e.deltaY > 0 ? 1.15 : 0.87, (e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height);
    }, { passive: false });

    intAIn.addEventListener('input', updateCalculus);
    intBIn.addEventListener('input', updateCalculus);
    evalXIn.addEventListener('input', updateCalculus);

    const graphPane = el('div', { class: 'gmath-grid' },
      el('div', { class: 'gmath-sidebar' },
        el('div', { class: 'gmath-sec' }, el('h2', { class: 'gmath-h' }, 'Equations'), exprListEl),
        el('div', { class: 'gmath-sec' }, el('h2', { class: 'gmath-h' }, 'Parameters'), paramBox),
        el('div', { class: 'gmath-sec' },
          el('h2', { class: 'gmath-h' }, 'Calculus & Roots'),
          el('div', { class: 'gmath-mini-grid' },
            field('x0', evalXIn),
            field('From a', intAIn),
            field('To b', intBIn),
          ),
          calcOut,
        ),
      ),
      el('div', { class: 'gmath-stage' }, canvas, coordReadout),
    );

    // Matrix Lab view.
    const matAIn = textarea({ value: '4 1 2\n1 3 0\n2 0 5', rows: 5, mono: true, 'aria-label': 'Matrix A' });
    const matBIn = textarea({ value: '1 0 2\n0 2 1\n1 1 3', rows: 5, mono: true, 'aria-label': 'Matrix B' });
    const matOut = el('pre', { class: 'output' }, 'Choose an operation below to compute results.');

    function runMatrixOp(op) {
      try {
        const A = parseMatrixText(matAIn.value);
        let text = '';
        if (op === 'det') {
          const d = matrixDeterminant(A);
          const eig = matrixEigen2x2(A);
          text = `det(A) = ${Number(d.toFixed(6))}`;
          if (eig) {
            text += eig.real
              ? `\nEigenvalues (2x2): ${eig.values.map((v) => Number(v.toFixed(5))).join(', ')}`
              : `\nEigenvalues (2x2): ${eig.re.toFixed(4)} +/- ${eig.im.toFixed(4)}i`;
          }
        } else if (op === 'inv') {
          text = `Inverse A^-1:\n${formatMatrix(matrixInverse(A))}`;
        } else if (op === 'rref') {
          const { rref, rank } = matrixRref(A);
          text = `Rank(A) = ${rank}\nRREF(A):\n${formatMatrix(rref)}`;
        } else if (op === 'trans') {
          text = `Transpose A^T:\n${formatMatrix(matrixTranspose(A))}`;
        } else if (op === 'mul') {
          const B = parseMatrixText(matBIn.value);
          text = `A * B:\n${formatMatrix(matrixMultiply(A, B))}`;
        } else if (op === 'add') {
          const B = parseMatrixText(matBIn.value);
          text = `A + B:\n${formatMatrix(matrixAdd(A, B, 1))}`;
        } else if (op === 'sub') {
          const B = parseMatrixText(matBIn.value);
          text = `A - B:\n${formatMatrix(matrixAdd(A, B, -1))}`;
        } else if (op === 'solve') {
          const B = parseMatrixText(matBIn.value);
          const x = matrixMultiply(matrixInverse(A), B);
          text = `Solution X for A * X = B:\n${formatMatrix(x)}`;
        }
        matOut.textContent = text;
        statusEl.textContent = `Matrix operation "${op}" succeeded.`;
        statusEl.className = 'tool-status is-ok';
      } catch (err) {
        matOut.textContent = `Error: ${err.message}`;
        statusEl.textContent = err.message;
        statusEl.className = 'tool-status is-error';
      }
    }

    const matrixPane = el('div', { class: 'stack', style: 'padding:16px;', hidden: true },
      el('div', { class: 'grid-2' },
        field('Matrix A (rows by newline, entries by space or comma)', matAIn),
        field('Matrix B (for A+B, A-B, A*B, or solving A*X = B)', matBIn),
      ),
      el('div', { class: 'toolbar' },
        button('det(A) & Eigen', () => runMatrixOp('det'), { variant: 'primary', size: 'sm' }),
        button('Inverse A^-1', () => runMatrixOp('inv'), { size: 'sm' }),
        button('RREF & Rank', () => runMatrixOp('rref'), { size: 'sm' }),
        button('Transpose A^T', () => runMatrixOp('trans'), { size: 'sm' }),
        button('A * B', () => runMatrixOp('mul'), { size: 'sm' }),
        button('A + B', () => runMatrixOp('add'), { size: 'sm' }),
        button('A - B', () => runMatrixOp('sub'), { size: 'sm' }),
        button('Solve A*X = B', () => runMatrixOp('solve'), { size: 'sm' }),
        button('Copy output', () => copyWithToast(matOut.textContent), { size: 'sm', icon: 'copy' }),
      ),
      matOut,
    );

    function switchTab(next) {
      tab = next;
      graphPane.hidden = tab !== 'graph';
      matrixPane.hidden = tab !== 'matrix';
      graphTabBtn.classList.toggle('btn--primary', tab === 'graph');
      matrixTabBtn.classList.toggle('btn--primary', tab === 'matrix');
      if (tab === 'graph') requestAnimationFrame(drawPlot);
    }

    const shell = el('div', { class: 'studio' }, topBar, graphPane, matrixPane);
    root.replaceChildren(el('div', { class: 'stack' }, shell, statusEl));

    syncParamsUI();
    renderExprList();
    updateCalculus();
    const onResize = () => { if (tab === 'graph') drawPlot(); };
    window.addEventListener('resize', onResize);
    const themeObs = new MutationObserver(() => { if (tab === 'graph') drawPlot(); });
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    requestAnimationFrame(drawPlot);

    return () => {
      window.removeEventListener('resize', onResize);
      themeObs.disconnect();
    };
  },
};
