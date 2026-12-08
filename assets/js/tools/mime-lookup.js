import { el } from '../lib/dom.js';
import { copyWithToast, stack, table, textInput } from '../ui.js';

const MIMES = [
  ['.html, .htm', 'text/html', 'HTML document'],
  ['.css', 'text/css', 'Cascading Style Sheet'],
  ['.js, .mjs', 'text/javascript', 'ES / JavaScript module'],
  ['.json', 'application/json', 'JSON structured data'],
  ['.webmanifest', 'application/manifest+json', 'PWA Web App Manifest'],
  ['.xml', 'application/xml', 'XML document'],
  ['.svg', 'image/svg+xml', 'Scalable Vector Graphics'],
  ['.png', 'image/png', 'Portable Network Graphics'],
  ['.jpg, .jpeg', 'image/jpeg', 'JPEG compressed photo'],
  ['.webp', 'image/webp', 'WebP lossless / lossy image'],
  ['.avif', 'image/avif', 'AV1 still image'],
  ['.gif', 'image/gif', 'GIF89a animated / static image'],
  ['.ico', 'image/x-icon', 'Windows / favicon icon'],
  ['.pdf', 'application/pdf', 'Portable Document Format'],
  ['.csv', 'text/csv', 'Comma-separated table'],
  ['.tsv', 'text/tab-separated-values', 'Tab-separated table'],
  ['.txt, .log', 'text/plain', 'Plain UTF-8 text'],
  ['.md', 'text/markdown', 'Markdown document'],
  ['.yaml, .yml', 'application/yaml', 'YAML configuration'],
  ['.zip', 'application/zip', 'ZIP archive'],
  ['.gz', 'application/gzip', 'GZIP compressed stream'],
  ['.woff2', 'font/woff2', 'WOFF2 web font'],
  ['.woff', 'font/woff', 'WOFF web font'],
  ['.ttf', 'font/ttf', 'TrueType font'],
  ['.otf', 'font/otf', 'OpenType font'],
  ['.wav', 'audio/wav', 'Uncompressed PCM audio'],
  ['.mp3', 'audio/mpeg', 'MP3 audio stream'],
  ['.ogg, .oga', 'audio/ogg', 'Ogg Vorbis / Opus audio'],
  ['.mp4', 'video/mp4', 'MP4 video container'],
  ['.webm', 'video/webm', 'WebM video container'],
  ['.wasm', 'application/wasm', 'WebAssembly binary module'],
  ['.bin', 'application/octet-stream', 'Generic binary stream'],
];

export default {
  mount(root, ctx) {
    const queryIn = textInput(ctx.text || '', {
      placeholder: 'Search extension or MIME, e.g. .webp, woff2, application/pdf', 'aria-label': 'Search MIME types', onInput: paint,
    });
    const slot = el('div');

    function paint() {
      const q = queryIn.value.trim().toLowerCase();
      const hits = q ? MIMES.filter(([ext, mime, desc]) => `${ext} ${mime} ${desc}`.toLowerCase().includes(q)) : MIMES;
      if (!hits.length) {
        slot.replaceChildren(el('p', { class: 'muted' }, 'No MIME type matches that query.'));
        return;
      }
      slot.replaceChildren(table(
        ['Extension', 'MIME type (click to copy)', 'Description'],
        hits.map(([ext, mime, desc]) => [
          ext,
          el('button', { class: 'btn btn--sm', type: 'button', onClick: () => copyWithToast(mime) }, mime),
          desc,
        ]),
      ));
    }

    root.append(stack(queryIn, slot));
    paint();
  },
};
