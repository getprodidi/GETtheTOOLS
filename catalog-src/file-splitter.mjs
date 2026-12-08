export default {
  "slug": "file-splitter",
  "name": "File chunk splitter and joiner",
  "category": "files",
  "description": "Split a large file into fixed-size .part chunks or rejoin ordered chunks back into one file.",
  "keywords": "split chunk part files rejoin merge binary large file zip",
  "accept": [
    "*/*"
  ],
  "about": [
    "Slices any local file into numbered .part001 chunks sized cleanly in KB or MB and bundles them into a zero-compression store ZIP.",
    "Switch to Rejoin mode or drop multiple .part files to sort by numeric suffix and reassemble the exact byte-for-byte original file."
  ],
  "related": [
    "file-compare",
    "zip-maker",
    "encrypt-file"
  ]
};
