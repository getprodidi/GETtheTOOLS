export default {
  slug: 'pdf-change-password',
  name: 'Change PDF password',
  category: 'pdf',
  description: 'See whether a PDF is encrypted, and rebuild an unlocked copy when it opens.',
  keywords: 'password protect encrypt decrypt permissions security unlock remove',
  accept: ['.pdf', 'application/pdf'],
  about: [
    'The browser cannot add or replace a PDF password, so this page reports the protection a file carries and, when the file opens, offers a rebuilt copy without the encryption or permission flags. You can also type a password you know to make that unlocked copy.',
    'The rebuilt copy is drawn page by page, so its text becomes a picture: it cannot be searched or copied and the file can be larger. No tool here can guess a password, and a file that will not open with the password you type cannot be unlocked on this page.',
  ],
  related: ['pdf-compress', 'pdf-flatten', 'pdf-to-images'],
};
