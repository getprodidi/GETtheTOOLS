export default {
  "slug": "pdf-remove-metadata",
  "name": "Remove PDF metadata",
  "category": "pdf",
  "description": "Strip author, creator software, dates, keywords and XMP metadata from a PDF.",
  "keywords": "strip remove clear pdf metadata xmp author producer privacy clean",
  "accept": [
    ".pdf",
    "application/pdf"
  ],
  "about": [
    "Clears Document Info dictionary fields (Title, Author, Subject, Keywords, Creator, Producer, Dates) and deletes the Catalog XMP /Metadata stream.",
    "Rebuilds a clean PDF copy locally before sharing drafts or reports publicly."
  ],
  "related": [
    "pdf-inspector",
    "exif-viewer-stripper",
    "pdf-flatten"
  ]
};
