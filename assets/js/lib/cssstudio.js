// Pure-JS CSS Cubic-Bezier evaluator, @keyframes code generator, and Grid/Flexbox code emitter.

export const BEZIER_PRESETS = [
  { id: 'easeOutExpo', label: 'easeOutExpo (snappy UI)', p: [0.16, 1, 0.3, 1] },
  { id: 'easeOutCubic', label: 'easeOutCubic (smooth)', p: [0.33, 1, 0.68, 1] },
  { id: 'easeInOutCubic', label: 'easeInOutCubic (balanced)', p: [0.65, 0, 0.35, 1] },
  { id: 'springBack', label: 'springOvershoot', p: [0.34, 1.56, 0.64, 1] },
  { id: 'anticipate', label: 'anticipateBack', p: [0.68, -0.55, 0.27, 1.55] },
  { id: 'ease', label: 'CSS ease', p: [0.25, 0.1, 0.25, 1] },
];

export function sampleCubicBezier(p1x, p1y, p2x, p2y, steps = 60) {
  const pts = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const mt = 1 - t;
    const x = 3 * mt * mt * t * p1x + 3 * mt * t * t * p2x + t * t * t;
    const y = 3 * mt * mt * t * p1y + 3 * mt * t * t * p2y + t * t * t;
    pts.push({ t, x, y });
  }
  return pts;
}

export function formatCubicBezier(p1x, p1y, p2x, p2y) {
  const f = (n) => Number(Number(n).toFixed(3));
  return `cubic-bezier(${f(p1x)}, ${f(p1y)}, ${f(p2x)}, ${f(p2y)})`;
}

export function generateKeyframesCss({ name = 'chromeSlide', durationMs = 700, timing = 'ease-out', iteration = 'infinite', direction = 'alternate', stops = [] } = {}) {
  const safeName = String(name || 'customAnim').replace(/[^a-zA-Z0-9_-]/g, '') || 'customAnim';
  const ordered = [...stops].sort((a, b) => a.pct - b.pct);
  const body = ordered.map((s) => {
    const tf = `translate(${s.tx || 0}px, ${s.ty || 0}px) scale(${s.scale ?? 1}) rotate(${s.rotate || 0}deg)`;
    return `  ${s.pct}% {\n    transform: ${tf};\n    opacity: ${s.opacity ?? 1};\n    border-radius: ${s.radius ?? 12}px;\n  }`;
  }).join('\n');
  return `@keyframes ${safeName} {\n${body}\n}\n\n.animated-box {\n  animation: ${safeName} ${durationMs}ms ${timing} ${iteration} ${direction};\n}`;
}

export function generateLayoutCss({ mode = 'grid', cols = 3, rows = 2, gap = 12, direction = 'row', wrap = 'wrap', justify = 'flex-start', align = 'stretch', itemCount = 6 } = {}) {
  if (mode === 'grid') {
    const css = `.layout-container {\n  display: grid;\n  grid-template-columns: repeat(${cols}, minmax(0, 1fr));\n  grid-template-rows: repeat(${rows}, auto);\n  gap: ${gap}px;\n}`;
    const html = `<div class="layout-container">\n${Array.from({ length: itemCount }, (_, i) => `  <div class="layout-item">${i + 1}</div>`).join('\n')}\n</div>`;
    return { css, html };
  }
  const css = `.layout-container {\n  display: flex;\n  flex-direction: ${direction};\n  flex-wrap: ${wrap};\n  justify-content: ${justify};\n  align-items: ${align};\n  gap: ${gap}px;\n}`;
  const html = `<div class="layout-container">\n${Array.from({ length: itemCount }, (_, i) => `  <div class="layout-item">${i + 1}</div>`).join('\n')}\n</div>`;
  return { css, html };
}
