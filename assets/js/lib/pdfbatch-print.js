// Cleaning and browser printing shared by the HTML to PDF and Markdown to PDF tools.
// Nothing here fetches anything: the sanitizer drops remote resources, and printing goes through
// the browser's own dialog, which is the only way a page can produce a PDF without a PDF writer.
import { escapeHtml } from './format.js';

const ALLOWED = new Set(`a abbr address article aside b bdi bdo blockquote br caption cite code col
colgroup dd del details dfn div dl dt em figcaption figure footer h1 h2 h3 h4 h5 h6 header hr i img
ins kbd li main mark nav ol p pre q rp rt ruby s samp section small span strong sub summary sup table
tbody td tfoot th thead time tr u ul var wbr`.split(/\s+/).filter(Boolean));

// Removed with their contents: none of these can be printed safely or usefully.
const DROP = new Set('script iframe frame frameset object embed applet form input button textarea select option optgroup link meta base video audio source track canvas svg math template noscript'.split(' '));

const GLOBAL_ATTRIBUTES = ['class', 'id', 'title', 'lang', 'dir', 'style'];
const TAG_ATTRIBUTES = {
  a: ['href'],
  img: ['src', 'alt', 'width', 'height'],
  td: ['colspan', 'rowspan', 'align', 'valign', 'width', 'height'],
  th: ['colspan', 'rowspan', 'align', 'valign', 'width', 'height', 'scope'],
  col: ['span', 'width'],
  colgroup: ['span', 'width'],
  ol: ['start', 'type', 'reversed'],
  li: ['value'],
  table: ['border', 'cellpadding', 'cellspacing', 'width', 'summary'],
  time: ['datetime'],
  details: ['open'],
  del: ['cite', 'datetime'],
  ins: ['cite', 'datetime'],
  blockquote: ['cite'],
};

