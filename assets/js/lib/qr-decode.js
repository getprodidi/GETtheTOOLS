// Pure JavaScript ISO/IEC 18004 QR Code decoder (Versions 1-10, EC L/M/Q/H, Numeric/Alphanumeric/Byte UTF-8)
// with GF(256) Reed-Solomon syndrome & error correction + Otsu binarization & finder-pattern sampler.

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) GF_EXP[i] = GF_EXP[i - 255];
}

const gfMul = (a, b) => (a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]]);
const gfInv = (a) => GF_EXP[255 - GF_LOG[a]];

function polyScale(p, x) {
  return p.map((c) => gfMul(c, x));
}

function polyMul(p, q) {
  const out = new Array(p.length + q.length - 1).fill(0);
  for (let j = 0; j < q.length; j += 1) {
    for (let i = 0; i < p.length; i += 1) out[i + j] ^= gfMul(p[i], q[j]);
  }
  return out;
}

function polyEval(p, x) {
  let y = p[0];
  for (let i = 1; i < p.length; i += 1) y = gfMul(y, x) ^ p[i];
  return y;
}

/** Corrects single/multi-byte errors in a Reed-Solomon codeword block [data..., ec...]. */
function rsDecodeBlock(block, ecCount) {
  const n = block.length;
  const synd = new Array(ecCount);
  let hasErr = false;
  for (let i = 0; i < ecCount; i += 1) {
    const s = polyEval(block, GF_EXP[i]);
    synd[i] = s;
    if (s !== 0) hasErr = true;
  }
  if (!hasErr) return { data: block.slice(0, n - ecCount), errors: 0 };

  // Berlekamp-Massey for error locator sigma(x) (ascending degree: sigma[0] = 1).
  let errLoc = [1];
  let oldLoc = [1];
  for (let i = 0; i < ecCount; i += 1) {
    let delta = synd[i];
    for (let j = 1; j < errLoc.length; j += 1) delta ^= gfMul(errLoc[j], synd[i - j]);
    oldLoc = [0, ...oldLoc];
    if (delta !== 0) {
      if (oldLoc.length > errLoc.length) {
        const nextLoc = polyScale(oldLoc, delta);
        oldLoc = polyScale(errLoc, gfInv(delta));
        errLoc = nextLoc;
      }
      const scale = polyScale(oldLoc, delta);
      const maxLen = Math.max(errLoc.length, scale.length);
      const next = new Array(maxLen).fill(0);
      for (let j = 0; j < errLoc.length; j += 1) next[j] ^= errLoc[j];
      for (let j = 0; j < scale.length; j += 1) next[j] ^= scale[j];
      errLoc = next;
    }
  }

  const errCount = errLoc.length - 1;
  if (errCount * 2 > ecCount) throw new Error('Too many QR Reed-Solomon errors to correct.');

  // Chien search (errLoc ascending -> reverse to evaluate with polyEval).
  const errLocDesc = [...errLoc].reverse();
  const errPos = [];
  for (let i = 0; i < n; i += 1) {
    if (polyEval(errLocDesc, GF_EXP[i]) === 0) {
      const pos = n - 1 - (i === 0 ? 0 : 255 - i);
      if (pos >= 0 && pos < n) errPos.push({ pos, invX: GF_EXP[i], X: GF_EXP[(255 - i) % 255] });
    }
  }
  if (errPos.length !== errCount) {
    // Retry using standard power evaluation sum(errLoc[j] * invX^j) === 0.
    errPos.length = 0;
    for (let p = 0; p < n; p += 1) {
      const power = n - 1 - p;
      const X = GF_EXP[power];
      const invX = gfInv(X);
      let acc = 0;
      let xi = 1;
      for (let j = 0; j < errLoc.length; j += 1) {
        acc ^= gfMul(errLoc[j], xi);
        xi = gfMul(xi, invX);
      }
      if (acc === 0) errPos.push({ pos: p, invX, X });
    }
  }
  if (errPos.length !== errCount) throw new Error('Failed to locate QR Reed-Solomon error positions.');

  // Error evaluator omega(x) = (synd(x) * errLoc(x)) mod x^ecCount.
  const syndAsc = [...synd];
  const omegaFull = new Array(ecCount).fill(0);
  for (let i = 0; i < ecCount; i += 1) {
    let val = 0;
    for (let j = 0; j <= i && j < errLoc.length; j += 1) val ^= gfMul(errLoc[j], syndAsc[i - j]);
    omegaFull[i] = val;
  }

  // Forney algorithm: e_k = X_k * omega(X_k^-1) / errLoc'(X_k^-1).
  const out = [...block];
  for (const { pos, invX, X } of errPos) {
    let num = 0;
    let xi = 1;
    for (let j = 0; j < omegaFull.length; j += 1) {
      num ^= gfMul(omegaFull[j], xi);
      xi = gfMul(xi, invX);
    }
    let den = 0;
    let xi2 = 1;
    const invX2 = gfMul(invX, invX);
    for (let j = 1; j < errLoc.length; j += 2) {
      den ^= gfMul(errLoc[j], xi2);
      xi2 = gfMul(xi2, invX2);
    }
    if (den === 0) throw new Error('Zero denominator in QR Forney step.');
    out[pos] ^= gfMul(X, gfMul(num, gfInv(den)));
  }

  // Re-verify syndromes.
  for (let i = 0; i < ecCount; i += 1) {
    if (polyEval(out, GF_EXP[i]) !== 0) throw new Error('Unrecoverable QR codeword error.');
  }
  return { data: out.slice(0, n - ecCount), errors: errCount };
}

