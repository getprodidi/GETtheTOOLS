import { el } from '../lib/dom.js';
import { clamp, fileStem, formatBytes } from '../lib/format.js';
import { FORMATS, encodeCanvas, fitInside, loadImage, makeCanvas, supportsWebp } from '../lib/imaging.js';
import { ASPECT_RATIOS, DEFAULT_ADJUSTMENTS, PHOTO_FILTERS, processPhotoPixels } from '../lib/studio-core.js';
import { buildPresetManager, buildZoomBar, wireImagePaste } from '../lib/studio-ui.js';
import { createZip } from '../lib/zip.js';
import {
  busy, button, checkbox, download, field, fileDrop, icon,
  numberInput, pickFiles, select, slider, stack, textInput, toast,
} from '../ui.js';

const STEP_KINDS = [
  ['resize', 'Resize max side'],
  ['crop', 'Center crop aspect'],
  ['adjust', 'Tone adjustment'],
  ['filter', 'Color filter'],
  ['watermark', 'Text watermark'],
];

const CROP_OPT = ASPECT_RATIOS.filter((a) => a.ratio !== null).map((a) => [a.id, a.label]);

function defaultStep(kind) {
  if (kind === 'resize') return { id: `s${Date.now()}${Math.random().toString(36).slice(2, 5)}`, kind: 'resize', enabled: true, maxWidth: 1600 };
  if (kind === 'crop') return { id: `s${Date.now()}${Math.random().toString(36).slice(2, 5)}`, kind: 'crop', enabled: true, aspect: '16:9' };
  if (kind === 'adjust') return { id: `s${Date.now()}${Math.random().toString(36).slice(2, 5)}`, kind: 'adjust', enabled: true, contrast: 12, saturation: 10, exposure: 0 };
  if (kind === 'filter') return { id: `s${Date.now()}${Math.random().toString(36).slice(2, 5)}`, kind: 'filter', enabled: true, filterId: 'cinematic', intensity: 75 };
  return { id: `s${Date.now()}${Math.random().toString(36).slice(2, 5)}`, kind: 'watermark', enabled: true, text: 'GETtheTOOLS Local', opacity: 65, size: 22 };
}

function makeSampleBatch() {
  const palette = [
    ['batch-hero.png', 960, 640, '#1e3a8a', '#f59e0b'],
    ['batch-square.png', 720, 720, '#065f46', '#34d399'],
    ['batch-portrait.png', 640, 880, '#312e81', '#ec4899'],
  ];
  return palette.map(([name, w, h, c1, c2]) => {
    const c = makeCanvas(w, h);
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, c1);
    g.addColorStop(1, c2);
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
    x.fillStyle = '#ffffff';
    x.font = 'bold 28px sans-serif';
    x.fillText(name, 36, 72);
    return { name, file: new File([], name, { type: 'image/png' }), image: { source: c, width: w, height: h, close: () => {} }, out: null };
  });
}

