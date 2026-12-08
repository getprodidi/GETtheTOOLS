export default {
  "slug": "curl-converter",
  "name": "cURL converter",
  "category": "developer",
  "description": "Convert a cURL command into JavaScript fetch, Axios, Python requests, Go or PHP code.",
  "keywords": "curl converter fetch axios python requests go net/http php api client",
  "accept": [
    ".sh",
    ".txt",
    "text/*"
  ],
  "text": true,
  "about": [
    "Parses POSIX-quoted cURL flags (-X, -H, -d, --json, -F, -u, -b, -A) without executing shell commands and generates clean client snippets.",
    "Supports JavaScript fetch, Axios, Python requests, Go net/http, and PHP cURL targets ready to copy or download."
  ],
  "related": [
    "http-status",
    "url-parser",
    "json-formatter"
  ]
};