// Version 1..10 EC block specs: ecLevel 0=M(00),1=L(01),2=H(10),3=Q(11) matching ISO format indicator bits.
const EC_SPEC = {
  1:  { L: [[1, 26, 19]], M: [[1, 26, 16]], Q: [[1, 26, 13]], H: [[1, 26, 9]] },
  2:  { L: [[1, 44, 34]], M: [[1, 44, 28]], Q: [[1, 44, 22]], H: [[1, 44, 16]] },
  3:  { L: [[1, 70, 55]], M: [[1, 70, 44]], Q: [[2, 35, 17]], H: [[2, 35, 13]] },
  4:  { L: [[1, 100, 80]], M: [[2, 50, 32]], Q: [[2, 50, 24]], H: [[4, 25, 9]] },
  5:  { L: [[1, 134, 108]], M: [[2, 67, 43]], Q: [[2, 33, 15], [2, 34, 16]], H: [[2, 33, 11], [2, 34, 12]] },
  6:  { L: [[2, 86, 68]], M: [[4, 43, 27]], Q: [[4, 43, 19]], H: [[4, 43, 15]] },
  7:  { L: [[2, 98, 78]], M: [[4, 49, 31]], Q: [[2, 32, 14], [4, 33, 15]], H: [[4, 39, 13], [1, 40, 14]] },
  8:  { L: [[2, 121, 97]], M: [[2, 60, 38], [2, 61, 39]], Q: [[4, 40, 18], [2, 41, 19]], H: [[4, 40, 14], [2, 41, 15]] },
  9:  { L: [[2, 146, 116]], M: [[3, 58, 36], [2, 59, 37]], Q: [[4, 36, 16], [4, 37, 17]], H: [[4, 36, 12], [4, 37, 13]] },
  10: { L: [[2, 86, 68], [2, 87, 69]], M: [[4, 69, 43], [1, 70, 44]], Q: [[6, 43, 19], [2, 44, 20]], H: [[6, 43, 15], [2, 44, 16]] },
};

const ALIGN_COORDS = {
  1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34],
  7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50],
};

