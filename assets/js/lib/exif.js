// Binary readers and lossless metadata strippers for JPEG, PNG, and WebP, plus file signature detection.

const ascii = (bytes, start, end) => String.fromCharCode(...bytes.slice(start, Math.min(end, bytes.length)));
const trimAscii = (bytes, start, end) => ascii(bytes, start, end).replace(/\0+$/, '').trim();
const u16 = (bytes, off, le) => (le ? bytes[off] | (bytes[off + 1] << 8) : (bytes[off] << 8) | bytes[off + 1]);
const u32 = (bytes, off, le) => (le
  ? (bytes[off] | (bytes[off + 1] << 8) | (bytes[off + 2] << 16) | (bytes[off + 3] << 24)) >>> 0
  : ((bytes[off] << 24) | (bytes[off + 1] << 16) | (bytes[off + 2] << 8) | bytes[off + 3]) >>> 0);

const TAG_NAMES_IFD0 = {
  0x010e: 'Description',
  0x010f: 'Camera make',
  0x0110: 'Camera model',
  0x0112: 'Orientation',
  0x011a: 'X resolution',
  0x011b: 'Y resolution',
  0x0131: 'Software',
  0x0132: 'Modified time',
  0x013b: 'Artist',
  0x8298: 'Copyright',
  0x8769: 'ExifIFD pointer',
  0x8825: 'GPS pointer',
};

const TAG_NAMES_EXIF = {
  0x829a: 'Exposure time',
  0x829d: 'F-number',
  0x8827: 'ISO speed',
  0x9003: 'Date taken',
  0x9004: 'Date digitized',
  0x920a: 'Focal length',
  0xa434: 'Lens model',
};

const TYPE_SIZES = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };

function readExifValue(bytes, tiffStart, le, entryOff) {
  const type = u16(bytes, entryOff + 2, le);
  const count = u32(bytes, entryOff + 4, le);
  const unit = TYPE_SIZES[type] || 1;
  const total = count * unit;
  const valOff = total <= 4 ? entryOff + 8 : tiffStart + u32(bytes, entryOff + 8, le);
  if (valOff < 0 || valOff + total > bytes.length) return '';

  if (type === 2) return trimAscii(bytes, valOff, valOff + count);
  if (type === 3) {
    const vals = [];
    for (let i = 0; i < Math.min(count, 4); i += 1) vals.push(u16(bytes, valOff + i * 2, le));
    return vals.join(', ');
  }
  if (type === 4 || type === 9) {
    const v = u32(bytes, valOff, le);
    return String(type === 9 ? (v | 0) : v);
  }
  if (type === 5 || type === 10) {
    const vals = [];
    for (let i = 0; i < Math.min(count, 3); i += 1) {
      const off = valOff + i * 8;
      const num = u32(bytes, off, le);
      const den = u32(bytes, off + 4, le);
      const n = type === 10 ? (num | 0) : num;
      const d = type === 10 ? (den | 0) : den;
      if (!d) vals.push('0');
      else if (n % d === 0) vals.push(String(n / d));
      else vals.push(n === 1 ? `1/${d}` : (n / d).toFixed(2));
    }
    return vals.join(', ');
  }
  return `${count} bytes`;
}

function parseTiffExif(bytes, tiffStart) {
  if (tiffStart + 8 > bytes.length) return [];
  const endian = ascii(bytes, tiffStart, tiffStart + 2);
  if (endian !== 'II' && endian !== 'MM') return [];
  const le = endian === 'II';
  if (u16(bytes, tiffStart + 2, le) !== 42) return [];
  const rows = [];

  const readIfd = (ifdRelOff, names, skipPointers) => {
    const off = tiffStart + ifdRelOff;
    if (off + 2 > bytes.length) return {};
    const count = u16(bytes, off, le);
    const pointers = {};
    for (let i = 0; i < count; i += 1) {
      const entry = off + 2 + i * 12;
      if (entry + 12 > bytes.length) break;
      const tag = u16(bytes, entry, le);
      if (tag === 0x8769 || tag === 0x8825) {
        pointers[tag] = u32(bytes, entry + 8, le);
        if (skipPointers) continue;
      }
      const label = names[tag];
      if (!label) continue;
      const val = readExifValue(bytes, tiffStart, le, entry);
      if (val) rows.push({ group: 'EXIF', key: label, value: val });
    }
    return pointers;
  };

  const ptrs = readIfd(u32(bytes, tiffStart + 4, le), TAG_NAMES_IFD0, true);
  if (ptrs[0x8769]) readIfd(ptrs[0x8769], TAG_NAMES_EXIF, true);
  if (ptrs[0x8825]) rows.push({ group: 'GPS', key: 'GPS IFD present', value: 'Yes (coordinates stripped cleanly when removed)' });
  return rows;
}

