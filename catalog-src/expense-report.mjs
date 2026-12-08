export default {
  slug: 'expense-report',
  name: 'Expense report',
  category: 'business',
  description: 'Itemize expenses by date and category, total them and print a claim.',
  keywords: 'expense report reimbursement claim receipts travel categories pdf',
  accept: ['.json', 'application/json'],
  about: [
    'List each expense with its date, category, description and amount. The report totals the claim and groups it by category, then prints or downloads as a PDF for approval.',
    'No receipts are attached or checked, and no currency conversion is applied. Submit the original receipts with the printed report as your employer requires.',
  ],
  related: ['invoice-generator', 'packing-slip', 'credit-note'],
};
