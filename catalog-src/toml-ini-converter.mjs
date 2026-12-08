export default {
  "slug": "toml-ini-converter",
  "name": "INI and .env to JSON converter",
  "category": "data",
  "description": "Convert between .env files, .ini configuration sections and JSON cleanly offline.",
  "keywords": "ini env dotenv config toml json converter settings parse serialize",
  "accept": [
    ".ini",
    ".env",
    ".cfg",
    ".conf",
    ".json",
    "text/*"
  ],
  "text": true,
  "about": [
    "Parses [section] headers, comments, quoted strings, numbers, and booleans from .ini or .env files into structured JSON objects.",
    "Also converts nested JSON objects back into .ini sections or flat uppercase .env environment lines."
  ],
  "related": [
    "yaml-json-converter",
    "json-flatten",
    "json-formatter"
  ]
};