const FORMAT_EC_MAP = ['M', 'L', 'H', 'Q'];
const FORMAT_LOOKUP = [
  [0x5412, 1, 0], [0x5125, 1, 1], [0x5e7c, 1, 2], [0x5b4b, 1, 3],
  [0x45f9, 1, 4], [0x40ce, 1, 5], [0x4f97, 1, 6], [0x4aa0, 1, 7],
  [0x77c4, 0, 0], [0x72f3, 0, 1], [0x7daa, 0, 2], [0x789d, 0, 3],
  [0x662f, 0, 4], [0x6318, 0, 5], [0x6c41, 0, 6], [0x6976, 0, 7],
  [0x1689, 3, 0], [0x13be, 3, 1], [0x1ce7, 3, 2], [0x19d0, 3, 3],
  [0x0762, 3, 4], [0x0255, 3, 5], [0x0d0c, 3, 6], [0x083b, 3, 7],
  [0x355f, 2, 0], [0x3068, 2, 1], [0x3f31, 2, 2], [0x3a06, 2, 3],
  [0x24b4, 2, 4], [0x2183, 2, 5], [0x2eda, 2, 6], [0x2bed, 2, 7],
];

const popcount = (n) => {
  let c = 0;
  let v = n >>> 0;
  while (v) { c += v & 1; v >>>= 1; }
  return c;
};

function decodeFormatInfo(bits1, bits2) {
  let best = null;
  let bestDist = 4;
  for (const [pattern, ecCode, mask] of FORMAT_LOOKUP) {
    const d1 = popcount(bits1 ^ pattern);
    const d2 = popcount(bits2 ^ pattern);
    const d = Math.min(d1, d2);
    if (d < bestDist) {
      bestDist = d;
      best = { ecLevel: FORMAT_EC_MAP[ecCode], mask };
    }
  }
  return best;
}

const MASK_FNS = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

function buildFunctionMask(version, size) {
  const fn = Array.from({ length: size }, () => new Uint8Array(size));
  const mark = (r0, c0, h, w) => {
    for (let r = Math.max(0, r0); r < Math.min(size, r0 + h); r += 1) {
      for (let c = Math.max(0, c0); c < Math.min(size, c0 + w); c += 1) fn[r][c] = 1;
    }
  };
  mark(0, 0, 9, 9);
  mark(0, size - 8, 9, 8);
  mark(size - 8, 0, 8, 9);
  for (let i = 8; i < size - 8; i += 1) { fn[6][i] = 1; fn[i][6] = 1; }
  const align = ALIGN_COORDS[version] || [];
  for (const r of align) {
    for (const c of align) {
      if ((r === 6 && c === 6) || (r === 6 && c === size - 7) || (r === size - 7 && c === 6)) continue;
      mark(r - 2, c - 2, 5, 5);
    }
  }
  if (version >= 7) {
    mark(0, size - 11, 6, 3);
    mark(size - 11, 0, 3, 6);
  }
  return fn;
}

const ALPHANUMERIC = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';

