export default {
  "slug": "audio-tempo-pitch",
  "name": "Audio tempo & pitch shifter",
  "category": "media",
  "description": "Stretch audio tempo without chipmunk pitch or shift semitones keeping length.",
  "keywords": "audio tempo speed pitch shifter wsola semitone duration",
  "accept": [
    "audio/*",
    ".wav",
    ".mp3",
    ".ogg",
    ".m4a",
    ".flac"
  ],
  "about": [
    "Uses WSOLA overlap-add synthesis to separate playback speed from pitch height, avoiding chipmunk distortion when speeding up speech or music.",
    "Switch to Pitch Shift mode to transpose -12 to +12 semitones while keeping the original duration intact and exporting stereo/mono WAV."
  ],
  "related": [
    "audio-speed-pitch",
    "audio-processor",
    "audio-trimmer"
  ]
};
