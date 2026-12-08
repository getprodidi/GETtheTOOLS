export default {
  "slug": "gif-frames",
  "name": "GIF frame extractor",
  "category": "images",
  "description": "Split an animated GIF into every individual frame as downloadable PNGs and a ZIP.",
  "keywords": "gif frames extract split animated layers png zip",
  "accept": [
    ".gif",
    "image/gif"
  ],
  "about": [
    "Parses GIF87a and GIF89a binary blocks, LZW streams, interlaced passes, transparency indices, and disposal methods completely offline.",
    "Displays per-frame timings alongside individual PNG downloads or a single ZIP archive containing every decoded frame."
  ],
  "related": [
    "gif-maker",
    "video-frame-extractor",
    "image-split"
  ]
};
