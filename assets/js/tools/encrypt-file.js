import { el } from '../lib/dom.js';
import { formatBytes } from '../lib/format.js';
import { busy, button, download, field, fileDrop, notice, segmented, stack, textInput } from '../ui.js';

const MAGIC = new TextEncoder().encode('ATENC1\0\0'); // 8 bytes

async function deriveAesKey(passphrase, salt, usages) {
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' },
    raw,
    { name: 'AES-GCM', length: 256 },
    false,
    usages,
  );
}

export default {
  mount(root, ctx) {
    let selectedFile = null;
    let mode = 'encrypt';

    const modeSel = segmented('ef-mode', [['encrypt', 'Encrypt (.enc)'], ['decrypt', 'Decrypt (.enc)']], mode, (v) => {
      mode = v;
      actionBtn.textContent = v === 'encrypt' ? 'Encrypt and download .enc' : 'Decrypt and download original';
      sync();
    }, { label: 'Mode' });

    const passIn = textInput('', { type: 'password', autocomplete: 'off', placeholder: 'Strong passphrase', 'aria-label': 'Passphrase', onInput: sync });
    const confirmIn = textInput('', { type: 'password', autocomplete: 'off', placeholder: 'Repeat passphrase (optional when decrypting)', 'aria-label': 'Confirm passphrase', onInput: sync });
    const fileNote = el('p', { class: 'muted' }, 'No file chosen yet.');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const actionBtn = button('Encrypt and download .enc', runCrypto, { variant: 'primary', icon: 'download' });
    actionBtn.disabled = true;

    function sync() {
      confirmIn.closest('.field').hidden = mode !== 'encrypt';
      actionBtn.disabled = !selectedFile || !passIn.value;
    }

    async function loadFile(file) {
      if (!file) return;
      selectedFile = file;
      const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
      const looksEncrypted = head.length === 8 && head.every((b, i) => b === MAGIC[i]);
      if (looksEncrypted && mode !== 'decrypt') {
        mode = 'decrypt';
        root.querySelector('input[value="decrypt"]').checked = true;
        actionBtn.textContent = 'Decrypt and download original';
      }
      fileNote.textContent = `Selected: ${file.name} (${formatBytes(file.size)})${looksEncrypted ? ' · encrypted ATENC1 envelope detected' : ''}`;
      status.textContent = '';
      sync();
    }

    async function runCrypto() {
      if (!selectedFile || !passIn.value) return;
      if (mode === 'encrypt' && confirmIn.value && confirmIn.value !== passIn.value) {
        status.textContent = 'Passphrases do not match.';
        status.className = 'tool-status is-error';
        return;
      }
      await busy(actionBtn, async () => {
        status.textContent = mode === 'encrypt' ? 'Deriving AES-256-GCM key and encrypting...' : 'Deriving key and verifying tag...';
        status.className = 'tool-status';
        const plain = new Uint8Array(await selectedFile.arrayBuffer());

        if (mode === 'encrypt') {
          const salt = crypto.getRandomValues(new Uint8Array(16));
          const iv = crypto.getRandomValues(new Uint8Array(12));
          const nameBytes = new TextEncoder().encode(selectedFile.name);
          const payload = new Uint8Array(2 + nameBytes.length + plain.length);
          payload[0] = (nameBytes.length >> 8) & 0xff;
          payload[1] = nameBytes.length & 0xff;
          payload.set(nameBytes, 2);
          payload.set(plain, 2 + nameBytes.length);

          const key = await deriveAesKey(passIn.value, salt, ['encrypt']);
          const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, payload));

          const envelope = new Uint8Array(MAGIC.length + salt.length + iv.length + cipher.length);
          envelope.set(MAGIC, 0);
          envelope.set(salt, 8);
          envelope.set(iv, 24);
          envelope.set(cipher, 36);

          download(new Blob([envelope], { type: 'application/octet-stream' }), `${selectedFile.name}.enc`);
          status.textContent = `Encrypted ${selectedFile.name} (${formatBytes(envelope.length)} output).`;
          status.className = 'tool-status is-ok';
        } else {
          if (plain.length < 38 || !plain.subarray(0, 8).every((b, i) => b === MAGIC[i])) {
            throw new Error('This file is not an GETtheTOOLS AES-GCM (.enc) container.');
          }
          const salt = plain.subarray(8, 24);
          const iv = plain.subarray(24, 36);
          const cipher = plain.subarray(36);
          const key = await deriveAesKey(passIn.value, salt, ['decrypt']);
          let decoded;
          try {
            decoded = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher));
          } catch {
            throw new Error('Decryption failed. The passphrase is wrong or the file was modified.');
          }
          const nameLen = (decoded[0] << 8) | decoded[1];
          const origName = new TextDecoder().decode(decoded.subarray(2, 2 + nameLen)) || selectedFile.name.replace(/\.enc$/i, '') || 'decrypted.bin';
          const outBytes = decoded.subarray(2 + nameLen);
          download(new Blob([outBytes], { type: 'application/octet-stream' }), origName);
          status.textContent = `Decrypted cleanly -> ${origName} (${formatBytes(outBytes.length)}).`;
          status.className = 'tool-status is-ok';
        }
      });
    }

    const drop = fileDrop({ multiple: false, label: 'Drop any file to encrypt or an .enc file to decrypt', onFiles: ([f]) => loadFile(f) });
    root.append(stack(
      notice('AES-256-GCM authenticated encryption with PBKDF2-SHA256 (150,000 iterations). Files never leave your browser.', 'info'),
      drop.el,
      fileNote,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Encryption setup'),
        modeSel,
        el('div', { class: 'grid-2' }, field('Passphrase', passIn), field('Confirm passphrase', confirmIn))),
      el('div', { class: 'toolbar' }, actionBtn),
      status,
    ));

    sync();
    if (ctx.files?.[0]) loadFile(ctx.files[0]);
  },
};
