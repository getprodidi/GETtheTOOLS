import { el } from '../lib/dom.js';
import { CERT_SIZES, CERT_THEMES, SAMPLE_COHORT, parseRecipients } from '../lib/certificate.js';
import { canvasToBlob, loadImage } from '../lib/imaging.js';
import { getPdfLib, pdfBlob } from '../lib/pdf.js';
import { loadScript } from '../lib/vendor.js';
import { createZip } from '../lib/zip.js';
import {
  busy, button, checkbox, download, field, pickFiles, select, textInput, textarea, toast,
} from '../ui.js';

export default {
  mount(root, ctx = {}) {
    let themeKey = 'obsidian';
    let sizeKey = 'a4-land';
    let orgTitle = 'GETtheTOOLS Local Workshop';
    let certHeading = 'Certificate of Completion';
    let descLine = 'For completing the offline browser engineering and privacy architecture program';
    let signerName = 'Bagus Mega Setiawan';
    let signerRole = 'Lead Instructor';
    let issueDate = 'December 2026';
    let verifyPrefix = 'https://gettools.my.id/verify?id=';
    let includeQr = true;
    let recipientText = SAMPLE_COHORT;
    let selectedIdx = 0;
    let customBg = null;
    let qrReady = false;

    const statusEl = el('div', { class: 'tool-status' }, 'Edit certificate fields and recipient list, then download ZIP of PNGs or a multi-page printable PDF.');
    const canvas = el('canvas', { class: 'cert-canvas', 'aria-label': 'Live certificate preview' });
    const countLabel = el('span', { class: 'latex-preview__pages' }, '4 recipients');

    function getRecipients() {
      const list = parseRecipients(recipientText);
      return list.length ? list : [{ name: 'Your Name', role: 'Participant', code: 'CERT-2026-001' }];
    }

    function drawQrToContext(g, url, x, y, size, fg, bg) {
      if (!qrReady || !globalThis.qrcode) return;
      try {
        const qr = globalThis.qrcode(0, 'M');
        qr.addData(url);
        qr.make();
        const cnt = qr.getModuleCount();
        const cell = size / (cnt + 2);
        g.fillStyle = bg;
        g.fillRect(x, y, size, size);
        g.fillStyle = fg;
        for (let r = 0; r < cnt; r += 1) {
          for (let c = 0; c < cnt; c += 1) {
            if (qr.isDark(r, c)) {
              g.fillRect(x + (c + 1) * cell, y + (r + 1) * cell, Math.ceil(cell), Math.ceil(cell));
            }
          }
        }
      } catch {}
    }

    function renderCertificateToCanvas(targetCanvas, recipient) {
      const sz = CERT_SIZES[sizeKey] || CERT_SIZES['a4-land'];
      const th = CERT_THEMES[themeKey] || CERT_THEMES.obsidian;
      targetCanvas.width = sz.width;
      targetCanvas.height = sz.height;
      const g = targetCanvas.getContext('2d');
      const W = sz.width;
      const H = sz.height;

      if (customBg) {
        g.drawImage(customBg.drawable, 0, 0, W, H);
      } else {
        g.fillStyle = th.bg;
        g.fillRect(0, 0, W, H);

        // Framed inner card and double border rule
        const m = Math.round(Math.min(W, H) * 0.055);
        g.fillStyle = th.panel;
        g.fillRect(m, m, W - m * 2, H - m * 2);
        g.strokeStyle = th.border;
        g.lineWidth = 4;
        g.strokeRect(m, m, W - m * 2, H - m * 2);
        g.strokeStyle = th.accent;
        g.lineWidth = 1.5;
        g.strokeRect(m + 14, m + 14, W - (m + 14) * 2, H - (m + 14) * 2);
      }

      const isBadge = sizeKey === 'badge';
      const padX = Math.round(W * 0.11);
      g.textAlign = 'center';

      // Organization eyebrow
      g.fillStyle = th.muted;
      g.font = `700 ${Math.round(H * 0.024)}px system-ui, sans-serif`;
      g.fillText(orgTitle.toUpperCase(), W / 2, H * (isBadge ? 0.16 : 0.19));

      // Certificate heading
      g.fillStyle = th.accent;
      g.font = `700 ${Math.round(H * (isBadge ? 0.042 : 0.056))}px Georgia, "Times New Roman", serif`;
      g.fillText(certHeading, W / 2, H * (isBadge ? 0.25 : 0.29));

      // Divider
      g.strokeStyle = th.border;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(W * 0.34, H * (isBadge ? 0.29 : 0.33));
      g.lineTo(W * 0.66, H * (isBadge ? 0.29 : 0.33));
      g.stroke();

      // Recipient name
      g.fillStyle = th.ink;
      const nameSize = Math.round(H * (isBadge ? 0.062 : 0.082));
      g.font = `700 ${nameSize}px system-ui, sans-serif`;
      g.fillText(recipient.name, W / 2, H * (isBadge ? 0.43 : 0.48), W - padX * 2);

      // Role / Track pill label
      g.fillStyle = th.accent;
      g.font = `600 ${Math.round(H * (isBadge ? 0.032 : 0.034))}px system-ui, sans-serif`;
      g.fillText(recipient.role, W / 2, H * (isBadge ? 0.51 : 0.56), W - padX * 2);

      // Description line wrapped into two lines max
      g.fillStyle = th.muted;
      g.font = `400 ${Math.round(H * (isBadge ? 0.022 : 0.025))}px system-ui, sans-serif`;
      const words = descLine.split(/\s+/);
      let line1 = '';
      let line2 = '';
      for (const word of words) {
        if (g.measureText(`${line1} ${word}`).width < W * 0.72) line1 = `${line1} ${word}`.trim();
        else line2 = `${line2} ${word}`.trim();
      }
      g.fillText(line1, W / 2, H * (isBadge ? 0.59 : 0.65));
      if (line2) g.fillText(line2, W / 2, H * (isBadge ? 0.63 : 0.695));

      // Footer signature & issue date
      const footY = H * (isBadge ? 0.84 : 0.83);
      g.textAlign = 'left';
      g.fillStyle = th.ink;
      g.font = `700 ${Math.round(H * 0.024)}px system-ui, sans-serif`;
      g.fillText(signerName, padX, footY);
      g.fillStyle = th.muted;
      g.font = `400 ${Math.round(H * 0.019)}px system-ui, sans-serif`;
      g.fillText(`${signerRole}  ·  ${issueDate}`, padX, footY + Math.round(H * 0.032));
      g.fillText(`ID: ${recipient.code}`, padX, footY + Math.round(H * 0.06));

      if (includeQr) {
        const qSize = Math.round(Math.min(W, H) * 0.14);
        const qx = W - padX - qSize;
        const qy = H - Math.round(H * 0.09) - qSize;
        drawQrToContext(g, `${verifyPrefix}${encodeURIComponent(recipient.code)}`, qx, qy, qSize, '#0b0b0e', '#ffffff');
      }
    }

    function redraw() {
      const list = getRecipients();
      selectedIdx = Math.max(0, Math.min(list.length - 1, selectedIdx));
      const rec = list[selectedIdx];
      countLabel.textContent = `${selectedIdx + 1} / ${list.length}: ${rec.name}`;
      renderCertificateToCanvas(canvas, rec);
    }

    const zipBtn = button('Download ZIP (All PNGs)', () => busy(zipBtn, async () => {
      const list = getRecipients();
      const off = document.createElement('canvas');
      const entries = [];
      for (const rec of list) {
        renderCertificateToCanvas(off, rec);
        const blob = await canvasToBlob(off, 'image/png', 1);
        const safe = rec.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'recipient';
        entries.push({ path: `${rec.code}-${safe}.png`, data: blob });
      }
      const zipBlob = await createZip(entries);
      download(zipBlob, `certificates-${list.length}.zip`);
      toast(`Packed ${list.length} certificates into ZIP`);
    }), { variant: 'primary', size: 'sm', icon: 'download' });

    const pdfAllBtn = button('Download All (Multi-page PDF)', () => busy(pdfAllBtn, async () => {
      const list = getRecipients();
      const sz = CERT_SIZES[sizeKey] || CERT_SIZES['a4-land'];
      const PDFLib = await getPdfLib();
      const doc = await PDFLib.PDFDocument.create();
      const off = document.createElement('canvas');
      for (const rec of list) {
        renderCertificateToCanvas(off, rec);
        const png = await canvasToBlob(off, 'image/png', 1);
        const img = await doc.embedPng(new Uint8Array(await png.arrayBuffer()));
        const page = doc.addPage([sz.pdfW, sz.pdfH]);
        page.drawImage(img, { x: 0, y: 0, width: sz.pdfW, height: sz.pdfH });
      }
      download(await pdfBlob(doc), `certificates-${list.length}.pdf`);
      toast(`Exported ${list.length}-page certificate PDF`);
    }), { size: 'sm', icon: 'download' });

    const topBar = el('div', { class: 'studio__bar' },
      select(Object.entries(CERT_THEMES).map(([k, v]) => [k, v.name]), themeKey, (v) => { themeKey = v; redraw(); }, { 'aria-label': 'Certificate theme' }),
      select(Object.entries(CERT_SIZES).map(([k, v]) => [k, v.label]), sizeKey, (v) => { sizeKey = v; redraw(); }, { 'aria-label': 'Certificate size' }),
      button('Background img', async () => {
        const [f] = await pickFiles({ accept: 'image/*' });
        if (!f) return;
        const img = await loadImage(f);
        customBg?.close?.();
        customBg = { drawable: img.source, close: img.close };
        redraw();
      }, { size: 'sm', icon: 'upload' }),
      button('Clear bg', () => { customBg?.close?.(); customBg = null; redraw(); }, { size: 'sm' }),
      button('Prev', () => { selectedIdx -= 1; redraw(); }, { size: 'sm' }),
      button('Next', () => { selectedIdx += 1; redraw(); }, { size: 'sm' }),
      button('Current PNG', async () => {
        const rec = getRecipients()[selectedIdx];
        download(await canvasToBlob(canvas, 'image/png', 1), `${rec.code}.png`);
        toast('Downloaded current PNG');
      }, { size: 'sm', icon: 'download' }),
      zipBtn,
      pdfAllBtn,
    );

    const formPane = el('div', { class: 'gmath-sidebar' },
      el('div', { class: 'gmath-sec' },
        el('h2', { class: 'gmath-h' }, 'Template Fields'),
        field('Organization / Event', textInput(orgTitle, { onInput: (e) => { orgTitle = e.target.value; redraw(); } })),
        field('Certificate title', textInput(certHeading, { onInput: (e) => { certHeading = e.target.value; redraw(); } })),
        field('Citation text', textInput(descLine, { onInput: (e) => { descLine = e.target.value; redraw(); } })),
        el('div', { class: 'grid-2' },
          field('Signer name', textInput(signerName, { onInput: (e) => { signerName = e.target.value; redraw(); } })),
          field('Signer title', textInput(signerRole, { onInput: (e) => { signerRole = e.target.value; redraw(); } })),
        ),
        field('Issue date', textInput(issueDate, { onInput: (e) => { issueDate = e.target.value; redraw(); } })),
        checkbox('Embed QR verification badge', includeQr, (v) => { includeQr = v; redraw(); }),
        field('QR verification URL prefix', textInput(verifyPrefix, { onInput: (e) => { verifyPrefix = e.target.value; redraw(); } })),
      ),
      el('div', { class: 'gmath-sec' },
        el('div', { class: 'row', style: 'justify-content:space-between;' },
          el('h2', { class: 'gmath-h' }, 'Recipients (Name, Role, Code)'),
          button('Import CSV', async () => {
            const [f] = await pickFiles({ accept: '.csv,.txt,text/*' });
            if (!f) return;
            recipientText = await f.text();
            cohortBox.value = recipientText;
            selectedIdx = 0;
            redraw();
          }, { size: 'sm', icon: 'upload' }),
        ),
      ),
    );

    const cohortBox = textarea({
      value: recipientText,
      rows: 8,
      mono: true,
      placeholder: 'Name, Role, Certificate Code (one per line)',
      'aria-label': 'Recipient list CSV',
      onInput: (e) => { recipientText = e.target.value; redraw(); },
    });
    formPane.lastChild.append(cohortBox);

    const previewPane = el('div', { class: 'latex-preview-pane', style: 'padding:14px;gap:10px;' },
      el('div', { class: 'latex-preview-head' }, el('span', { class: 'latex-editor__file' }, 'Certificate Preview'), countLabel),
      el('div', { class: 'idp-canvas-wrap' }, canvas),
    );

    const shell = el('div', { class: 'studio' }, topBar, el('div', { class: 'gmath-grid' }, formPane, previewPane));
    root.replaceChildren(el('div', { class: 'stack' }, shell, statusEl));

    if (ctx.text?.trim()) {
      recipientText = ctx.text.trim();
      cohortBox.value = recipientText;
    }

    loadScript('assets/vendor/qrcode.js').then(() => { qrReady = true; redraw(); }).catch(() => redraw());

    return () => { customBg?.close?.(); };
  },
};
