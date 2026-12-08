export default {
  "slug": "audio-inspector",
  "name": "Audio inspector and waveform PNG",
  "category": "media",
  "description": "Inspect sample rate, channels, duration, dBFS peaks and export custom waveform PNGs.",
  "keywords": "audio inspector waveform peaks rms dbfs sample rate channels png",
  "accept": [
    "audio/*",
    ".mp3",
    ".wav",
    ".ogg",
    ".m4a",
    ".flac"
  ],
  "about": [
    "Decodes browser-playable audio tracks via WebAudio to report sample rate, channel count, exact duration, peak dBFS, and average RMS.",
    "Renders high-resolution customizable waveforms on Canvas that can be downloaded directly as PNG graphics."
  ],
  "related": [
    "audio-spectrogram",
    "audio-processor",
    "audio-trimmer"
  ]
};
