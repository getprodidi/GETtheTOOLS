import { el } from '../lib/dom.js';
import { splitSocialThread } from '../lib/data-gen.js';
import { button, checkbox, copyWithToast, downloadText, field, select, stack, textarea } from '../ui.js';
import { openSendTextDialog } from '../app/chain.js';

const SAMPLE = `Most browser tools force a round-trip upload to an external server even for trivial tasks like cropping an image, compressing a PDF, or hashing a keypair. Keeping compute on the client side using modern WebCrypto, Canvas, and WebAssembly engines removes upload queues completely and keeps every sensitive document private in memory.`;

const PLATFORMS = [
  ['280', 'X / Twitter (280 chars)'],
  ['300', 'Bluesky (300 chars)'],
  ['500', 'Threads / Mastodon (500 chars)'],
  ['3000', 'LinkedIn (3,000 chars)'],
];

export default {
  mount(root, ctx) {
    const input = textarea({ value: ctx.text || SAMPLE, rows: 7, placeholder: 'Write or paste a long post to split into numbered thread posts', 'aria-label': 'Long text', onInput: render });
    const platSel = select(PLATFORMS, '280', render);
    const numBox = checkbox('Add (1/N) thread numbers', true, render);
    const cardsSlot = el('div', { class: 'stack' });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    let chunks = [];

    function render() {
      const limit = Number(platSel.value) || 280;
      if (!input.value.trim()) {
        chunks = []; cardsSlot.replaceChildren();
        status.textContent = 'Write text above to break it cleanly into posts.';
        status.className = 'tool-status';
        return;
      }
      chunks = splitSocialThread(input.value, limit, { numbered: numBox.checked });
      status.textContent = `${chunks.length} ${chunks.length === 1 ? 'post' : 'posts'} (max ${limit} characters each).`;
      status.className = 'tool-status is-ok';

      cardsSlot.replaceChildren(...chunks.map((text, idx) => (
        el('div', { class: 'panel' },
          el('div', { class: 'row', style: { justifyContent: 'space-between', marginBottom: '6px' } },
            el('span', { class: 'muted' }, `Post #${idx + 1} · ${text.length}/${limit} chars`),
            button(`Copy post ${idx + 1}`, () => copyWithToast(text), { size: 'sm', icon: 'copy' })),
          el('p', { style: { margin: 0, whiteSpace: 'pre-wrap' } }, text))
      )));
    }

    root.append(stack(
      field('Post draft', input),
      el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Platform rules'), field('Character limit', platSel), numBox),
      el('div', { class: 'toolbar' },
        button('Copy full thread', () => chunks.length && copyWithToast(chunks.join('\n\n')), { variant: 'primary', icon: 'copy' }),
        button('Download .txt', () => chunks.length && downloadText(chunks.join('\n\n---\n\n'), 'thread.txt'), { icon: 'download' }),
        button('Send to tool', () => chunks.length && openSendTextDialog(chunks.join('\n\n')), { icon: 'arrowRight' }),
        button('Load example', () => { input.value = SAMPLE; render(); })),
      status,
      cardsSlot,
    ));

    render();
  },
};
