export default {
  "slug": "text-cleaner",
  "name": "Text cleaner pipeline",
  "category": "text",
  "description": "Trim lines, collapse extra spaces, strip HTML tags, fix curly quotes and toggle line numbers.",
  "keywords": "clean text trim whitespace smart quotes straight strip html line numbers",
  "accept": [
    ".txt",
    ".md",
    ".html",
    "text/*"
  ],
  "text": true,
  "about": [
    "Chains common text cleanup toggles together cleanly: trim line ends, normalize tabs and double spaces, remove blank lines, convert smart quotes, and strip HTML markup.",
    "Optionally add numbered line prefixes or strip pasted line numbers before copying or sending text onward."
  ],
  "related": [
    "duplicate-line-remover",
    "sort-lines",
    "find-and-replace"
  ]
};
