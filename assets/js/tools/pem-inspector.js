import { el } from '../lib/dom.js';
import { bytesToBase64 } from '../lib/encodings.js';
import { inspectDerCertificate, parsePemBlocks } from '../lib/asn1.js';
import { button, copyField, fileDrop, openTextButton, stack, table, textarea } from '../ui.js';
import { openSendTextDialog } from '../app/chain.js';

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join(':');

function toPem(bytes, label) {
  const b64 = bytesToBase64(bytes).replace(/(.{64})/g, '$1\n');
  return `-----BEGIN ${label}-----\n${b64}\n-----END ${label}-----`;
}

export default {
  mount(root, ctx) {
    const input = textarea({
      value: ctx.text || '',
      rows: 9,
      mono: true,
      placeholder: 'Paste a -----BEGIN CERTIFICATE----- / -----BEGIN PUBLIC KEY----- PEM block or drop a .pem / .crt / .der file',
      'aria-label': 'PEM input',
      onInput: inspect,
    });
    const fpField = copyField('SHA-256 fingerprint');
    const detailsSlot = el('div', { class: 'stack' });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    async function loadExampleKey() {
      const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
      const spki = new Uint8Array(await crypto.subtle.exportKey('spki', kp.publicKey));
      input.value = toPem(spki, 'PUBLIC KEY');
      inspect();
    }

    async function inspect() {
      const raw = input.value.trim();
      detailsSlot.replaceChildren();
      fpField.set('');
      if (!raw) {
        status.textContent = 'Paste a PEM certificate, CSR, or SPKI public key, or generate a sample ECDSA key above.';
        status.className = 'tool-status';
        return;
      }
      try {
        const blocks = parsePemBlocks(raw);
        if (!blocks.length) throw new Error('No PEM headers found (expected -----BEGIN CERTIFICATE----- or -----BEGIN PUBLIC KEY-----).');
        const firstFp = await crypto.subtle.digest('SHA-256', blocks[0].bytes);
        fpField.set(hex(firstFp));

        for (let idx = 0; idx < blocks.length; idx += 1) {
          const blk = blocks[idx];
          const fp = hex(await crypto.subtle.digest('SHA-256', blk.bytes));
          const summary = inspectDerCertificate(blk.bytes, blk.label);
          const rows = [
            ['Block', `#${idx + 1} (${blk.label})`],
            ['Parsed type', summary.kind],
            summary.version && ['Version', summary.version],
            summary.subject && ['Subject', summary.subject],
            summary.issuer && ['Issuer', summary.issuer],
            summary.serial && ['Serial (hex)', summary.serial],
            summary.notBefore && ['Valid from', summary.notBefore],
            summary.notAfter && ['Valid until', summary.notAfter],
            summary.keyAlgorithm && ['Key algorithm', summary.keyAlgorithm],
            summary.signatureAlgorithm && ['Signature', summary.signatureAlgorithm],
            summary.sans?.length && ['Subject Alt Names', summary.sans.join(', ')],
            ['DER length', `${blk.bytes.length} bytes`],
            ['SHA-256', fp],
          ].filter(Boolean);
          detailsSlot.append(table(['Field', 'Value'], rows));
        }

        status.textContent = `Parsed ${blocks.length} PEM ${blocks.length === 1 ? 'block' : 'blocks'} locally.`;
        status.className = 'tool-status is-ok';
      } catch (err) {
        status.textContent = err.message;
        status.className = 'tool-status is-error';
      }
    }

    const drop = fileDrop({
      accept: '.pem,.crt,.cer,.csr,.pub,.der,.key,text/*', multiple: false, compact: true,
      label: 'Drop a .pem, .crt, .csr, or DER file here',
      onFiles: async ([file]) => {
        const buf = await file.arrayBuffer();
        const txt = new TextDecoder().decode(buf);
        input.value = txt.includes('-----BEGIN') ? txt : toPem(new Uint8Array(buf), 'CERTIFICATE');
        inspect();
      },
    });

    root.append(stack(
      drop.el,
      input,
      el('div', { class: 'toolbar' },
        button('Generate sample ECDSA PEM', loadExampleKey, { variant: 'dark' }),
        openTextButton((t) => { input.value = t; inspect(); }, { accept: '.pem,.crt,.csr,.txt,text/*' }),
        button('Send summary text', () => detailsSlot.textContent && openSendTextDialog(detailsSlot.textContent), { icon: 'arrowRight' }),
        button('Clear', () => { input.value = ''; inspect(); })),
      status,
      fpField.el,
      detailsSlot,
    ));

    if (ctx.files?.[0]) {
      ctx.files[0].arrayBuffer().then((buf) => {
        const txt = new TextDecoder().decode(buf);
        input.value = txt.includes('-----BEGIN') ? txt : toPem(new Uint8Array(buf), 'CERTIFICATE');
        inspect();
      });
    } else if (ctx.text) {
      inspect();
    } else {
      loadExampleKey();
    }
  },
};
