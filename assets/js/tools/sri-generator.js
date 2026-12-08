import { el } from '../lib/dom.js';
import { bytesToBase64 } from '../lib/encodings.js';
import { button, codeBlock, copyField, field, fileDrop, select, stack, textarea } from '../ui.js';
import { openSendTextDialog } from '../app/chain.js';

const SAMPLE = `// Widget script whose SHA-384 digest proves integrity in <script integrity="...">
export function initWidget() {
  return { status: 'ready', version: 1 };
}`;

export default {
  mount(root, ctx) {
    let rawBytes = null;
    let srcLabel = '/assets/widget.js';

    const algSel = select([['SHA-384', 'SHA-384 (recommended)'], ['SHA-256', 'SHA-256'], ['SHA-512', 'SHA-512']], 'SHA-384', compute);
    const kindSel = select([['script', '<script> tag'], ['style', '<link rel="stylesheet"> tag']], 'script', compute);
    const input = textarea({
      value: ctx.text || SAMPLE,
      rows: 8,
      mono: true,
      placeholder: 'Paste JS/CSS text or drop a file above',
      'aria-label': 'Script or stylesheet contents',
      onInput: () => { rawBytes = null; compute(); },
    });

    const attrField = copyField('integrity attribute');
    const tagOut = codeBlock('');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    async function compute() {
      const bytes = rawBytes || (input.value ? new TextEncoder().encode(input.value) : null);
      if (!bytes || !bytes.length) {
        attrField.set('');
        tagOut.pre.textContent = '';
        status.textContent = 'Paste code or drop a .js / .css file to compute its SRI digest.';
        status.className = 'tool-status';
        return;
      }
      const algo = algSel.value;
      const prefix = algo.replace('-', '').toLowerCase();
      const hash = new Uint8Array(await crypto.subtle.digest(algo, bytes));
      const integrity = `${prefix}-${bytesToBase64(hash)}`;
      attrField.set(integrity);
      const htmlTag = kindSel.value === 'script'
        ? `<script src="${srcLabel}" integrity="${integrity}" crossorigin="anonymous"><\/script>`
        : `<link rel="stylesheet" href="${srcLabel}" integrity="${integrity}" crossorigin="anonymous">`;
      tagOut.pre.textContent = htmlTag;
      status.textContent = `Computed ${algo} integrity hash over ${bytes.length} bytes.`;
      status.className = 'tool-status is-ok';
    }

    const drop = fileDrop({
      multiple: false, compact: true, label: 'Drop a .js or .css asset file',
      onFiles: async ([file]) => {
        srcLabel = file.name;
        rawBytes = new Uint8Array(await file.arrayBuffer());
        if (file.name.endsWith('.css')) kindSel.value = 'style';
        else kindSel.value = 'script';
        compute();
      },
    });

    root.append(stack(
      drop.el,
      input,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'SRI parameters'),
        el('div', { class: 'grid-2' }, field('Digest algorithm', algSel), field('HTML tag type', kindSel))),
      el('div', { class: 'toolbar' },
        button('Load example', () => { rawBytes = null; srcLabel = '/assets/widget.js'; input.value = SAMPLE; compute(); }),
        button('Send HTML tag to tool', () => tagOut.pre.textContent && openSendTextDialog(tagOut.pre.textContent), { icon: 'arrowRight' })),
      status,
      attrField.el,
      tagOut.el,
    ));

    if (ctx.files?.[0]) {
      ctx.files[0].arrayBuffer().then((buf) => { rawBytes = new Uint8Array(buf); srcLabel = ctx.files[0].name; compute(); });
    } else {
      compute();
    }
  },
};
