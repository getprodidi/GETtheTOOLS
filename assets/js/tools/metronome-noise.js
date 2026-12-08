import { el } from '../lib/dom.js';
import { encodeWav } from '../lib/wav.js';
import { button, download, field, numberInput, segmented, select, slider, stack } from '../ui.js';

export default {
  mount(root) {
    let tab = 'metronome';
    let ctxAudio = null;
    let metTimer = 0;
    let metRunning = false;
    let noiseRunning = false;
    let noiseNode = null;
    let noiseGain = null;

    let bpm = 112;
    let beatsPerBar = 4;
    let beatIndex = 0;
    let noiseType = 'pink';
    let noiseVol = 0.28;

    const tabSel = segmented('mn-tab', [['metronome', 'Metronome (30-260 BPM)'], ['noise', 'White / Pink / Brown Noise']], tab, (v) => {
      tab = v;
      metPane.hidden = v !== 'metronome';
      noisePane.hidden = v !== 'noise';
    }, { label: 'Mode' });

    function ensureAudio() {
      ctxAudio ??= new (window.AudioContext || window.webkitAudioContext)();
      if (ctxAudio.state === 'suspended') ctxAudio.resume();
      return ctxAudio;
    }

    // 1. Metronome
    const bpmIn = numberInput(bpm, { min: 30, max: 260, step: 1, onInput: () => { bpm = Math.max(30, Math.min(260, Number(bpmIn.value) || 120)); if (metRunning) restartMetronome(); } });
    const sigSel = select([['2', '2/4'], ['3', '3/4'], ['4', '4/4'], ['6', '6/8']], '4', () => { beatsPerBar = Number(sigSel.value) || 4; beatIndex = 0; paintBeats(); });
    const beatRow = el('div', { class: 'chips' });
    const metBtn = button('Start metronome', toggleMetronome, { variant: 'primary' });

    function paintBeats() {
      beatRow.replaceChildren(...Array.from({ length: beatsPerBar }, (_, idx) => (
        el('span', {
          class: `chip${metRunning && idx === beatIndex ? ' is-active' : ''}`,
          style: { minWidth: '40px', justifyContent: 'center', fontWeight: idx === 0 ? '700' : '400' },
        }, String(idx + 1))
      )));
    }

    function clickOnce(accent) {
      const ac = ensureAudio();
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.frequency.value = accent ? 1200 : 840;
      gain.gain.setValueAtTime(accent ? 0.45 : 0.25, ac.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.045);
      osc.connect(gain).connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + 0.05);
    }

    function stepBeat() {
      clickOnce(beatIndex === 0);
      paintBeats();
      beatIndex = (beatIndex + 1) % beatsPerBar;
    }

    function restartMetronome() {
      clearInterval(metTimer);
      metTimer = setInterval(stepBeat, Math.round(60000 / bpm));
    }

    function toggleMetronome() {
      if (metRunning) {
        metRunning = false;
        clearInterval(metTimer);
        metBtn.textContent = 'Start metronome';
        paintBeats();
      } else {
        beatIndex = 0;
        metRunning = true;
        metBtn.textContent = 'Stop metronome';
        stepBeat();
        restartMetronome();
      }
    }

    const metPane = el('div', { class: 'stack' },
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Tempo & time signature'),
        el('div', { class: 'grid-2' }, field('Tempo (BPM)', bpmIn), field('Beats per bar', sigSel))),
      el('div', { class: 'toolbar' },
        metBtn,
        button('-5 BPM', () => { bpm = Math.max(30, bpm - 5); bpmIn.value = String(bpm); if (metRunning) restartMetronome(); }, { size: 'sm' }),
        button('+5 BPM', () => { bpm = Math.min(260, bpm + 5); bpmIn.value = String(bpm); if (metRunning) restartMetronome(); }, { size: 'sm' })),
      beatRow);

    // 2. White / Pink / Brown noise synthesizer
    const colorSel = segmented('noise-color', [['white', 'White'], ['pink', 'Pink'], ['brown', 'Brown']], noiseType, (v) => {
      noiseType = v;
      if (noiseRunning) { stopNoise(); startNoise(); }
    }, { label: 'Noise spectrum' });
    const volSlider = slider({ label: 'Volume', min: 2, max: 80, value: 28, format: (v) => `${v}%`, onInput: (v) => { noiseVol = v / 100; if (noiseGain) noiseGain.gain.value = noiseVol; } });
    const noiseBtn = button('Play noise', () => (noiseRunning ? stopNoise() : startNoise()), { variant: 'primary' });
    const wavBtn = button('Download 10s WAV sample', () => {
      const buf = buildNoiseSamples(noiseType, 44100 * 10);
      const wav = encodeWav([buf], 44100);
      download(new Blob([wav], { type: 'audio/wav' }), `${noiseType}-noise-10s.wav`);
    }, { icon: 'download' });

    function buildNoiseSamples(kind, len) {
      const out = new Float32Array(len);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
      for (let i = 0; i < len; i += 1) {
        const white = Math.random() * 2 - 1;
        if (kind === 'white') out[i] = white * 0.5;
        else if (kind === 'pink') {
          b0 = 0.99886 * b0 + white * 0.0555179; b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520; b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522; b5 = -0.7616 * b5 - white * 0.0168980;
          out[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11));
          b6 = white * 0.115926;
        } else {
          last = (last + 0.02 * white) / 1.02;
          out[i] = Math.max(-1, Math.min(1, last * 3.5));
        }
      }
      return out;
    }

    function startNoise() {
      const ac = ensureAudio();
      const buffer = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate);
      buffer.getChannelData(0).set(buildNoiseSamples(noiseType, buffer.length));
      noiseNode = ac.createBufferSource();
      noiseNode.buffer = buffer;
      noiseNode.loop = true;
      noiseGain = ac.createGain();
      noiseGain.gain.value = noiseVol;
      noiseNode.connect(noiseGain).connect(ac.destination);
      noiseNode.start();
      noiseRunning = true;
      noiseBtn.textContent = 'Stop noise';
    }

    function stopNoise() {
      try { noiseNode?.stop(); } catch { /* ignore */ }
      noiseNode?.disconnect();
      noiseNode = null;
      noiseRunning = false;
      noiseBtn.textContent = 'Play noise';
    }

    const noisePane = el('div', { class: 'stack' },
      el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Noise settings'), colorSel, volSlider),
      el('div', { class: 'toolbar' }, noiseBtn, wavBtn));
    noisePane.hidden = true;

    root.append(stack(tabSel, metPane, noisePane));
    paintBeats();

    return () => {
      clearInterval(metTimer);
      stopNoise();
      ctxAudio?.close?.();
    };
  },
};
