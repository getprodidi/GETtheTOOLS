import { el } from '../lib/dom.js';
import { fileStem, formatBytes, randomId } from '../lib/format.js';
import { hms } from '../lib/time.js';
import { encodeWav } from '../lib/wav.js';
import { createZip } from '../lib/zip.js';
import { button, busy, download, field, fileDrop, icon, segmented, select, stack } from '../ui.js';

export default {
  mount(root, ctx) {
    let sampleRateOption = 'keep';
    let channelsOption = 'keep';
    let audioCtx = null;
    const items = [];
    let runId = 0;

    const list = el('ul', { class: 'file-list' });
    const summary = el('p', { class: 'muted' });
    const saveAllBtn = button('Download all', saveAll, { variant: 'primary', icon: 'download' });
    const clearBtn = button('Clear', () => { items.length = 0; paint(); });

    async function convertItem(item) {
      const targetRate = sampleRateOption === 'keep' ? item.decoded.sampleRate : Number(sampleRateOption);
      const targetCh = channelsOption === 'mono' ? 1 : item.decoded.numberOfChannels;

      let rendered = item.decoded;
      if (targetRate !== item.decoded.sampleRate || targetCh !== item.decoded.numberOfChannels) {
        const frameCount = Math.max(1, Math.round(item.decoded.duration * targetRate));
        const offline = new OfflineAudioContext(targetCh, frameCount, targetRate);
        const src = offline.createBufferSource();
        src.buffer = item.decoded;
        src.connect(offline.destination);
        src.start(0);
        rendered = await offline.startRendering();
      }

      const channels = Array.from({ length: rendered.numberOfChannels }, (_, c) => rendered.getChannelData(c));
      const wavBytes = encodeWav(channels, rendered.sampleRate);
      return {
        blob: new Blob([wavBytes], { type: 'audio/wav' }),
        name: `${fileStem(item.file.name)}.wav`,
        sampleRate: rendered.sampleRate,
        channels: rendered.numberOfChannels,
      };
    }

    async function processAll() {
      const id = ++runId;
      for (const item of items) {
        if (id !== runId) return;
        if (!item.decoded || item.error) continue;
        item.result = null;
        try {
          item.result = await convertItem(item);
        } catch (err) {
          item.error = err.message || 'Conversion failed.';
        }
        if (id !== runId) return;
        paint();
      }
    }

    function paint() {
      list.replaceChildren(...items.map((item) => {
        const info = item.error ? item.error
          : item.decoded ? `${hms(item.decoded.duration)} · ${item.decoded.numberOfChannels} ch · ${item.decoded.sampleRate} Hz · ${formatBytes(item.file.size)}`
            : 'Decoding…';
        const outInfo = item.result
          ? `WAV: ${formatBytes(item.result.blob.size)} (${item.result.channels} ch · ${item.result.sampleRate} Hz)`
          : item.decoded && !item.error ? 'Encoding…' : '';

        return el('li', { class: `file-row${item.error ? ' is-error' : ''}` },
          el('span', { class: 'file-row__icon' }, icon('mic', 20)),
          el('div', { class: 'file-row__body' },
            el('span', { class: 'file-row__name' }, item.file.name),
            el('span', { class: 'file-row__meta' }, info),
            outInfo && el('span', { class: 'file-row__meta' }, outInfo)),
          el('div', { class: 'file-row__actions' },
            button('', () => item.result && download(item.result.blob, item.result.name), {
              size: 'sm', icon: 'download', title: 'Download WAV', 'aria-label': `Download ${item.file.name} as WAV`, disabled: !item.result,
            }),
            button('', () => {
              items.splice(items.indexOf(item), 1);
              paint();
            }, { size: 'sm', icon: 'trash', title: 'Remove', 'aria-label': `Remove ${item.file.name}` })));
      }));

      const done = items.filter((i) => i.result);
      saveAllBtn.disabled = done.length === 0;
      saveAllBtn.textContent = done.length > 1 ? 'Download all (ZIP)' : 'Download WAV';
      clearBtn.disabled = items.length === 0;
      summary.textContent = items.length ? `${done.length} of ${items.length} converted.` : 'No audio files yet.';
    }

    async function addFiles(incoming) {
      audioCtx ??= new AudioContext();
      for (const file of incoming) {
        const item = { id: randomId(), file, decoded: null, result: null, error: '' };
        items.push(item);
        paint();
        try {
          item.decoded = await audioCtx.decodeAudioData(await file.arrayBuffer());
        } catch {
          item.error = `${file.name} could not be decoded by this browser.`;
        }
        paint();
      }
      await processAll();
    }

    async function saveAll() {
      const done = items.filter((i) => i.result);
      if (!done.length) return;
      if (done.length === 1) {
        download(done[0].result.blob, done[0].result.name);
        return;
      }
      await busy(saveAllBtn, async () => {
        const zip = await createZip(done.map((i) => ({ path: i.result.name, data: i.result.blob })));
        download(zip, 'converted-wav.zip');
      });
    }

    const rateSel = select([
      ['keep', 'Keep original sample rate'],
      ['44100', '44,100 Hz (CD quality)'],
      ['48000', '48,000 Hz'],
      ['22050', '22,050 Hz'],
    ], sampleRateOption, (v) => { sampleRateOption = v; processAll(); });

    const drop = fileDrop({
      accept: 'audio/*,.mp3,.wav,.ogg,.m4a,.flac,.webm',
      label: 'Drop audio files here',
      hint: 'Converts browser-supported audio (MP3, OGG, M4A, FLAC, WebM) to 16-bit PCM WAV.',
      buttonLabel: 'Choose audio files',
      onFiles: addFiles,
    });

    root.append(stack(
      drop.el,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Output format'),
        el('div', { class: 'grid-2' },
          field('Sample rate', rateSel),
          segmented('wav-ch', [['keep', 'Keep original'], ['mono', 'Mono (1 channel)']], channelsOption, (v) => {
            channelsOption = v;
            processAll();
          }, { label: 'Channels' }))),
      list,
      el('div', { class: 'toolbar' }, saveAllBtn, clearBtn),
      summary,
    ));

    paint();
    ctx.onCleanup(() => audioCtx?.close());
    if (ctx.files.length) addFiles(ctx.files);
  },
};
