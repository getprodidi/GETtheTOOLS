export default {
  "slug": "extract-audio",
  "name": "Extract audio from video",
  "category": "media",
  "description": "Decode the soundtrack from local MP4 or WebM videos with optional trim/fades and save WAV.",
  "keywords": "extract audio video mp4 webm soundtrack strip track save wav",
  "accept": [
    "video/*",
    ".mp4",
    ".webm",
    ".mov"
  ],
  "about": [
    "Reads the audio stream embedded inside browser-supported video files directly via WebAudio decodeAudioData completely offline.",
    "Allows optional start/end timestamp trimming and fade-in/out ramps before exporting as an uncompressed 16-bit WAV track."
  ],
  "related": [
    "audio-processor",
    "video-thumbnails",
    "audio-to-wav"
  ]
};
