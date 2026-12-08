import { el } from '../lib/dom.js';
import { synthBinaural, synthDtmfSequence, synthFrequencySweep } from '../lib/media-dsp.js';
import { encodeWav } from '../lib/wav.js';
import { button, checkbox, download, field, numberInput, segmented, stack, textInput } from '../ui.js';

export default {
  mount(root) {
    let tab = 'sweep';
    let ac = null;
    let activeSrc = null;

    const tabSel = segmented('ag-tab', [
      ['sweep', 'Frequency sweep'],
      ['binaural', 'Binaural beats'],
      ['dtmf', 'DTMF keypad tones'],
    ], tab, (v) => {
      tab = v;
      sweepPane.hidden = v !== 'sweep';
      binPane.hidden = v !== 'binaural';
      dtmfPane.hidden = v !== 'dtmf';
      stopAudio();
    }, { label: 'Generator' });

    const player = el('audio', { controls: true, style: { width: '100%' } });
    player.hidden = true;
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    let lastUrl = '';

    // 1. Frequency sweep
    const swStartIn = numberInput(80, { min: 20, max: 20000, step: 10 });
    const swEndIn = numberInput(8000, { min: 20, max: 22000, step: 50 });
    const swDurIn = numberInput(4, { min: 0.5, max: 30, step: 0.5 });
    const swLogBox = checkbox('Logarithmic sweep (human pitch perception)', true, () => {});

    const sweepPane = el('div', { class: 'options' },
      el('h3', { class: 'options__title' }, 'Logarithmic / linear sweep'),
      el('div', { class: 'grid-3' }, field('Start frequency (Hz)', swStartIn), field('End frequency (Hz)', swEndIn), field('Duration (s)', swDurIn)),
      swLogBox);

    // 2. Binaural beats
    const binBaseIn = numberInput(200, { min: 40, max: 1000, step: 5 });
    const binBeatIn = numberInput(10, { min: 0.5, max: 40, step: 0.5 });
    const binDurIn = numberInput(10, { min: 1, max: 60, step: 1 });

    const binPane = el('div', { class: 'options' },
      el('h3', { class: 'options__title' }, 'Stereo binaural tones (use headphones)'),
      el('div', { class: 'grid-3' }, field('Base carrier (Hz)', binBaseIn), field('Beat offset (Hz)', binBeatIn), field('Duration (s)', binDurIn)));
    binPane.hidden = true;

    // 3. DTMF keypad
    const dtmfIn = textInput('555-0192#', { placeholder: 'Digits 0-9, *, #, A-D', 'aria-label': 'Phone number / DTMF sequence' });
    const dtmfKeys = el('div', { class: 'chips' }, ['1', '2', '3', 'A', '4', '5', '6', 'B', '7', '8', '9', 'C', '*', '0', '#', 'D'].map((k) => (
      button(k, () => { dtmfIn.value += k; previewSignal(true); }, { class: 'chip', size: 'sm' })
    )));
    const dtmfPane = el('div', { class: 'options' },
      el('h3', { class: 'options__title' }, 'Telephone keypad tones'),
      field('Key sequence', dtmfIn),
      dtmfKeys);
    dtmfPane.hidden = true;

    function buildChannels() {
      const sampleRate = 44100;
      if (tab === 'sweep') {
        return {
          channels: synthFrequencySweep({
            startHz: Math.max(20, Number(swStartIn.value) || 80),
            endHz: Math.max(20, Number(swEndIn.value) || 8000),
            seconds: Math.max(0.5, Math.min(30, Number(swDurIn.value) || 4)),
            log: swLogBox.checked,
            sampleRate,
          }),
          sampleRate,
          name: 'frequency-sweep.wav',
        };
      }
      if (tab === 'binaural') {
        return {
          channels: synthBinaural({
            baseHz: Math.max(40, Number(binBaseIn.value) || 200),
            beatHz: Math.max(0.5, Number(binBeatIn.value) || 10),
            seconds: Math.max(1, Math.min(60, Number(binDurIn.value) || 10)),
            sampleRate,
          }),
          sampleRate,
          name: 'binaural-beats.wav',
        };
      }
      return {
        channels: synthDtmfSequence(dtmfIn.value, { sampleRate }),
        sampleRate,
        name: 'dtmf-tones.wav',
      };
    }

    function stopAudio() {
      try { activeSrc?.stop(); } catch { /* ignore */ }
      activeSrc = null;
    }

    function previewSignal(playImmediately = true) {
      stopAudio();
      try {
        const { channels, sampleRate } = buildChannels();
        const wavBlob = new Blob([encodeWav(channels, sampleRate)], { type: 'audio/wav' });
        if (lastUrl) URL.revokeObjectURL(lastUrl);
        lastUrl = URL.createObjectURL(wavBlob);
        player.src = lastUrl;
        player.hidden = false;

        if (playImmediately) {
          ac ??= new (window.AudioContext || window.webkitAudioContext)();
          if (ac.state === 'suspended') ac.resume();
          const buf = ac.createBuffer(channels.length, channels[0].length, sampleRate);
          channels.forEach((ch, idx) => buf.copyToChannel(ch, idx));
          const src = ac.createBufferSource();
          src.buffer = buf;
          src.connect(ac.destination);
          src.start();
          activeSrc = src;
        }
        status.textContent = `Generated ${(channels[0].length / sampleRate).toFixed(2)} s audio signal (${channels.length} ch).`;
        status.className = 'tool-status is-ok';
      } catch (err) {
        status.textContent = err.message;
        status.className = 'tool-status is-error';
      }
    }

    function saveWav() {
      try {
        const { channels, sampleRate, name } = buildChannels();
        download(new Blob([encodeWav(channels, sampleRate)], { type: 'audio/wav' }), name);
        status.textContent = `Downloaded ${name}.`;
        status.className = 'tool-status is-ok';
      } catch (err) {
        status.textContent = err.message;
        status.className = 'tool-status is-error';
      }
    }

    root.append(stack(
      tabSel,
      sweepPane,
      binPane,
      dtmfPane,
      el('div', { class: 'toolbar' },
        button('Play signal', () => previewSignal(true), { variant: 'primary' }),
        button('Stop playback', stopAudio),
        button('Download WAV', saveWav, { icon: 'download' })),
      status,
      player,
    ));

    return () => {
      stopAudio();
      if (lastUrl) URL.revokeObjectURL(lastUrl);
      ac?.close?.();
    };
  },
};
