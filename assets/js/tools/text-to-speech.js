import { el } from '../lib/dom.js';
import { button, field, notice, slider, stack, textarea } from '../ui.js';

export default {
  mount(root, ctx) {
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
    let voices = [];
    let selectedVoiceIndex = 0;
    const state = { rate: 1, pitch: 1, volume: 1 };

    const input = textarea({
      value: ctx.text || 'GETtheTOOLS reads this text directly inside your browser.',
      rows: 7, placeholder: 'Type or paste text to read aloud', 'aria-label': 'Text to speak',
    });
    const voiceSelect = el('select', { class: 'select', 'aria-label': 'Voice', onChange: () => { selectedVoiceIndex = Number(voiceSelect.value) || 0; } });
    const rateSlider = slider({ label: 'Speed', min: 0.5, max: 2, step: 0.1, value: 1, format: (v) => `${v.toFixed(1)}×`, onInput: (v) => { state.rate = v; } });
    const pitchSlider = slider({ label: 'Pitch', min: 0.5, max: 2, step: 0.1, value: 1, format: (v) => v.toFixed(1), onInput: (v) => { state.pitch = v; } });
    const volSlider = slider({ label: 'Volume', min: 0, max: 100, step: 5, value: 100, format: (v) => `${v}%`, onInput: (v) => { state.volume = v / 100; } });

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Ready.');
    const warnSlot = el('div');

    const playBtn = button('Speak', speak, { variant: 'primary', icon: 'play' });
    const pauseBtn = button('Pause', togglePause);
    const stopBtn = button('Stop', stopSpeech, { icon: 'stop' });
    pauseBtn.disabled = true;
    stopBtn.disabled = true;

    function populateVoices() {
      if (!synth) return;
      voices = synth.getVoices() || [];
      if (!voices.length) {
        voiceSelect.replaceChildren(el('option', { value: '0' }, 'Default browser voice'));
        return;
      }
      voiceSelect.replaceChildren(...voices.map((v, i) => (
        el('option', { value: String(i) }, `${v.name} (${v.lang})${v.default ? ' [default]' : ''}`)
      )));
      const defIdx = voices.findIndex((v) => v.default);
      selectedVoiceIndex = defIdx >= 0 ? defIdx : 0;
      voiceSelect.value = String(selectedVoiceIndex);
    }

    function resetButtons() {
      playBtn.disabled = !synth;
      pauseBtn.disabled = true;
      pauseBtn.textContent = 'Pause';
      stopBtn.disabled = true;
    }

    function stopSpeech() {
      if (!synth) return;
      synth.cancel();
      resetButtons();
      status.textContent = 'Stopped.';
    }

    function togglePause() {
      if (!synth || !synth.speaking) return;
      if (synth.paused) {
        synth.resume();
        pauseBtn.textContent = 'Pause';
        status.textContent = 'Speaking…';
      } else {
        synth.pause();
        pauseBtn.textContent = 'Resume';
        status.textContent = 'Paused.';
      }
    }

    function speak() {
      if (!synth) return;
      const text = input.value.trim();
      if (!text) {
        status.textContent = 'Enter text above to read aloud.';
        return;
      }
      synth.cancel();
      const utt = new SpeechSynthesisUtterance(text);
      if (voices[selectedVoiceIndex]) utt.voice = voices[selectedVoiceIndex];
      utt.rate = state.rate;
      utt.pitch = state.pitch;
      utt.volume = state.volume;
      utt.onstart = () => {
        playBtn.disabled = false;
        pauseBtn.disabled = false;
        pauseBtn.textContent = 'Pause';
        stopBtn.disabled = false;
        status.textContent = 'Speaking…';
      };
      utt.onend = () => {
        resetButtons();
        status.textContent = 'Finished speaking.';
      };
      utt.onerror = () => {
        resetButtons();
        status.textContent = 'Speech synthesis stopped.';
      };
      synth.speak(utt);
      pauseBtn.disabled = false;
      stopBtn.disabled = false;
      status.textContent = 'Speaking…';
    }

    if (!synth || typeof globalThis.SpeechSynthesisUtterance === 'undefined') {
      warnSlot.replaceChildren(notice('Speech Synthesis API is unavailable in this browser or operating system profile.', 'warn'));
      playBtn.disabled = true;
      voiceSelect.disabled = true;
    } else {
      populateVoices();
      const onVoices = () => populateVoices();
      synth.addEventListener?.('voiceschanged', onVoices);
      ctx.onCleanup(() => {
        synth.removeEventListener?.('voiceschanged', onVoices);
        synth.cancel();
      });
    }

    root.append(stack(
      warnSlot,
      field('Text to speak', input),
      el('div', { class: 'options' },
        field('Voice', voiceSelect),
        rateSlider,
        pitchSlider,
        volSlider),
      el('div', { class: 'toolbar' }, playBtn, pauseBtn, stopBtn),
      status,
    ));
  },
};
