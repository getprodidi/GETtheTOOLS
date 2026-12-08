export default {
  slug: 'vcard-qr',
  name: 'Contact QR code (vCard)',
  category: 'utilities',
  description: 'Turn contact details into a vCard QR code that a phone can scan into an address book.',
  keywords: 'vcard qr contact business card phone email address book scan',
  about: [
    'The fields are written as a vCard 3.0 record and encoded as a QR code. Most phone cameras read it and offer to add the contact, and the .vcf download opens in any address book.',
    'The code holds the text itself, so it does not expire and needs no server. Some apps ignore fields they do not recognise, and a code packed with long details needs a larger print size to scan reliably. Nothing is uploaded.',
  ],
  related: ['qr-code-generator', 'barcode-generator'],
};
