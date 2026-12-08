export default {
  slug: 'latex-editor',
  name: 'LaTeX editor',
  category: 'text',
  description: 'Write LaTeX documents and math equations with a live KaTeX preview, templates, outline, BibTeX citations, and local PDF export.',
  keywords: 'latex tex katex math equation formula pdf compiler bibtex beamer article homework cv symbols',
  accept: ['.tex', '.bib', '.txt', '.zip', 'text/*'],
  text: true,
  about: [
    'Multi-file LaTeX workspace with seven instant starters plus 917 searchable templates across 23 categories (CVs, articles, theses, books, Beamer slides, posters, and letters), a live clickable outline, symbol palette, Find & Replace, BibTeX citation formatting, and image figure previews.',
    'Everything compiles locally inside your browser using a vendored KaTeX math engine and local PDF builder with zero uploads and local project persistence.',
  ],
  related: ['markdown-previewer', 'pdf-editor', 'code-to-image', 'diff-checker'],
};
