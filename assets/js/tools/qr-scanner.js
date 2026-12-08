import { el } from '../lib/dom.js';
import { decodeQrImageData } from '../lib/qr-decode.js';
import { loadImage } from '../lib/imaging.js';
import { loadScript } from '../lib/vendor.js';
import { state as appState } from '../app/state.js';
import { openSendTextDialog } from '../app/chain.js';
import { button, copyField, fileDrop, stack } from '../ui.js';

export default {
  mount(root, ctx) {
    let stream = null;
    let rafId = null;

    const canvas = el('canvas', { class: 'preview-canvas', style: { maxHeight: '300px' } });
    const video = el('video', { autoplay: true, muted: true, playsinline: true, hidden: true, style: { width: '100%', maxHeight: '300px', borderRadius: 'var(--r-s)', background: '#000' } });
    const stage = el('div', { class: 'preview-stage' }, canvas, video);
    stage.hidden = true;

    let lastPayload = '';
    const outField = copyField('Decoded payload');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Drop a QR image, paste a screenshot, or scan using your camera.');
    const sendBtn = button('Send to tool', () => {
      if (lastPayload) openSendTextDialog(lastPayload);
    });
    sendBtn.disabled = true;

    async function decodeCanvas(c) {
      const g = c.getContext('2d', { willReadFrequently: true });
      const imgData = g.getImageData(0, 0, c.width, c.height);

      // Fast path via native BarcodeDetector when available, then pure JS ISO 18004 fallback.
      if ('BarcodeDetector' in globalThis) {
        try {
          const bd = new BarcodeDetector({ formats: ['qr_code'] });
          const hits = await bd.detect(c);
          if (hits?.[0]?.rawValue) return { text: hits[0].rawValue, engine: 'BarcodeDetector' };
        } catch {
          // Fall through cleanly to offline JS decoder.
        }
      }
      const res = decodeQrImageData(imgData.data, c.width, c.height);
      return res ? { ...res, engine: 'Offline JS QR' } : null;
    }

    async function scanImageSource(src, w, h, label) {
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d', { willReadFrequently: true }).drawImage(src, 0, 0, w, h);
      canvas.hidden = false;
      video.hidden = true;
      stage.hidden = false;

      const hit = await decodeCanvas(canvas);
      if (hit) {
        lastPayload = hit.text;
        outField.set(hit.text);
        sendBtn.disabled = false;
        const meta = hit.version ? ` (v${hit.version}-${hit.ecLevel}, ${hit.engine})` : ` (${hit.engine})`;
        status.textContent = `Decoded ${label}${meta}.`;
        status.className = 'tool-status is-ok';
      } else {
        lastPayload = '';
        outField.set('');
        sendBtn.disabled = true;
        status.textContent = `No readable QR code detected in ${label}.`;
        status.className = 'tool-status is-error';
      }
    }

    async function openFile(file) {
      if (!file) return;
      stopCam();
      const img = await loadImage(file);
      try {
        await scanImageSource(img.source ?? img, img.width, img.height, file.name);
      } finally {
        img.close?.();
      }
    }

    async function scanSample() {
      stopCam();
      await loadScript('assets/vendor/qrcode.js');
      const qr = globalThis.qrcode(0, 'M');
      qr.addData('https://getthetools.local/offline-qr-verified');
      qr.make();
      const count = qr.getModuleCount();
      const quiet = 4;
      const cell = 8;
      const sz = (count + quiet * 2) * cell;
      const tmp = document.createElement('canvas');
      tmp.width = sz; tmp.height = sz;
      const tc = tmp.getContext('2d');
      tc.fillStyle = '#ffffff'; tc.fillRect(0, 0, sz, sz);
      tc.fillStyle = '#000000';
      for (let r = 0; r < count; r += 1) {
        for (let c = 0; c < count; c += 1) {
          if (qr.isDark(r, c)) tc.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
        }
      }
      await scanImageSource(tmp, sz, sz, 'built-in sample QR');
    }

    function stopCam() {
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      stream?.getTracks().forEach((tr) => tr.stop());
      stream = null;
      video.srcObject = null;
      video.hidden = true;
    }

    async function startCam() {
      if (!navigator.mediaDevices?.getUserMedia) {
        status.textContent = 'Camera capture not available here. Drop or paste a QR image instead.';
        status.className = 'tool-status is-error';
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        video.srcObject = stream;
        await video.play();
        video.hidden = false;
        canvas.hidden = true;
        stage.hidden = false;
        status.textContent = 'Point a QR code at the camera...';
        status.className = 'tool-status';
        const tick = async () => {
          if (!stream) return;
          if (video.readyState >= 2 && video.videoWidth > 0) {
            const tmp = document.createElement('canvas');
            tmp.width = video.videoWidth; tmp.height = video.videoHeight;
            tmp.getContext('2d').drawImage(video, 0, 0);
            const hit = await decodeCanvas(tmp);
            if (hit) {
              stopCam();
              await scanImageSource(tmp, tmp.width, tmp.height, 'camera frame');
              return;
            }
          }
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      } catch (err) {
        status.textContent = `Camera permission error (${err.message || err.name}).`;
        status.className = 'tool-status is-error';
      }
    }

    appState.onLeave(stopCam);

    root.append(stack(
      fileDrop({ accept: 'image/*', label: 'Drop a QR code image or screenshot', onFiles: ([f]) => f && openFile(f) }).el,
      el('div', { class: 'toolbar' },
        button('Scan with camera', startCam, { variant: 'primary', size: 'sm' }),
        button('Stop camera', stopCam, { size: 'sm' }),
        button('Scan sample QR', scanSample, { size: 'sm' }),
        sendBtn),
      status,
      outField.el,
      stage,
    ));

    if (ctx.files?.[0]) openFile(ctx.files[0]);
  },
};
