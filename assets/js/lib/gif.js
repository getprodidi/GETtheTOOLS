// Pure JavaScript GIF89a encoder and multi-frame GIF decoder. No DOM dependency, safe in Node.

// Build 256-entry RGB palette: 216 web-safe 6x6x6 cube + 40 greyscale ramp steps (index 255 reserved for transparency when needed).
const PALETTE = new Uint8Array(256 * 3);
const TRANSPARENT_INDEX = 255;

for (let r = 0; r < 6; r += 1) {
  for (let g = 0; g < 6; g += 1) {
    for (let b = 0; b < 6; b += 1) {
      const idx = (r * 36 + g * 6 + b) * 3;
      PALETTE[idx] = r * 51;
      PALETTE[idx + 1] = g * 51;
      PALETTE[idx + 2] = b * 51;
    }
  }
}
for (let i = 0; i < 40; i += 1) {
  const idx = (216 + i) * 3;
  const v = Math.round((i / 39) * 255);
  PALETTE[idx] = v;
  PALETTE[idx + 1] = v;
  PALETTE[idx + 2] = v;
}

function nearestIndex(r, g, b) {
  // Check near-achromatic grey directly for cleaner skin/UI gradients, then fallback to 6x6x6 cube.
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max - min <= 6) {
    const grayIdx = 216 + Math.min(38, Math.round(((r + g + b) / 3 / 255) * 38));
    return grayIdx;
  }
  const ri = Math.round(r / 51);
  const gi = Math.round(g / 51);
  const bi = Math.round(b / 51);
  return ri * 36 + gi * 6 + bi;
}

function quantizeFrame(rgba) {
  const n = rgba.length >> 2;
  const out = new Uint8Array(n);
  let hasAlpha = false;
  for (let i = 0; i < n; i += 1) {
    const p = i << 2;
    if (rgba[p + 3] < 128) {
      out[i] = TRANSPARENT_INDEX;
      hasAlpha = true;
    } else {
      out[i] = nearestIndex(rgba[p], rgba[p + 1], rgba[p + 2]);
    }
  }
  return { indices: out, hasAlpha };
}

function lzwEncode(indices, minCodeSize = 8) {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  const bytes = [];
  let bitBuf = 0;
  let bitCount = 0;

  const writeBits = (code, width) => {
    bitBuf |= code << bitCount;
    bitCount += width;
    while (bitCount >= 8) {
      bytes.push(bitBuf & 0xff);
      bitBuf >>= 8;
      bitCount -= 8;
    }
  };

  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  let table = new Map();

  const reset = () => {
    table = new Map();
    codeSize = minCodeSize + 1;
    nextCode = eoiCode + 1;
  };

  writeBits(clearCode, codeSize);
  if (!indices.length) {
    writeBits(eoiCode, codeSize);
    if (bitCount > 0) bytes.push(bitBuf & 0xff);
    return new Uint8Array(bytes);
  }

  let prefix = indices[0];
  for (let i = 1; i < indices.length; i += 1) {
    const k = indices[i];
    const key = (prefix << 9) | k;
    const hit = table.get(key);
    if (hit !== undefined) {
      prefix = hit;
    } else {
      writeBits(prefix, codeSize);
      if (nextCode < 4096) {
        table.set(key, nextCode);
        if (nextCode === (1 << codeSize) && codeSize < 12) codeSize += 1;
        nextCode += 1;
      } else {
        writeBits(clearCode, codeSize);
        reset();
      }
      prefix = k;
    }
  }
  writeBits(prefix, codeSize);
  writeBits(eoiCode, codeSize);
  if (bitCount > 0) bytes.push(bitBuf & 0xff);
  return new Uint8Array(bytes);
}

/**
 * Encodes RGBA frames `{ rgba: Uint8ClampedArray, delayMs?: number }` into a GIF89a Uint8Array.
 */
