import { el } from '../lib/dom.js';
import { canvasToBlob } from '../lib/imaging.js';
import { loadScript } from '../lib/vendor.js';
import { button, checkbox, copyField, download, downloadText, field, select, stack, textInput } from '../ui.js';

const escWifi = (v) => String(v).replace(/([\\;,:])/g, '\\$1');

export default {
  mount(root) {
    let qr = null;
    let ready = false;

    const ssidIn = textInput('Office-Guest', { placeholder: 'Wi-Fi network name (SSID)', 'aria-label': 'Network name SSID', onInput: render });
    const passIn = textInput('LocalToolbox2026', { placeholder: 'Wi-Fi password', 'aria-label': 'Wi-Fi password', onInput: render });
    const authSel = select([['WPA', 'WPA / WPA2 / WPA3'], ['WEP', 'WEP'], ['nopass', 'Open (no password)']], 'WPA', () => {
      passWrap.hidden = authSel.value === 'nopass';
      render();
    });
    const hiddenBox = checkbox('Hidden network SSID', false, render);
    const passWrap = field('Password', passIn);

    const canvas = el('canvas', { width: 280, height: 280, 'aria-label': 'Wi-Fi QR code' });
    const qrWrap = el('div', { class: 'qr' }, canvas);
    const payloadField = copyField('WIFI payload string');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    const pngBtn = button('Download PNG', async () => qr && download(await canvasToBlob(canvas, 'image/png', 1), 'wifi-qr.png'), { variant: 'primary', icon: 'download' });
    const svgBtn = button('Download SVG', () => {
      if (!qr) return;
      const svg = qr.createSvgTag({ cellSize: 8, margin: 4 });
      downloadText(svg, 'wifi-qr.svg', 'image/svg+xml;charset=utf-8');
    }, { icon: 'download' });
    pngBtn.disabled = svgBtn.disabled = true;

    loadScript('assets/vendor/qrcode.js').then(() => { ready = true; render(); }).catch(() => {
      status.textContent = 'QR engine failed to load.';
      status.className = 'tool-status is-error';
    });

    function paintCanvas(code) {
      const size = 280;
      const count = code.getModuleCount();
      const quiet = 4;
      const cell = Math.floor(size / (count + quiet * 2));
      const pad = Math.round((size - cell * count) / 2);
      canvas.width = canvas.height = size;
      const c = canvas.getContext('2d');
      c.fillStyle = '#ffffff';
      c.fillRect(0, 0, size, size);
      c.fillStyle = '#000000';
      for (let r = 0; r < count; r += 1) {
        for (let col = 0; col < count; col += 1) {
          if (code.isDark(r, col)) c.fillRect(pad + col * cell, pad + r * cell, cell, cell);
        }
      }
    }

    function render() {
      const ssid = ssidIn.value.trim();
      if (!ssid) {
        qrWrap.hidden = true; payloadField.set(''); pngBtn.disabled = svgBtn.disabled = true;
        status.textContent = 'Enter a Wi-Fi network name (SSID).';
        status.className = 'tool-status is-error';
        return;
      }
      const t = authSel.value;
      const p = t === 'nopass' ? '' : passIn.value;
      const h = hiddenBox.checked ? 'true' : 'false';
      const payload = `WIFI:T:${t};S:${escWifi(ssid)};P:${escWifi(p)};H:${h};;`;
      payloadField.set(payload);

      if (!ready) return;
      try {
        globalThis.qrcode.stringToBytes = globalThis.qrcode.stringToBytesFuncs['UTF-8'];
        const code = globalThis.qrcode(0, 'M');
        code.addData(payload, 'Byte');
        code.make();
        qr = code;
        paintCanvas(code);
        qrWrap.hidden = false;
        pngBtn.disabled = svgBtn.disabled = false;
        status.textContent = `Ready to scan (${code.getModuleCount()} × ${code.getModuleCount()} modules).`;
        status.className = 'tool-status is-ok';
      } catch {
        qrWrap.hidden = true; pngBtn.disabled = svgBtn.disabled = true;
        status.textContent = 'Wi-Fi details are too long for a medium QR code.';
        status.className = 'tool-status is-error';
      }
    }

    root.append(stack(
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Network credentials'),
        el('div', { class: 'grid-2' }, field('Network name (SSID)', ssidIn), field('Security', authSel)),
        passWrap,
        hiddenBox),
      el('div', { class: 'toolbar' }, pngBtn, svgBtn),
      status,
      qrWrap,
      payloadField.el,
    ));
  },
};
