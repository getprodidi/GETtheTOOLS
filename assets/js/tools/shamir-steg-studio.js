import { el } from '../lib/dom.js';
import { decryptTextAesGcm, encryptTextAesGcm } from '../lib/crypto.js';
import { canvasToBlob, loadImage } from '../lib/imaging.js';
import {
  combineSecretShamir, embedBytesInRgba, extractBytesFromRgba, maxStegBytes, splitSecretShamir,
} from '../lib/secret-sharing.js';
import {
  busy, button, copyWithToast, download, downloadText, field, numberInput, pickFiles, textInput, textarea, toast,
} from '../ui.js';

function createSampleCarrierCanvas() {
  const c = document.createElement('canvas');
  c.width = 480;
  c.height = 320;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, c.width, c.height);
  grad.addColorStop(0, '#101218');
  grad.addColorStop(0.5, '#262b38');
  grad.addColorStop(1, '#12151e');
  g.fillStyle = grad;
  g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 6; i += 1) {
    g.strokeStyle = `rgba(255,255,255,${0.05 + i * 0.025})`;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(240, 160, 32 + i * 24, 0, Math.PI * 2);
    g.stroke();
  }
  return c;
}

export default {
  mount(root, ctx = {}) {
    let tab = 'shamir'; // 'shamir' | 'steg'
    const statusEl = el('div', { class: 'tool-status' }, 'Both tools run 100% locally in browser memory with WebCrypto randomness.');

    // Tab 1: Shamir Secret Splitter (K-of-N)
    const secretIn = textarea({
      rows: 4,
      value: 'recovery-key-example-7f9d-4c2a-91b0',
      placeholder: 'Enter a recovery key, API token, seed words, or confidential note...',
      'aria-label': 'Secret to split',
    });
    const kIn = numberInput(3, { min: 2, max: 16, step: 1, 'aria-label': 'Minimum threshold K shares' });
    const nIn = numberInput(5, { min: 2, max: 20, step: 1, 'aria-label': 'Total generated shares N' });
    const sharesOut = textarea({
      rows: 7,
      mono: true,
      readOnly: true,
      placeholder: 'Generated Shamir shares will appear here...',
      'aria-label': 'Generated shares',
    });
    const sharesInput = textarea({
      rows: 6,
      mono: true,
      placeholder: 'Paste any K distinct shares (one per line) starting with gtt-sss1:... to reconstruct',
      'aria-label': 'Shares to combine',
    });
    const recoveredOut = textarea({
      rows: 4,
      readOnly: true,
      placeholder: 'Reconstructed secret appears here...',
      'aria-label': 'Reconstructed secret',
    });

    function doSplit() {
      try {
        const shares = splitSecretShamir(secretIn.value, Number(kIn.value), Number(nIn.value));
        sharesOut.value = shares.join('\n');
        // Pre-fill first K shares below so users can verify reconstruction immediately if desired.
        const k = Number(kIn.value);
        sharesInput.value = shares.slice(0, k).join('\n');
        statusEl.textContent = `Split secret into ${shares.length} shares (any ${k} required to recover).`;
        statusEl.className = 'tool-status is-ok';
      } catch (err) {
        statusEl.textContent = err.message;
        statusEl.className = 'tool-status is-error';
        toast(err.message, 'error');
      }
    }

    function doCombine() {
      try {
        const out = combineSecretShamir(sharesInput.value);
        recoveredOut.value = out;
        statusEl.textContent = 'Secret reconstructed and CRC32 checksum verified.';
        statusEl.className = 'tool-status is-ok';
        toast('Secret reconstructed cleanly');
      } catch (err) {
        recoveredOut.value = '';
        statusEl.textContent = err.message;
        statusEl.className = 'tool-status is-error';
        toast(err.message, 'error');
      }
    }

    const shamirPane = el('div', { class: 'stack', style: 'padding:16px;' },
      el('div', { class: 'grid-2' },
        el('div', { class: 'stack' },
          el('h2', { class: 'gmath-h' }, '1. Split Secret into K-of-N Shares'),
          field('Secret text / recovery key', secretIn),
          el('div', { class: 'grid-2' }, field('Required threshold (K)', kIn), field('Total shares (N)', nIn)),
          el('div', { class: 'toolbar' },
            button('Split secret', doSplit, { variant: 'primary', size: 'sm' }),
            button('Copy all shares', () => sharesOut.value && copyWithToast(sharesOut.value), { size: 'sm', icon: 'copy' }),
            button('Download .txt', () => sharesOut.value && downloadText(sharesOut.value, 'shamir-shares.txt'), { size: 'sm', icon: 'download' }),
          ),
          field('Generated shares (distribute separately)', sharesOut),
        ),
        el('div', { class: 'stack' },
          el('h2', { class: 'gmath-h' }, '2. Reconstruct Secret from K Shares'),
          field('Paste at least K shares (one per line)', sharesInput),
          el('div', { class: 'toolbar' },
            button('Reconstruct secret', doCombine, { variant: 'primary', size: 'sm' }),
            button('Load shares .txt', async () => {
              const [f] = await pickFiles({ accept: '.txt,text/*' });
              if (!f) return;
              sharesInput.value = await f.text();
              doCombine();
            }, { size: 'sm', icon: 'upload' }),
            button('Copy recovered', () => recoveredOut.value && copyWithToast(recoveredOut.value), { size: 'sm', icon: 'copy' }),
          ),
          field('Recovered secret', recoveredOut),
        ),
      ),
    );

    // Tab 2: Lossless PNG Steganography + AES-GCM
    let carrier = { drawable: createSampleCarrierCanvas(), width: 480, height: 320, name: 'sample-carrier.png' };
    const stegCanvas = el('canvas', { class: 'preview-canvas', 'aria-label': 'PNG steganography carrier preview' });
    const capInfo = el('div', { class: 'tool-status' });
    const stegMsgIn = textarea({
      rows: 5,
      value: 'Backup passphrase: stay local, never upload keys.',
      placeholder: 'Secret message to embed inside PNG pixels...',
      'aria-label': 'Message to hide in PNG',
    });
    const stegPassIn = textInput('', {
      type: 'password',
      placeholder: 'Optional AES-256-GCM passphrase (strongly recommended)',
      'aria-label': 'Optional encryption passphrase',
    });
    const stegOutBox = textarea({
      rows: 5,
      readOnly: true,
      placeholder: 'Extracted hidden message will appear here...',
      'aria-label': 'Extracted hidden message',
    });

    function drawCarrier(overrideRgba = null) {
      stegCanvas.width = carrier.width;
      stegCanvas.height = carrier.height;
      const g = stegCanvas.getContext('2d', { willReadFrequently: true });
      if (overrideRgba) {
        g.putImageData(new ImageData(overrideRgba, carrier.width, carrier.height), 0, 0);
      } else {
        g.drawImage(carrier.drawable, 0, 0, carrier.width, carrier.height);
      }
      capInfo.textContent = `Carrier: ${carrier.width}x${carrier.height} PNG (capacity ${maxStegBytes(carrier.width, carrier.height).toLocaleString()} UTF-8 bytes)`;
    }

    const embedBtn = button('Embed & Download PNG', () => busy(embedBtn, async () => {
      try {
        drawCarrier();
        const g = stegCanvas.getContext('2d', { willReadFrequently: true });
        const img = g.getImageData(0, 0, carrier.width, carrier.height);
        const pass = stegPassIn.value;
        const payload = pass ? await encryptTextAesGcm(stegMsgIn.value, pass) : stegMsgIn.value;
        const encodedRgba = embedBytesInRgba(img.data, carrier.width, carrier.height, payload);
        drawCarrier(encodedRgba);
        const blob = await canvasToBlob(stegCanvas, 'image/png', 1);
        download(blob, `${carrier.name.replace(/\.[^.]+$/, '')}-steg.png`);
        statusEl.textContent = `Embedded ${new TextEncoder().encode(payload).length} bytes into lossless PNG (${pass ? 'AES-256-GCM encrypted' : 'plaintext'}).`;
        statusEl.className = 'tool-status is-ok';
        toast('Exported steganography PNG');
      } catch (err) {
        statusEl.textContent = err.message;
        statusEl.className = 'tool-status is-error';
        toast(err.message, 'error');
      }
    }), { variant: 'primary', size: 'sm', icon: 'download' });

    const extractBtn = button('Extract from current PNG', () => busy(extractBtn, async () => {
      try {
        const g = stegCanvas.getContext('2d', { willReadFrequently: true });
        const img = g.getImageData(0, 0, stegCanvas.width, stegCanvas.height);
        let raw = extractBytesFromRgba(img.data);
        if (raw.startsWith('AT1:')) {
          if (!stegPassIn.value) throw new Error('Hidden message is AES-GCM encrypted (AT1:). Enter the passphrase and extract again.');
          raw = await decryptTextAesGcm(raw, stegPassIn.value);
        }
        stegOutBox.value = raw;
        statusEl.textContent = 'Extracted hidden message successfully.';
        statusEl.className = 'tool-status is-ok';
        toast('Message extracted');
      } catch (err) {
        stegOutBox.value = '';
        statusEl.textContent = err.message;
        statusEl.className = 'tool-status is-error';
        toast(err.message, 'error');
      }
    }), { size: 'sm' });

    async function loadCarrierFile(file) {
      if (!file) return;
      const loaded = await loadImage(file);
      carrier.close?.();
      carrier = { drawable: loaded.source, width: loaded.width, height: loaded.height, name: file.name, close: loaded.close };
      drawCarrier();
      statusEl.textContent = `Loaded carrier ${file.name} (${loaded.width}x${loaded.height}).`;
      statusEl.className = 'tool-status is-ok';
    }

    const stegPane = el('div', { class: 'stack', style: 'padding:16px;', hidden: true },
      el('div', { class: 'toolbar' },
        button('Open PNG / Image', async () => {
          const [f] = await pickFiles({ accept: 'image/png,image/*' });
          if (f) loadCarrierFile(f);
        }, { variant: 'primary', size: 'sm', icon: 'upload' }),
        button('Sample carrier', () => {
          carrier.close?.();
          carrier = { drawable: createSampleCarrierCanvas(), width: 480, height: 320, name: 'sample-carrier.png' };
          drawCarrier();
        }, { size: 'sm' }),
        embedBtn,
        extractBtn,
      ),
      capInfo,
      el('div', { class: 'grid-2' },
        el('div', { class: 'stack' },
          field('Message to embed inside pixels', stegMsgIn),
          field('Optional AES-256-GCM passphrase', stegPassIn),
          field('Extracted hidden message', stegOutBox),
        ),
        el('div', { class: 'preview-stage' }, stegCanvas),
      ),
    );

    const shamirBtn = button('Shamir Secret Splitter (K-of-N)', () => switchTab('shamir'), { variant: 'primary', size: 'sm' });
    const stegBtn = button('PNG Steganography (LSB + AES)', () => switchTab('steg'), { size: 'sm' });

    function switchTab(next) {
      tab = next;
      shamirPane.hidden = tab !== 'shamir';
      stegPane.hidden = tab !== 'steg';
      shamirBtn.classList.toggle('btn--primary', tab === 'shamir');
      stegBtn.classList.toggle('btn--primary', tab === 'steg');
    }

    const shell = el('div', { class: 'studio' },
      el('div', { class: 'studio__bar' }, shamirBtn, stegBtn),
      shamirPane,
      stegPane,
    );
    root.replaceChildren(el('div', { class: 'stack' }, shell, statusEl));

    if (ctx.files?.[0]) {
      switchTab('steg');
      loadCarrierFile(ctx.files[0]);
    } else {
      doSplit();
      drawCarrier();
    }

    return () => { carrier.close?.(); };
  },
};
