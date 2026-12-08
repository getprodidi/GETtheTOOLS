export default {
  slug: 'proforma-invoice',
  name: 'Proforma invoice',
  category: 'business',
  description: 'A preliminary invoice for buyer approval, deposits and customs.',
  keywords: 'proforma invoice quotation quote deposit customs preliminary pdf',
  accept: ['.json', 'application/json'],
  about: [
    'Builds a proforma with seller, buyer, validity date, payment terms and priced lines. Tax and shipping are added to the total, and the sheet prints or downloads as a PDF.',
    'A proforma is not a tax invoice and does not record a sale. It carries no tax registration numbers or bank details, and it cannot be filed as a VAT or sales tax document.',
  ],
  related: ['invoice-generator', 'credit-note', 'packing-slip'],
};
