export default {
  slug: 'pdf-bates',
  name: 'Bates numbering',
  category: 'pdf',
  description: 'Stamp sequential legal numbers such as ACME-000001 on every page.',
  keywords: 'bates numbering legal discovery stamp sequential page exhibit',
  accept: ['.pdf', 'application/pdf'],
  about: [
    'Adds a prefix and a zero-padded number to every page in reading order, starting at the number you choose. The text is drawn with the standard Helvetica font, so it stays sharp at any zoom and can be selected and searched.',
    'Helvetica cannot draw every script: a prefix with Chinese, Arabic or other non-Latin characters is refused instead of being drawn as empty boxes. Password-protected files cannot be opened here.',
  ],
  related: ['pdf-page-numbers', 'pdf-add-date', 'pdf-watermark'],
};
