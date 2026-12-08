import { el } from '../lib/dom.js';
import { importVendor } from '../lib/vendor.js';
import { button, checkbox, copyWithToast, downloadText, field, openTextButton, stack, textarea } from '../ui.js';

const SAMPLE = '# Heading\n\nSome **bold**, *italic* and `code`. [A link](https://example.com).\n\n- First\n- Second\n\n> A quote\n\n```js\nconst x = 1;\n```\n\n| A | B |\n| --- | --- |\n| 1 | 2 |';

let parser = null;
const getParser = () => (parser ??= importVendor('marked.esm.js').then((module) => module.parse));

const ALLOWED = new Set('a abbr b blockquote br code del details summary dd dl dt em figcaption figure h1 h2 h3 h4 h5 h6 hr i img ins kbd li mark ol p pre q rp rt ruby s samp small strong sub sup table tbody td tfoot th thead tr u ul var'.split(' '));
const DROP = new Set(['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'textarea', 'select', 'link', 'meta', 'video', 'audio', 'source', 'base', 'svg', 'math', 'template', 'noscript', 'title', 'xmp']);
const ATTRIBUTES = {
  a: ['href', 'title'], img: ['src', 'alt', 'title', 'width', 'height'], td: ['colspan', 'rowspan', 'align'],
  th: ['colspan', 'rowspan', 'align', 'scope'], ol: ['start', 'type'], details: ['open'],
};
const SAFE_SCHEME = /^(https?:|mailto:)/i;
const IMAGE_DATA = /^data:image\/(png|jpe?g|gif|webp);base64,/i;

// Markdown can contain raw HTML, so anything rendered is reduced to ordinary formatting first.
function sanitize(html, remoteImages) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  // Only the body is rendered, so the document skeleton and anything the parser moved to <head> are left alone.
  for (const element of doc.body.querySelectorAll('*')) {
    const tag = element.tagName.toLowerCase();
    // A task-list box is inert once it is disabled, so it can stay.
    const inertCheckbox = tag === 'input' && element.getAttribute('type') === 'checkbox';
    if (DROP.has(tag) && !inertCheckbox) {
      element.remove();
      continue;
    }
    if (!ALLOWED.has(tag) && !inertCheckbox) {
      element.replaceWith(...element.childNodes);
      continue;
    }
    if (inertCheckbox) element.setAttribute('disabled', '');
    for (const { name } of [...element.attributes]) {
      let keep = inertCheckbox ? ['type', 'checked', 'disabled'].includes(name) : (ATTRIBUTES[tag] ?? []).includes(name);
      if (keep && name === 'href') keep = isSafeLink(element.getAttribute(name));
      if (keep && name === 'src') {
        const url = element.getAttribute(name);
        keep = IMAGE_DATA.test(url) || (remoteImages && SAFE_SCHEME.test(url));
      }
      if (!keep) element.removeAttribute(name);
    }
  }
  return doc.body.innerHTML;
}

// Links may be relative or use http, https or mailto. "javascript:" and other schemes are dropped.
function isSafeLink(url) {
  const value = (url || '').trim();
  const scheme = value.match(/^[a-z][a-z0-9+.-]*:/i);
  return !scheme || SAFE_SCHEME.test(value);
}

export default {
  mount(root, ctx) {
    const input = textarea({ value: '', placeholder: 'Type Markdown here', rows: 14, mono: true, 'aria-label': 'Markdown', onInput: render });
    const preview = el('div', { class: 'preview', 'aria-label': 'Preview' });
    const softBreaks = checkbox('Treat a single line break as a new line', false, render);
    const remoteImages = checkbox('Load images from other websites', false, render);
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const copyButton = button('Copy HTML', () => copyWithToast(preview.innerHTML), { icon: 'copy' });
    const saveButton = button('Download .html', () => downloadText(preview.innerHTML, 'preview.html', 'text/html;charset=utf-8'), { icon: 'download' });

    let version = 0;
    async function render() {
      const current = ++version;
      const html = await getParser();
      if (current !== version) return; // newer input arrived while the parser was loading
      preview.innerHTML = input.value ? sanitize(html(input.value, { gfm: true, breaks: softBreaks.checked }), remoteImages.checked) : '';
      status.textContent = input.value ? '' : 'Preview appears here as you type.';
      copyButton.disabled = saveButton.disabled = !input.value;
    }

    const load = (text) => {
      input.value = text;
      render();
    };

    root.append(stack(
      input,
      el('div', { class: 'toolbar' }, copyButton, saveButton, el('span', { class: 'toolbar__spacer' }),
        openTextButton(load, { accept: '.md,.markdown,.txt,text/*' }),
        button('Load example', () => load(SAMPLE)),
        button('Clear', () => load(''))),
      el('div', { class: 'checks' }, softBreaks, remoteImages),
      el('h3', { class: 'options__title' }, 'Preview'),
      preview,
      status,
    ));
    if (ctx.text) load(ctx.text);
    else if (ctx.files.length) ctx.files[0].text().then(load);
  },
};
