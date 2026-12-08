export default {
  slug: 'percentage-change',
  name: 'Percentage change',
  category: 'utilities',
  description: 'Percent increase or decrease between two values, with the difference and factor.',
  keywords: 'percent percentage increase decrease change difference growth decline old new',
  about: [
    'The change is measured against the old value: (new - old) / |old|. A move from 80 to 100 is a 25 percent increase, and a move from 100 to 80 is a 20 percent decrease, because the starting point is different.',
    'Percentage change has no meaning when the old value is zero, so the tool says so instead of dividing by zero. The factor line shows the new value as a multiple of the old one.',
  ],
  related: ['percentage-calculator', 'discount-calculator', 'profit-margin-calculator'],
};