function runStepsOnImage(image, steps, scaleLimit = Infinity) {
  let canvas = makeCanvas(image.width, image.height);
  canvas.getContext('2d').drawImage(image.source, 0, 0);

  if (Number.isFinite(scaleLimit)) {
    const fit = fitInside(canvas.width, canvas.height, scaleLimit, scaleLimit);
    if (fit.width !== canvas.width) {
      const s = makeCanvas(fit.width, fit.height);
      s.getContext('2d').drawImage(canvas, 0, 0, fit.width, fit.height);
      canvas = s;
    }
  }

  for (const step of steps) {
    if (!step.enabled) continue;
    if (step.kind === 'crop') {
      const spec = ASPECT_RATIOS.find((a) => a.id === step.aspect);
      if (spec?.ratio) {
        const cur = canvas.width / canvas.height;
        let cw = canvas.width;
        let ch = canvas.height;
        if (cur > spec.ratio) cw = Math.max(1, Math.round(canvas.height * spec.ratio));
        else ch = Math.max(1, Math.round(canvas.width / spec.ratio));
        const sx = Math.round((canvas.width - cw) / 2);
        const sy = Math.round((canvas.height - ch) / 2);
        const cropped = makeCanvas(cw, ch);
        cropped.getContext('2d').drawImage(canvas, sx, sy, cw, ch, 0, 0, cw, ch);
        canvas = cropped;
      }
    } else if (step.kind === 'resize' && !Number.isFinite(scaleLimit)) {
      const maxW = clamp(Number(step.maxWidth) || 1600, 64, 8000);
      if (canvas.width > maxW) {
        const nextH = Math.max(1, Math.round((canvas.height * maxW) / canvas.width));
        const resized = makeCanvas(maxW, nextH);
        const rc = resized.getContext('2d');
        rc.imageSmoothingQuality = 'high';
        rc.drawImage(canvas, 0, 0, maxW, nextH);
        canvas = resized;
      }
    } else if (step.kind === 'adjust' || step.kind === 'filter') {
      const c = canvas.getContext('2d');
      const data = c.getImageData(0, 0, canvas.width, canvas.height);
      const adj = step.kind === 'adjust'
        ? { ...DEFAULT_ADJUSTMENTS, contrast: step.contrast || 0, saturation: step.saturation || 0, exposure: step.exposure || 0 }
        : DEFAULT_ADJUSTMENTS;
      const fId = step.kind === 'filter' ? step.filterId || 'original' : 'original';
      const fInt = step.kind === 'filter' ? (step.intensity ?? 100) : 100;
      processPhotoPixels(data.data, canvas.width, canvas.height, adj, fId, fInt);
      c.putImageData(data, 0, 0);
    } else if (step.kind === 'watermark' && step.text) {
      const c = canvas.getContext('2d');
      c.save();
      c.globalAlpha = clamp((step.opacity ?? 65) / 100, 0.05, 1);
      const px = Math.max(12, Math.round((step.size || 22) * (canvas.width / 800)));
      c.font = `700 ${px}px "Geist", sans-serif`;
      c.textAlign = 'right';
      c.textBaseline = 'bottom';
      c.fillStyle = '#000000';
      c.fillText(step.text, canvas.width - 22, canvas.height - 18);
      c.fillStyle = '#ffffff';
      c.fillText(step.text, canvas.width - 24, canvas.height - 20);
      c.restore();
    }
  }
  return canvas;
}