function decodeBitStream(bytes, version) {
  let bitPos = 0;
  const totalBits = bytes.length * 8;
  const readBits = (n) => {
    if (bitPos + n > totalBits) return -1;
    let v = 0;
    for (let i = 0; i < n; i += 1) {
      const byteIdx = bitPos >> 3;
      const bitIdx = 7 - (bitPos & 7);
      v = (v << 1) | ((bytes[byteIdx] >> bitIdx) & 1);
      bitPos += 1;
    }
    return v;
  };

  const chunks = [];
  while (bitPos + 4 <= totalBits) {
    const mode = readBits(4);
    if (mode <= 0) break;
    if (mode === 7) {
      // ECI assignment: skip 1-3 header bytes cleanly.
      const b0 = readBits(8);
      if (b0 < 0) break;
      if ((b0 & 0x80) !== 0 && (b0 & 0xc0) === 0x80) readBits(8);
      else if ((b0 & 0xe0) === 0xc0) readBits(16);
      continue;
    }
    if (mode === 1) {
      const countBits = version <= 9 ? 10 : 12;
      let count = readBits(countBits);
      if (count < 0) break;
      while (count >= 3) { chunks.push(String(readBits(10)).padStart(3, '0')); count -= 3; }
      if (count === 2) chunks.push(String(readBits(7)).padStart(2, '0'));
      else if (count === 1) chunks.push(String(readBits(4)));
    } else if (mode === 2) {
      const countBits = version <= 9 ? 9 : 11;
      let count = readBits(countBits);
      if (count < 0) break;
      while (count >= 2) {
        const v = readBits(11);
        chunks.push(ALPHANUMERIC[Math.floor(v / 45)] + ALPHANUMERIC[v % 45]);
        count -= 2;
      }
      if (count === 1) chunks.push(ALPHANUMERIC[readBits(6)]);
    } else if (mode === 4) {
      const countBits = version <= 9 ? 8 : 16;
      const count = readBits(countBits);
      if (count < 0) break;
      const outBytes = new Uint8Array(count);
      for (let i = 0; i < count; i += 1) {
        const b = readBits(8);
        if (b < 0) break;
        outBytes[i] = b;
      }
      chunks.push(new TextDecoder('utf-8', { fatal: false }).decode(outBytes));
    } else {
      throw new Error(`Unsupported QR data mode (${mode}).`);
    }
  }
  return chunks.join('');
}

/** Decodes an exact boolean/0-1 module grid of size N x N (Version 1-10). */
export function decodeQrMatrix(modules) {
  const size = modules.length;
  const version = Math.round((size - 21) / 4) + 1;
  if (size < 21 || version < 1 || version > 10 || (size - 21) % 4 !== 0) {
    throw new Error(`Unsupported QR grid dimension ${size}x${size}.`);
  }

  let f1 = 0;
  for (let i = 0; i <= 5; i += 1) f1 = (f1 << 1) | (modules[8][i] ? 1 : 0);
  f1 = (f1 << 1) | (modules[8][7] ? 1 : 0);
  f1 = (f1 << 1) | (modules[8][8] ? 1 : 0);
  f1 = (f1 << 1) | (modules[7][8] ? 1 : 0);
  for (let i = 5; i >= 0; i -= 1) f1 = (f1 << 1) | (modules[i][8] ? 1 : 0);

  let f2 = 0;
  for (let i = size - 1; i >= size - 7; i -= 1) f2 = (f2 << 1) | (modules[i][8] ? 1 : 0);
  for (let i = size - 8; i < size; i += 1) f2 = (f2 << 1) | (modules[8][i] ? 1 : 0);

  const fmt = decodeFormatInfo(f1, f2);
  if (!fmt) throw new Error('Could not decode QR format header.');

  const fnMask = buildFunctionMask(version, size);
  const maskBit = MASK_FNS[fmt.mask];
  const rawBytes = [];
  let cur = 0;
  let bitCount = 0;
  let dir = -1;

  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1;
    for (let step = 0; step < size; step += 1) {
      const r = dir === -1 ? size - 1 - step : step;
      for (let dc = 0; dc < 2; dc += 1) {
        const c = col - dc;
        if (fnMask[r][c]) continue;
        const bit = (modules[r][c] ? 1 : 0) ^ (maskBit(r, c) ? 1 : 0);
        cur = (cur << 1) | bit;
        bitCount += 1;
        if (bitCount === 8) {
          rawBytes.push(cur);
          cur = 0;
          bitCount = 0;
        }
      }
    }
    dir *= -1;
  }

  const groups = EC_SPEC[version]?.[fmt.ecLevel];
  if (!groups) throw new Error(`Missing EC spec for v${version}-${fmt.ecLevel}.`);

  const blocks = [];
  for (const [count, totalCw, dataCw] of groups) {
    for (let i = 0; i < count; i += 1) blocks.push({ totalCw, dataCw, ecCw: totalCw - dataCw, cw: [] });
  }
  const maxData = Math.max(...blocks.map((b) => b.dataCw));
  let ptr = 0;
  for (let i = 0; i < maxData; i += 1) {
    for (const b of blocks) if (i < b.dataCw && ptr < rawBytes.length) b.cw.push(rawBytes[ptr++]);
  }
  const ecCount = blocks[0].ecCw;
  for (let i = 0; i < ecCount; i += 1) {
    for (const b of blocks) if (ptr < rawBytes.length) b.cw.push(rawBytes[ptr++]);
  }

  const recovered = [];
  let correctedErrors = 0;
  for (const b of blocks) {
    const res = rsDecodeBlock(b.cw, b.ecCw);
    correctedErrors += res.errors;
    recovered.push(...res.data);
  }

  const text = decodeBitStream(Uint8Array.from(recovered), version);
  return { text, version, ecLevel: fmt.ecLevel, mask: fmt.mask, correctedErrors };
}

