export default {
  "slug": "file-compare",
  "name": "File byte compare",
  "category": "files",
  "description": "Compare two files byte by byte to check SHA-256 identity and inspect exact offset differences.",
  "keywords": "compare diff binary file bytes hex offset sha256 verify",
  "accept": [
    "*/*"
  ],
  "about": [
    "Computes cryptographic SHA-256 checksums for two dropped files and walks both byte arrays linearly to report every differing byte offset.",
    "Displays the first 32 mismatched hex offsets with ASCII previews so corrupted transfers or binary patches stand out immediately."
  ],
  "related": [
    "duplicate-files",
    "file-checksum",
    "file-inspector"
  ]
};
