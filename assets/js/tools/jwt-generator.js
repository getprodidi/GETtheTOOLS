import { el } from '../lib/dom.js';
import { bytesToBase64, base64ToBytes } from '../lib/encodings.js';
import { button, copyField, field, select, stack, textInput, textarea } from '../ui.js';
import { openSendTextDialog } from '../app/chain.js';

const toBase64Url = (bytes) => bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const strToB64Url = (s) => toBase64Url(new TextEncoder().encode(s));

const HASHES = { HS256: 'SHA-256', HS384: 'SHA-384', HS512: 'SHA-512' };

export default {
  mount(root, ctx) {
    const nowSec = Math.floor(Date.now() / 1000);
    const defaultPayload = JSON.stringify({ sub: 'user_1042', name: 'Mina Hartono', role: 'admin', iat: nowSec, exp: nowSec + 3600 }, null, 2);

    const algSel = select([['HS256', 'HS256 (HMAC SHA-256)'], ['HS384', 'HS384 (HMAC SHA-384)'], ['HS512', 'HS512 (HMAC SHA-512)']], 'HS256', signToken);
    const secretIn = textInput('replace-with-32-byte-secret-key', { placeholder: 'HMAC signing secret', 'aria-label': 'HMAC secret', onInput: signToken });
    const payloadIn = textarea({ value: defaultPayload, rows: 7, mono: true, 'aria-label': 'JWT JSON payload', onInput: signToken });

    const tokenOut = copyField('Signed JWT');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    const verifyIn = textarea({ value: ctx.text || '', rows: 3, mono: true, placeholder: 'Optional: paste an HS256/384/512 JWT here to verify against the secret above', 'aria-label': 'Verify token input', onInput: verifyToken });
    const verifyStatus = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    async function hmacSign(alg, secret, inputStr) {
      const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: HASHES[alg] }, false, ['sign']);
      const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(inputStr));
      return toBase64Url(new Uint8Array(sig));
    }

    async function signToken() {
      if (!secretIn.value) {
        tokenOut.set('');
        status.textContent = 'Enter a signing secret.';
        status.className = 'tool-status is-error';
        return;
      }
      try {
        const obj = JSON.parse(payloadIn.value);
        const headerB64 = strToB64Url(JSON.stringify({ alg: algSel.value, typ: 'JWT' }));
        const payloadB64 = strToB64Url(JSON.stringify(obj));
        const sig = await hmacSign(algSel.value, secretIn.value, `${headerB64}.${payloadB64}`);
        const jwt = `${headerB64}.${payloadB64}.${sig}`;
        tokenOut.set(jwt);
        status.textContent = `Signed ${algSel.value} token (${jwt.length} characters).`;
        status.className = 'tool-status is-ok';
        if (!verifyIn.value.trim()) verifyTokenWith(jwt);
      } catch (err) {
        tokenOut.set('');
        status.textContent = `Payload error: ${err.message}`;
        status.className = 'tool-status is-error';
      }
    }

    async function verifyToken() {
      return verifyTokenWith(verifyIn.value.trim());
    }

    async function verifyTokenWith(tok) {
      if (!tok) { verifyStatus.textContent = ''; return; }
      try {
        const parts = tok.split('.');
        if (parts.length !== 3) throw new Error('Token needs 3 dot-separated parts.');
        const hdr = JSON.parse(new TextDecoder().decode(base64ToBytes(parts[0])));
        if (!(hdr.alg in HASHES)) throw new Error(`Only HMAC algorithms (HS256/384/512) can be verified with a shared secret (got ${hdr.alg}).`);
        const expected = await hmacSign(hdr.alg, secretIn.value, `${parts[0]}.${parts[1]}`);
        const valid = expected === parts[2];
        verifyStatus.textContent = valid ? `Valid ${hdr.alg} signature for this secret.` : `Invalid ${hdr.alg} signature (secret mismatch or token modified).`;
        verifyStatus.className = `tool-status ${valid ? 'is-ok' : 'is-error'}`;
      } catch (err) {
        verifyStatus.textContent = err.message;
        verifyStatus.className = 'tool-status is-error';
      }
    }

    root.append(stack(
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'JWT Header & Secret'),
        el('div', { class: 'grid-2' }, field('Signing algorithm', algSel), field('Secret key', secretIn)),
        field('Payload JSON', payloadIn)),
      el('div', { class: 'toolbar' },
        button('Set exp +1 hour', () => {
          try {
            const p = JSON.parse(payloadIn.value);
            const now = Math.floor(Date.now() / 1000);
            p.iat = now; p.exp = now + 3600;
            payloadIn.value = JSON.stringify(p, null, 2);
            signToken();
          } catch { /* ignore */ }
        }),
        button('Send token to tool', () => {
          const val = tokenOut.el.querySelector('.copy-field__value')?.textContent;
          if (val) openSendTextDialog(val);
        }, { icon: 'arrowRight' })),
      status,
      tokenOut.el,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Verify an existing HMAC JWT'),
        field('Paste JWT to verify', verifyIn),
        verifyStatus),
    ));

    signToken();
  },
};
