// Shared helpers for the batch-01 image tools: caption line fitting and crop rectangles.
// Pure functions stay free of DOM calls; text measurement is passed in as a 2D context.

function breakWord(context, word, maxWidth) {
  const pieces = [];
  let piece = '';
  for (const character of word) {
    if (piece && context.measureText(piece + character).width > maxWidth) {
      pieces.push(piece);
      piece = character;
    } else {
      piece += character;
    }
  }
  if (piece) pieces.push(piece);
  return pieces;
}

/** Wraps text to maxWidth using the context's current font. Blank lines are kept. */
export function wrapLines(context, text, maxWidth) {
  const lines = [];
  const width = Math.max(1, maxWidth);
  for (const paragraph of String(text ?? '').split('\n')) {
    const words = [];
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      if (context.measureText(word).width <= width) words.push(word);
      else words.push(...breakWord(context, word, width));
    }
    if (!words.length) {
      lines.push('');
      continue;
    }
    let line = words[0];
    for (const word of words.slice(1)) {
      const candidate = `${line} ${word}`;
      if (context.measureText(candidate).width <= width) line = candidate;
      else {
        lines.push(line);
        line = word;
      }
    }
    lines.push(line);
  }
  return lines.length ? lines : [''];
}

/** Largest rectangle with width / height = ratio inside the picture, anchored to an edge or centred. */
export function cropRect(width, height, ratio, anchor = 'center') {
  if (!(ratio > 0)) return { x: 0, y: 0, w: width, h: height };
  let w = width;
  let h = width / ratio;
  if (h > height) {
    h = height;
    w = height * ratio;
  }
  const x = anchor === 'left' ? 0 : anchor === 'right' ? width - w : (width - w) / 2;
  const y = anchor === 'top' ? 0 : anchor === 'bottom' ? height - h : (height - h) / 2;
  return { x, y, w, h };
}