function rotateMatrixCw(m) {
  const n = m.length;
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => m[n - 1 - c][r]));
}

function otsuThreshold(luma) {
  const hist = new Uint32Array(256);
  for (let i = 0; i < luma.length; i += 1) hist[luma[i]] += 1;
  let sum = 0;
  for (let i = 0; i < 256; i += 1) sum += i * hist[i];
  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let thresh = 128;
  const total = luma.length;
  for (let t = 0; t < 256; t += 1) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > maxVar) { maxVar = between; thresh = t; }
  }
  return thresh;
}

function checkRatio11311(counts) {
  const total = counts[0] + counts[1] + counts[2] + counts[3] + counts[4];
  if (total < 7) return false;
  const mod = total / 7;
  const varLimit = mod * 0.55;
  return Math.abs(counts[0] - mod) < varLimit
    && Math.abs(counts[1] - mod) < varLimit
    && Math.abs(counts[2] - 3 * mod) < 3 * varLimit
    && Math.abs(counts[3] - mod) < varLimit
    && Math.abs(counts[4] - mod) < varLimit;
}

function findFinderCenters(bits, w, h) {
  const candidates = [];
  const step = h > 500 ? 2 : 1;

  for (let y = 0; y < h; y += step) {
    const counts = [0, 0, 0, 0, 0];
    let state = 0;
    for (let x = 0; x < w; x += 1) {
      const dark = bits[y * w + x] === 1;
      if (dark) {
        if (state & 1) state += 1;
        counts[state] += 1;
      } else if ((state & 1) === 0) {
        if (state === 4) {
          if (checkRatio11311(counts)) {
            const total = counts[0] + counts[1] + counts[2] + counts[3] + counts[4];
            const cx = x - counts[4] - counts[3] - counts[2] / 2;
            const modSize = total / 7;
            // Cross-check vertical center run.
            const vc = [0, 0, 0, 0, 0];
            const ix = Math.round(cx);
            let iy = y;
            while (iy >= 0 && bits[iy * w + ix] === 1) { vc[2] += 1; iy -= 1; }
            while (iy >= 0 && bits[iy * w + ix] === 0) { vc[1] += 1; iy -= 1; }
            while (iy >= 0 && bits[iy * w + ix] === 1) { vc[0] += 1; iy -= 1; }
            iy = y + 1;
            while (iy < h && bits[iy * w + ix] === 1) { vc[2] += 1; iy += 1; }
            while (iy < h && bits[iy * w + ix] === 0) { vc[3] += 1; iy += 1; }
            while (iy < h && bits[iy * w + ix] === 1) { vc[4] += 1; iy += 1; }
            if (checkRatio11311(vc)) {
              const vyTop = y - Math.floor(vc[2] / 2);
              const vyBot = y + Math.floor(vc[2] / 2);
              const cy = (vyTop + vyBot) / 2;
              const existing = candidates.find((p) => Math.hypot(p.x - cx, p.y - cy) < modSize * 2.5);
              if (existing) {
                const c = existing.n;
                existing.x = (existing.x * c + cx) / (c + 1);
                existing.y = (existing.y * c + cy) / (c + 1);
                existing.mod = (existing.mod * c + modSize) / (c + 1);
                existing.n += 1;
              } else {
                candidates.push({ x: cx, y: cy, mod: modSize, n: 1 });
              }
            }
          }
          counts[0] = counts[2]; counts[1] = counts[3]; counts[2] = counts[4];
          counts[3] = 1; counts[4] = 0; state = 3;
        } else {
          state += 1;
          counts[state] += 1;
        }
      } else {
        counts[state] += 1;
      }
    }
  }
  return candidates.sort((a, b) => b.n - a.n);
}