function inspectJpeg(bytes) {
  const fields = [];
  const removable = [];
  let width = null;
  let height = null;
  let pos = 2;

  while (pos + 4 <= bytes.length) {
    if (bytes[pos] !== 0xff) break;
    while (pos < bytes.length && bytes[pos] === 0xff) pos += 1;
    const marker = bytes[pos++];
    if (marker === 0xd9 || marker === 0xda) break; // EOI or SOS (image scan begins)
    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (pos + 2 > bytes.length) break;
    const segLen = u16(bytes, pos, false);
    const segDataStart = pos + 2;
    const segEnd = pos + segLen;
    if (segEnd > bytes.length) break;

    if (marker >= 0xc0 && marker <= 0xc3 && segDataStart + 5 <= segEnd) {
      height = u16(bytes, segDataStart + 1, false);
      width = u16(bytes, segDataStart + 3, false);
    } else if (marker === 0xe1) {
      if (ascii(bytes, segDataStart, segDataStart + 6) === 'Exif\0\0') {
        removable.push('EXIF (APP1)');
        fields.push(...parseTiffExif(bytes, segDataStart + 6));
      } else if (ascii(bytes, segDataStart, segDataStart + 28).includes('ns.adobe.com/xap')) {
        removable.push('XMP (APP1)');
        fields.push({ group: 'XMP', key: 'Adobe XMP packet', value: `${segLen - 2} bytes` });
      } else {
        removable.push('APP1 segment');
      }
    } else if (marker === 0xed) {
      removable.push('IPTC / Photoshop (APP13)');
      fields.push({ group: 'IPTC', key: 'Photoshop APP13 block', value: `${segLen - 2} bytes` });
    } else if (marker === 0xfe) {
      removable.push('JPEG comment');
      const comment = new TextDecoder().decode(bytes.slice(segDataStart, segEnd)).trim();
      if (comment) fields.push({ group: 'Comment', key: 'Comment', value: comment.slice(0, 160) });
    }
    pos = segEnd;
  }

  return { format: 'JPEG', width, height, fields, removable: [...new Set(removable)] };
}

function inspectPng(bytes) {
  const fields = [];
  const removable = [];
  let width = null;
  let height = null;
  let pos = 8;
  const textDecoder = new TextDecoder();

  while (pos + 12 <= bytes.length) {
    const len = u32(bytes, pos, false);
    const type = ascii(bytes, pos + 4, pos + 8);
    const dataStart = pos + 8;
    const dataEnd = dataStart + len;
    if (dataEnd + 4 > bytes.length) break;

    if (type === 'IHDR' && len >= 13) {
      width = u32(bytes, dataStart, false);
      height = u32(bytes, dataStart + 4, false);
    } else if (type === 'tEXt') {
      removable.push('tEXt metadata');
      const nul = bytes.indexOf(0, dataStart);
      if (nul > dataStart && nul < dataEnd) {
        fields.push({ group: 'PNG', key: ascii(bytes, dataStart, nul), value: textDecoder.decode(bytes.slice(nul + 1, dataEnd)) });
      }
    } else if (type === 'iTXt' || type === 'zTXt') {
      removable.push(`${type} metadata`);
      const nul = bytes.indexOf(0, dataStart);
      if (nul > dataStart && nul < dataEnd) {
        fields.push({ group: 'PNG', key: `${ascii(bytes, dataStart, nul)} (${type})`, value: `${len} bytes` });
      }
    } else if (type === 'eXIf') {
      removable.push('eXIf chunk');
      fields.push(...parseTiffExif(bytes, dataStart));
    } else if (type === 'tIME' && len >= 7) {
      removable.push('tIME timestamp');
      const yr = u16(bytes, dataStart, false);
      const stamp = `${yr}-${String(bytes[dataStart + 2]).padStart(2, '0')}-${String(bytes[dataStart + 3]).padStart(2, '0')} ${String(bytes[dataStart + 4]).padStart(2, '0')}:${String(bytes[dataStart + 5]).padStart(2, '0')}:${String(bytes[dataStart + 6]).padStart(2, '0')} UTC`;
      fields.push({ group: 'PNG', key: 'Last modification time', value: stamp });
    }
    if (type === 'IEND') break;
    pos = dataEnd + 4;
  }

  return { format: 'PNG', width, height, fields, removable: [...new Set(removable)] };
}

