export default {
  "slug": "audio-joiner",
  "name": "Audio joiner and crossfader",
  "category": "media",
  "description": "Merge multiple audio clips in sequence with adjustable silence gaps or smooth crossfades.",
  "keywords": "merge join concat audio tracks crossfade gap playlist wav",
  "accept": [
    "audio/*",
    ".mp3",
    ".wav",
    ".ogg",
    ".m4a"
  ],
  "about": [
    "Decodes two or more audio tracks locally, normalizes mono/stereo channel layouts automatically, and joins them in your chosen Up/Down sequence.",
    "Supports either fixed silence gaps between clips or smooth linear amplitude crossfades exported to 16-bit WAV."
  ],
  "related": [
    "audio-processor",
    "audio-trimmer",
    "audio-to-wav"
  ]
};
