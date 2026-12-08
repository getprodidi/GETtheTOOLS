// Parameterized Wave 4 text transformations, counters, Unicode style variants, and code casing converters.
import { el } from '../lib/dom.js';
import { fancyToPlainAscii, transformExtraFancy } from '../lib/data-gen.js';
import { convertCase, splitWords } from '../lib/text.js';
import { stack, stats, textarea, textTool } from '../ui.js';

function makeSimpleTextTool(label, sample, fn, filename = 'result.txt') {
  return {
    mount(root, ctx) {
      const tool = textTool({
        placeholder: 'Enter or paste text here',
        outputLabel: label,
        filename,
        sample,
        transform: (raw) => (raw ? fn(raw) : ''),
      });
      root.append(tool.el);
      tool.set(ctx.text || sample);
    },
  };
}

function makeTextCounterTool(mode) {
  return {
    mount(root, ctx) {
      const sample = 'GETtheTOOLS runs offline inside your browser.\n\nNo files ever leave this device. Every calculation happens locally.';
      const box = textarea({ value: ctx.text || sample, rows: 7, 'aria-label': 'Text to count', onInput: update });
      const statSlot = el('div');

      function update() {
        const s = box.value || '';
        const words = s.trim() ? s.trim().split(/\s+/).length : 0;
        const lines = s ? s.split(/\r?\n/) : [];
        const nonEmptyLines = lines.filter((l) => l.trim().length > 0);
        const longest = lines.reduce((m, l) => Math.max(m, l.length), 0);
        const sentences = s.trim() ? s.split(/[.!?]+(?=\s|$)/).filter((x) => x.trim()).length : 0;
        const paragraphs = s.trim() ? s.split(/\r?\n\s*\r?\n/).filter((x) => x.trim()).length : 0;
        const readMin = Math.max(words ? 1 : 0, Math.ceil(words / 220));
        const speakMin = Math.max(words ? 1 : 0, Math.ceil(words / 135));

        if (mode === 'sentence') {
          statSlot.replaceChildren(stats([['Sentences', String(sentences)], ['Words', String(words)], ['Avg words / sentence', sentences ? (words / sentences).toFixed(1) : '0']]));
        } else if (mode === 'paragraph') {
          statSlot.replaceChildren(stats([['Paragraphs', String(paragraphs)], ['Words', String(words)], ['Avg words / paragraph', paragraphs ? (words / paragraphs).toFixed(1) : '0']]));
        } else if (mode === 'line') {
          statSlot.replaceChildren(stats([['Total lines', String(lines.length)], ['Non-empty lines', String(nonEmptyLines.length)], ['Blank lines', String(lines.length - nonEmptyLines.length)], ['Longest line', `${longest} chars`]]));
        } else {
          statSlot.replaceChildren(stats([['Reading time (~220 wpm)', `${readMin} min`], ['Speaking time (~135 wpm)', `${speakMin} min`], ['Word count', String(words)]]));
        }
      }
      root.append(stack(box, statSlot));
      update();
    },
  };
}

export const removeDuplicateLines = makeSimpleTextTool('Unique lines', 'apple\nbanana\napple\norange\nbanana', (s) => [...new Set(s.split(/\r?\n/))].join('\n'));
export const reverseLines = makeSimpleTextTool('Reversed lines', 'First line\nSecond line\nThird line', (s) => s.split(/\r?\n/).reverse().join('\n'));
export const removeEmptyLines = makeSimpleTextTool('Lines without blanks', 'Line one\n\n\nLine two\n  \nLine three', (s) => s.split(/\r?\n/).filter((l) => l.trim() !== '').join('\n'));
export const shuffleLines = makeSimpleTextTool('Shuffled lines', 'Item A\nItem B\nItem C\nItem D', (s) => {
  const arr = s.split(/\r?\n/);
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.join('\n');
});
export const trimWhitespace = makeSimpleTextTool('Trimmed lines', '   leading and trailing   \n   second line\t', (s) => s.split(/\r?\n/).map((l) => l.trim()).join('\n'));
export const removeExtraSpaces = makeSimpleTextTool('Collapsed spaces', 'Too   many    spaces\t\tbetween   words.', (s) => s.replace(/[ \t]{2,}/g, ' ').trim());
export const stripHtmlTags = makeSimpleTextTool('Plain text', '<h1>Hello</h1><p>World &amp; <strong>friends</strong>!</p>', (s) => {
  const doc = new DOMParser().parseFromString(s, 'text/html');
  return (doc.body.textContent || '').trim();
});

export const sentenceCounter = makeTextCounterTool('sentence');
export const paragraphCounter = makeTextCounterTool('paragraph');
export const lineCounter = makeTextCounterTool('line');
export const readingTime = makeTextCounterTool('reading');

export const italicTextGenerator = makeSimpleTextTool('Unicode italic text', 'GETtheTOOLS Offline Toolkit', (s) => transformExtraFancy(s, 'sansItalic'));
export const strikethroughText = makeSimpleTextTool('Strikethrough text', 'Draft task complete', (s) => transformExtraFancy(s, 'strikethrough'));
export const upsideDownText = makeSimpleTextTool('Upside down text', 'Hello GETtheTOOLS!', (s) => transformExtraFancy(s, 'upsideDown'));
export const smallCapsText = makeSimpleTextTool('Small caps text', 'GETtheTOOLS Edition', (s) => transformExtraFancy(s, 'smallCaps'));
export const fancyToPlainText = makeSimpleTextTool('Plain ASCII text', '𝑨𝑳𝑳𝒊𝒏𝑶𝑵𝑬 ꜱᴍᴀʟʟ', (s) => fancyToPlainAscii(s));

export const pascalCase = makeSimpleTextTool('PascalCase', 'hello world example', (s) => convertCase(s, 'pascal'));
export const snakeCase = makeSimpleTextTool('snake_case', 'helloWorldExample', (s) => convertCase(s, 'snake'));
export const kebabCase = makeSimpleTextTool('kebab-case', 'Hello World Example', (s) => convertCase(s, 'kebab'));
export const pathCase = makeSimpleTextTool('path/case', 'user profile settings', (s) => splitWords(s).map((w) => w.toLowerCase()).join('/'));
export const lowercaseTool = makeSimpleTextTool('lowercase', 'HELLO ALLINONE', (s) => convertCase(s, 'lower'));
export const uppercaseTool = makeSimpleTextTool('UPPERCASE', 'hello getthetools', (s) => convertCase(s, 'upper'));
export const titleCaseTool = makeSimpleTextTool('Title Case', 'the quick brown fox', (s) => convertCase(s, 'title'));
export const sentenceCaseTool = makeSimpleTextTool('Sentence case', 'FIRST SENTENCE. SECOND SENTENCE.', (s) => convertCase(s, 'sentence'));
