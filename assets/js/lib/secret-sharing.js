// Pure-JS GF(256) Shamir's Secret Sharing (K-of-N) and lossless PNG LSB steganography bit packer.

// Irreducible AES polynomial x^8 + x^4 + x^3 + x + 1 (0x11b).
function gfMul(a, b) {
  let x = a & 0xff;
  let y = b & 0xff;
  let p = 0;
  for (let i = 0; i < 8; i += 1) {
    if (y & 1) p ^= x;
    const hi = x & 0x80;
    x = (x << 1) & 0xff;
    if (hi) x ^= 0x1b;
    y >>= 1;
  }
  return p;
}

const GF_INV = new Uint8Array(256);
for (let a = 1; a < 256; a += 1) {
  // In GF(2^8), a^-1 = a^254 for every nonzero element.
  let res = 1;
  let base = a;
  let exp = 254;
  while (exp > 0) {
    if (exp & 1) res = gfMul(res, base);
    base = gfMul(base, base);
    exp >>= 1;
  }
  GF_INV[a] = res;
}

function gfDiv(a, b) {
  if (b === 0) throw new Error('Division by zero in GF(256)');
  if (a === 0) return 0;
  return gfMul(a, GF_INV[b]);
}

function crc32Bytes(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i];
    for (let b = 0; b < 8; b += 1) {
      crc = (crc & 1) ? ((crc >>> 1) ^ 0xedb88320) : (crc >>> 1);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

const bytesToHex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

function hexToBytes(hex) {
  const clean = String(hex || '').trim().toLowerCase();
  if (!/^[0-9a-f]*$/.test(clean) || clean.length % 2 !== 0) {
    throw new Error('Invalid hex payload in share');
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function randomBytes(len) {
  const arr = new Uint8Array(len);
  globalThis.crypto.getRandomValues(arr);
  return arr;
}

/**
 * Splits UTF-8 secret text into `total` shares requiring `threshold` shares to reconstruct.
 * Embeds a 4-byte CRC32 tag with the secret so wrong/corrupted recovery combinations fail loudly.
 */
export function splitSecretShamir(secretText, threshold = 3, total = 5) {
  const k = Number(threshold);
  const n = Number(total);
  if (!Number.isInteger(k) || !Number.isInteger(n) || k < 2 || n < k || n > 20) {
    throw new Error('Threshold K must be >= 2 and total N must be between K and 20');
  }
  const raw = new TextEncoder().encode(String(secretText ?? ''));
  if (!raw.length) throw new Error('Enter a secret message or key to split');

  const crc = crc32Bytes(raw);
  const payload = new Uint8Array(4 + raw.length);
  payload[0] = (crc >>> 24) & 0xff;
  payload[1] = (crc >>> 16) & 0xff;
  payload[2] = (crc >>> 8) & 0xff;
  payload[3] = crc & 0xff;
  payload.set(raw, 4);

  const shareBuffers = Array.from({ length: n }, () => new Uint8Array(payload.length));
  const coeffs = new Uint8Array(k);

  for (let b = 0; b < payload.length; b += 1) {
    coeffs[0] = payload[b];
    const rand = randomBytes(k - 1);
    for (let c = 1; c < k; c += 1) coeffs[c] = rand[c - 1];

    for (let s = 0; s < n; s += 1) {
      const x = s + 1;
      let y = 0;
      for (let c = k - 1; c >= 0; c -= 1) {
        y = gfMul(y, x) ^ coeffs[c];
      }
      shareBuffers[s][b] = y;
    }
  }

  return shareBuffers.map((buf, idx) => `gtt-sss1:${k}-${n}-${idx + 1}:${bytesToHex(buf)}`);
}

export function parseShamirShare(line) {
  const clean = String(line || '').trim();
  const m = clean.match(/^gtt-sss1:(\d+)-(\d+)-(\d+):([0-9a-f]+)$/i);
  if (!m) throw new Error('Unrecognized share format. Expected gtt-sss1:K-N-IDX:HEX');
  return {
    threshold: Number(m[1]),
    total: Number(m[2]),
    x: Number(m[3]),
    data: hexToBytes(m[4]),
  };
}

export function combineSecretShamir(shareLines) {
  const lines = Array.isArray(shareLines)
    ? shareLines.map((l) => String(l).trim()).filter(Boolean)
    : String(shareLines || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) throw new Error('Provide at least 2 shares to reconstruct');

  const shares = lines.map(parseShamirShare);
  const k = shares[0].threshold;
  const len = shares[0].data.length;
  const seenX = new Set();

  for (const s of shares) {
    if (s.threshold !== k || s.data.length !== len) {
      throw new Error('Shares belong to different secrets or have mismatched lengths');
    }
    if (seenX.has(s.x)) throw new Error(`Duplicate share index #${s.x}`);
    seenX.add(s.x);
  }
  if (shares.length < k) {
    throw new Error(`Need at least ${k} distinct shares (only ${shares.length} provided)`);
  }

  const used = shares.slice(0, k);
  const recovered = new Uint8Array(len);

  // Lagrange interpolation at x = 0 in GF(256).
  const basis = used.map((si, i) => {
    let num = 1;
    let den = 1;
    for (let j = 0; j < used.length; j += 1) {
      if (i === j) continue;
      num = gfMul(num, used[j].x);
      den = gfMul(den, si.x ^ used[j].x);
    }
    return gfDiv(num, den);
  });

  for (let b = 0; b < len; b += 1) {
    let acc = 0;
    for (let i = 0; i < used.length; i += 1) {
      acc ^= gfMul(used[i].data[b], basis[i]);
    }
    recovered[b] = acc;
  }

  if (recovered.length < 5) throw new Error('Recovered payload is too short');
  const expectedCrc = ((recovered[0] << 24) | (recovered[1] << 16) | (recovered[2] << 8) | recovered[3]) >>> 0;
  const raw = recovered.slice(4);
  if (crc32Bytes(raw) !== expectedCrc) {
    throw new Error('Checksum mismatch: one or more shares are corrupted or came from another secret');
  }
  return new TextDecoder().decode(raw);
}

// Lossless PNG LSB steganography (RGB channels only, leaving alpha 255 to avoid browser premultiplication loss).

const STEG_MAGIC = [0x47, 0x54, 0x53, 0x31]; // "GTS1"

export function maxStegBytes(width, height) {
  const usableBits = Math.max(0, width * height * 3);
  return Math.max(0, Math.floor(usableBits / 8) - 8);
}

export function embedBytesInRgba(rgba, width, height, payloadStr) {
  const msgBytes = new TextEncoder().encode(String(payloadStr || ''));
  const cap = maxStegBytes(width, height);
  if (!msgBytes.length) throw new Error('Enter a message to hide inside the PNG');
  if (msgBytes.length > cap) {
    throw new Error(`Message (${msgBytes.length} bytes) exceeds image capacity (${cap} bytes). Use a larger image.`);
  }

  const headerAndBody = new Uint8Array(8 + msgBytes.length);
  headerAndBody.set(STEG_MAGIC, 0);
  const len = msgBytes.length;
  headerAndBody[4] = (len >>> 24) & 0xff;
  headerAndBody[5] = (len >>> 16) & 0xff;
  headerAndBody[6] = (len >>> 8) & 0xff;
  headerAndBody[7] = len & 0xff;
  headerAndBody.set(msgBytes, 8);

  const out = new Uint8ClampedArray(rgba);
  let bitIdx = 0;
  const totalBits = headerAndBody.length * 8;

  for (let p = 0; p < out.length && bitIdx < totalBits; p += 4) {
    out[p + 3] = 255; // Opaque alpha avoids canvas premultiplied-alpha rounding corruption.
    for (let ch = 0; ch < 3 && bitIdx < totalBits; ch += 1) {
      const bytePos = bitIdx >> 3;
      const bitShift = 7 - (bitIdx & 7);
      const bit = (headerAndBody[bytePos] >> bitShift) & 1;
      out[p + ch] = (out[p + ch] & 0xfe) | bit;
      bitIdx += 1;
    }
  }
  return out;
}

export function extractBytesFromRgba(rgba) {
  const maxBytes = Math.floor((rgba.length / 4) * 3 / 8);
  if (maxBytes < 8) throw new Error('Image is too small to hold hidden steganography data');

  let p = 0;
  let ch = 0;
  const nextByte = () => {
    let val = 0;
    for (let b = 0; b < 8; b += 1) {
      const bit = rgba[p + ch] & 1;
      val = (val << 1) | bit;
      ch += 1;
      if (ch === 3) {
        ch = 0;
        p += 4;
      }
    }
    return val;
  };

  for (let i = 0; i < 4; i += 1) {
    if (nextByte() !== STEG_MAGIC[i]) {
      throw new Error('No GETtheTOOLS hidden message found in this image (ensure it is an unmodified PNG)');
    }
  }
  const len = ((nextByte() << 24) | (nextByte() << 16) | (nextByte() << 8) | nextByte()) >>> 0;
  if (len === 0 || len > maxBytes - 8) {
    throw new Error('Invalid or corrupted hidden payload header');
  }
  const body = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) body[i] = nextByte();
  return new TextDecoder().decode(body);
}