export default {
  mount(root, ctx) {
    const view = el('div', { class: 'stack' });
    root.append(view);

    let studio = null;
    let pasteCleanup = null;

    function createWorkspace(initialQueue) {
      const queue = [...initialQueue];
      let activeIdx = 0;
      let steps = [
        defaultStep('resize'),
        defaultStep('filter'),
        defaultStep('watermark'),
      ];
      const outputCfg = {
        format: supportsWebp() ? 'webp' : 'jpeg',
        quality: 86,
      };
      let zoomFactor = null;
      let activeTab = 'steps';

      const previewCanvas = el('canvas', { 'aria-label': 'Pipeline live preview' });
      const frameBox = el('div', { class: 'studio__frame' }, previewCanvas);
      const viewport = el('div', { class: 'studio__viewport' }, frameBox);
      const zoomBar = buildZoomBar({
        onZoomOut: () => { zoomFactor = clamp((zoomFactor || 1) / 1.25, 0.25, 2.5); paint(); },
        onPreset: (f) => { zoomFactor = f; paint(); },
        onZoomIn: () => { zoomFactor = clamp((zoomFactor || 1) * 1.25, 0.25, 2.5); paint(); },
        onFit: () => { zoomFactor = null; paint(); },
      });
      const stage = el('div', { class: 'studio__stage' }, viewport, zoomBar.el);
      const panel = el('aside', { class: 'studio__panel', 'aria-label': 'Pipeline inspector' });
      const dimFoot = el('span', { class: 'studio__foot-status' });

      const runBtn = button('Run pipeline', runAll, { size: 'sm', variant: 'primary', icon: 'play' });
      const zipBtn = button('Download ZIP', downloadAllZip, { size: 'sm', icon: 'download' });
      const sendBtn = button('Send to tool', sendOutputs, { size: 'sm', icon: 'arrowRight' });
      zipBtn.disabled = true;
      sendBtn.disabled = true;

      function paint() {
        const cur = queue[activeIdx];
        if (!cur) return;
        const preview = runStepsOnImage(cur.image, steps, 720);
        previewCanvas.width = preview.width;
        previewCanvas.height = preview.height;
        previewCanvas.getContext('2d').drawImage(preview, 0, 0);

        const maxW = Math.max(200, viewport.clientWidth - 28);
        const maxH = Math.max(200, Math.min(500, window.innerHeight * 0.58));
        const fitScale = Math.min(1, maxW / preview.width, maxH / preview.height);
        const scale = zoomFactor ?? fitScale;
        previewCanvas.style.width = `${Math.max(1, Math.round(preview.width * scale))}px`;
        previewCanvas.style.height = `${Math.max(1, Math.round(preview.height * scale))}px`;
        zoomBar.setLabel(`${Math.round(scale * 100)}%`);

        const doneCount = queue.filter((q) => q.out).length;
        dimFoot.textContent = `${queue.length} queued · ${doneCount} processed · EXIF metadata stripped on encode`;
      }

      async function runAll() {
        await busy(runBtn, async () => {
          for (const item of queue) {
            const full = runStepsOnImage(item.image, steps, Infinity);
            const blob = await encodeCanvas(full, { format: outputCfg.format, quality: outputCfg.quality / 100 });
            const ext = FORMATS[outputCfg.format].ext;
            item.out = {
              blob,
              name: `${fileStem(item.name)}-pipe.${ext}`,
              width: full.width,
              height: full.height,
            };
          }
          zipBtn.disabled = queue.length === 0;
          sendBtn.disabled = queue.length === 0;
          renderPanel();
          paint();
          toast(`Processed ${queue.length} images through ${steps.filter((s) => s.enabled).length} step(s).`);
        });
      }

      async function downloadAllZip() {
        const ready = queue.filter((q) => q.out);
        if (!ready.length) return;
        if (ready.length === 1) {
          download(ready[0].out.blob, ready[0].out.name);
          return;
        }
        const zipBlob = await createZip(ready.map((r) => ({ path: r.out.name, data: r.out.blob })));
        download(zipBlob, 'batch-pipeline.zip');
      }

      async function sendOutputs() {
        const ready = queue.filter((q) => q.out);
        if (!ready.length) return;
        const { openSendFilesDialog } = await import('../app/chain.js');
        openSendFilesDialog(ready.map((r) => new File([r.out.blob], r.out.name, { type: r.out.blob.type })));
      }

      const recipeMgr = buildPresetManager({
        storageKey: 'getthetools:pipeline-recipes',
        title: 'Saved recipes',
        readCurrent: () => JSON.parse(JSON.stringify({ steps, outputCfg })),
        applyPreset: (saved) => {
          if (Array.isArray(saved.steps)) steps = saved.steps;
          if (saved.outputCfg) Object.assign(outputCfg, saved.outputCfg);
          queue.forEach((q) => { q.out = null; });
          renderPanel();
          paint();
        },
      });

      const railButtons = new Map();
      const rail = el('div', { class: 'studio__rail', role: 'toolbar', 'aria-label': 'Pipeline tools' },
        [
          { id: 'steps', label: 'Pipeline recipe', icon: 'workflow' },
          { id: 'queue', label: 'Queued images', icon: 'image' },
          { id: 'export', label: 'Output settings', icon: 'sliders' },
        ].map((t) => {
          const btn = el('button', {
            type: 'button',
            class: `studio__tool${t.id === activeTab ? ' is-active' : ''}`,
            'aria-label': t.label,
            title: t.label,
            'aria-pressed': String(t.id === activeTab),
            onClick: () => {
              activeTab = t.id;
              for (const [k, node] of railButtons) {
                node.classList.toggle('is-active', k === activeTab);
                node.setAttribute('aria-pressed', String(k === activeTab));
              }
              renderPanel();
            },
          }, icon(t.icon, 18));
          railButtons.set(t.id, btn);
          return btn;
        }));

      function renderStepCard(step, idx) {
        const title = STEP_KINDS.find(([k]) => k === step.kind)?.[1] || step.kind;
        const body = [];
        if (step.kind === 'resize') {
          const wIn = numberInput(step.maxWidth || 1600, {
            min: 64, max: 8000, step: 10,
            onInput: () => { step.maxWidth = Number(wIn.value) || 1600; paint(); },
          });
          body.push(field('Max width (px)', wIn));
        } else if (step.kind === 'crop') {
          body.push(field('Aspect', select(CROP_OPT, step.aspect || '16:9', (v) => { step.aspect = v; paint(); })));
        } else if (step.kind === 'adjust') {
          body.push(
            slider({ label: 'Contrast', min: -60, max: 60, step: 1, value: step.contrast || 0, format: (v) => `${v}`, onInput: (v) => { step.contrast = v; paint(); } }),
            slider({ label: 'Saturation', min: -100, max: 60, step: 1, value: step.saturation || 0, format: (v) => `${v}`, onInput: (v) => { step.saturation = v; paint(); } }),
          );
        } else if (step.kind === 'filter') {
          body.push(
            field('Preset', select(PHOTO_FILTERS.map((f) => [f.id, f.name]), step.filterId || 'cinematic', (v) => { step.filterId = v; paint(); })),
            slider({ label: 'Intensity', min: 0, max: 100, step: 1, value: step.intensity ?? 75, format: (v) => `${v}%`, onInput: (v) => { step.intensity = v; paint(); } }),
          );
        } else if (step.kind === 'watermark') {
          const txtIn = textInput(step.text || '', { onInput: () => { step.text = txtIn.value; paint(); } });
          body.push(
            field('Text', txtIn),
            slider({ label: 'Opacity', min: 10, max: 100, step: 5, value: step.opacity ?? 65, format: (v) => `${v}%`, onInput: (v) => { step.opacity = v; paint(); } }),
          );
        }

        return el('div', { class: 'studio-step-card' },
          el('div', { class: 'studio-step-card__head' },
            checkbox(`${idx + 1}. ${title}`, step.enabled, (on) => { step.enabled = on; paint(); }),
            el('div', { class: 'row' },
              idx > 0 && button('', () => { const [s] = steps.splice(idx, 1); steps.splice(idx - 1, 0, s); renderPanel(); paint(); }, { size: 'sm', icon: 'arrowUp', 'aria-label': 'Move step up' }),
              idx < steps.length - 1 && button('', () => { const [s] = steps.splice(idx, 1); steps.splice(idx + 1, 0, s); renderPanel(); paint(); }, { size: 'sm', icon: 'arrowDown', 'aria-label': 'Move step down' }),
              button('', () => { steps.splice(idx, 1); renderPanel(); paint(); }, { size: 'sm', icon: 'trash', 'aria-label': 'Delete step' }))),
          ...body);
      }

      function renderPanel() {
        panel.replaceChildren();
        if (activeTab === 'steps') {
          let addKind = 'adjust';
          const addSel = select(STEP_KINDS, addKind, (v) => { addKind = v; });
          panel.append(
            el('section', { class: 'studio__section' },
              el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, `Steps (${steps.length})`)),
              el('div', { class: 'studio-preset-form' }, addSel, button('Add step', () => {
                steps.push(defaultStep(addKind));
                queue.forEach((q) => { q.out = null; });
                renderPanel();
                paint();
              }, { size: 'sm', icon: 'plus' })),
              el('div', { class: 'studio-step-list' }, steps.map(renderStepCard))),
            recipeMgr.el,
          );
          recipeMgr.refresh();
          return;
        }

        if (activeTab === 'queue') {
          const rows = queue.map((item, idx) => (
            el('li', { class: `studio-layer${idx === activeIdx ? ' is-selected' : ''}` },
              el('button', { type: 'button', class: 'studio-layer__name', onClick: () => { activeIdx = idx; renderPanel(); paint(); } },
                item.out ? `${item.name} -> ${item.out.width}x${item.out.height} (${formatBytes(item.out.blob.size)})` : `${item.name} (${item.image.width}x${item.image.height})`),
              el('div', { class: 'studio-layer__acts' },
                item.out && button('', () => download(item.out.blob, item.out.name), { size: 'sm', icon: 'download', 'aria-label': `Download ${item.name}` }),
                queue.length > 1 && button('', () => {
                  queue.splice(idx, 1)[0].image.close?.();
                  activeIdx = Math.min(activeIdx, queue.length - 1);
                  renderPanel();
                  paint();
                }, { size: 'sm', icon: 'trash', 'aria-label': `Remove ${item.name}` })))
          ));
          panel.append(el('section', { class: 'studio__section' },
            el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, `Batch queue (${queue.length})`)),
            button('Add images', addImages, { size: 'sm', icon: 'plus' }),
            el('ul', { class: 'studio-layers' }, rows)));
          return;
        }

        const fmtOpts = [['webp', 'WebP'], ['jpeg', 'JPEG'], ['png', 'PNG']];
        panel.append(el('section', { class: 'studio__section' },
          el('div', { class: 'studio__section-head' }, el('span', { class: 'studio__section-title' }, 'Output encoding')),
          field('Format', select(fmtOpts, outputCfg.format, (v) => { outputCfg.format = v; })),
          slider({ label: 'Quality', min: 20, max: 100, step: 2, value: outputCfg.quality, format: (v) => `${v}%`, onInput: (v) => { outputCfg.quality = v; } }),
          el('p', { class: 'field__hint' }, 'Canvas re-encoding removes EXIF/GPS camera metadata from every output file.')));
      }

      async function addImages() {
        const picked = await pickFiles({ accept: 'image/*', multiple: true });
        for (const f of picked) {
          try {
            queue.push({ name: f.name, file: f, image: await loadImage(f), out: null });
          } catch (err) {
            toast(err.message || `Could not open ${f.name}`, 'error');
          }
        }
        renderPanel();
        paint();
      }

      const shell = el('div', { class: 'studio' },
        el('div', { class: 'studio__bar' },
          el('span', { class: 'studio__bar-title' }, 'Batch pipeline'),
          button('Add images', addImages, { size: 'sm', icon: 'plus' }),
          runBtn, zipBtn, sendBtn,
          button('Reset', () => showDropzone(), { size: 'sm', icon: 'folder' })),
        el('div', { class: 'studio__workspace' }, rail, stage, panel),
        el('div', { class: 'studio__foot' }, dimFoot, el('span', null, 'Runs in this browser · nothing uploaded')));

      const ro = new ResizeObserver(() => paint());
      ro.observe(viewport);
      renderPanel();
      paint();

      return {
        el: shell,
        addFiles: async (files) => {
          for (const f of files) {
            try {
              queue.push({ name: f.name, file: f, image: await loadImage(f), out: null });
            } catch (err) {
              toast(err.message || `Could not open ${f.name}`, 'error');
            }
          }
          renderPanel();
          paint();
        },
        destroy() {
          ro.disconnect();
          recipeMgr.cleanup();
          queue.forEach((q) => q.image.close?.());
        },
      };
    }

    async function openFiles(files) {
      const imgs = [];
      for (const f of files) {
        try {
          imgs.push({ name: f.name, file: f, image: await loadImage(f), out: null });
        } catch (err) {
          toast(err.message || `Could not open ${f.name}`, 'error');
        }
      }
      if (!imgs.length) return;
      if (studio) return studio.addFiles(files);
      studio = createWorkspace(imgs);
      view.replaceChildren(studio.el);
    }

    function openExamples() {
      studio?.destroy();
      studio = createWorkspace(makeSampleBatch());
      view.replaceChildren(studio.el);
    }

    function showDropzone() {
      studio?.destroy();
      studio = null;
      const drop = fileDrop({
        accept: 'image/*',
        multiple: true,
        label: 'Drop images for batch pipeline',
        hint: 'Chain resize, aspect crop, tone adjust, filter, and watermark steps once, preview live, and export as ZIP.',
        buttonLabel: 'Choose images',
        onFiles: openFiles,
      });
      drop.el.append(el('div', { class: 'studio__drop-hints' },
        el('span', null, 'or paste images with Ctrl+V'),
        button('Load example batch', openExamples, { size: 'sm' })));
      view.replaceChildren(drop.el);
    }

    pasteCleanup = wireImagePaste((file) => openFiles([file]));
    ctx.onCleanup(() => {
      pasteCleanup?.();
      studio?.destroy();
    });

    if (ctx.files?.length) openFiles(ctx.files);
    else showDropzone();
  },
};
