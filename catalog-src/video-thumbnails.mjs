export default {
  "slug": "video-thumbnails",
  "name": "Video metadata and thumbnail contact sheet",
  "category": "media",
  "description": "Inspect video dimensions and duration, capture a timestamped thumbnail grid or ZIP.",
  "keywords": "video metadata resolution thumbnails contact sheet frames png zip",
  "accept": [
    "video/*",
    ".mp4",
    ".webm",
    ".mov"
  ],
  "about": [
    "Opens local browser-playable videos locally to read width, height, duration, and aspect metrics without uploading megabytes of video.",
    "Seeks evenly across the timeline to capture a multi-column PNG contact sheet with optional timestamp badges plus a ZIP of individual PNG frames."
  ],
  "related": [
    "video-frame-extractor",
    "video-to-gif",
    "contact-sheet"
  ]
};
