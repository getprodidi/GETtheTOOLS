import { bytesToBase64 } from '../lib/encodings.js';
import { decodeJwt, describeClaims, isExpired } from '../lib/identifiers.js';
import { relativeTime } from '../lib/time.js';
import { el } from '../lib/dom.js';
import { button, codeBlock, copyField, field, notice, stack, table, textarea } from '../ui.js';

const encode = (value) => bytesToBase64(new TextEncoder().encode(JSON.stringify(value)), { urlSafe: true, pad: false });

// A well-formed token with a made-up signature, so nothing real is needed to try the tool.
function sampleToken() {
  const now = Math.floor(Date.now() / 1000);
  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const payload = encode({ sub: '42', name: 'Ada Lovelace', admin: false, iat: now - 3600, exp: now + 7 * 86400 });
  return `${header}.${payload}.${encode('not-a-real-signature')}`;
}

export default {
  mount(root, ctx) {
    const input = textarea({
      value: '', mono: true, rows: 5, placeholder: 'Paste a JWT (three Base64 parts separated by dots)',
      spellcheck: false, onInput: render, 'aria-label': 'Token',
    });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const header = codeBlock();
    const payload = codeBlock();
    const signature = copyField('Signature');
    const claims = el('div');
    const warnings = el('div', { class: 'stack' });

    function render() {
      header.pre.textContent = payload.pre.textContent = '';
      signature.set('');
      claims.replaceChildren();
      warnings.replaceChildren();
      if (!input.value.trim()) {
        status.textContent = 'Paste a token to read its header and payload.';
        status.className = 'tool-status';
        return;
      }
      let token;
      try {
        token = decodeJwt(input.value);
      } catch (err) {
        status.textContent = err.message;
        status.className = 'tool-status is-error';
        return;
      }
      header.pre.textContent = JSON.stringify(token.header, null, 2);
      payload.pre.textContent = JSON.stringify(token.payload, null, 2);
      signature.set(token.signature || '(none: the token is unsigned)');
      claims.replaceChildren(table(['Claim', 'Value', 'Meaning'], describeClaims(token.payload).map((claim) => [
        claim.name,
        typeof claim.value === 'string' ? claim.value : JSON.stringify(claim.value),
        claim.reading,
      ])));
      const now = new Date();
      if (isExpired(token.payload, now)) warnings.append(notice(`This token expired ${relativeTime(new Date(token.payload.exp * 1000), now)}.`, 'warn'));
      if (token.header.alg === 'none' || !token.signature) warnings.append(notice('This token is unsigned. Anyone could have written its payload.', 'warn'));
      if (Number.isFinite(token.payload.nbf) && token.payload.nbf * 1000 > now.getTime()) warnings.append(notice('This token is not valid yet.', 'warn'));
      status.textContent = '';
      status.className = 'tool-status';
    }

    root.append(stack(
      notice('Decoded only. The signature is not checked, so this cannot tell whether the token is genuine or its payload was changed.'),
      field('Token', input),
      el('div', { class: 'toolbar' },
        button('Load example', () => {
          input.value = sampleToken();
          render();
        }),
        button('Clear', () => {
          input.value = '';
          render();
          input.focus();
        })),
      status,
      warnings,
      el('div', { class: 'grid-2' },
        el('div', { class: 'stack' }, el('h3', { class: 'options__title' }, 'Header'), header.el),
        el('div', { class: 'stack' }, el('h3', { class: 'options__title' }, 'Payload'), payload.el)),
      signature.el,
      el('h3', { class: 'options__title' }, 'Claims'),
      claims,
    ));
    if (ctx.text) {
      input.value = ctx.text.trim();
      render();
    } else if (ctx.files.length) {
      ctx.files[0].text().then((content) => {
        input.value = content.trim();
        render();
      });
    }
  },
};
