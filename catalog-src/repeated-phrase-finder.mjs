export default {
  "slug": "repeated-phrase-finder",
  "name": "Repeated phrase finder",
  "category": "text",
  "description": "Find multi-word 2-to-5 word phrases repeated across an article or transcript.",
  "keywords": "repeated phrases n-gram frequency overused words editing writing check",
  "accept": [
    ".txt",
    ".md",
    "text/*"
  ],
  "text": true,
  "about": [
    "Splits text into sliding multi-word phrases of your chosen length bounds and ranks repeated expressions by occurrence count.",
    "Helpful for tightening prose, avoiding repetitive phrasing, and exporting frequency results as CSV."
  ],
  "related": [
    "duplicate-word-finder",
    "word-counter",
    "duplicate-line-remover"
  ]
};
