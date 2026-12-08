export default {
  slug: 'cagr-calculator',
  name: 'CAGR calculator',
  category: 'utilities',
  description: 'Compound annual growth rate from a starting value, an ending value and a period.',
  keywords: 'cagr compound annual growth rate investment return years',
  about: [
    'CAGR is the constant yearly rate that would take the starting value to the ending value over the period: end divided by start, raised to the power of one over the years, minus one. It smooths out the individual years, so it is not the rate in any one of them.',
    'The starting value must be above zero, because growth from zero has no defined rate. A period is counted in years; enter 2.5 for 30 months. The result assumes both values were measured at the two ends of the period.',
  ],
  related: ['compound-interest-calculator', 'percentage-change', 'loan-calculator'],
};
