export default {
  "slug": "pdf-fonts",
  "name": "PDF font inspector",
  "category": "pdf",
  "description": "List fonts used across PDF pages with subtype, encoding, and embed status.",
  "keywords": "pdf fonts embedded truetype type1 cid encoding inspect report",
  "accept": [
    ".pdf",
    "application/pdf"
  ],
  "about": [
    "Walks every page Resource font dictionary inside the PDF binary to collect BaseFont names, subtypes, encodings, and FontFile stream embedding.",
    "Use this quick audit before printing or archiving to spot unembedded fonts that might substitute differently on another device."
  ],
  "related": [
    "pdf-inspector",
    "pdf-size-analyzer",
    "pdf-word-counter"
  ]
};
