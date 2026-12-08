import { el } from '../lib/dom.js';
import { openPdf, renderPage } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { state as appState } from '../app/state.js';
import { button, checkbox, field, numberInput, stack } from '../ui.js';

export default {
  mount(root, ctx) {
    let pdf = null;
    let curPage = 1;
    let timerSecs = 0;
    let timerId = null;
    let laserOn = false;

    const canvas = el('canvas', { class: 'preview-canvas', style: { width: '100%', height: 'auto', display: 'block' } });
    const laserDot = el('span', {
      hidden: true,
      'aria-hidden': 'true',
      style: {
        position: 'absolute', width: '14px', height: '14px', borderRadius: '50%',
        background: '#ef4444', boxShadow: '0 0 10px #ef4444', pointerEvents: 'none', transform: 'translate(-50%, -50%)',
      },
    });
    const stage = el('div', {
      class: 'preview-stage',
      tabindex: '0',
      style: { position: 'relative', background: '#0a0a0a', overflow: 'hidden' },
    }, canvas, laserDot);
    stage.hidden = true;

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Open a PDF deck to present slides full-screen with keyboard controls and timer.');
    const timerReadout = el('span', { class: 'tag' }, '00:00');
    const slideNumIn = numberInput(1, { min: 1, step: 1, onInput: () => goTo(Number(slideNumIn.value) || 1) });
    const laserCheck = checkbox('Red pointer dot on hover', false, (v) => { laserOn = v; if (!v) laserDot.hidden = true; });

    const prevBtn = button('Prev', () => goTo(curPage - 1), { size: 'sm' });
    const nextBtn = button('Next', () => goTo(curPage + 1), { variant: 'primary', size: 'sm' });
    const fsBtn = button('Fullscreen', () => {
      if (!document.fullscreenElement) stage.requestFullscreen?.().catch(() => {});
      else document.exitFullscreen?.().catch(() => {});
    }, { size: 'sm' });
    const timerBtn = button('Reset timer', () => { timerSecs = 0; paintTimer(); }, { size: 'sm' });
    prevBtn.disabled = nextBtn.disabled = fsBtn.disabled = true;

    function paintTimer() {
      const m = String(Math.floor(timerSecs / 60)).padStart(2, '0');
      const s = String(timerSecs % 60).padStart(2, '0');
      timerReadout.textContent = `${m}:${s}`;
    }

    async function goTo(n) {
      if (!pdf) return;
      curPage = Math.max(1, Math.min(pdf.pageCount, Math.round(n)));
      slideNumIn.value = curPage;
      const rendered = await renderPage(pdf, curPage, { scale: 2 });
      canvas.width = rendered.width;
      canvas.height = rendered.height;
      canvas.getContext('2d').drawImage(rendered, 0, 0);
      stage.hidden = false;
      prevBtn.disabled = curPage <= 1;
      nextBtn.disabled = curPage >= pdf.pageCount;
      status.textContent = `Slide ${curPage} of ${pdf.pageCount}. Use Left/Right arrows or Spacebar.`;
      status.className = 'tool-status is-ok';
    }

    stage.addEventListener('pointermove', (e) => {
      if (!laserOn) return;
      const r = stage.getBoundingClientRect();
      laserDot.style.left = `${e.clientX - r.left}px`;
      laserDot.style.top = `${e.clientY - r.top}px`;
      laserDot.hidden = false;
    });
    stage.addEventListener('pointerleave', () => { laserDot.hidden = true; });
    stage.addEventListener('click', (e) => {
      if (!pdf || e.target !== canvas) return;
      const r = canvas.getBoundingClientRect();
      if (e.clientX - r.left < r.width * 0.3) goTo(curPage - 1);
      else goTo(curPage + 1);
    });

    const onKey = (e) => {
      if (!pdf || document.activeElement?.tagName === 'INPUT') return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); goTo(curPage + 1); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); goTo(curPage - 1); }
    };
    document.addEventListener('keydown', onKey);
    appState.onLeave(() => {
      document.removeEventListener('keydown', onKey);
      if (timerId) clearInterval(timerId);
    });

    async function loadFile(file) {
      if (!file) return;
      pdf = await openPdf(file);
      slideNumIn.max = pdf.pageCount;
      fsBtn.disabled = false;
      timerSecs = 0;
      paintTimer();
      if (!timerId) timerId = setInterval(() => { timerSecs += 1; paintTimer(); }, 1000);
      await goTo(1);
    }

    root.append(stack(
      pdfDrop(([f]) => f && loadFile(f), { multiple: false }).el,
      el('div', { class: 'options' },
        el('div', { class: 'toolbar' }, prevBtn, nextBtn, fsBtn, timerBtn, timerReadout),
        el('div', { class: 'grid-2' }, field('Slide number', slideNumIn), laserCheck)),
      status,
      stage,
    ));

    if (ctx.files?.[0]) loadFile(ctx.files[0]);
  },
};
