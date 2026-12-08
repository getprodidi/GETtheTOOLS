export default {
  "slug": "gzip-tool",
  "name": "GZIP compress and decompress",
  "category": "files",
  "description": "Compress files to .gz or unpack .gz and zlib streams offline using bundled fflate.",
  "keywords": "gzip gz gunzip compress decompress deflate fflate archive",
  "accept": [
    "*/*",
    ".gz",
    "application/gzip"
  ],
  "about": [
    "Runs synchronous GZIP compression (levels 1, 6, or 9) and Deflate decompression directly in browser memory using the bundled fflate engine.",
    "Automatically detects dropped .gz archives for unpacking and reports byte savings before triggering download."
  ],
  "related": [
    "zip-maker",
    "unzip-extractor",
    "zip-browser"
  ]
};
