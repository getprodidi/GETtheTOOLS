export default {
  "slug": "csv-cleaner",
  "name": "CSV cleaner",
  "category": "data",
  "description": "Trim cells, drop blank rows, deduplicate keys, and inspect missing CSV values.",
  "keywords": "csv clean trim dedupe missing null columns normalize",
  "accept": [
    ".csv",
    ".tsv",
    "text/csv",
    "text/plain"
  ],
  "text": true,
  "about": [
    "Runs non-destructive cleanup rules across comma- or tab-delimited datasets, counting missing cells per column before filling or pruning rows.",
    "Drop noisy columns or deduplicate records against a specific key column and download normalized RFC 4180 CSV immediately."
  ],
  "related": [
    "csv-studio",
    "csv-sort-filter",
    "csv-analyzer"
  ]
};
