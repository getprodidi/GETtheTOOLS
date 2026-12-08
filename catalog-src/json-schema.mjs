export default {
  "slug": "json-schema",
  "name": "JSON Schema generator",
  "category": "data",
  "description": "Infer Draft 2020-12 or Draft-07 JSON Schema types, formats and required fields from JSON.",
  "keywords": "json schema draft 2020 07 infer validator types required enum format",
  "accept": [
    ".json",
    "application/json",
    "text/*"
  ],
  "text": true,
  "about": [
    "Walks sample JSON structures recursively to infer primitive types, integer vs number precision, ISO dates, emails, UUIDs, and arrays of objects.",
    "Configure whether all fields are required, allow additionalProperties, or infer enum candidates from repeated short array strings."
  ],
  "related": [
    "json-to-typescript",
    "json-formatter",
    "json-path"
  ]
};
