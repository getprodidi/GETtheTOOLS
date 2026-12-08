export default {
  slug: 'packing-slip',
  name: 'Packing slip',
  category: 'business',
  description: 'List what is in a shipment, with quantities and no prices, ready to print.',
  keywords: 'packing slip shipment delivery note order quantities warehouse pdf',
  accept: ['.json', 'application/json'],
  about: [
    'Records the SKUs, descriptions and quantities in a shipment, with ship-from and ship-to addresses and a total unit count. The sheet prints or downloads as a PDF.',
    'The slip carries no prices, order totals or tracking numbers. It is not a bill of lading or a customs document, and it does not book a carrier.',
  ],
  related: ['invoice-generator', 'proforma-invoice', 'expense-report'],
};