function inspectWebp(bytes) {
  const fields = [];
  const removable = [];
  let width = null;
  let height = null;
  let pos = 12;

  while (pos + 8 <= bytes.length) {
    const id = ascii(bytes, pos, pos + 4);
    const size = u32(bytes, pos + 4, true);
    const dataStart = pos + 8;
    const padded = size + (size % 2);
    if (id === 'VP8X' && size >= 10 && dataStart + 10 <= bytes.length) {
      width = 1 + (bytes[dataStart + 4] | (bytes[dataStart + 5] << 8) | (bytes[dataStart + 6] << 16));
      height = 1 + (bytes[dataStart + 7] | (bytes[dataStart + 8] << 8) | (bytes[dataStart + 9] << 16));
    } else if (id === 'EXIF') {
      removable.push('EXIF chunk');
      fields.push(...parseTiffExif(bytes, dataStart));
    } else if (id === 'XMP ') {
      removable.push('XMP chunk');
      fields.push({ group: 'XMP', key: 'XMP chunk', value: `${size} bytes` });
    }
    pos = dataStart + padded;
  }
  return { format: 'WebP', width, height, fields, removable: [...new Set(removable)] };
}

const isJpeg = (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
const isPng = (b) => b.length >= 8 && b[0] === 0x89 && ascii(b, 1, 4) === 'PNG';
const isWebp = (b) => b.length >= 12 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP';

export function inspectImageMetadata(bytes) {
  if (isJpeg(bytes)) return inspectJpeg(bytes);
  if (isPng(bytes)) return inspectPng(bytes);
  if (isWebp(bytes)) return inspectWebp(bytes);
  throw new Error('Only JPEG, PNG, and WebP images are supported for lossless EXIF inspection.');
}

export function stripImageMetadata(bytes) {
  if (isJpeg(bytes)) {
    const out = [bytes.slice(0, 2)];
    let pos = 2;
    let stripped = 0;
    while (pos + 2 <= bytes.length) {
      if (bytes[pos] !== 0xff) {
        out.push(bytes.slice(pos));
        break;
      }
      const markerStart = pos;
      while (pos < bytes.length && bytes[pos] === 0xff) pos += 1;
      const marker = bytes[pos++];
      if (marker === 0xda) {
        // Copy SOS header + compressed entropy scan through EOI unchanged so pixels never re-encode.
        out.push(bytes.slice(markerStart));
        break;
      }
      if (marker === 0xd9) {
        out.push(bytes.slice(markerStart, markerStart + 2));
        break;
      }
      if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        out.push(bytes.slice(markerStart, pos));
        continue;
      }
      if (pos + 2 > bytes.length) break;
      const segLen = u16(bytes, pos, false);
      const segEnd = Math.min(bytes.length, pos + segLen);
      const isMeta = marker === 0xe1 || marker === 0xed || marker === 0xfe;
      if (isMeta) stripped += 1;
      else out.push(bytes.slice(markerStart, segEnd));
      pos = segEnd;
    }
    return { bytes: concatChunks(out), stripped, mime: 'image/jpeg' };
  }

  if (isPng(bytes)) {
    const STRIP = new Set(['eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME']);
    const out = [bytes.slice(0, 8)];
    let pos = 8;
    let stripped = 0;
    while (pos + 12 <= bytes.length) {
      const len = u32(bytes, pos, false);
      const type = ascii(bytes, pos + 4, pos + 8);
      const chunkEnd = Math.min(bytes.length, pos + 12 + len);
      if (STRIP.has(type)) stripped += 1;
      else out.push(bytes.slice(pos, chunkEnd));
      pos = chunkEnd;
      if (type === 'IEND') break;
    }
    return { bytes: concatChunks(out), stripped, mime: 'image/png' };
  }

  if (isWebp(bytes)) {
    const out = [bytes.slice(0, 12)];
    let pos = 12;
    let stripped = 0;
    while (pos + 8 <= bytes.length) {
      const id = ascii(bytes, pos, pos + 4);
      const size = u32(bytes, pos + 4, true);
      const padded = size + (size % 2);
      const chunkEnd = Math.min(bytes.length, pos + 8 + padded);
      if (id === 'EXIF' || id === 'XMP ') {
        stripped += 1;
      } else {
        const chunk = bytes.slice(pos, chunkEnd);
        if (id === 'VP8X' && chunk.length >= 9) {
          // Clear EXIF (bit 3 = 0x08) and XMP (bit 2 = 0x04) flags in VP8X header byte 0.
          chunk[8] &= ~0x0c;
        }
        out.push(chunk);
      }
      pos = chunkEnd;
    }
    const merged = concatChunks(out);
    const view = new DataView(merged.buffer, merged.byteOffset, merged.byteLength);
    view.setUint32(4, merged.length - 8, true);
    return { bytes: merged, stripped, mime: 'image/webp' };
  }

  throw new Error('Only JPEG, PNG, and WebP images are supported for lossless metadata removal.');
}

