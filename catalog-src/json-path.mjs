export default {
  "slug": "json-path",
  "name": "JSONPath query tester",
  "category": "data",
  "description": "Evaluate JSONPath expressions such as $.store.books[*].title against JSON documents.",
  "keywords": "jsonpath query filter wildcard selector extract json stats",
  "accept": [
    ".json",
    "application/json",
    "text/*"
  ],
  "text": true,
  "about": [
    "Queries nested objects and arrays using dot notation, bracket indices, key lookups, and [*] wildcards locally in your browser.",
    "Displays value, object, array, and depth counts alongside downloadable JSON output you can forward to other data tools."
  ],
  "related": [
    "json-formatter",
    "json-flatten",
    "json-schema"
  ]
};
