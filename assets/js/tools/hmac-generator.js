import { computeHmac } from '../lib/crypto.js';
import { randomId } from '../lib/format.js';
import { el } from '../lib/dom.js';
import { button, copyField, field, notice, segmented, stack, textInput, textarea } from '../ui.js';

export default {
  mount(root, ctx) {
    let algorithm = 'SHA-256';
    const msgIn = textarea({ value: ctx.text || '', rows: 6, placeholder: 'Message or payload to sign', onInput: update, 'aria-label': 'Message' });
    const secretIn = textInput('my-shared-secret', { class: 'input input--mono', placeholder: 'Secret key', onInput: update, 'aria-label': 'Secret key' });
    const verifyIn = textInput('', { class: 'input input--mono', placeholder: 'Optional expected hex or Base64 signature', onInput: update, 'aria-label': 'Expected signature' });

    const hexField = copyField('Hex digest');
    const b64Field = copyField('Base64 digest');
    const statusSlot = el('div');
    const verifySlot = el('div');

    const algoSeg = segmented('hmac-algo', [
      ['SHA-256', 'HMAC-SHA256'],
      ['SHA-384', 'HMAC-SHA384'],
      ['SHA-512', 'HMAC-SHA512'],
    ], algorithm, (v) => { algorithm = v; update(); }, { label: 'Digest algorithm' });

    const genBtn = button('Random 256-bit key', () => {
      secretIn.value = randomId(32);
      update();
    }, { size: 'sm', icon: 'key' });

    let runId = 0;
    async function update() {
      const id = ++runId;
      statusSlot.replaceChildren();
      verifySlot.replaceChildren();
      if (!secretIn.value) {
        hexField.set('');
        b64Field.set('');
        statusSlot.replaceChildren(notice('Enter a secret key to compute the HMAC signature.', 'info'));
        return;
      }
      try {
        const res = await computeHmac(msgIn.value, secretIn.value, algorithm);
        if (id !== runId) return;
        hexField.set(res.hex);
        b64Field.set(res.base64);

        const expected = verifyIn.value.trim();
        if (expected) {
          const matches = expected.toLowerCase() === res.hex.toLowerCase() || expected === res.base64;
          verifySlot.replaceChildren(notice(
            matches ? 'Signature matches the computed HMAC.' : 'Signature does not match the computed HMAC.',
            matches ? 'ok' : 'error',
          ));
        }
      } catch (err) {
        if (id !== runId) return;
        hexField.set('');
        b64Field.set('');
        statusSlot.replaceChildren(notice(err.message || String(err), 'error'));
      }
    }

    root.append(stack(
      algoSeg,
      field('Message', msgIn),
      field('Secret key', el('div', { class: 'row' }, el('div', { style: { flex: '1 1 240px' } }, secretIn), genBtn)),
      statusSlot,
      hexField.el,
      b64Field.el,
      field('Verify signature (optional)', verifyIn),
      verifySlot,
    ));
    update();
  },
};
