import { el } from '../lib/dom.js';
import { fileStem } from '../lib/format.js';
import { FORMATS, encodeCanvas, supportsWebp } from '../lib/imaging.js';
import { openPdf, renderPage } from '../lib/pdf.js';
import { pagePicker, pdfDrop } from '../lib/pdfui.js';
import { createZip } from '../lib/zip.js';
import { button, busy, download, field, notice, segmented, select, slider, stack } from '../ui.js';

export default {
  mount(root, ctx) {
    let pdf = null;
    let picker = null;
    const state = { format: 'png', scale: 2, quality: 88, scope: 'all' };
    const selected = new Set([1]);

    const info = el('p', { class: 'muted' });
    const pickerSlot = el('div');
    const progress = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const exportBtn = button('Convert to images', run, { variant: 'primary', icon: 'download' });

    const qualitySlider = slider({
      label: 'Quality', min: 30, max: 100, step: 1, value: state.quality,
      format: (v) => `${v}%`,
      onInput: (v) => { state.quality = v; },
    });
    qualitySlider.hidden = state.format === 'png';

    const formatSel = select(
      [['png', 'PNG'], ['jpeg', 'JPEG'], ...(supportsWebp() ? [['webp', 'WebP']] : [])],
      state.format,
      (v) => {
        state.format = v;
        qualitySlider.hidden = v === 'png';
      },
    );

    const scaleSlider = slider({
      label: 'Resolution', min: 1, max: 3, step: 0.5, value: state.scale,
      format: (v) => `${Math.round(v * 72)} dpi (${v}×)`,
      onInput: (v) => { state.scale = v; },
    });

    const work = stack(
      info,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Output'),
        el('div', { class: 'grid-2' }, field('Image format', formatSel), qualitySlider),
        scaleSlider,
        segmented('pdf-img-scope', [['all', 'All pages'], ['pick', 'Pick pages']], state.scope, (v) => {
          state.scope = v;
          sync();
        }, { label: 'Pages' })),
      pickerSlot,
      progress,
      el('div', { class: 'toolbar' }, exportBtn),
    );
    work.hidden = true;

    function targetPages() {
      if (!pdf) return [];
      if (state.scope === 'all') return Array.from({ length: pdf.pageCount }, (_, i) => i + 1);
      return [...selected].sort((a, b) => a - b);
    }

    function sync() {
      pickerSlot.hidden = state.scope !== 'pick';
      const pages = targetPages();
      exportBtn.disabled = !pdf || !pages.length;
      if (pdf) {
        exportBtn.textContent = pages.length === 1 ? `Download page ${pages[0]} as ${FORMATS[state.format].label}` : `Convert ${pages.length} pages`;
      }
    }

    async function load(file) {
      picker?.destroy();
      pdf?.viewer.destroy();
      pdf = null;
      selected.clear();
      selected.add(1);
      work.hidden = false;
      progress.textContent = `Opening ${file.name}…`;
      info.textContent = '';
      pickerSlot.replaceChildren();
      exportBtn.disabled = true;
      try {
        pdf = await openPdf(file);
      } catch (err) {
        progress.textContent = '';
        pickerSlot.hidden = false;
        pickerSlot.replaceChildren(notice(err.message, 'error'));
        return;
      }
      progress.textContent = '';
      info.textContent = `${pdf.name} · ${pdf.pageCount} ${pdf.pageCount === 1 ? 'page' : 'pages'}.`;
      picker = pagePicker(pdf, selected, sync);
      pickerSlot.replaceChildren(picker.el);
      sync();
    }

    async function run() {
      const pages = targetPages();
      if (!pdf || !pages.length) return;
      await busy(exportBtn, async () => {
        const ext = FORMATS[state.format].ext;
        const stem = fileStem(pdf.name);
        const padWidth = String(pdf.pageCount).length;
        const outputs = [];
        for (let i = 0; i < pages.length; i += 1) {
          const pageNumber = pages[i];
          progress.textContent = `Rendering page ${i + 1} of ${pages.length}…`;
          const canvas = await renderPage(pdf, pageNumber, { scale: state.scale });
          const blob = await encodeCanvas(canvas, { format: state.format, quality: state.quality / 100 });
          outputs.push({
            path: `${stem}-page-${String(pageNumber).padStart(padWidth, '0')}.${ext}`,
            blob,
          });
        }
        progress.textContent = '';
        if (outputs.length === 1) {
          download(outputs[0].blob, outputs[0].path);
        } else {
          const zip = await createZip(outputs.map((item) => ({ path: item.path, data: item.blob })));
          download(zip, `${stem}-images.zip`);
        }
      });
      sync();
    }

    const drop = pdfDrop(([file]) => load(file), { multiple: false, label: 'Drop a PDF here to export pages as images' });
    root.append(stack(drop.el, work));
    ctx.onCleanup(() => {
      picker?.destroy();
      pdf?.viewer.destroy();
    });
    if (ctx.files.length) load(ctx.files[0]);
  },
};
