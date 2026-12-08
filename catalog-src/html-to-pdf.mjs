export default {
  slug: 'html-to-pdf',
  name: 'HTML to PDF',
  category: 'pdf',
  description: 'Clean up pasted HTML and print it as a PDF through your browser.',
  keywords: 'html pdf print save webpage convert document',
  accept: ['.html', '.htm', 'text/html'],
  text: true,
  about: [
    'The HTML is cleaned first: scripts, frames, forms and remote images are removed, and style rules that point at the network are dropped. The result is shown in a sandboxed preview, then printed through the browser print dialog.',
    'The browser writes the PDF, so this page cannot set document metadata or save the file directly: choose Save as PDF as the destination. Web fonts are not downloaded, page breaks follow browser rules, and images must be inline data URLs to survive the clean-up.',
  ],
  related: ['markdown-to-pdf', 'pdf-compress', 'markdown-previewer'],
};
