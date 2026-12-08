export default {
  slug: 'calorie-calculator',
  name: 'Calorie calculator (TDEE)',
  category: 'utilities',
  description: 'Daily calories to maintain, lose or gain weight, estimated with the Mifflin-St Jeor equation.',
  keywords: 'calorie tdee bmr maintenance deficit surplus diet mifflin',
  about: [
    'The estimate uses the Mifflin-St Jeor equation for resting energy, multiplied by an activity factor from 1.2 for mostly sitting to 1.9 for hard daily training. The goal rows add or subtract 250 or 500 calories a day.',
    'This is an estimate, not a measurement or medical advice. The equation was fitted to population averages, activity levels are broad, and real needs vary with body composition and health. A 500 calorie daily gap is often used for about half a kilogram a week, but the body adapts over time.',
  ],
  related: ['bmi-calculator', 'unit-converter'],
};
