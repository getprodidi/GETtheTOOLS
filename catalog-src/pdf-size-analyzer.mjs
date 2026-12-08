export default {
  "slug": "pdf-size-analyzer",
  "name": "PDF size analyzer",
  "category": "pdf",
  "description": "Break down which resources make a PDF large across images, fonts, streams and metadata.",
  "keywords": "pdf size analyzer audit bloat images fonts streams object bytes",
  "accept": [
    ".pdf",
    "application/pdf"
  ],
  "about": [
    "Walks indirect PDF objects to categorize byte usage across embedded Images, Fonts, Page Content Streams, XML Metadata, and structural dictionaries.",
    "Helps identify whether large images or embedded font subsets account for bloated document sizes before compressing."
  ],
  "related": [
    "pdf-compress",
    "pdf-images",
    "pdf-inspector"
  ]
};
