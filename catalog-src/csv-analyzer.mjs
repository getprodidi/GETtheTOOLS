export default {
  "slug": "csv-analyzer",
  "name": "CSV analyzer and profiler",
  "category": "data",
  "description": "Inspect column data types, missing counts, unique counts, top values and IQR outliers.",
  "keywords": "csv analyzer profile column types statistics outliers duplicates quality scan",
  "accept": [
    ".csv",
    ".tsv",
    ".txt",
    "text/*"
  ],
  "text": true,
  "about": [
    "Detects delimiters automatically, validates balanced quotes and column widths across every line, and infers column types (number, ISO date, boolean, text).",
    "Computes unique values, missing cells, top occurrences, and Tukey IQR numeric outliers locally on your device."
  ],
  "related": [
    "csv-studio",
    "csv-chart",
    "percentile-calculator"
  ]
};
