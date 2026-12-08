// Pure audio DSP helpers: radix-2 Cooley-Tukey FFT, audio statistics, gain/normalize/fade/reverse/channel
// edits, tape resampling, DTMF & sweep synthesis, and multi-track WAV concatenation.

/** Iterative radix-2 in-place FFT. Arrays `real` and `imag` must have equal power-of-two length. */
export function fftInPlace(real, imag) {
  const n = real.length;
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [real[i], real[j]] = [real[j], real[i]];
      [imag[i], imag[j]] = [imag[j], imag[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const theta = (-2 * Math.PI) / len;
    const wReal = Math.cos(theta);
    const wImag = Math.sin(theta);
    for (let i = 0; i < n; i += len) {
      let curR = 1;
      let curI = 0;
      for (let j = 0; j < half; j += 1) {
        const uR = real[i + j];
        const uI = imag[i + j];
        const vR = real[i + j + half] * curR - imag[i + j + half] * curI;
        const vI = real[i + j + half] * curI + imag[i + j + half] * curR;
        real[i + j] = uR + vR;
        imag[i + j] = uI + vI;
        real[i + j + half] = uR - vR;
        imag[i + j + half] = uI - vI;
        const nextR = curR * wReal - curI * wImag;
        curI = curR * wImag + curI * wReal;
        curR = nextR;
      }
    }
  }
}

export function summarizeAudio(channels, sampleRate) {
  const len = channels[0]?.length || 0;
  let peak = 0;
  let sumSq = 0;
  let count = 0;
  for (const ch of channels) {
    for (let i = 0; i < ch.length; i += 1) {
      const a = Math.abs(ch[i]);
      if (a > peak) peak = a;
      sumSq += ch[i] * ch[i];
      count += 1;
    }
  }
  const rms = count ? Math.sqrt(sumSq / count) : 0;
  return {
    channels: channels.length,
    samples: len,
    sampleRate,
    duration: len / sampleRate,
    peak,
    peakDb: peak > 0 ? 20 * Math.log10(peak) : -Infinity,
    rmsDb: rms > 0 ? 20 * Math.log10(rms) : -Infinity,
  };
}

export function processAudioChannels(channels, sampleRate, {
  gainDb = 0,
  normalizeDb = null,
  fadeInSec = 0,
  fadeOutSec = 0,
  reverse = false,
  trimSilenceDb = null,
  channelMode = 'keep', // 'keep' | 'mono' | 'left' | 'right' | 'swap' | 'stereo'
} = {}) {
  let out = channels.map((c) => new Float32Array(c));

  if (channelMode === 'mono') {
    const len = out[0].length;
    const mono = new Float32Array(len);
    for (let i = 0; i < len; i += 1) {
      let s = 0;
      for (const c of out) s += c[i];
      mono[i] = s / out.length;
    }
    out = [mono];
  } else if (channelMode === 'left') {
    out = [out[0].slice()];
  } else if (channelMode === 'right') {
    out = [(out[1] ?? out[0]).slice()];
  } else if (channelMode === 'swap' && out.length >= 2) {
    out = [out[1], out[0]];
  } else if (channelMode === 'stereo' && out.length === 1) {
    out = [out[0], out[0].slice()];
  }

  if (trimSilenceDb !== null && Number.isFinite(trimSilenceDb)) {
    const thresh = 10 ** (trimSilenceDb / 20);
    const len = out[0].length;
    let start = 0;
    let end = len - 1;
    const loudAt = (idx) => out.some((ch) => Math.abs(ch[idx]) > thresh);
    while (start < len && !loudAt(start)) start += 1;
    while (end > start && !loudAt(end)) end -= 1;
    if (start <= end) out = out.map((ch) => ch.subarray(start, end + 1).slice());
  }

  if (reverse) {
    for (const ch of out) ch.reverse();
  }

  const info = summarizeAudio(out, sampleRate);
  let scale = 10 ** (gainDb / 20);
  if (normalizeDb !== null && Number.isFinite(normalizeDb) && info.peak > 0) {
    const target = 10 ** (normalizeDb / 20);
    scale = target / info.peak;
  }

  const len = out[0].length;
  const fi = Math.min(len, Math.max(0, Math.round(fadeInSec * sampleRate)));
  const fo = Math.min(len, Math.max(0, Math.round(fadeOutSec * sampleRate)));

  for (const ch of out) {
    for (let i = 0; i < len; i += 1) {
      let env = 1;
      if (fi > 0 && i < fi) env *= i / fi;
      if (fo > 0 && i >= len - fo) env *= (len - 1 - i) / Math.max(1, fo);
      ch[i] = Math.max(-1, Math.min(1, ch[i] * scale * env));
    }
  }
  return out;
}

export function resampleLinear(channels, speed = 1) {
  const s = Math.max(0.25, Math.min(4, Number(speed) || 1));
  const outLen = Math.max(1, Math.floor(channels[0].length / s));
  return channels.map((ch) => {
    const dest = new Float32Array(outLen);
    for (let i = 0; i < outLen; i += 1) {
      const pos = i * s;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const a = ch[idx] ?? 0;
      const b = ch[idx + 1] ?? a;
      dest[i] = a + (b - a) * frac;
    }
    return dest;
  });
}

export function concatAudio(trackChannelsList, sampleRate, { gapSeconds = 0, crossfadeSeconds = 0 } = {}) {
  if (!trackChannelsList.length) throw new Error('Add at least one audio clip.');
  const maxCh = Math.max(...trackChannelsList.map((t) => t.length));
  const normalized = trackChannelsList.map((tr) => (
    Array.from({ length: maxCh }, (_, ci) => tr[ci] ?? tr[0])
  ));
  const gap = Math.max(0, Math.round(gapSeconds * sampleRate));
  const fade = gap > 0 ? 0 : Math.max(0, Math.round(crossfadeSeconds * sampleRate));

  let totalLen = normalized[0][0].length;
  for (let t = 1; t < normalized.length; t += 1) {
    const overlap = Math.min(fade, normalized[t - 1][0].length, normalized[t][0].length);
    totalLen += gap + normalized[t][0].length - overlap;
  }

  const out = Array.from({ length: maxCh }, () => new Float32Array(Math.max(1, totalLen)));
  let cursor = 0;
  for (let t = 0; t < normalized.length; t += 1) {
    const tr = normalized[t];
    const trLen = tr[0].length;
    const overlap = t === 0 ? 0 : Math.min(fade, cursor, trLen);
    const writeStart = cursor - overlap;
    for (let c = 0; c < maxCh; c += 1) {
      const src = tr[c];
      const dst = out[c];
      for (let i = 0; i < trLen; i += 1) {
        if (i < overlap) {
          const w = i / overlap;
          dst[writeStart + i] = Math.max(-1, Math.min(1, dst[writeStart + i] * (1 - w) + src[i] * w));
        } else {
          dst[writeStart + i] = src[i];
        }
      }
    }
    cursor = writeStart + trLen + gap;
  }
  return out;
}

export const DTMF_FREQS = {
  1: [697, 1209], 2: [697, 1336], 3: [697, 1477], A: [697, 1633],
  4: [770, 1209], 5: [770, 1336], 6: [770, 1477], B: [770, 1633],
  7: [852, 1209], 8: [852, 1336], 9: [852, 1477], C: [852, 1633],
  '*': [941, 1209], 0: [941, 1336], '#': [941, 1477], D: [941, 1633],
};

export function synthFrequencySweep({ startHz = 100, endHz = 4000, seconds = 3, log = true, sampleRate = 44100 } = {}) {
  const len = Math.max(1, Math.round(seconds * sampleRate));
  const out = new Float32Array(len);
  let phase = 0;
  for (let i = 0; i < len; i += 1) {
    const u = i / Math.max(1, len - 1);
    const freq = log ? startHz * ((endHz / Math.max(1, startHz)) ** u) : startHz + (endHz - startHz) * u;
    phase += (2 * Math.PI * freq) / sampleRate;
    out[i] = 0.45 * Math.sin(phase);
  }
  return [out];
}

export function synthBinaural({ baseHz = 200, beatHz = 10, seconds = 10, sampleRate = 44100 } = {}) {
  const len = Math.max(1, Math.round(seconds * sampleRate));
  const left = new Float32Array(len);
  const right = new Float32Array(len);
  const fL = Math.max(20, baseHz - beatHz / 2);
  const fR = Math.max(20, baseHz + beatHz / 2);
  for (let i = 0; i < len; i += 1) {
    const t = i / sampleRate;
    left[i] = 0.4 * Math.sin(2 * Math.PI * fL * t);
    right[i] = 0.4 * Math.sin(2 * Math.PI * fR * t);
  }
  return [left, right];
}

export function synthDtmfSequence(keys, { toneMs = 180, gapMs = 80, sampleRate = 44100 } = {}) {
  const chars = [...String(keys ?? '').toUpperCase()].filter((c) => c in DTMF_FREQS);
  if (!chars.length) throw new Error('Enter valid keypad characters (0-9, *, #, A-D).');
  const toneLen = Math.round((toneMs / 1000) * sampleRate);
  const gapLen = Math.round((gapMs / 1000) * sampleRate);
  const out = new Float32Array(chars.length * (toneLen + gapLen));
  chars.forEach((ch, idx) => {
    const [f1, f2] = DTMF_FREQS[ch];
    const start = idx * (toneLen + gapLen);
    const envLen = Math.min(200, Math.floor(toneLen / 6));
    for (let i = 0; i < toneLen; i += 1) {
      const t = i / sampleRate;
      const env = i < envLen ? i / envLen : i >= toneLen - envLen ? (toneLen - 1 - i) / envLen : 1;
      out[start + i] = 0.35 * env * (Math.sin(2 * Math.PI * f1 * t) + Math.sin(2 * Math.PI * f2 * t));
    }
  });
  return [out];
}
