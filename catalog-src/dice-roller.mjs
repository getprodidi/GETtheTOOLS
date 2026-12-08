export default {
  slug: 'dice-roller',
  name: 'Dice roller and coin flip',
  category: 'utilities',
  description: 'Roll four to a hundred sided dice, or flip a coin, with the totals kept.',
  keywords: 'dice roll d4 d6 d8 d10 d12 d20 d100 coin flip random',
  about: [
    'Dice are rolled with the browser cryptographic random generator, so every face is equally likely. Choose how many dice and which die, and the individual faces and the total are shown together.',
    'Every roll is independent: a run of high numbers does not make a low one more likely. The coin flip uses the same generator and keeps a tally for the current visit only, so reloading the page resets the count.',
  ],
  related: ['random-number-generator', 'random-string-generator'],
};
