import { el } from '../lib/dom.js';
import { pem } from '../lib/identifiers.js';
import { button, busy, codeBlock, downloadText, field, notice, segmented, select, stack } from '../ui.js';

const ALGORITHMS = {
  'ecdsa-p256': {
    label: 'ECDSA P-256 (signing)',
    params: { name: 'ECDSA', namedCurve: 'P-256' },
    usages: ['sign', 'verify'],
  },
  'ecdsa-p384': {
    label: 'ECDSA P-384 (signing)',
    params: { name: 'ECDSA', namedCurve: 'P-384' },
    usages: ['sign', 'verify'],
  },
  ed25519: {
    label: 'Ed25519 (signing)',
    params: { name: 'Ed25519' },
    usages: ['sign', 'verify'],
  },
  'rsa-oaep-2048': {
    label: 'RSA-OAEP 2048-bit (encryption)',
    params: { name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    usages: ['encrypt', 'decrypt'],
  },
  'rsa-oaep-4096': {
    label: 'RSA-OAEP 4096-bit (encryption)',
    params: { name: 'RSA-OAEP', modulusLength: 4096, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    usages: ['encrypt', 'decrypt'],
  },
  'rsa-pss-2048': {
    label: 'RSA-PSS 2048-bit (signing)',
    params: { name: 'RSA-PSS', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    usages: ['sign', 'verify'],
  },
};

export default {
  mount(root) {
    let algo = 'ecdsa-p256';
    let format = 'pem';
    let currentPair = null;

    const algoSelect = select(Object.entries(ALGORITHMS).map(([key, spec]) => [key, spec.label]), algo, (v) => {
      algo = v;
      generate();
    });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const pubBlock = codeBlock('');
    const privBlock = codeBlock('');
    const dlPub = button('Download public key', () => {
      if (!pubBlock.pre.textContent) return;
      downloadText(pubBlock.pre.textContent, format === 'pem' ? `${algo}-public.pem` : `${algo}-public.jwk.json`);
    }, { size: 'sm', icon: 'download' });
    const dlPriv = button('Download private key', () => {
      if (!privBlock.pre.textContent) return;
      downloadText(privBlock.pre.textContent, format === 'pem' ? `${algo}-private.pem` : `${algo}-private.jwk.json`);
    }, { size: 'sm', icon: 'download' });
    const genBtn = button('Generate new key pair', generate, { variant: 'primary', icon: 'key' });

    async function exportPair() {
      if (!currentPair) return;
      if (format === 'jwk') {
        const [pubJwk, privJwk] = await Promise.all([
          crypto.subtle.exportKey('jwk', currentPair.publicKey),
          crypto.subtle.exportKey('jwk', currentPair.privateKey),
        ]);
        pubBlock.pre.textContent = JSON.stringify(pubJwk, null, 2);
        privBlock.pre.textContent = JSON.stringify(privJwk, null, 2);
      } else {
        const [spki, pkcs8] = await Promise.all([
          crypto.subtle.exportKey('spki', currentPair.publicKey),
          crypto.subtle.exportKey('pkcs8', currentPair.privateKey),
        ]);
        pubBlock.pre.textContent = pem(new Uint8Array(spki), 'PUBLIC KEY');
        privBlock.pre.textContent = pem(new Uint8Array(pkcs8), 'PRIVATE KEY');
      }
      dlPub.disabled = dlPriv.disabled = false;
    }

    async function generate() {
      await busy(genBtn, async () => {
        const spec = ALGORITHMS[algo];
        currentPair = null;
        pubBlock.pre.textContent = '';
        privBlock.pre.textContent = '';
        dlPub.disabled = dlPriv.disabled = true;
        status.textContent = 'Generating key pair…';
        status.className = 'tool-status';
        try {
          currentPair = await crypto.subtle.generateKey(spec.params, true, spec.usages);
          await exportPair();
          status.textContent = `${spec.label} key pair ready in ${format.toUpperCase()} format.`;
        } catch (err) {
          status.textContent = `This browser could not generate an ${spec.label} key pair (${err.message}). Try ECDSA P-256 or RSA-OAEP 2048-bit.`;
          status.className = 'tool-status is-error';
        }
      });
    }

    root.append(stack(
      notice('Keys are generated locally in memory and are discarded when you leave or reload this page. Keep private keys secret.', 'warn'),
      el('div', { class: 'grid-2' },
        field('Algorithm', algoSelect),
        segmented('key-format', [['pem', 'PEM'], ['jwk', 'JWK']], format, (v) => {
          format = v;
          exportPair();
        }, { label: 'Export format' })),
      el('div', { class: 'toolbar' }, genBtn),
      status,
      el('div', { class: 'grid-2' },
        el('div', { class: 'stack' },
          el('div', { class: 'row', style: { justifyContent: 'space-between' } }, el('h3', { class: 'options__title' }, 'Public key'), dlPub),
          pubBlock.el),
        el('div', { class: 'stack' },
          el('div', { class: 'row', style: { justifyContent: 'space-between' } }, el('h3', { class: 'options__title' }, 'Private key'), dlPriv),
          privBlock.el)),
    ));
    generate();
  },
};
