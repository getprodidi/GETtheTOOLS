import { el } from '../lib/dom.js';
import { importVendor } from '../lib/vendor.js';
import {
  busy, button, copyWithToast, downloadText, field, select, textInput, textarea, toast,
} from '../ui.js';

export default {
  mount(root) {
    let openpgp = null;
    let activeTab = 'keygen'; // 'keygen' | 'encrypt' | 'sign' | 'inspect'

    const statusEl = el('div', { class: 'tool-status' }, 'Loading vendored OpenPGP engine locally...');

    async function ensurePgp() {
      if (openpgp) return openpgp;
      openpgp = await importVendor('openpgp/openpgp.min.mjs');
      statusEl.textContent = 'OpenPGP engine ready (100% offline, zero network calls).';
      statusEl.className = 'tool-status is-ok';
      return openpgp;
    }

    // Key generator tab.
    const kgName = textInput('Local User', { placeholder: 'Your Name', 'aria-label': 'Key user name' });
    const kgEmail = textInput('user@example.com', { placeholder: 'email@example.com', 'aria-label': 'Key user email' });
    const kgPass = textInput('', { type: 'password', placeholder: 'Optional passphrase to protect private key', 'aria-label': 'Private key passphrase' });
    let kgAlgo = 'ecc';
    const kgAlgoSel = select([['ecc', 'Curve25519 / Ed25519 (fast, modern)'], ['rsa2048', 'RSA 2048-bit'], ['rsa4096', 'RSA 4096-bit']], kgAlgo, (v) => { kgAlgo = v; }, { 'aria-label': 'Key algorithm' });
    const pubOut = textarea({ rows: 8, mono: true, readOnly: true, placeholder: 'Generated PGP public key will appear here...', 'aria-label': 'Generated public key' });
    const privOut = textarea({ rows: 8, mono: true, readOnly: true, placeholder: 'Generated PGP private key will appear here...', 'aria-label': 'Generated private key' });
    const fpLine = el('div', { class: 'tool-status' }, 'No keypair generated yet.');

    const genBtn = button('Generate PGP keypair', () => busy(genBtn, async () => {
      const pgp = await ensurePgp();
      const opts = kgAlgo === 'ecc'
        ? { type: 'ecc', curve: 'curve25519Legacy', userIDs: [{ name: kgName.value.trim() || 'User', email: kgEmail.value.trim() || 'user@example.com' }], passphrase: kgPass.value || undefined }
        : { type: 'rsa', rsaBits: kgAlgo === 'rsa4096' ? 4096 : 2048, userIDs: [{ name: kgName.value.trim() || 'User', email: kgEmail.value.trim() || 'user@example.com' }], passphrase: kgPass.value || undefined };
      const { privateKey, publicKey } = await pgp.generateKey(opts);
      const parsed = await pgp.readKey({ armoredKey: publicKey });
      pubOut.value = publicKey;
      privOut.value = privateKey;
      encPubIn.value = publicKey;
      decPrivIn.value = privateKey;
      signPrivIn.value = privateKey;
      verifyPubIn.value = publicKey;
      inspectIn.value = publicKey;
      fpLine.textContent = `Fingerprint: ${parsed.getFingerprint().toUpperCase()} | Key ID: ${parsed.getKeyID().toHex().toUpperCase()}`;
      fpLine.className = 'tool-status is-ok';
      toast('Generated PGP keypair locally');
    }), { variant: 'primary', size: 'sm' });

    const keygenPane = el('div', { class: 'stack', style: 'padding:16px;' },
      el('div', { class: 'grid-2' },
        field('Name', kgName),
        field('Email', kgEmail),
        field('Algorithm', kgAlgoSel),
        field('Passphrase (optional)', kgPass),
      ),
      el('div', { class: 'toolbar' },
        genBtn,
        button('Copy public key', () => pubOut.value ? copyWithToast(pubOut.value) : toast('Generate a key first', 'error'), { size: 'sm', icon: 'copy' }),
        button('Download public .asc', () => pubOut.value && downloadText(pubOut.value, 'public-key.asc'), { size: 'sm', icon: 'download' }),
        button('Download private .asc', () => privOut.value && downloadText(privOut.value, 'private-key.asc'), { size: 'sm', icon: 'download' }),
      ),
      fpLine,
      el('div', { class: 'grid-2' },
        field('Public key (safe to share)', pubOut),
        field('Private key (keep secret)', privOut),
      ),
    );

    // Encrypt / Decrypt tab.
    const encPlainIn = textarea({ rows: 6, value: 'Meet at 14:00 UTC. Keep credentials offline.', placeholder: 'Plaintext message to encrypt...', 'aria-label': 'Plaintext message' });
    const encPubIn = textarea({ rows: 5, mono: true, placeholder: 'Recipient armored PGP public key (or leave blank to use symmetric passphrase)...', 'aria-label': 'Recipient public key' });
    const encSymPass = textInput('', { type: 'password', placeholder: 'Optional symmetric passphrase (used if no public key)', 'aria-label': 'Symmetric passphrase' });
    const encCipherOut = textarea({ rows: 7, mono: true, placeholder: 'Armored PGP ciphertext appears here (or paste ciphertext to decrypt)...', 'aria-label': 'Armored PGP message' });
    const decPrivIn = textarea({ rows: 5, mono: true, placeholder: 'Your armored PGP private key (for public-key decryption)...', 'aria-label': 'Decryption private key' });
    const decPassIn = textInput('', { type: 'password', placeholder: 'Private key passphrase or symmetric passphrase', 'aria-label': 'Decryption passphrase' });

    const encBtn = button('Encrypt message', () => busy(encBtn, async () => {
      try {
        const pgp = await ensurePgp();
        const message = await pgp.createMessage({ text: encPlainIn.value });
        let encrypted;
        if (encPubIn.value.trim()) {
          const encryptionKeys = await pgp.readKey({ armoredKey: encPubIn.value.trim() });
          encrypted = await pgp.encrypt({ message, encryptionKeys });
        } else if (encSymPass.value) {
          encrypted = await pgp.encrypt({ message, passwords: [encSymPass.value] });
        } else {
          throw new Error('Provide either a recipient public key or a symmetric passphrase');
        }
        encCipherOut.value = encrypted;
        statusEl.textContent = 'Encrypted message locally.';
        statusEl.className = 'tool-status is-ok';
      } catch (err) {
        statusEl.textContent = err.message;
        statusEl.className = 'tool-status is-error';
        toast(err.message, 'error');
      }
    }), { variant: 'primary', size: 'sm' });

    const decBtn = button('Decrypt message', () => busy(decBtn, async () => {
      try {
        const pgp = await ensurePgp();
        const message = await pgp.readMessage({ armoredMessage: encCipherOut.value.trim() });
        let decrypted;
        if (decPrivIn.value.trim()) {
          let privateKey = await pgp.readPrivateKey({ armoredKey: decPrivIn.value.trim() });
          if (decPassIn.value && !privateKey.isDecrypted()) {
            privateKey = await pgp.decryptKey({ privateKey, passphrase: decPassIn.value });
          }
          decrypted = await pgp.decrypt({ message, decryptionKeys: privateKey });
        } else if (decPassIn.value) {
          decrypted = await pgp.decrypt({ message, passwords: [decPassIn.value] });
        } else {
          throw new Error('Provide a private key or passphrase to decrypt');
        }
        encPlainIn.value = decrypted.data;
        statusEl.textContent = 'Decrypted message successfully.';
        statusEl.className = 'tool-status is-ok';
        toast('Decrypted successfully');
      } catch (err) {
        statusEl.textContent = err.message;
        statusEl.className = 'tool-status is-error';
        toast(err.message, 'error');
      }
    }), { size: 'sm' });

    const encryptPane = el('div', { class: 'stack', style: 'padding:16px;', hidden: true },
      el('div', { class: 'grid-2' },
        field('Plaintext message', encPlainIn),
        field('Encrypted PGP message', encCipherOut),
      ),
      el('div', { class: 'grid-2' },
        field('Recipient public key (for Encrypt)', encPubIn),
        field('Your private key (for Decrypt)', decPrivIn),
      ),
      el('div', { class: 'grid-2' },
        field('Symmetric passphrase (optional for Encrypt)', encSymPass),
        field('Passphrase (private key or symmetric for Decrypt)', decPassIn),
      ),
      el('div', { class: 'toolbar' },
        encBtn,
        decBtn,
        button('Copy ciphertext', () => encCipherOut.value && copyWithToast(encCipherOut.value), { size: 'sm', icon: 'copy' }),
      ),
    );

    // Clear-Sign & Verify tab.
    const signTextIn = textarea({ rows: 5, value: 'Release checksum verified offline.', placeholder: 'Message to clear-sign...', 'aria-label': 'Message to sign' });
    const signPrivIn = textarea({ rows: 5, mono: true, placeholder: 'Armored private key for signing...', 'aria-label': 'Signing private key' });
    const signPassIn = textInput('', { type: 'password', placeholder: 'Private key passphrase (if set)', 'aria-label': 'Signing key passphrase' });
    const signedOut = textarea({ rows: 7, mono: true, placeholder: 'Clear-signed PGP block appears here (or paste one to verify)...', 'aria-label': 'Clear-signed message' });
    const verifyPubIn = textarea({ rows: 5, mono: true, placeholder: 'Signer armored public key for verification...', 'aria-label': 'Verification public key' });
    const verifyOut = el('div', { class: 'tool-status' }, 'Sign a message or paste a clear-signed block to verify.');

    const signBtn = button('Clear-sign message', () => busy(signBtn, async () => {
      try {
        const pgp = await ensurePgp();
        let privateKey = await pgp.readPrivateKey({ armoredKey: signPrivIn.value.trim() });
        if (signPassIn.value && !privateKey.isDecrypted()) {
          privateKey = await pgp.decryptKey({ privateKey, passphrase: signPassIn.value });
        }
        const unsignedMessage = await pgp.createCleartextMessage({ text: signTextIn.value });
        signedOut.value = await pgp.sign({ message: unsignedMessage, signingKeys: privateKey });
        verifyOut.textContent = 'Signed successfully.';
        verifyOut.className = 'tool-status is-ok';
      } catch (err) {
        verifyOut.textContent = err.message;
        verifyOut.className = 'tool-status is-error';
      }
    }), { variant: 'primary', size: 'sm' });

    const verifyBtn = button('Verify signature', () => busy(verifyBtn, async () => {
      try {
        const pgp = await ensurePgp();
        const message = await pgp.readCleartextMessage({ cleartextMessage: signedOut.value.trim() });
        const verificationKeys = await pgp.readKey({ armoredKey: verifyPubIn.value.trim() });
        const result = await pgp.verify({ message, verificationKeys });
        const sig = result.signatures[0];
        await sig.verified;
        verifyOut.textContent = `VALID signature from Key ID ${sig.keyID.toHex().toUpperCase()}.`;
        verifyOut.className = 'tool-status is-ok';
        toast('Signature verified');
      } catch (err) {
        verifyOut.textContent = `Signature verification failed: ${err.message}`;
        verifyOut.className = 'tool-status is-error';
      }
    }), { size: 'sm' });

    const signPane = el('div', { class: 'stack', style: 'padding:16px;', hidden: true },
      el('div', { class: 'grid-2' },
        field('Message to sign', signTextIn),
        field('Clear-signed block', signedOut),
      ),
      el('div', { class: 'grid-2' },
        field('Private key (for Sign)', signPrivIn),
        field('Public key (for Verify)', verifyPubIn),
      ),
      field('Private key passphrase (if encrypted)', signPassIn),
      el('div', { class: 'toolbar' }, signBtn, verifyBtn, button('Copy signed block', () => signedOut.value && copyWithToast(signedOut.value), { size: 'sm', icon: 'copy' })),
      verifyOut,
    );

    // Key inspector tab.
    const inspectIn = textarea({ rows: 7, mono: true, placeholder: 'Paste any armored PGP public or private key block...', 'aria-label': 'PGP key to inspect' });
    const inspectOut = el('pre', { class: 'output' }, 'Paste a PGP key and click Inspect.');

    const inspectBtn = button('Inspect key', () => busy(inspectBtn, async () => {
      try {
        const pgp = await ensurePgp();
        const key = await pgp.readKey({ armoredKey: inspectIn.value.trim() });
        const algo = key.getAlgorithmInfo();
        const users = key.getUserIDs();
        const exp = await key.getExpirationTime();
        inspectOut.textContent = [
          `Type:         ${key.isPrivate() ? 'Private Key' : 'Public Key'}`,
          `Fingerprint:  ${key.getFingerprint().toUpperCase()}`,
          `Key ID:       ${key.getKeyID().toHex().toUpperCase()}`,
          `Algorithm:    ${algo.algorithm}${algo.bits ? ` (${algo.bits} bits)` : algo.curve ? ` (${algo.curve})` : ''}`,
          `Created:      ${key.getCreationTime().toISOString()}`,
          `Expires:      ${exp === Infinity ? 'Never' : new Date(exp).toISOString()}`,
          `User IDs:     ${users.join(', ') || '(none)'}`,
          `Subkeys:      ${key.getSubkeys().length}`,
        ].join('\n');
      } catch (err) {
        inspectOut.textContent = `Could not parse PGP key: ${err.message}`;
      }
    }), { variant: 'primary', size: 'sm' });

    const inspectPane = el('div', { class: 'stack', style: 'padding:16px;', hidden: true },
      field('Armored PGP key block', inspectIn),
      el('div', { class: 'toolbar' }, inspectBtn),
      inspectOut,
    );

    const panes = { keygen: keygenPane, encrypt: encryptPane, sign: signPane, inspect: inspectPane };
    const tabBtns = {
      keygen: button('Key generator', () => switchTab('keygen'), { variant: 'primary', size: 'sm' }),
      encrypt: button('Encrypt & decrypt', () => switchTab('encrypt'), { size: 'sm' }),
      sign: button('Sign & verify', () => switchTab('sign'), { size: 'sm' }),
      inspect: button('Inspect key', () => switchTab('inspect'), { size: 'sm' }),
    };

    function switchTab(next) {
      activeTab = next;
      for (const [k, pane] of Object.entries(panes)) {
        pane.hidden = k !== activeTab;
        tabBtns[k].classList.toggle('btn--primary', k === activeTab);
      }
    }

    const topBar = el('div', { class: 'studio__bar' }, tabBtns.keygen, tabBtns.encrypt, tabBtns.sign, tabBtns.inspect);
    const shell = el('div', { class: 'studio' }, topBar, keygenPane, encryptPane, signPane, inspectPane);
    root.replaceChildren(el('div', { class: 'stack' }, shell, statusEl));

    ensurePgp().catch((err) => {
      statusEl.textContent = `Failed to load OpenPGP module: ${err.message}`;
      statusEl.className = 'tool-status is-error';
    });

    return () => {};
  },
};
