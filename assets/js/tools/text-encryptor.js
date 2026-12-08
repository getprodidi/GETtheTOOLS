import { decryptTextAesGcm, encryptTextAesGcm } from '../lib/crypto.js';
import { el } from '../lib/dom.js';
import { busy, button, field, notice, resultActions, segmented, stack, textInput, textarea } from '../ui.js';

export default {
  mount(root, ctx) {
    let mode = ctx.text?.trim().startsWith('AT1:') ? 'decrypt' : 'encrypt';
    let showPass = false;

    const input = textarea({
      value: ctx.text || '', rows: 7, mono: mode === 'decrypt',
      placeholder: mode === 'encrypt' ? 'Enter plaintext message to encrypt' : 'Paste AT1:... payload to decrypt',
      'aria-label': 'Input text',
    });
    const passIn = textInput('', { type: 'password', placeholder: 'Enter a strong passphrase', autocomplete: 'off', 'aria-label': 'Passphrase' });
    const togglePassBtn = button('Show', () => {
      showPass = !showPass;
      passIn.type = showPass ? 'text' : 'password';
      togglePassBtn.textContent = showPass ? 'Hide' : 'Show';
    }, { size: 'sm' });

    const output = textarea({ rows: 7, mono: true, readOnly: true, 'aria-label': 'Result' });
    const statusSlot = el('div');
    const runBtn = button(mode === 'encrypt' ? 'Encrypt text' : 'Decrypt text', run, { variant: 'primary', icon: 'lock' });
    const actions = resultActions({ getText: () => output.value, filename: () => (mode === 'encrypt' ? 'encrypted.txt' : 'decrypted.txt') });

    const modeSeg = segmented('enc-mode', [['encrypt', 'Encrypt (AES-256-GCM)'], ['decrypt', 'Decrypt']], mode, (m) => {
      mode = m;
      runBtn.textContent = m === 'encrypt' ? 'Encrypt text' : 'Decrypt text';
      input.placeholder = m === 'encrypt' ? 'Enter plaintext message to encrypt' : 'Paste AT1:... payload to decrypt';
      input.className = `textarea${m === 'decrypt' ? ' textarea--mono' : ''}`;
      output.value = '';
      statusSlot.replaceChildren();
      actions.sync();
    }, { label: 'Operation' });

    async function run() {
      statusSlot.replaceChildren();
      await busy(runBtn, async () => {
        try {
          output.value = mode === 'encrypt'
            ? await encryptTextAesGcm(input.value, passIn.value)
            : await decryptTextAesGcm(input.value, passIn.value);
          actions.sync();
          statusSlot.replaceChildren(notice(
            mode === 'encrypt'
              ? 'Encrypted locally using PBKDF2-SHA256 (210,000 iterations) and AES-256-GCM with a random salt and IV.'
              : 'Decrypted and authenticated cleanly.',
            'ok',
          ));
        } catch (err) {
          output.value = '';
          actions.sync();
          statusSlot.replaceChildren(notice(err.message || String(err), 'error'));
        }
      });
    }

    root.append(stack(
      modeSeg,
      field('Input text', input),
      field('Passphrase', el('div', { class: 'row' }, el('div', { style: { flex: '1 1 220px' } }, passIn), togglePassBtn),
        'Both encryption and decryption happen only inside this browser. Losing the passphrase makes the ciphertext unrecoverable.'),
      el('div', { class: 'toolbar' },
        runBtn,
        actions.el,
        button('Swap output to input', () => {
          if (!output.value) return;
          input.value = output.value;
          output.value = '';
          const target = mode === 'encrypt' ? 'decrypt' : 'encrypt';
          modeSeg.querySelector(`input[value="${target}"]`).checked = true;
          mode = target;
          runBtn.textContent = mode === 'encrypt' ? 'Encrypt text' : 'Decrypt text';
          actions.sync();
        }, { icon: 'swap' })),
      statusSlot,
      field('Output', output),
    ));
  },
};
