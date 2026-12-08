export default {
  slug: 'markdown-to-pdf',
  name: 'Markdown to PDF',
  category: 'pdf',
  description: 'Render Markdown as a styled document and print it to PDF in any language.',
  keywords: 'markdown pdf print document convert md notes',
  accept: ['.md', '.markdown', '.txt', 'text/markdown', 'text/plain'],
  text: true,
  about: [
    'Markdown is converted to HTML with the bundled parser, cleaned, styled for a printed page and sent to the browser print dialog, which saves it as a PDF. Headings, lists, tables, quotes, code blocks and task lists all get print styles.',
    'The page cannot write the PDF file itself and cannot control the printer margins beyond the CSS page rules; the print dialog has the final say. Text is set in the fonts installed on this computer, so Arabic, Chinese or Cyrillic prints when a system font covers it.',
  ],
  related: ['html-to-pdf', 'markdown-previewer', 'pdf-compress'],
};
