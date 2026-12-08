// Pure-JS raster image to SVG vector contour tracer.
// Supports monochrome silhouette thresholding and multi-color palette quantization with curve smoothing.

function perpDistPt(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  if (dx === 0 && dy === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy);
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

export function simplifyClosedLoop(pts, tol = 1.0) {
  if (pts.length <= 4 || tol <= 0) return pts;
  // Remove intermediate collinear points first.
  const dedup = [];
  for (let i = 0; i < pts.length; i += 1) {
    const prev = pts[(i - 1 + pts.length) % pts.length];
    const cur = pts[i];
    const next = pts[(i + 1) % pts.length];
    const cross = (cur[0] - prev[0]) * (next[1] - cur[1]) - (cur[1] - prev[1]) * (next[0] - cur[0]);
    if (Math.abs(cross) > 1e-6) dedup.push(cur);
  }
  if (dedup.length <= 3) return dedup;

  // Ramer-Douglas-Peucker split between two opposite vertices.
  const rdp = (arr, t) => {
    if (arr.length <= 2) return arr;
    let maxD = 0;
    let idx = 0;
    for (let i = 1; i < arr.length - 1; i += 1) {
      const d = perpDistPt(arr[i], arr[0], arr[arr.length - 1]);
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > t) {
      const l = rdp(arr.slice(0, idx + 1), t);
      const r = rdp(arr.slice(idx), t);
      return [...l.slice(0, -1), ...r];
    }
    return [arr[0], arr[arr.length - 1]];
  };

  const half = Math.floor(dedup.length / 2);
  const firstHalf = rdp(dedup.slice(0, half + 1), tol);
  const secondHalf = rdp([...dedup.slice(half), dedup[0]], tol);
  const merged = [...firstHalf.slice(0, -1), ...secondHalf.slice(0, -1)];
  return merged.length >= 3 ? merged : dedup;
}

export function chaikinSmoothLoop(pts, iterations = 1) {
  let cur = pts;
  for (let it = 0; it < iterations; it += 1) {
    if (cur.length < 3) break;
    const next = [];
    for (let i = 0; i < cur.length; i += 1) {
      const a = cur[i];
      const b = cur[(i + 1) % cur.length];
      next.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
      next.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    cur = next;
  }
  return cur;
}

/** Traces directed boundary loops of foreground pixels (mask[y * w + x] === 1). */
export function traceBinaryMaskLoops(mask, width, height, { minArea = 4 } = {}) {
  const edgeMap = new Map();
  const key = (x, y) => `${x},${y}`;
  const addEdge = (x1, y1, x2, y2) => {
    const k = key(x1, y1);
    let list = edgeMap.get(k);
    if (!list) { list = []; edgeMap.set(k, list); }
    list.push({ x1, y1, x2, y2, used: false });
  };

  // Emit clockwise boundary directed segments around filled unit squares.
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!mask[y * width + x]) continue;
      if (y === 0 || !mask[(y - 1) * width + x]) addEdge(x, y, x + 1, y);
      if (x === width - 1 || !mask[y * width + x + 1]) addEdge(x + 1, y, x + 1, y + 1);
      if (y === height - 1 || !mask[(y + 1) * width + x]) addEdge(x + 1, y + 1, x, y + 1);
      if (x === 0 || !mask[y * width + x - 1]) addEdge(x, y + 1, x, y);
    }
  }

  const loops = [];
  for (const list of edgeMap.values()) {
    for (const startEdge of list) {
      if (startEdge.used) continue;
      startEdge.used = true;
      const pts = [[startEdge.x1, startEdge.y1]];
      let cx = startEdge.x2;
      let cy = startEdge.y2;
      let dx = cx - startEdge.x1;
      let dy = cy - startEdge.y1;
      let guard = 0;

      while ((cx !== startEdge.x1 || cy !== startEdge.y1) && guard < width * height * 4) {
        guard += 1;
        pts.push([cx, cy]);
        const candidates = (edgeMap.get(key(cx, cy)) || []).filter((e) => !e.used);
        if (!candidates.length) break;
        // Prefer turning left/right or continuing cleanly over self-crossing.
        let picked = candidates[0];
        if (candidates.length > 1) {
          // Cross product to consistently turn right around holes without mixing loops.
          picked = candidates.find((c) => {
            const ndx = c.x2 - c.x1;
            const ndy = c.y2 - c.y1;
            return dx * ndy - dy * ndx > 0;
          }) || candidates.find((c) => (c.x2 - c.x1) === dx && (c.y2 - c.y1) === dy) || candidates[0];
        }
        picked.used = true;
        dx = picked.x2 - picked.x1;
        dy = picked.y2 - picked.y1;
        cx = picked.x2;
        cy = picked.y2;
      }

      if (pts.length >= 4) {
        // Compute signed shoelace area (x2 of actual area).
        let area2 = 0;
        for (let i = 0; i < pts.length; i += 1) {
          const [ax, ay] = pts[i];
          const [bx, by] = pts[(i + 1) % pts.length];
          area2 += ax * by - bx * ay;
        }
        if (Math.abs(area2) * 0.5 >= minArea) loops.push(pts);
      }
    }
  }
  return loops;
}

function loopToPathData(pts, { simplify = 1.0, smooth = 1 } = {}) {
  let out = simplifyClosedLoop(pts, simplify);
  if (smooth > 0) out = chaikinSmoothLoop(out, smooth);
  if (out.length < 3) return '';
  return `M${out.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L')}Z`;
}

