import { el } from '../lib/dom.js';
import { button, resultActions, stack, stats } from '../ui.js';

// Short words left out of the "most used words" list.
const STOP_WORDS = new Set((
  'a an the and or but if of to in on at for with by from as is are was were be been being it its this that '
  + 'these those i you he she we they them their there here do does did have has had will would can could '
  + 'should not no so than then too very just my your our me him her us'
).split(' '));

function analyze(text) {
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/) : [];
  const sentences = trimmed ? (trimmed.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g) ?? []).length : 0;
  const frequency = new Map();
  for (const word of words) {
    const clean = word.toLowerCase().replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, '');
    if (clean.length >= 3 && !STOP_WORDS.has(clean)) frequency.set(clean, (frequency.get(clean) ?? 0) + 1);
  }
  return {
    characters: text.length,
    charactersNoSpaces: text.replace(/\s/g, '').length,
    words: words.length,
    uniqueWords: new Set(words.map((word) => word.toLowerCase())).size,
    sentences,
    paragraphs: trimmed ? trimmed.split(/\n\s*\n/).filter((part) => part.trim()).length : 0,
    lines: text ? text.split(/\r?\n/).length : 0,
    readingSeconds: (words.length / 200) * 60,
    speakingSeconds: (words.length / 130) * 60,
    top: [...frequency].sort((a, b) => b[1] - a[1]).slice(0, 10),
  };
}

function duration(seconds) {
  const minutes = Math.floor(seconds / 60);
  const rest = Math.round(seconds % 60);
  return minutes ? `${minutes} min ${rest} s` : `${rest} s`;
}

export default {
  mount(root, ctx) {
    const input = el('textarea', {
      class: 'textarea', rows: 14, placeholder: 'Type or paste text here', spellcheck: false, 'aria-label': 'Text to count',
    });
    const summary = el('div');
    const keywords = el('div', { class: 'keywords' });

    const paint = () => {
      const result = analyze(input.value);
      summary.replaceChildren(stats([
        ['Words', result.words],
        ['Characters', result.characters],
        ['Without spaces', result.charactersNoSpaces],
        ['Sentences', result.sentences],
        ['Paragraphs', result.paragraphs],
        ['Lines', result.lines],
        ['Unique words', result.uniqueWords],
        ['Reading time', duration(result.readingSeconds)],
        ['Speaking time', duration(result.speakingSeconds)],
      ].map(([label, value]) => [label, String(value)])));
      keywords.replaceChildren(
        el('h3', { class: 'options__title' }, 'Most used words (3 or more letters)'),
        result.top.length
          ? el('ol', { class: 'keyword-list' }, result.top.map(([word, count], index) => (
            el('li', null, el('span', { class: 'keyword-list__rank' }, String(index + 1)), el('span', { class: 'keyword-list__word' }, word), el('span', { class: 'muted' }, `${count} ×`))
          )))
          : el('p', { class: 'muted' }, 'Nothing to count yet. Words shorter than three letters and common small words are skipped.'),
      );
    };
    input.addEventListener('input', paint);

    const actions = resultActions({ getText: () => input.value, filename: 'text.txt' });
    input.addEventListener('input', actions.sync);
    root.append(stack(input, el('div', { class: 'toolbar' }, actions.el, button('Clear', () => {
      input.value = '';
      paint();
      actions.sync();
      input.focus();
    })), summary, keywords));
    paint();

    const load = (text) => {
      input.value = text;
      paint();
      actions.sync();
    };
    if (ctx.text) load(ctx.text);
    else if (ctx.files.length) ctx.files[0].text().then(load);
  },
};