function concatChunks(chunks) {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

const SIGNATURES = [
  { test: (b) => b.length >= 4 && ascii(b, 0, 4) === '%PDF', name: 'PDF document', mime: 'application/pdf', ext: ['pdf'] },
  { test: isPng, name: 'PNG image', mime: 'image/png', ext: ['png'] },
  { test: isJpeg, name: 'JPEG image', mime: 'image/jpeg', ext: ['jpg', 'jpeg'] },
  { test: (b) => b.length >= 6 && (ascii(b, 0, 6) === 'GIF87a' || ascii(b, 0, 6) === 'GIF89a'), name: 'GIF image', mime: 'image/gif', ext: ['gif'] },
  { test: isWebp, name: 'WebP image', mime: 'image/webp', ext: ['webp'] },
  { test: (b) => b.length >= 4 && b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0, name: 'Windows ICO icon', mime: 'image/x-icon', ext: ['ico'] },
  { test: (b) => b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && (b[2] === 3 || b[2] === 5 || b[2] === 7), name: 'ZIP archive / Office container', mime: 'application/zip', ext: ['zip', 'docx', 'xlsx', 'pptx', 'jar', 'epub'] },
  { test: (b) => b.length >= 2 && b[0] === 0x1f && b[1] === 0x8b, name: 'GZIP compressed data', mime: 'application/gzip', ext: ['gz', 'tgz'] },
  { test: (b) => b.length >= 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3, name: 'WebM / Matroska media', mime: 'video/webm', ext: ['webm', 'mkv'] },
  { test: (b) => b.length >= 12 && ascii(b, 4, 8) === 'ftyp', name: 'MP4 / ISO Base Media', mime: 'video/mp4', ext: ['mp4', 'm4a', 'mov'] },
  { test: (b) => b.length >= 12 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WAVE', name: 'WAV audio', mime: 'audio/wav', ext: ['wav'] },
  { test: (b) => b.length >= 4 && ascii(b, 0, 4) === 'OggS', name: 'OGG media', mime: 'audio/ogg', ext: ['ogg', 'oga', 'ogv'] },
  { test: (b) => b.length >= 4 && ascii(b, 0, 4) === 'fLaC', name: 'FLAC lossless audio', mime: 'audio/flac', ext: ['flac'] },
  { test: (b) => b.length >= 3 && (ascii(b, 0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)), name: 'MP3 audio', mime: 'audio/mpeg', ext: ['mp3'] },
  { test: (b) => b.length >= 4 && b[0] === 0 && ascii(b, 1, 4) === 'asm', name: 'WebAssembly binary', mime: 'application/wasm', ext: ['wasm'] },
  { test: (b) => b.length >= 4 && ascii(b, 0, 4) === 'wOF2', name: 'WOFF2 font', mime: 'font/woff2', ext: ['woff2'] },
  { test: (b) => b.length >= 16 && ascii(b, 0, 15) === 'SQLite format 3', name: 'SQLite 3 database', mime: 'application/x-sqlite3', ext: ['sqlite', 'db', 'sqlite3'] },
];

export function detectFileSignature(bytes, filename = '') {
  const extMatch = String(filename).toLowerCase().match(/\.([a-z0-9]+)$/);
  const ext = extMatch ? extMatch[1] : '';
  const hit = SIGNATURES.find((sig) => sig.test(bytes));

  // Check plain UTF-8 text when no binary magic signature matched.
  let isText = false;
  if (!hit) {
    const sample = bytes.slice(0, Math.min(bytes.length, 4096));
    const hasNull = sample.includes(0);
    if (!hasNull) {
      try {
        new TextDecoder('utf-8', { fatal: true }).decode(sample);
        isText = true;
      } catch {
        isText = false;
      }
    }
  }

  return {
    detected: hit ? hit.name : isText ? 'UTF-8 plain text' : 'Unknown binary format',
    mime: hit ? hit.mime : isText ? 'text/plain' : 'application/octet-stream',
    expectedExtensions: hit ? hit.ext : [],
    extensionMismatch: Boolean(hit && ext && !hit.ext.includes(ext)),
    isText,
  };
}
