import { el } from '../lib/dom.js';
import { formatBytes } from '../lib/format.js';
import { getPdfJs, getPdfLib, openPdf, pdfBlob, renderPage } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { busy, button, download, field, notice, select, stack, stats } from '../ui.js';

const ENCRYPT_MARK = new TextEncoder().encode('/Encrypt');

function hasEncryptMark(bytes) {
  const limit = bytes.length - ENCRYPT_MARK.length;
  outer: for (let i = 0; i <= limit; i += 1) {
    if (bytes[i] !== ENCRYPT_MARK[0]) continue;
    for (let j = 1; j < ENCRYPT_MARK.length; j += 1) {
      if (bytes[i + j] !== ENCRYPT_MARK[j]) continue outer;
    }
    return true;
  }
  return false;
}

const canvasToJpeg = (canvas, quality) => new Promise((resolve, reject) => {
  canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The page could not be encoded as an image.'))), 'image/jpeg', quality);
});

export default {
  mount(root, ctx) {
    const state = {
      file: null, bytes: null, viewer: null, pdf: null, encrypted: false, needsPassword: false, dpi: 150,
    };

    const info = el('p', { class: 'muted' });
    const reportSlot = el('div');
    const progress = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const passwordInput = el('input', { class: 'input', type: 'password', autocomplete: 'off', 'aria-label': 'PDF password' });
    const passwordRow = el('div', { class: 'grid-2' }, field('Password', passwordInput));
    const openButton = button('Open with this password', tryPassword, { variant: 'dark' });
    const passwordPanel = el('div', { class: 'stack' }, passwordRow, el('div', { class: 'toolbar' }, openButton));
    passwordPanel.hidden = true;

    const dpiSelect = select(
      [['150', '150 dpi, good for reading'], ['200', '200 dpi, better for printing'], ['300', '300 dpi, large file']],
      String(state.dpi),
      (value) => { state.dpi = Number(value); },
    );
    const rebuildButton = button('Rebuild without protection', rebuild, { variant: 'primary', icon: 'download' });
    const rebuildPanel = el('div', { class: 'options' },
      el('h3', { class: 'options__title' }, 'Unlocked copy'),
      field('Page resolution', dpiSelect),
      el('p', { class: 'field__hint' }, 'Every page is drawn as a JPEG picture. The copy has no text layer, so it cannot be searched or copied, and links and form fields are lost.'),
      el('div', { class: 'toolbar' }, rebuildButton));
    rebuildPanel.hidden = true;

    const work = stack(
      notice('Browsers cannot add or replace a PDF password. This page reports what protection a file carries, and can rebuild an unlocked copy when the file opens here.', 'info'),
      info,
      reportSlot,
      passwordPanel,
      rebuildPanel,
      progress,
    );
    work.hidden = true;

    function destroyViewer() {
      state.viewer?.destroy?.();
      state.pdf?.viewer?.destroy?.();
      state.viewer = null;
      state.pdf = null;
    }

    function paint() {
      rebuildButton.disabled = !state.viewer;
      rebuildPanel.hidden = !state.viewer || !state.encrypted;
    }

    function report() {
      const rows = [
        ['Protection', state.encrypted ? 'Encrypted or restricted' : 'None found'],
        ['Opens without a password', state.needsPassword ? 'No' : 'Yes'],
      ];
      if (state.viewer) rows.push(['Pages', String(state.viewer.numPages ?? state.pdf?.pageCount ?? '')]);
      if (state.file) rows.push(['File size', formatBytes(state.file.size)]);
      reportSlot.replaceChildren(stats(rows));
    }

    async function load(file) {
      destroyViewer();
      state.file = file;
      state.bytes = new Uint8Array(await file.arrayBuffer());
      state.encrypted = hasEncryptMark(state.bytes);
      state.needsPassword = false;
      passwordInput.value = '';
      info.textContent = `${file.name}.`;
      work.hidden = false;
      passwordPanel.hidden = true;
      rebuildPanel.hidden = true;
      reportSlot.replaceChildren();
      progress.className = 'tool-status';
      progress.textContent = 'Checking the file.';

      try {
        state.pdf = await openPdf(file);
        state.viewer = state.pdf.viewer;
        // pdf-lib reports an Encrypt dictionary even when the file opens without a password.
        if (state.pdf.reader?.isEncrypted) state.encrypted = true;
      } catch (err) {
        state.pdf = null;
        state.viewer = null;
        try {
          const pdfjs = await getPdfJs();
          state.viewer = await pdfjs.getDocument({ data: state.bytes.slice() }).promise;
        } catch (inner) {
          progress.textContent = '';
          if (inner?.name === 'PasswordException') {
            state.encrypted = true;
            state.needsPassword = true;
            report();
            passwordPanel.hidden = false;
            reportSlot.append(notice('This PDF asks for a password before it can be opened. Type the password you know to rebuild an unlocked copy, or open the file in a desktop PDF application to change the protection itself.', 'warn'));
            return;
          }
          reportSlot.replaceChildren(notice(err.message, 'error'));
          return;
        }
      }

      progress.textContent = '';
      report();
      if (!state.encrypted) {
        reportSlot.append(notice('This PDF is not encrypted, so there is no password to change. Adding a password or changing permission flags is not possible in a browser; a desktop PDF application can do that.', 'info'));
      } else if (state.needsPassword) {
        passwordPanel.hidden = false;
      } else {
        reportSlot.append(notice('The file carries encryption or permission flags but opens without a password, so it can be rebuilt as a plain PDF. The copy is drawn page by page and loses its text layer.', 'warn'));
      }
      paint();
    }

    async function tryPassword() {
      const value = passwordInput.value;
      if (!value) {
        progress.className = 'tool-status is-error';
        progress.textContent = 'Type the password first.';
        return;
      }
      await busy(openButton, async () => {
        destroyViewer();
        const pdfjs = await getPdfJs();
        try {
          state.viewer = await pdfjs.getDocument({ data: state.bytes.slice(), password: value }).promise;
        } catch (err) {
          progress.className = 'tool-status is-error';
          progress.textContent = err?.name === 'PasswordException' ? 'That password did not open the file.' : err.message;
          return;
        }
        state.needsPassword = false;
        passwordPanel.hidden = true;
        progress.className = 'tool-status';
        progress.textContent = '';
        report();
        reportSlot.append(notice('The password opened the file. The unlocked copy below is drawn page by page, so its text becomes a picture.', 'warn'));
        paint();
      });
    }

    async function rebuild() {
      if (!state.viewer) return;
      await busy(rebuildButton, async () => {
        const PDFLib = await getPdfLib();
        const output = await PDFLib.PDFDocument.create();
        const scale = state.dpi / 72;
        const total = state.viewer.numPages;
        for (let number = 1; number <= total; number += 1) {
          progress.textContent = `Drawing page ${number} of ${total}.`;
          const canvas = await renderPage({ viewer: state.viewer }, number, { scale });
          const jpeg = await canvasToJpeg(canvas, 0.86);
          const image = await output.embedJpg(new Uint8Array(await jpeg.arrayBuffer()));
          const page = output.addPage([canvas.width / scale, canvas.height / scale]);
          page.drawImage(image, { x: 0, y: 0, width: page.getWidth(), height: page.getHeight() });
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
        progress.textContent = '';
        const stem = (state.file?.name || 'document.pdf').replace(/\.pdf$/i, '');
        download(await pdfBlob(output), `${stem}-unlocked.pdf`);
      });
      paint();
    }

    const drop = pdfDrop(([file]) => load(file), { multiple: false, label: 'Drop a PDF here to check its protection' });
    root.append(stack(drop.el, work));
    ctx.onCleanup(destroyViewer);
    if (ctx.files.length) load(ctx.files[0]);
  },
};
