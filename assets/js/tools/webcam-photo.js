import { el } from '../lib/dom.js';
import { canvasToBlob } from '../lib/imaging.js';
import { state as appState } from '../app/state.js';
import { button, checkbox, download, field, select, stack } from '../ui.js';

export default {
  mount(root) {
    let stream = null;
    let countdownId = null;
    let shots = [];
    let mirror = true;
    let filterMode = 'none';
    let delaySec = 0;

    const video = el('video', { autoplay: true, muted: true, playsinline: true, hidden: true, style: { width: '100%', maxHeight: '360px', borderRadius: 'var(--r-s)', background: '#000', transform: 'scaleX(-1)' } });
    const stage = el('div', { class: 'preview-stage' }, video);
    stage.hidden = true;
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Click Start camera to open a local webcam preview, or capture a local test card.');
    const gallery = el('div', { class: 'thumbs' });

    const delaySel = select([['0', 'Instant'], ['3', '3 seconds'], ['5', '5 seconds'], ['10', '10 seconds']], '0', (v) => { delaySec = Number(v); });
    const filterSel = select([
      ['none', 'Normal'],
      ['grayscale(100%)', 'Black & White'],
      ['sepia(80%)', 'Warm Sepia'],
      ['contrast(125%) saturate(120%)', 'Vivid Punch'],
    ], 'none', (v) => {
      filterMode = v;
      video.style.filter = v === 'none' ? '' : v;
    });
    const mirrorCheck = checkbox('Mirror horizontally', mirror, (v) => {
      mirror = v;
      video.style.transform = v ? 'scaleX(-1)' : '';
    });

    const startBtn = button('Start camera', startCam, { variant: 'primary' });
    const snapBtn = button('Take photo', triggerCapture);
    const sampleSnapBtn = button('Capture test card (no camera)', captureTestCard);
    const stopBtn = button('Stop camera', stopCam);
    snapBtn.disabled = stopBtn.disabled = true;

    function stopCam() {
      if (countdownId) { clearInterval(countdownId); countdownId = null; }
      stream?.getTracks().forEach((tr) => tr.stop());
      stream = null;
      video.srcObject = null;
      stage.hidden = true;
      snapBtn.disabled = stopBtn.disabled = true;
    }

    async function startCam() {
      if (!navigator.mediaDevices?.getUserMedia) {
        status.textContent = 'Camera API not available in this browser context. Use Capture test card below.';
        status.className = 'tool-status is-error';
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
        video.srcObject = stream;
        await video.play();
        stage.hidden = false;
        snapBtn.disabled = stopBtn.disabled = false;
        status.textContent = 'Camera active locally. Ready to capture photos.';
        status.className = 'tool-status is-ok';
      } catch (err) {
        status.textContent = `Camera permission unavailable (${err.message || err.name}).`;
        status.className = 'tool-status is-error';
      }
    }

    async function pushShotCanvas(c) {
      const blob = await canvasToBlob(c, 'image/png', 1);
      const url = URL.createObjectURL(blob);
      const id = shots.length + 1;
      shots.unshift({ url, blob, name: `photo-${id}.png` });
      paintGallery();
      status.textContent = `Captured photo-${id}.png (${c.width} × ${c.height} px).`;
      status.className = 'tool-status is-ok';
    }

    function captureFrame() {
      const c = document.createElement('canvas');
      c.width = video.videoWidth || 640;
      c.height = video.videoHeight || 480;
      const g = c.getContext('2d');
      g.filter = filterMode;
      if (mirror) { g.translate(c.width, 0); g.scale(-1, 1); }
      g.drawImage(video, 0, 0, c.width, c.height);
      pushShotCanvas(c);
    }

    function captureTestCard() {
      const c = document.createElement('canvas');
      c.width = 640; c.height = 480;
      const g = c.getContext('2d');
      const grad = g.createLinearGradient(0, 0, 640, 480);
      grad.addColorStop(0, '#1e293b');
      grad.addColorStop(1, '#4f46e5');
      g.fillStyle = grad;
      g.fillRect(0, 0, 640, 480);
      g.fillStyle = '#ffffff';
      g.font = 'bold 28px sans-serif';
      g.textAlign = 'center';
      g.fillText(`GETtheTOOLS Booth #${shots.length + 1}`, 320, 230);
      g.font = '16px monospace';
      g.fillText(new Date().toLocaleTimeString(), 320, 268);
      pushShotCanvas(c);
    }

    function triggerCapture() {
      if (!stream) return;
      if (delaySec === 0) { captureFrame(); return; }
      let left = delaySec;
      status.textContent = `Capturing in ${left}...`;
      if (countdownId) clearInterval(countdownId);
      countdownId = setInterval(() => {
        left -= 1;
        if (left <= 0) {
          clearInterval(countdownId);
          countdownId = null;
          captureFrame();
        } else {
          status.textContent = `Capturing in ${left}...`;
        }
      }, 1000);
    }

    function paintGallery() {
      gallery.replaceChildren(...shots.map((s) => el('div', { class: 'thumb-card' },
        el('img', { src: s.url, alt: s.name }),
        button(`Download ${s.name}`, () => download(s.blob, s.name), { size: 'sm', icon: 'download' }))));
    }

    appState.onLeave(() => {
      stopCam();
      shots.forEach((s) => URL.revokeObjectURL(s.url));
    });

    root.append(stack(
      el('div', { class: 'options' },
        el('div', { class: 'toolbar' }, startBtn, snapBtn, stopBtn, sampleSnapBtn),
        el('div', { class: 'grid-2' }, field('Countdown timer', delaySel), field('Color filter', filterSel)),
        mirrorCheck),
      status,
      stage,
      gallery,
    ));
  },
};
