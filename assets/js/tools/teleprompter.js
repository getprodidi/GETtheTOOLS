import { el } from '../lib/dom.js';
import { button, checkbox, pickFiles, slider, stats, textarea, toast } from '../ui.js';

const STORAGE_KEY = 'getthetools:teleprompter:v1';

const SAMPLE_SCRIPT = `Welcome to your local teleprompter stage.

Look straight into the camera lens as the script scrolls smoothly behind the glass or above your webcam.

Press Space at any time to start or pause scrolling. Use the Up and Down arrow keys to fine-tune reading speed without taking your eyes off the screen.

If you are using a physical beam-splitter teleprompter mirror, enable Mirror Horizontal so reversed glass reflections appear upright and sharp.

Take a steady breath, keep a conversational pace, and deliver every point cleanly.`;

export default {
  mount(root, ctx = {}) {
    let scriptText = ctx.text?.trim() || localStorage.getItem(STORAGE_KEY) || SAMPLE_SCRIPT;
    let speedWpm = 140;
    let fontSizePx = 46;
    let marginPct = 10;
    let mirrorX = false;
    let mirrorY = false;
    let lightPaper = false;
    let playing = false;
    let rafId = null;
    let lastTs = 0;
    let scrollPos = 0;

    const statusEl = el('div', { class: 'tool-status' }, 'Space: Play/Pause | Up/Down: Adjust speed | M: Mirror X | R: Rewind | F: Fullscreen.');
    const metricsEl = el('div');

    const stage = el('div', { class: 'tp-stage', tabindex: '0', 'aria-label': 'Teleprompter display stage' });
    const guideBand = el('div', { class: 'tp-guide', 'aria-hidden': 'true' });
    const scrollBox = el('div', { class: 'tp-scroll' });
    const scriptNode = el('div', { class: 'tp-text' });
    scrollBox.append(scriptNode);
    stage.append(guideBand, scrollBox);

    const playBtn = button('Play (Space)', togglePlay, { variant: 'primary', size: 'sm', icon: 'play' });
    const setPlayText = (label) => {
      if (playBtn.lastChild && playBtn.lastChild.nodeType === 3) playBtn.lastChild.nodeValue = label;
      else playBtn.textContent = label;
    };

    const editor = textarea({
      value: scriptText,
      rows: 14,
      placeholder: 'Paste or write your speaking script here...',
      'aria-label': 'Teleprompter script input',
      onInput: (e) => {
        scriptText = e.target.value;
        try { localStorage.setItem(STORAGE_KEY, scriptText); } catch {}
        syncTextAndStats();
      },
    });

    function syncTextAndStats() {
      const trimmed = scriptText.trim();
      const words = trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;
      const minutes = words / Math.max(40, speedWpm);
      const totalSec = Math.round(minutes * 60);
      const mm = String(Math.floor(totalSec / 60)).padStart(2, '0');
      const ss = String(totalSec % 60).padStart(2, '0');

      const paragraphs = scriptText.split(/\n+/).map((line) => line.trim()).filter(Boolean);
      scriptNode.replaceChildren(...(paragraphs.length
        ? paragraphs.map((p) => el('p', null, p))
        : [el('p', { class: 'muted' }, 'Write or paste a script on the left to start prompting.')]));

      applyStageStyles();
      metricsEl.replaceChildren(stats([
        ['Words', String(words)],
        ['Pace', `${speedWpm} WPM`],
        ['Est. duration', `${mm}:${ss}`],
        ['Font size', `${fontSizePx} px`],
      ]));
    }

    function applyStageStyles() {
      scriptNode.style.fontSize = `${fontSizePx}px`;
      scriptNode.style.paddingInline = `${marginPct}%`;
      const sx = mirrorX ? -1 : 1;
      const sy = mirrorY ? -1 : 1;
      scrollBox.style.transform = `scale(${sx}, ${sy})`;
      stage.classList.toggle('is-light', lightPaper);
    }

    function stopLoop() {
      playing = false;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      setPlayText('Play (Space)');
    }

    function step(ts) {
      if (!playing) return;
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.1, (ts - lastTs) / 1000);
      lastTs = ts;
      // Approximate px/s scroll rate proportional to WPM and font size.
      const pxPerSec = (speedWpm / 60) * (fontSizePx * 0.62);
      if (Math.abs(stage.scrollTop - scrollPos) > 4) scrollPos = stage.scrollTop;
      scrollPos += pxPerSec * dt;
      stage.scrollTop = scrollPos;
      if (stage.scrollHeight > stage.clientHeight + 4 && stage.scrollTop + stage.clientHeight >= stage.scrollHeight - 2) {
        stopLoop();
        statusEl.textContent = 'Reached end of script.';
        return;
      }
      rafId = requestAnimationFrame(step);
    }

    function togglePlay() {
      if (playing) {
        stopLoop();
      } else {
        if (stage.scrollTop + stage.clientHeight >= stage.scrollHeight - 2) {
          stage.scrollTop = 0;
        }
        scrollPos = stage.scrollTop;
        playing = true;
        lastTs = 0;
        setPlayText('Pause (Space)');
        rafId = requestAnimationFrame(step);
      }
    }

    function rewind() {
      scrollPos = 0;
      stage.scrollTop = 0;
    }

    function toggleFullscreen() {
      if (document.fullscreenElement === stage) document.exitFullscreen?.();
      else stage.requestFullscreen?.().catch(() => toast('Fullscreen blocked by browser', 'error'));
    }

    const onKey = (e) => {
      if (document.activeElement === editor) return;
      if (!root.contains(document.activeElement) && document.fullscreenElement !== stage) return;
      if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); speedWpm = Math.min(300, speedWpm + 10); syncTextAndStats(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); speedWpm = Math.max(50, speedWpm - 10); syncTextAndStats(); }
      else if (e.key.toLowerCase() === 'r') { e.preventDefault(); rewind(); }
      else if (e.key.toLowerCase() === 'm') { e.preventDefault(); mirrorX = !mirrorX; applyStageStyles(); }
      else if (e.key.toLowerCase() === 'f') { e.preventDefault(); toggleFullscreen(); }
    };
    window.addEventListener('keydown', onKey);

    const speedSlider = slider({ label: 'Speed (WPM)', min: 50, max: 300, step: 5, value: speedWpm, format: (v) => `${v} wpm`, onInput: (v) => { speedWpm = Number(v); syncTextAndStats(); } });
    const sizeSlider = slider({ label: 'Text size', min: 24, max: 96, step: 2, value: fontSizePx, format: (v) => `${v} px`, onInput: (v) => { fontSizePx = Number(v); syncTextAndStats(); } });
    const marginSlider = slider({ label: 'Side margin', min: 4, max: 28, step: 2, value: marginPct, format: (v) => `${v}%`, onInput: (v) => { marginPct = Number(v); applyStageStyles(); } });

    const topBar = el('div', { class: 'studio__bar' },
      playBtn,
      button('Rewind (R)', rewind, { size: 'sm' }),
      button('Fullscreen (F)', toggleFullscreen, { size: 'sm', icon: 'maximize' }),
      button('Open .txt/.md', async () => {
        const [f] = await pickFiles({ accept: '.txt,.md,text/*' });
        if (!f) return;
        scriptText = await f.text();
        editor.value = scriptText;
        rewind();
        syncTextAndStats();
      }, { size: 'sm', icon: 'upload' }),
      checkbox('Mirror X (glass)', mirrorX, (v) => { mirrorX = v; applyStageStyles(); }),
      checkbox('Mirror Y', mirrorY, (v) => { mirrorY = v; applyStageStyles(); }),
      checkbox('Light backdrop', lightPaper, (v) => { lightPaper = v; applyStageStyles(); }),
    );

    const ide = el('div', { class: 'mmd-ide' },
      el('div', { class: 'gmath-sidebar' },
        el('div', { class: 'gmath-sec' }, el('h2', { class: 'gmath-h' }, 'Script Editor'), editor),
        el('div', { class: 'gmath-sec' }, el('h2', { class: 'gmath-h' }, 'Prompter Controls'), speedSlider, sizeSlider, marginSlider),
      ),
      el('div', { class: 'latex-preview-pane', style: 'padding:12px;' }, stage),
    );

    const shell = el('div', { class: 'studio' }, topBar, ide);
    root.replaceChildren(el('div', { class: 'stack' }, shell, metricsEl, statusEl));

    if (ctx.files?.[0]) {
      ctx.files[0].text().then((t) => { scriptText = t; editor.value = t; syncTextAndStats(); });
    } else {
      syncTextAndStats();
    }

    return () => {
      stopLoop();
      window.removeEventListener('keydown', onKey);
    };
  },
};
