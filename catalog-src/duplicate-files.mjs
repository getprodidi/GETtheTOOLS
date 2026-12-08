export default {
  "slug": "duplicate-files",
  "name": "Duplicate file finder",
  "category": "files",
  "description": "Detect exact byte-for-byte duplicate files across selections or folders via SHA-256.",
  "keywords": "duplicate files sha256 hash cleanup folder compare wasted bytes",
  "accept": [
    "*/*"
  ],
  "about": [
    "Groups candidate files by byte length first, then computes WebCrypto SHA-256 digests so identical copies with different filenames are caught accurately.",
    "Reports reclaimable space across every duplicate group and exports the findings as a downloadable CSV audit sheet."
  ],
  "related": [
    "file-compare",
    "file-checksum",
    "folder-inspector"
  ]
};
