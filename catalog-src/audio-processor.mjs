export default {
  "slug": "audio-processor",
  "name": "Audio gain, normalize, fade, reverse and channels",
  "category": "media",
  "description": "Adjust audio volume, auto-normalize peaks, fade edges, reverse or convert stereo/mono to WAV.",
  "keywords": "audio normalize gain volume fade reverse trim silence mono stereo channels wav",
  "accept": [
    "audio/*",
    ".mp3",
    ".wav",
    ".ogg",
    ".m4a"
  ],
  "about": [
    "Applies non-destructive digital signal processing locally: dB gain, target peak normalization, smooth linear fades, reverse playback, silence-edge trimming, and stereo/mono channel routing.",
    "Plays back processed audio inline and downloads uncompressed 16-bit PCM WAV files."
  ],
  "related": [
    "audio-trimmer",
    "audio-speed-pitch",
    "audio-joiner"
  ]
};
