import { el } from '../lib/dom.js';
import { canvasToBlob } from '../lib/imaging.js';
import { loadScript } from '../lib/vendor.js';
import { button, download, field, notice, resultActions, stack, textInput } from '../ui.js';

const SIZE = 320;
const QUIET = 4;

const escapeValue = (value) => String(value)
  .replace(/\\/g, '\\\\')
  .replace(/;/g, '\\;')
  .replace(/,/g, '\\,')
  .replace(/\r?\n/g, '\\n');

const fileBase = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'contact';

export default {
  mount(root) {
    let lastQr = null;
    let lastVcard = '';
    let ready = false;

    const firstInput = textInput('Alex', { placeholder: 'First name', onInput: render });
    const lastInput = textInput('Morgan', { placeholder: 'Last name', onInput: render });
    const orgInput = textInput('Example Studio', { placeholder: 'Organization', onInput: render });
    const titleInput = textInput('Designer', { placeholder: 'Job title', onInput: render });
    const phoneInput = textInput('+1 555 0100', { placeholder: 'Phone number', type: 'tel', onInput: render });
    const emailInput = textInput('alex@example.com', { placeholder: 'Email address', type: 'email', onInput: render });
    const urlInput = textInput('https://example.com', { placeholder: 'Website', type: 'url', onInput: render });

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const canvas = el('canvas', { 'aria-label': 'Contact QR code' });
    const qrBox = el('div', { class: 'qr' }, canvas);
    const pre = el('pre', { class: 'output' }, '');
    const noteSlot = el('div');
    const pngButton = button('Download PNG', savePng, { variant: 'primary', icon: 'download' });
    const actions = resultActions({
      getText: () => lastVcard,
      filename: () => `${fileBase(displayName())}.vcf`,
      mime: 'text/vcard;charset=utf-8',
    });

    function fullName() {
      return [firstInput.value.trim(), lastInput.value.trim()].filter(Boolean).join(' ');
    }

    function displayName() {
      return fullName() || orgInput.value.trim();
    }

    function buildVcard() {
      const first = firstInput.value.trim();
      const last = lastInput.value.trim();
      const org = orgInput.value.trim();
      const title = titleInput.value.trim();
      const phone = phoneInput.value.trim();
      const email = emailInput.value.trim();
      const url = urlInput.value.trim();
      const name = [first, last].filter(Boolean).join(' ') || org;
      const lines = [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `N:${escapeValue(last)};${escapeValue(first)};;;`,
        `FN:${escapeValue(name)}`,
      ];
      if (org) lines.push(`ORG:${escapeValue(org)}`);
      if (title) lines.push(`TITLE:${escapeValue(title)}`);
      if (phone) lines.push(`TEL;TYPE=VOICE:${escapeValue(phone)}`);
      if (email) lines.push(`EMAIL;TYPE=INTERNET:${escapeValue(email)}`);
      if (url) lines.push(`URL:${escapeValue(url)}`);
      lines.push('END:VCARD');
      return lines.join('\r\n');
    }

    function paintCode(qr) {
      const count = qr.getModuleCount();
      const total = count + QUIET * 2;
      const cell = SIZE / total;
      canvas.width = SIZE;
      canvas.height = SIZE;
      const context = canvas.getContext('2d');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, SIZE, SIZE);
      context.fillStyle = '#000000';
      for (let row = 0; row < count; row += 1) {
        const top = Math.round((row + QUIET) * cell);
        const bottom = Math.round((row + QUIET + 1) * cell);
        for (let column = 0; column < count; column += 1) {
          if (!qr.isDark(row, column)) continue;
          const left = Math.round((column + QUIET) * cell);
          const right = Math.round((column + QUIET + 1) * cell);
          context.fillRect(left, top, right - left, bottom - top);
        }
      }
    }

    function setReady(ok) {
      qrBox.hidden = !ok;
      pngButton.disabled = !ok;
      if (!ok) {
        lastVcard = '';
        pre.textContent = '';
        actions.sync();
      }
    }

    function render() {
      noteSlot.replaceChildren();
      const first = firstInput.value.trim();
      const last = lastInput.value.trim();
      const org = orgInput.value.trim();
      const email = emailInput.value.trim();

      if (!first && !last && !org) {
        status.textContent = 'Enter a name or an organization.';
        status.className = 'tool-status is-error';
        setReady(false);
        return;
      }
      if (!ready) {
        setReady(false);
        return;
      }

      const vcard = buildVcard();
      try {
        globalThis.qrcode.stringToBytes = globalThis.qrcode.stringToBytesFuncs['UTF-8'];
        const qr = globalThis.qrcode(0, 'M');
        qr.addData(vcard, 'Byte');
        qr.make();
        lastQr = qr;
        lastVcard = vcard;
        paintCode(qr);
        pre.textContent = vcard;
        setReady(true);
        actions.sync();
        const modules = qr.getModuleCount();
        status.textContent = `${modules} × ${modules} modules.`;
        status.className = 'tool-status';
      } catch {
        status.textContent = 'This contact is too long for a QR code at medium error correction. Shorten a field.';
        status.className = 'tool-status is-error';
        setReady(false);
        return;
      }

      if (email && !email.includes('@')) {
        noteSlot.append(notice('The email address has no @ sign. It will still be written into the vCard, but a phone may not treat it as an address.', 'warn'));
      }
    }

    async function savePng() {
      if (!lastQr) return;
      const blob = await canvasToBlob(canvas, 'image/png');
      download(blob, `${fileBase(displayName())}.png`);
    }

    root.append(stack(
      el('div', { class: 'grid-2' },
        field('First name', firstInput),
        field('Last name', lastInput),
        field('Organization', orgInput),
        field('Job title', titleInput),
        field('Phone', phoneInput),
        field('Email', emailInput),
        field('Website', urlInput, 'Include https:// if it should open as a link.')),
      status,
      qrBox,
      el('div', { class: 'toolbar' }, pngButton, actions.el),
      pre,
      noteSlot,
      notice('The QR code holds the vCard text itself, black on white for scanning. Nothing is uploaded and the code does not expire.', 'info'),
    ));

    status.textContent = 'Loading the QR code generator.';
    loadScript('assets/vendor/qrcode.js').then(() => {
      ready = true;
      render();
    }).catch((error) => {
      status.textContent = error.message;
      status.className = 'tool-status is-error';
    });
  },
};
