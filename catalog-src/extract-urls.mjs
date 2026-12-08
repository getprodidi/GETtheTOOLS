export default {
  slug: 'extract-urls',
  name: 'Extract URLs',
  category: 'text',
  description: 'Pull every http, https, www and mailto link out of text, with counts.',
  keywords: 'extract urls links http https www mailto text',
  accept: ['text/*'],
  text: true,
  about: [
    'Finds links that start with http, https, www or mailto, trims sentence punctuation and closing brackets that are not part of the link, and counts repeats. Copy takes one link per line.',
    'A bare domain without http or www is not guessed at, because file names and sentence periods look the same. A link broken across a line break is not rejoined, and no link is opened or checked. The text is capped at 700 characters.',
  ],
  related: ['extract-emails', 'social-link-previewer', 'utm-link-builder'],
};
