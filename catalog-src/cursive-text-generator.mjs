export default {
  slug: 'cursive-text-generator',
  name: 'Cursive text generator',
  category: 'text',
  description: 'Turn letters into Unicode script characters for bios, captions and posts.',
  keywords: 'cursive text script unicode fancy letters handwriting bio',
  accept: ['text/*'],
  text: true,
  about: [
    'Replaces letters with Unicode script characters, the style used for cursive text in bios and captions. Plain script, bold script and sans italic are available; digits and punctuation stay as typed.',
    'Script capitals for B, E, F, H, I, L, M and R, and the lowercase e, g and o, come from an older Unicode block, so a font may draw them a little differently. Screen readers may spell the result out. The input is capped at 700 characters.',
  ],
  related: ['bold-text-generator', 'bubble-text'],
};
