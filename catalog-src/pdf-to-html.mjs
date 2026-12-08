export default {
  "slug": "pdf-to-html",
  "name": "PDF to HTML",
  "category": "pdf",
  "description": "Convert PDF text geometry into semantic headings, paragraphs, lists, and HTML.",
  "keywords": "pdf html convert extract semantic markup preview",
  "accept": [
    ".pdf",
    "application/pdf"
  ],
  "about": [
    "Reads positioned text items via pdf.js, groups fragments by horizontal baseline, infers headings from relative font heights, and builds structured HTML sections.",
    "Displays a sandboxed live preview alongside copyable and downloadable HTML with clean baseline styling."
  ],
  "related": [
    "pdf-text-extractor",
    "html-to-markdown",
    "markdown-to-html"
  ]
};
