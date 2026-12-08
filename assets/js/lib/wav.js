// 16-bit PCM WAV from float samples. Pure: returns an ArrayBuffer, usable in Node and the browser.

export function encodeWav(channels, sampleRate) {
  const frames = channels[0].length;
  const blockAlign = channels.length * 2;
  const buffer = new ArrayBuffer(44 + frames * blockAlign);
  const view = new DataView(buffer);
  const text = (offset, value) => [...value].forEach((char, index) => view.setUint8(offset + index, char.charCodeAt(0)));

  text(0, 'RIFF');
  view.setUint32(4, 36 + frames * blockAlign, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true); // size of this header block
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, channels.length, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, frames * blockAlign, true);

  let offset = 44;
  for (let frame = 0; frame < frames; frame += 1) {
    for (const channel of channels) {
      const sample = Math.max(-1, Math.min(1, channel[frame]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return buffer;
}

// Mathematical waves in [−1, 1].
export const WAVES = {
  sine: (phase) => Math.sin(phase * 2 * Math.PI),
  square: (phase) => (phase % 1 < 0.5 ? 1 : -1),
  triangle: (phase) => 1 - 4 * Math.abs((phase % 1) - 0.5),
  sawtooth: (phase) => 2 * (phase % 1) - 1,
};

/** One channel of a tone with short fades, so it starts and ends without a click. */
export function tone({ frequency = 440, seconds = 1, sampleRate = 44100, wave = 'sine', volume = 0.5, fade = 0.01 }) {
  const total = Math.round(seconds * sampleRate);
  const samples = new Float32Array(total);
  const shape = WAVES[wave] ?? WAVES.sine;
  const fadeSamples = Math.max(1, Math.round(fade * sampleRate));
  for (let i = 0; i < total; i += 1) {
    const fadeFactor = Math.min(1, i / fadeSamples, (total - 1 - i) / fadeSamples);
    samples[i] = shape((i * frequency) / sampleRate) * volume * fadeFactor;
  }
  return samples;
}
