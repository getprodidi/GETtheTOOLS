export default {
  "slug": "audio-spectrogram",
  "name": "Audio spectrogram frequency viewer",
  "category": "media",
  "description": "Compute an offline FFT frequency heatmap across time and identify dominant pitch Hz.",
  "keywords": "audio spectrogram fft frequency spectrum dominant pitch hz heatmap png",
  "accept": [
    "audio/*",
    ".mp3",
    ".wav",
    ".ogg",
    ".m4a"
  ],
  "about": [
    "Runs an in-place Cooley-Tukey radix-2 FFT with Hann windowing across decoded audio slices to plot time-versus-frequency energy heatmaps.",
    "Identifies the strongest peak frequency in Hz cleanly and exports the spectrogram visualization as PNG."
  ],
  "related": [
    "audio-inspector",
    "tone-generator",
    "audio-processor"
  ]
};
