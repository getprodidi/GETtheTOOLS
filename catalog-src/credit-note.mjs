export default {
  slug: 'credit-note',
  name: 'Credit note',
  category: 'business',
  description: 'Write a credit note for a refund or invoice correction, then print or save it as PDF.',
  keywords: 'credit note refund adjustment invoice correction return pdf',
  accept: ['.json', 'application/json'],
  about: [
    'Fill in the seller, customer, original invoice and the lines being credited. Tax is applied to the credited subtotal, and the sheet can be printed or downloaded as a PDF.',
    'The document is a plain credit note with no registration numbers, signatures or tax-authority formatting. Check what your jurisdiction requires before issuing one.',
  ],
  related: ['invoice-generator', 'proforma-invoice', 'vat-tax-calculator'],
};