export function encodeAnimatedGif(frames, { width, height, delayMs = 200, loop = 0 } = {}) {
  if (!Array.isArray(frames) || !frames.length) throw new Error('At least one frame is required.');
  if (!width || !height) throw new Error('Width and height are required.');

  const out = [];
  const pushStr = (s) => { for (let i = 0; i < s.length; i += 1) out.push(s.charCodeAt(i)); };
  const push16 = (v) => { out.push(v & 0xff, (v >> 8) & 0xff); };

  // Header + Logical Screen Descriptor + Global Color Table (256 colors)
  pushStr('GIF89a');
  push16(width);
  push16(height);
  out.push(0xf7, 0x00, 0x00); // GCT flag=1, color res=7, sort=0, size=7 (256 colors)
  for (let i = 0; i < PALETTE.length; i += 1) out.push(PALETTE[i]);

  // NETSCAPE2.0 looping block when loop >= 0
  if (loop >= 0) {
    out.push(0x21, 0xff, 0x0b);
    pushStr('NETSCAPE2.0');
    out.push(0x03, 0x01);
    push16(loop);
    out.push(0x00);
  }

  for (const frame of frames) {
    const { indices, hasAlpha } = quantizeFrame(frame.rgba);
    const delayCs = Math.max(1, Math.round((frame.delayMs ?? delayMs) / 10));

    // Graphic Control Extension (disposal 2 restores background between frames with alpha)
    out.push(0x21, 0xf9, 0x04, hasAlpha ? 0x09 : 0x04);
    push16(delayCs);
    out.push(hasAlpha ? TRANSPARENT_INDEX : 0x00, 0x00);

    // Image Descriptor
    out.push(0x2c);
    push16(0);
    push16(0);
    push16(width);
    push16(height);
    out.push(0x00);

    // LZW minimum code size + sub-blocks
    out.push(8);
    const lzw = lzwEncode(indices, 8);
    for (let pos = 0; pos < lzw.length; pos += 255) {
      const len = Math.min(255, lzw.length - pos);
      out.push(len);
      for (let j = 0; j < len; j += 1) out.push(lzw[pos + j]);
    }
    out.push(0x00);
  }

  out.push(0x3b); // Trailer
  return new Uint8Array(out);
}

function lzwDecode(data, minCodeSize, pixelCount) {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;

  const prefix = new Int32Array(4096);
  const suffix = new Uint8Array(4096);
  const stack = new Uint8Array(4097);

  const reset = () => {
    codeSize = minCodeSize + 1;
    nextCode = eoiCode + 1;
    for (let i = 0; i < clearCode; i += 1) {
      prefix[i] = -1;
      suffix[i] = i;
    }
  };
  reset();

  let bytePos = 0;
  let bitBuf = 0;
  let bitCount = 0;
  const readCode = () => {
    while (bitCount < codeSize && bytePos < data.length) {
      bitBuf |= data[bytePos] << bitCount;
      bytePos += 1;
      bitCount += 8;
    }
    if (bitCount < codeSize) return eoiCode;
    const code = bitBuf & ((1 << codeSize) - 1);
    bitBuf >>= codeSize;
    bitCount -= codeSize;
    return code;
  };

  const pixels = new Uint8Array(pixelCount);
  let outPos = 0;
  let oldCode = -1;
  let firstChar = 0;

  while (outPos < pixelCount) {
    const code = readCode();
    if (code === eoiCode) break;
    if (code === clearCode) {
      reset();
      oldCode = -1;
      continue;
    }
    if (oldCode === -1) {
      pixels[outPos++] = suffix[code];
      oldCode = code;
      firstChar = suffix[code];
      continue;
    }

    let inCode = code;
    let stackLen = 0;
    if (code >= nextCode) {
      stack[stackLen++] = firstChar;
      inCode = oldCode;
    }
    while (inCode >= clearCode && stackLen < 4096) {
      stack[stackLen++] = suffix[inCode];
      inCode = prefix[inCode];
    }
    firstChar = suffix[inCode];
    stack[stackLen++] = firstChar;

    while (stackLen > 0 && outPos < pixelCount) {
      pixels[outPos++] = stack[--stackLen];
    }

    if (nextCode < 4096) {
      prefix[nextCode] = oldCode;
      suffix[nextCode] = firstChar;
      nextCode += 1;
      if (nextCode === (1 << codeSize) && codeSize < 12) codeSize += 1;
    }
    oldCode = code;
  }
  return pixels;
}

function readSubBlocks(bytes, start) {
  const chunks = [];
  let total = 0;
  let pos = start;
  while (pos < bytes.length) {
    const size = bytes[pos++];
    if (size === 0) break;
    const slice = bytes.subarray(pos, Math.min(bytes.length, pos + size));
    chunks.push(slice);
    total += slice.length;
    pos += slice.length;
  }
  const merged = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { merged.set(c, off); off += c.length; }
  return { data: merged, next: pos };
}

