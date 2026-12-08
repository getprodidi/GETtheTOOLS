export default {
  "slug": "hex-viewer",
  "name": "Hex file viewer",
  "category": "developer",
  "description": "Inspect binary or text files as 16-byte hex + ASCII rows with endian decoder.",
  "keywords": "hex dump binary bytes offset inspector int32 float32 ascii",
  "accept": [
    "*/*"
  ],
  "about": [
    "Reads local files in chunks via DataView to show classic 16-byte offset rows, hex pairs, and printable ASCII side by side.",
    "Jump directly to byte offsets, search for hex byte patterns or ASCII text, and decode Int8, Uint16, Int32, and Float32 values."
  ],
  "related": [
    "file-inspector",
    "file-checksum",
    "rot-cipher"
  ]
};