/** Locates finder patterns in RGBA ImageData and decodes the QR code offline. */
export function decodeQrImageData(rgba, width, height) {
  const nPx = width * height;
  const luma = new Uint8Array(nPx);
  for (let i = 0; i < nPx; i += 1) {
    const o = i * 4;
    const alpha = rgba[o + 3] / 255;
    const r = rgba[o] * alpha + 255 * (1 - alpha);
    const g = rgba[o + 1] * alpha + 255 * (1 - alpha);
    const b = rgba[o + 2] * alpha + 255 * (1 - alpha);
    luma[i] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
  }

  const thresh = otsuThreshold(luma);
  for (const invert of [false, true]) {
    const bits = new Uint8Array(nPx);
    for (let i = 0; i < nPx; i += 1) bits[i] = (invert ? luma[i] > thresh : luma[i] <= thresh) ? 1 : 0;

    const finders = findFinderCenters(bits, width, height);
    if (finders.length < 3) continue;

    // Order top 3 finder centers into TL, TR, BL via longest leg (TR <-> BL).
    const [p0, p1, p2] = finders.slice(0, 3);
    const d01 = Math.hypot(p0.x - p1.x, p0.y - p1.y);
    const d12 = Math.hypot(p1.x - p2.x, p1.y - p2.y);
    const d20 = Math.hypot(p2.x - p0.x, p2.y - p0.y);
    let tl = p0; let b1 = p1; let b2 = p2;
    if (d01 > d12 && d01 > d20) { tl = p2; b1 = p0; b2 = p1; }
    else if (d20 > d01 && d20 > d12) { tl = p1; b1 = p0; b2 = p2; }

    // Cross product picks TR vs BL so TL->TR is clockwise from TL->BL in screen coords.
    const cross = (b1.x - tl.x) * (b2.y - tl.y) - (b1.y - tl.y) * (b2.x - tl.x);
    const tr = cross > 0 ? b1 : b2;
    const bl = cross > 0 ? b2 : b1;
    const modEst = (tl.mod + tr.mod + bl.mod) / 3;

    const spanX = Math.hypot(tr.x - tl.x, tr.y - tl.y);
    const spanY = Math.hypot(bl.x - tl.x, bl.y - tl.y);
    const estSize = Math.round(((spanX + spanY) / 2) / modEst) + 7;

    for (const delta of [0, -1, 1, -2, 2, -4, 4]) {
      const size = estSize + delta;
      if (size < 21 || size > 57 || (size - 21) % 4 !== 0) continue;
      const distModules = size - 7;
      const ux = (tr.x - tl.x) / distModules;
      const uy = (tr.y - tl.y) / distModules;
      const vx = (bl.x - tl.x) / distModules;
      const vy = (bl.y - tl.y) / distModules;

      let mat = Array.from({ length: size }, (_, r) => Array.from({ length: size }, (_, c) => {
        const sx = Math.round(tl.x + (c - 3) * ux + (r - 3) * vx);
        const sy = Math.round(tl.y + (c - 3) * uy + (r - 3) * vy);
        if (sx < 0 || sy < 0 || sx >= width || sy >= height) return 0;
        return bits[sy * width + sx];
      }));

      for (let rot = 0; rot < 4; rot += 1) {
        try {
          return decodeQrMatrix(mat);
        } catch {
          mat = rotateMatrixCw(mat);
        }
      }
    }
  }
  return null;
}
