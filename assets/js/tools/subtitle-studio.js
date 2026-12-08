import { el } from '../lib/dom.js';
import {
  SAMPLE_SRT, formatTimestampMs, inspectCueMetrics, parseSubtitles, scaleCuesFps, serializeSubtitles, shiftCues,
} from '../lib/subtitle.js';
import {
  button, copyWithToast, downloadText, field, numberInput, pickFiles, select, stats, textInput, toast,
} from '../ui.js';

export default {
  mount(root, ctx = {}) {
    let cues = parseSubtitles(ctx.text?.trim() || SAMPLE_SRT).cues;
    let exportFmt = 'srt';
    let shiftMs = 500;
    let fromFps = 23.976;
    let toFps = 25;
    let videoUrl = '';

    const statusEl = el('div', { class: 'tool-status' }, 'Loaded sample captions. Open a local .srt/.vtt file and optionally load a video to preview timing.');
    const statsEl = el('div');
    const cueTableBody = el('tbody');
    const outPre = el('pre', { class: 'output', style: 'max-height:12rem;' });

    const videoEl = el('video', { class: 'sub-video', controls: true });
    const subOverlay = el('div', { class: 'sub-overlay' }, 'Load a local video or edit cues below');
    const videoBox = el('div', { class: 'sub-player' }, videoEl, subOverlay);

    const shiftIn = numberInput(shiftMs, { step: 100, 'aria-label': 'Timing shift in milliseconds', onInput: (e) => { shiftMs = Number(e.target.value) || 0; } });
    const fromSel = select([['23.976', '23.976 fps'], ['24', '24 fps'], ['25', '25 fps'], ['29.97', '29.97 fps'], ['30', '30 fps']], String(fromFps), (v) => { fromFps = Number(v); }, { 'aria-label': 'Source frame rate' });
    const toSel = select([['23.976', '23.976 fps'], ['24', '24 fps'], ['25', '25 fps'], ['29.97', '29.97 fps'], ['30', '30 fps']], String(toFps), (v) => { toFps = Number(v); }, { 'aria-label': 'Target frame rate' });

    function updateOverlay(timeMs) {
      const active = cues.find((c) => timeMs >= c.startMs && timeMs <= c.endMs);
      subOverlay.textContent = active ? active.text : '';
      subOverlay.hidden = !active;
    }

    videoEl.addEventListener('timeupdate', () => updateOverlay(videoEl.currentTime * 1000));

    function refreshOutputAndStats() {
      const metrics = inspectCueMetrics(cues);
      const fastCount = metrics.filter((m) => m.tooFast).length;
      const overlapCount = metrics.filter((m) => m.overlap).length;
      const maxEnd = cues.reduce((m, c) => Math.max(m, c.endMs), 0);
      statsEl.replaceChildren(stats([
        ['Cues', String(cues.length)],
        ['Duration', formatTimestampMs(maxEnd, '.').slice(0, 8)],
        ['High CPS (>20)', String(fastCount)],
        ['Overlaps', String(overlapCount)],
      ]));
      outPre.textContent = serializeSubtitles(cues, exportFmt);
    }

    function renderRows() {
      const metrics = inspectCueMetrics(cues);
      cueTableBody.replaceChildren(
        ...cues.map((cue, idx) => {
          const m = metrics[idx];
          const startIn = textInput(formatTimestampMs(cue.startMs, ','), {
            'aria-label': `Cue ${idx + 1} start time`,
            onInput: (e) => {
              try {
                cue.startMs = parseTimeOrKeep(e.target.value, cue.startMs);
                refreshOutputAndStats();
              } catch {}
            },
          });
          const endIn = textInput(formatTimestampMs(cue.endMs, ','), {
            'aria-label': `Cue ${idx + 1} end time`,
            onInput: (e) => {
              try {
                cue.endMs = Math.max(cue.startMs + 100, parseTimeOrKeep(e.target.value, cue.endMs));
                refreshOutputAndStats();
              } catch {}
            },
          });
          const textIn = el('textarea', {
            class: 'textarea',
            rows: 2,
            value: cue.text,
            'aria-label': `Cue ${idx + 1} caption text`,
            onInput: (e) => {
              cue.text = e.target.value;
              refreshOutputAndStats();
            },
          });
          startIn.style.width = '126px';
          endIn.style.width = '126px';

          const badge = el('span', { class: `sub-cps${m.tooFast || m.overlap ? ' is-warn' : ''}` },
            `${m.cps} cps${m.overlap ? ' · overlap' : ''}`);

          return el('tr', null,
            el('td', null,
              button(String(idx + 1), () => {
                if (videoEl.src) {
                  videoEl.currentTime = cue.startMs / 1000;
                  videoEl.play?.().catch(() => {});
                } else {
                  updateOverlay(cue.startMs + 10);
                }
              }, { size: 'sm', 'aria-label': `Jump to cue ${idx + 1}` }),
            ),
            el('td', null, startIn),
            el('td', null, endIn),
            el('td', null, textIn),
            el('td', null, badge),
            el('td', null,
              button('Del', () => {
                cues.splice(idx, 1);
                renderRows();
              }, { size: 'sm', 'aria-label': `Delete cue ${idx + 1}` }),
            ),
          );
        }),
      );
      refreshOutputAndStats();
    }

    function parseTimeOrKeep(str, fallback) {
      const m = String(str).trim().replace(',', '.').match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?$/);
      if (!m) return fallback;
      const ms = (Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3])) * 1000 + Number((m[4] || '0').padEnd(3, '0').slice(0, 3));
      return Math.max(0, ms);
    }

    async function handleFile(file) {
      if (!file) return;
      if (file.type.startsWith('video/') || /\.(mp4|webm|mov|mkv)$/i.test(file.name)) {
        if (videoUrl) URL.revokeObjectURL(videoUrl);
        videoUrl = URL.createObjectURL(file);
        videoEl.src = videoUrl;
        statusEl.textContent = `Loaded local video ${file.name}. Play to see live synced captions.`;
        statusEl.className = 'tool-status is-ok';
        return;
      }
      const txt = await file.text();
      const parsed = parseSubtitles(txt);
      if (!parsed.cues.length) {
        statusEl.textContent = `No timed cues detected in ${file.name}. Ensure it is valid .srt, .vtt, or .lrc.`;
        statusEl.className = 'tool-status is-error';
        return;
      }
      cues = parsed.cues;
      renderRows();
      statusEl.textContent = `Loaded ${cues.length} cues (${parsed.format.toUpperCase()}) from ${file.name}.`;
      statusEl.className = 'tool-status is-ok';
    }

    const topBar = el('div', { class: 'studio__bar' },
      button('Open SRT / VTT / LRC', async () => {
        const [f] = await pickFiles({ accept: '.srt,.vtt,.lrc,.txt,text/*' });
        if (f) handleFile(f);
      }, { variant: 'primary', size: 'sm', icon: 'upload' }),
      button('Attach Video', async () => {
        const [f] = await pickFiles({ accept: 'video/*' });
        if (f) handleFile(f);
      }, { size: 'sm', icon: 'film' }),
      button('Add cue', () => {
        const lastEnd = cues.length ? cues[cues.length - 1].endMs : 0;
        cues.push({ id: cues.length + 1, startMs: lastEnd + 300, endMs: lastEnd + 3300, text: 'New caption line' });
        renderRows();
      }, { size: 'sm', icon: 'plus' }),
      select([['srt', 'Export: .srt'], ['vtt', 'Export: .vtt (WebVTT)'], ['txt', 'Export: .txt transcript']], exportFmt, (v) => { exportFmt = v; refreshOutputAndStats(); }, { 'aria-label': 'Export subtitle format' }),
      button('Copy output', () => copyWithToast(outPre.textContent), { size: 'sm', icon: 'copy' }),
      button('Download', () => {
        downloadText(outPre.textContent, `subtitles.${exportFmt}`);
        toast(`Exported subtitles.${exportFmt}`);
      }, { size: 'sm', icon: 'download' }),
    );

    const toolsRow = el('div', { class: 'sub-tools-bar' },
      field('Shift (ms)', shiftIn),
      button('Shift +', () => { cues = shiftCues(cues, Math.abs(shiftMs)); renderRows(); toast(`Shifted +${Math.abs(shiftMs)} ms`); }, { size: 'sm' }),
      button('Shift -', () => { cues = shiftCues(cues, -Math.abs(shiftMs)); renderRows(); toast(`Shifted -${Math.abs(shiftMs)} ms`); }, { size: 'sm' }),
      el('span', { class: 'studio__rail-sep', 'aria-hidden': 'true' }),
      fromSel,
      el('span', { class: 'muted', style: 'font-size:12px;' }, '->'),
      toSel,
      button('Convert FPS', () => { cues = scaleCuesFps(cues, fromFps, toFps); renderRows(); toast(`Scaled ${fromFps} -> ${toFps} fps`); }, { size: 'sm' }),
      button('Sort & renumber', () => { cues.sort((a, b) => a.startMs - b.startMs); renderRows(); }, { size: 'sm' }),
    );

    const tableWrap = el('div', { class: 'table-wrap', style: 'max-height:420px;' },
      el('table', { class: 'table' },
        el('thead', null, el('tr', null, el('th', null, '#'), el('th', null, 'Start'), el('th', null, 'End'), el('th', null, 'Caption Text'), el('th', null, 'Readability'), el('th', null, 'Remove'))),
        cueTableBody,
      ),
    );

    const shell = el('div', { class: 'studio' },
      topBar,
      el('div', { class: 'stack', style: 'padding:14px;' },
        videoBox,
        toolsRow,
        tableWrap,
        outPre,
      ),
    );
    root.replaceChildren(el('div', { class: 'stack' }, shell, statsEl, statusEl));

    if (ctx.files?.[0]) handleFile(ctx.files[0]);
    else renderRows();

    return () => { if (videoUrl) URL.revokeObjectURL(videoUrl); };
  },
};
