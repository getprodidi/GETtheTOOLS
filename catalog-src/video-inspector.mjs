export default {
  "slug": "video-inspector",
  "name": "Video metadata & frame inspector",
  "category": "media",
  "description": "Inspect video dimensions, aspect ratio, duration, bitrate, and extract PNG frames.",
  "keywords": "video metadata resolution duration bitrate frame scrub png",
  "accept": [
    "video/*"
  ],
  "about": [
    "Loads local MP4, WebM, or MOV video streams in an HTML5 video element to report pixel geometry, aspect ratio, file size, and average bitrate.",
    "Includes timeline scrubbing and +/- 1/30 s frame steps to export exact video moments as crisp PNG snapshots."
  ],
  "related": [
    "video-thumbnails",
    "video-frame-extractor",
    "video-trim"
  ]
};
