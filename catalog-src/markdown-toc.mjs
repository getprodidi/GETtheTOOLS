export default {
  "slug": "markdown-toc",
  "name": "Markdown TOC & link extractor",
  "category": "text",
  "description": "Build GitHub-style tables of contents and extract every link and image from Markdown.",
  "keywords": "markdown toc table of contents links images headings audit",
  "accept": [
    ".md",
    "text/markdown",
    "text/plain"
  ],
  "text": true,
  "about": [
    "Parses headings outside fenced code blocks to generate deduplicated GitHub anchor slugs up to your preferred depth.",
    "Warns about skipped heading hierarchy levels and gathers all links and images with line numbers in a sortable overview."
  ],
  "related": [
    "markdown-previewer",
    "markdown-to-html",
    "html-to-markdown"
  ]
};
