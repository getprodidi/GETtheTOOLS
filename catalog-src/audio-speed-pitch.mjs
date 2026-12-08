export default {
  "slug": "audio-speed-pitch",
  "name": "Audio speed and pitch shifter",
  "category": "media",
  "description": "Speed up or slow down audio recordings from 0.25x to 3x and export WAV offline.",
  "keywords": "audio speed pitch semitone resample slower faster tape effect wav",
  "accept": [
    "audio/*",
    ".mp3",
    ".wav",
    ".ogg",
    ".m4a"
  ],
  "about": [
    "Uses linear sample interpolation to stretch or compress playback timing from 0.25x through 3.00x while displaying semitone pitch shift equivalence.",
    "Includes quick half-speed (-1 octave) and double-speed (+1 octave) presets exporting straight to WAV."
  ],
  "related": [
    "audio-processor",
    "audio-trimmer",
    "audio-inspector"
  ]
};
