export default {
  slug: 'amount-in-words',
  name: 'Amount in words (cheque writer)',
  category: 'utilities',
  description: 'Write a money amount in words, in the form a cheque or an invoice needs.',
  keywords: 'amount words cheque check invoice money spelling dollars cents number to words',
  about: [
    'The amount is read place by place up to 999,999,999,999.99, so the words match the digits instead of being estimated. Choose the currency to get the right unit names, such as dollars and cents, or pounds and pence.',
    'Numbers use the short scale, so a billion is a thousand million. The tool writes only the amount: the payee, date and signature lines on a cheque are yours. Cents are always shown as two digits, such as 05/100.',
  ],
  related: ['invoice-generator', 'vat-tax-calculator', 'percentage-change'],
};
