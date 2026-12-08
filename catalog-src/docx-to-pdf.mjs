export default {
  "slug": "docx-to-pdf",
  "name": "Word (DOCX) to PDF",
  "category": "pdf",
  "description": "Parse .docx documents locally and export selectable multi-page PDFs.",
  "keywords": "docx word document convert pdf offline archive ooxml",
  "accept": [
    ".docx",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ],
  "about": [
    "Unzips .docx archives cleanly in the browser using fflate, reads WordprocessingML headings, paragraphs, bullets, and tables, and wraps text onto selectable PDF pages.",
    "All XML parsing and PDF pagination happen locally in JavaScript, protecting confidential agreements and reports."
  ],
  "related": [
    "pptx-to-pdf",
    "text-to-pdf",
    "markdown-to-pdf"
  ]
};
