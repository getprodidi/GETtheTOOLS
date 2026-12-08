export default {
  slug: 'ascii-table',
  name: 'ASCII table',
  category: 'developer',
  description: 'Search all 128 ASCII control codes and printable characters with decimal, hex, octal and binary.',
  keywords: 'ascii table hex decimal octal binary control characters escape chart csv',
  about: [
    'Lists every 7-bit ASCII code from 0 to 127 with its decimal, hexadecimal, octal, and binary values alongside escape codes and printable characters. Filter by symbol, name, or number prefix such as 0x41 or \\n, and click any row to copy.',
    'The table stops at 127 because byte values from 128 to 255 belong to code pages or multi-byte UTF-8 encodings rather than standard ASCII.',
  ],
  related: ['number-base-converter', 'html-entities', 'base32-encoder'],
};
