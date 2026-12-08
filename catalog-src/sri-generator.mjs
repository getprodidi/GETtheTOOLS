export default {
  "slug": "sri-generator",
  "name": "Subresource Integrity (SRI) generator",
  "category": "security",
  "description": "Compute SHA-256, SHA-384 and SHA-512 integrity hashes and script/link HTML tags.",
  "keywords": "sri subresource integrity sha384 sha256 sha512 script cdn hash security",
  "accept": [
    ".js",
    ".mjs",
    ".css",
    "text/*"
  ],
  "text": true,
  "about": [
    "Calculates cryptographic Base64 digest hashes locally using WebCrypto for dropped .js/.css bundles or pasted script source.",
    "Outputs ready-to-paste <script> and <link> tags containing crossorigin=\"anonymous\" and your chosen integrity attribute."
  ],
  "related": [
    "csp-builder",
    "hash-generator",
    "file-checksum"
  ]
};
