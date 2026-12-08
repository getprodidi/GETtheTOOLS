export default {
  slug: 'bold-text-generator',
  name: 'Bold text generator',
  category: 'text',
  description: 'Turn letters and digits into Unicode bold characters for posts, bios and captions.',
  keywords: 'bold text unicode letters font style social bio post generator',
  accept: ['text/*'],
  text: true,
  about: [
    'Replaces the letters and digits you type with Unicode mathematical bold characters, so the text looks bold wherever the font has those glyphs. Serif, sans, italic and fraktur bold are available.',
    'These are separate characters, not a font weight. Screen readers may read them letter by letter, some apps strip them, and accented letters, other scripts and emoji stay plain. The input is capped at 700 characters.',
  ],
  related: ['cursive-text-generator', 'bubble-text', 'case-converter'],
};