const SAFE_URL = /^(https?:|mailto:|#|\/)/i;

export const PAGE_SIZES = [
  ['210mm 297mm', 'A4 (210 x 297 mm)'],
  ['8.5in 11in', 'Letter (8.5 x 11 in)'],
  ['148mm 210mm', 'A5 (148 x 210 mm)'],
  ['8.5in 14in', 'Legal (8.5 x 14 in)'],
];

export const MARGINS = [
  ['12mm', 'Narrow (12 mm)'],
  ['18mm', 'Normal (18 mm)'],
  ['25mm', 'Wide (25 mm)'],
  ['0', 'None'],
];

/** Strips anything in CSS that could load a resource or run code. */
const cleanCss = (text) => String(text)
  .replace(/@import[^;]*;?/gi, '')
  .replace(/@charset[^;]*;?/gi, '')
  .replace(/url\s*\([^)]*\)/gi, 'none')
  .replace(/expression\s*\(/gi, 'blocked(')
  .replace(/(?:behavior|-moz-binding)\s*:[^;}]*;?/gi, '')
  .replace(/javascript\s*:/gi, '')
  .replace(/<\//g, '');

const isSafeLink = (url) => SAFE_URL.test(String(url).trim());

/**
 * Reduces arbitrary HTML to printable markup. Scripts, frames, forms, media and remote images are
 * removed, event handlers are dropped, inline styles lose every url() and @import, and only ordinary
 * formatting tags survive. Returns the cleaned body, the cleaned style blocks and a count of what was
 * removed, so the screen can say so.
 */
export function sanitizeHtml(source, { keepStyles = true } = {}) {
  const doc = new DOMParser().parseFromString(String(source ?? ''), 'text/html');
  const stats = { elements: 0, attributes: 0, images: 0, styleBlocks: 0 };
  const sheets = [];

  if (keepStyles) {
    for (const style of doc.head.querySelectorAll('style')) {
      const text = cleanCss(style.textContent).trim();
      if (text) {
        sheets.push(text);
        stats.styleBlocks += 1;
      }
    }
  }

  for (const node of [...doc.body.querySelectorAll('*')]) {
    if (!node.isConnected) continue;
    const tag = node.tagName.toLowerCase();

    if (tag === 'style') {
      const text = keepStyles ? cleanCss(node.textContent).trim() : '';
      if (text) {
        sheets.push(text);
        stats.styleBlocks += 1;
      } else {
        stats.elements += 1;
      }
      node.remove();
      continue;
    }

    if (DROP.has(tag)) {
      node.remove();
      stats.elements += 1;
      continue;
    }

    if (!ALLOWED.has(tag)) {
      node.replaceWith(...node.childNodes);
      stats.elements += 1;
      continue;
    }

    const allowed = new Set([...GLOBAL_ATTRIBUTES, ...(TAG_ATTRIBUTES[tag] ?? [])]);
    for (const attribute of [...node.attributes]) {
      const name = attribute.name.toLowerCase();
      const value = attribute.value;
      if (!allowed.has(name) || name.startsWith('on')) {
        node.removeAttribute(attribute.name);
        stats.attributes += 1;
        continue;
      }
      if (name === 'href' && !isSafeLink(value)) {
        node.removeAttribute(attribute.name);
        stats.attributes += 1;
        continue;
      }
      if (name === 'src') {
        if (!/^data:image\//i.test(value.trim())) {
          const alt = node.getAttribute('alt') || '';
          const placeholder = alt ? doc.createTextNode(`[${alt}]`) : null;
          if (placeholder) node.replaceWith(placeholder);
          else node.remove();
          stats.images += 1;
          break;
        }
      }
      if (name === 'style') {
        const clean = cleanCss(value).trim();
        if (clean) node.setAttribute('style', clean);
        else node.removeAttribute('style');
      }
    }
  }

  return { html: doc.body.innerHTML, css: sheets.join('\n'), stats };
}

/** The printable document: A4 by default, system fonts, black text on white paper. */
export function documentHtml({
  title = 'Document', body = '', css = '', pageSize = '210mm 297mm', margin = '18mm', fontSize = 11, screen = false,
} = {}) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<style>
@page { size: ${pageSize}; margin: ${margin}; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; color: #111; background: #fff; font-size: ${Number(fontSize) || 11}pt; line-height: 1.55;
  font-family: "Segoe UI", -apple-system, Roboto, "Helvetica Neue", Arial, "Noto Sans", "Noto Sans Arabic", "Noto Sans CJK SC", sans-serif; }
h1, h2, h3, h4, h5, h6 { line-height: 1.25; margin: 1.1em 0 0.45em; break-after: avoid; page-break-after: avoid; }
h1 { font-size: 1.9em; } h2 { font-size: 1.5em; } h3 { font-size: 1.25em; } h4 { font-size: 1.1em; }
p, ul, ol, table, pre, blockquote, figure { margin: 0 0 0.9em; }
ul, ol { padding-left: 1.5em; }
li { margin: 0.15em 0; }
a { color: #111; text-decoration: underline; }
img { max-width: 100%; height: auto; }
table { border-collapse: collapse; width: 100%; font-size: 0.95em; }
th, td { padding: 5px 7px; border: 1px solid #999; text-align: left; vertical-align: top; }
th { background: #f0f0f0; }
pre { padding: 10px 12px; background: #f4f4f4; border: 1px solid #ddd; border-radius: 3px;
  white-space: pre-wrap; overflow-wrap: anywhere; font-size: 0.86em; }
code { font-family: "Cascadia Mono", Consolas, "Courier New", monospace; font-size: 0.9em; }
pre code { font-size: 1em; }
blockquote { margin-left: 0; padding-left: 12px; border-left: 3px solid #bbb; color: #444; }
hr { border: 0; border-top: 1px solid #bbb; margin: 1.4em 0; }
table, pre, blockquote, figure { break-inside: avoid; page-break-inside: avoid; }
${screen ? 'body { padding: 18px; }' : ''}
${css}
</style>
</head>
<body>${body}</body>
</html>`;
}

/**
 * Writes the document into a hidden iframe and opens the browser print dialog, where Save as PDF is
 * the destination. Resolves when the dialog has been opened; the frame is removed afterwards so the
 * page is left as it was.
 */
export async function printDocument(html) {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.setAttribute('title', 'Printable document');
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0;visibility:hidden;';
  document.body.append(frame);

  await new Promise((resolve, reject) => {
    frame.addEventListener('load', resolve, { once: true });
    frame.addEventListener('error', () => reject(new Error('The printable page could not be prepared.')), { once: true });
    frame.srcdoc = html;
    setTimeout(resolve, 1500); // a load event can be missed when the document is already parsed
  });

  const win = frame.contentWindow;
  if (!win || typeof win.print !== 'function') {
    frame.remove();
    throw new Error('This browser did not allow the print dialog to open.');
  }
  try {
    await win.document.fonts?.ready?.catch?.(() => {});
  } catch {
    // Font loading is a nicety; printing does not depend on it.
  }
  await new Promise((resolve) => setTimeout(resolve, 250));
  try {
    win.focus();
    win.print();
  } finally {
    setTimeout(() => frame.remove(), 60000);
    win.addEventListener?.('afterprint', () => frame.remove(), { once: true });
  }
  return true;
}