function quantizeColors(rgba, width, height, kColors, alphaMin = 128) {
  const step = Math.max(1, Math.floor((width * height) / 4000));
  const samples = [];
  for (let i = 0; i < width * height; i += step) {
    const o = i * 4;
    if (rgba[o + 3] < alphaMin) continue;
    samples.push([rgba[o], rgba[o + 1], rgba[o + 2]]);
  }
  if (!samples.length) return [];

  // Deterministic farthest-point seed initialization so results stay repeatable.
  const centroids = [samples[0]];
  while (centroids.length < kColors && centroids.length < samples.length) {
    let bestPt = samples[0];
    let bestD = -1;
    for (const s of samples) {
      let minC = Infinity;
      for (const c of centroids) {
        const d = (s[0] - c[0]) ** 2 + (s[1] - c[1]) ** 2 + (s[2] - c[2]) ** 2;
        if (d < minC) minC = d;
      }
      if (minC > bestD) { bestD = minC; bestPt = s; }
    }
    if (bestD === 0) break;
    centroids.push([...bestPt]);
  }

  for (let iter = 0; iter < 6; iter += 1) {
    const sums = centroids.map(() => [0, 0, 0, 0]);
    for (const s of samples) {
      let best = 0;
      let minD = Infinity;
      for (let c = 0; c < centroids.length; c += 1) {
        const d = (s[0] - centroids[c][0]) ** 2 + (s[1] - centroids[c][1]) ** 2 + (s[2] - centroids[c][2]) ** 2;
        if (d < minD) { minD = d; best = c; }
      }
      sums[best][0] += s[0];
      sums[best][1] += s[1];
      sums[best][2] += s[2];
      sums[best][3] += 1;
    }
    for (let c = 0; c < centroids.length; c += 1) {
      if (sums[c][3] > 0) {
        centroids[c] = [
          Math.round(sums[c][0] / sums[c][3]),
          Math.round(sums[c][1] / sums[c][3]),
          Math.round(sums[c][2] / sums[c][3]),
        ];
      }
    }
  }
  return centroids;
}

const rgbHex = ([r, g, b]) => `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;

export function traceImageToSvg(rgba, width, height, {
  mode = 'mono',
  threshold = 140,
  invert = false,
  colors = 5,
  simplify = 1.0,
  smooth = 1,
  minArea = 4,
  monoColor = '#111115',
  ignoreLightBg = true,
} = {}) {
  const pathList = [];
  let nodeCount = 0;

  if (mode === 'mono') {
    const mask = new Uint8Array(width * height);
    for (let i = 0; i < width * height; i += 1) {
      const o = i * 4;
      if (rgba[o + 3] < 96) continue;
      const lum = 0.2126 * rgba[o] + 0.7152 * rgba[o + 1] + 0.0722 * rgba[o + 2];
      const dark = invert ? lum > threshold : lum < threshold;
      mask[i] = dark ? 1 : 0;
    }
    const loops = traceBinaryMaskLoops(mask, width, height, { minArea });
    const dParts = [];
    for (const lp of loops) {
      const d = loopToPathData(lp, { simplify, smooth });
      if (d) {
        dParts.push(d);
        nodeCount += (d.match(/[ML]/g) || []).length;
      }
    }
    if (dParts.length) {
      pathList.push(`<path fill="${monoColor}" fill-rule="evenodd" d="${dParts.join('')}"/>`);
    }
  } else {
    const palette = quantizeColors(rgba, width, height, Math.max(2, Math.min(12, colors)));
    if (palette.length) {
      const labels = new Int16Array(width * height).fill(-1);
      const counts = new Int32Array(palette.length);
      for (let i = 0; i < width * height; i += 1) {
        const o = i * 4;
        if (rgba[o + 3] < 96) continue;
        let best = 0;
        let minD = Infinity;
        for (let c = 0; c < palette.length; c += 1) {
          const d = (rgba[o] - palette[c][0]) ** 2 + (rgba[o + 1] - palette[c][1]) ** 2 + (rgba[o + 2] - palette[c][2]) ** 2;
          if (d < minD) { minD = d; best = c; }
        }
        labels[i] = best;
        counts[best] += 1;
      }

      // Skip near-white background cluster if requested and dominant.
      const order = palette.map((c, idx) => ({ idx, lum: c[0] + c[1] + c[2], cnt: counts[idx] }))
        .sort((a, b) => b.cnt - a.cnt);

      for (let k = 0; k < order.length; k += 1) {
        const { idx, lum } = order[k];
        if (ignoreLightBg && k === 0 && lum > 730) continue;
        const mask = new Uint8Array(width * height);
        for (let i = 0; i < labels.length; i += 1) {
          if (labels[i] === idx) mask[i] = 1;
        }
        const loops = traceBinaryMaskLoops(mask, width, height, { minArea });
        const dParts = [];
        for (const lp of loops) {
          const d = loopToPathData(lp, { simplify, smooth });
          if (d) {
            dParts.push(d);
            nodeCount += (d.match(/[ML]/g) || []).length;
          }
        }
        if (dParts.length) {
          pathList.push(`<path fill="${rgbHex(palette[idx])}" fill-rule="evenodd" d="${dParts.join('')}"/>`);
        }
      }
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${pathList.join('')}</svg>`;
  return { svg, layers: pathList.length, nodes: nodeCount };
}