/** Decodes an animated GIF into full RGBA frames `{ width, height, delayMs, rgba }[]`. */
export function parseGifFrames(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.length < 14) throw new Error('File is too small to be a GIF.');
  const sig = String.fromCharCode(...bytes.subarray(0, 6));
  if (sig !== 'GIF87a' && sig !== 'GIF89a') throw new Error('This file does not start with a GIF header.');

  const u16 = (i) => bytes[i] | (bytes[i + 1] << 8);
  const width = u16(6);
  const height = u16(8);
  const packed = bytes[10];
  let pos = 13;

  let gct = null;
  if (packed & 0x80) {
    const gctSize = 1 << ((packed & 7) + 1);
    gct = bytes.subarray(pos, pos + gctSize * 3);
    pos += gctSize * 3;
  }

  const canvas = new Uint8ClampedArray(width * height * 4);
  const frames = [];
  let gce = { disposal: 0, delayMs: 100, transparentIndex: -1 };

  while (pos < bytes.length) {
    const intro = bytes[pos++];
    if (intro === 0x3b) break;
    if (intro === 0x21) {
      const label = bytes[pos++];
      if (label === 0xf9) {
        const len = bytes[pos++];
        const flags = bytes[pos];
        const delayCs = u16(pos + 1);
        const trans = bytes[pos + 3];
        gce = {
          disposal: (flags >> 2) & 7,
          delayMs: (delayCs || 10) * 10,
          transparentIndex: (flags & 1) ? trans : -1,
        };
        pos += len + 1; // skip terminator
      } else {
        const sub = readSubBlocks(bytes, pos + 1 + bytes[pos]);
        pos = sub.next;
      }
      continue;
    }
    if (intro !== 0x2c) break;

    const fx = u16(pos);
    const fy = u16(pos + 2);
    const fw = u16(pos + 4);
    const fh = u16(pos + 6);
    const fPacked = bytes[pos + 8];
    pos += 9;

    let ct = gct;
    if (fPacked & 0x80) {
      const lctSize = 1 << ((fPacked & 7) + 1);
      ct = bytes.subarray(pos, pos + lctSize * 3);
      pos += lctSize * 3;
    }

    const minCodeSize = bytes[pos++];
    const sub = readSubBlocks(bytes, pos);
    pos = sub.next;

    const pixels = lzwDecode(sub.data, minCodeSize, fw * fh);
    const prevCanvas = gce.disposal === 3 ? canvas.slice() : null;
    const interlaced = Boolean(fPacked & 0x40);

    // Interlaced pass offsets (RFC GIF89a spec)
    const rowAt = (idx) => {
      if (!interlaced) return idx;
      const passes = [[0, 8], [4, 8], [2, 4], [1, 2]];
      let seen = 0;
      for (const [start, step] of passes) {
        const count = Math.ceil(Math.max(0, fh - start) / step);
        if (idx < seen + count) return start + (idx - seen) * step;
        seen += count;
      }
      return idx;
    };

    for (let y = 0; y < fh; y += 1) {
      const dy = fy + rowAt(y);
      if (dy >= height) continue;
      for (let x = 0; x < fw; x += 1) {
        const dx = fx + x;
        if (dx >= width) continue;
        const cIdx = pixels[y * fw + x];
        if (cIdx === gce.transparentIndex || !ct) continue;
        const outOff = (dy * width + dx) * 4;
        const palOff = cIdx * 3;
        canvas[outOff] = ct[palOff];
        canvas[outOff + 1] = ct[palOff + 1];
        canvas[outOff + 2] = ct[palOff + 2];
        canvas[outOff + 3] = 255;
      }
    }

    frames.push({ width, height, delayMs: gce.delayMs, rgba: canvas.slice() });

    if (gce.disposal === 2) {
      for (let y = 0; y < fh; y += 1) {
        const dy = fy + y;
        if (dy >= height) continue;
        for (let x = 0; x < fw; x += 1) {
          const dx = fx + x;
          if (dx >= width) continue;
          const outOff = (dy * width + dx) * 4;
          canvas[outOff] = canvas[outOff + 1] = canvas[outOff + 2] = canvas[outOff + 3] = 0;
        }
      }
    } else if (gce.disposal === 3 && prevCanvas) {
      canvas.set(prevCanvas);
    }
    gce = { disposal: 0, delayMs: 100, transparentIndex: -1 };
  }

  if (!frames.length) throw new Error('No image frames were found inside this GIF.');
  return { width, height, frames };
}
