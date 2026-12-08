import { openSendFilesDialog } from '../app/chain.js';
import { el } from '../lib/dom.js';
import { fileStem, formatBytes } from '../lib/format.js';
import { FORMATS, encodeCanvas, makeCanvas } from '../lib/imaging.js';
import { getPdfJs } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { createZip } from '../lib/zip.js';
import { busy, button, download, field, notice, select, slider, stack, stats } from '../ui.js';

function drawPdfImageObject(obj, ImageKind) {
  if (!obj) return null;
  if (obj.bitmap) {
    const canvas = makeCanvas(obj.bitmap.width, obj.bitmap.height);
    canvas.getContext('2d').drawImage(obj.bitmap, 0, 0);
    return canvas;
  }
  const { width, height, data, kind } = obj;
  if (!width || !height || !data) return null;
  const canvas = makeCanvas(width, height);
  const ctx2d = canvas.getContext('2d');
  const rgba = new Uint8ClampedArray(width * height * 4);

  if (kind === ImageKind.RGBA_32BPP || data.length === width * height * 4) {
    rgba.set(data);
  } else if (kind === ImageKind.RGB_24BPP || data.length === width * height * 3) {
    for (let s = 0, d = 0; d < rgba.length; s += 3, d += 4) {
      rgba[d] = data[s];
      rgba[d + 1] = data[s + 1];
      rgba[d + 2] = data[s + 2];
      rgba[d + 3] = 255;
    }
  } else if (kind === ImageKind.GRAYSCALE_1BPP) {
    const rowBytes = Math.ceil(width / 8);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const bit = (data[y * rowBytes + (x >> 3)] >> (7 - (x & 7))) & 1;
        const v = bit ? 255 : 0;
        const d = (y * width + x) * 4;
        rgba[d] = v; rgba[d + 1] = v; rgba[d + 2] = v; rgba[d + 3] = 255;
      }
    }
  } else {
    return null;
  }

  ctx2d.putImageData(new ImageData(rgba, width, height), 0, 0);
  return canvas;
}

function resolveObj(store, name) {
  return new Promise((resolve) => {
    try {
      if (store.has(name)) {
        resolve(store.get(name));
        return;
      }
      const timer = setTimeout(() => resolve(null), 1500);
      store.get(name, (obj) => {
        clearTimeout(timer);
        resolve(obj);
      });
    } catch {
      resolve(null);
    }
  });
}

export default {
  mount(root, ctx) {
    let viewer = null;
    let fileName = 'document';
    const rawImages = [];
    const outputItems = [];
    const state = { format: 'png', minSide: 32 };

    const info = el('p', { class: 'muted' });
    const summarySlot = el('div');
    const warnSlot = el('div');
    const grid = el('div', { class: 'frame-grid' });

    const fmtSel = select([['png', 'PNG'], ['jpeg', 'JPEG']], state.format, (v) => { state.format = v; rebuildExports(); });
    const minSlider = slider({ label: 'Ignore smaller than', min: 0, max: 256, step: 16, value: state.minSide, format: (v) => `${v} px`, onInput: (v) => { state.minSide = v; rebuildExports(); } });
    const zipBtn = button('Download images (ZIP)', saveAll, { variant: 'primary', icon: 'download' });
    const sendBtn = button('Send to tool', sendAll, { icon: 'arrowRight' });
    zipBtn.disabled = true;
    sendBtn.disabled = true;

    const work = stack(
      info,
      el('div', { class: 'options' },
        el('div', { class: 'grid-2' }, field('Output format', fmtSel), minSlider)),
      summarySlot,
      warnSlot,
      el('div', { class: 'toolbar' }, zipBtn, sendBtn),
      grid,
    );
    work.hidden = true;

    function clearUrls() {
      for (const item of outputItems) URL.revokeObjectURL(item.url);
      outputItems.length = 0;
    }

    async function rebuildExports() {
      clearUrls();
      const kept = rawImages.filter((item) => item.width >= state.minSide && item.height >= state.minSide);
      const ext = FORMATS[state.format]?.ext || 'png';
      for (let i = 0; i < kept.length; i += 1) {
        const src = kept[i];
        const blob = await encodeCanvas(src.canvas, { format: state.format, quality: 0.92 });
        const path = `${fileStem(fileName)}-p${src.page}-${i + 1}.${ext}`;
        outputItems.push({ path, width: src.width, height: src.height, blob, url: URL.createObjectURL(blob) });
      }
      grid.replaceChildren(...outputItems.map((item) => (
        el('div', { class: 'frame-card' },
          el('img', { src: item.url, alt: item.path }),
          el('div', { class: 'row', style: { justifyContent: 'space-between' } },
            el('span', { class: 'field__hint' }, `${item.width}×${item.height} (${formatBytes(item.blob.size)})`),
            button('', () => download(item.blob, item.path), { size: 'sm', icon: 'download', title: 'Download image', 'aria-label': `Download ${item.path}` })))
      )));
      zipBtn.disabled = outputItems.length === 0;
      sendBtn.disabled = outputItems.length === 0;
      zipBtn.textContent = outputItems.length === 1 ? 'Download image' : `Download ${outputItems.length} images (ZIP)`;
    }

    async function load(file) {
      await viewer?.destroy();
      clearUrls();
      rawImages.length = 0;
      work.hidden = false;
      warnSlot.replaceChildren();
      summarySlot.replaceChildren();
      grid.replaceChildren(el('p', { class: 'busy' }, el('span', { class: 'spinner' }), `Scanning ${file.name} for embedded images…`));
      zipBtn.disabled = true;
      sendBtn.disabled = true;

      try {
        const pdfjs = await getPdfJs();
        const bytes = new Uint8Array(await file.arrayBuffer());
        viewer = await pdfjs.getDocument({ data: bytes }).promise;
        fileName = file.name;
        const seenNames = new Set();
        let skipped = 0;

        for (let pageNum = 1; pageNum <= viewer.numPages; pageNum += 1) {
          const page = await viewer.getPage(pageNum);
          // Render at minimal scale onto a scratch canvas so PDF.js decodes page image XObjects cleanly.
          const scratch = document.createElement('canvas');
          scratch.width = 64;
          scratch.height = 64;
          await page.render({ canvasContext: scratch.getContext('2d'), viewport: page.getViewport({ scale: 0.2 }) }).promise;

          const ops = await page.getOperatorList();
          const { OPS, ImageKind } = pdfjs;
          for (let i = 0; i < ops.fnArray.length; i += 1) {
            const fn = ops.fnArray[i];
            if (fn === OPS.paintImageMaskXObject || fn === OPS.paintImageMaskXObjectGroup || fn === OPS.paintImageMaskXObjectRepeat || fn === OPS.paintSolidColorImageMask) {
              skipped += 1;
              continue;
            }
            if (fn === OPS.paintInlineImageXObject) {
              const canvas = drawPdfImageObject(ops.argsArray[i][0], ImageKind);
              if (canvas) rawImages.push({ page: pageNum, width: canvas.width, height: canvas.height, canvas });
              else skipped += 1;
              continue;
            }
            if (fn !== OPS.paintImageXObject && fn !== OPS.paintImageXObjectRepeat) continue;
            const objName = ops.argsArray[i][0];
            if (typeof objName !== 'string' || seenNames.has(objName)) continue;
            seenNames.add(objName);

            const store = objName.startsWith('g_') ? page.commonObjs : page.objs;
            const imgObj = await resolveObj(store, objName);
            const canvas = drawPdfImageObject(imgObj, ImageKind);
            if (canvas) rawImages.push({ page: pageNum, width: canvas.width, height: canvas.height, canvas });
            else skipped += 1;
          }
        }

        info.textContent = `${file.name} (${viewer.numPages} pages).`;
        summarySlot.replaceChildren(stats([
          ['Embedded images', String(rawImages.length)],
          ['Skipped masks/unsupported', String(skipped)],
        ]));

        if (!rawImages.length) {
          grid.replaceChildren();
          warnSlot.replaceChildren(notice('No embedded raster images were found in this PDF (drawings or text may be vector paths).', 'info'));
          return;
        }
        await rebuildExports();
      } catch (err) {
        grid.replaceChildren();
        warnSlot.replaceChildren(notice(err.message || `${file.name} could not be read.`, 'error'));
      }
    }

    async function saveAll() {
      if (!outputItems.length) return;
      if (outputItems.length === 1) {
        download(outputItems[0].blob, outputItems[0].path);
        return;
      }
      await busy(zipBtn, async () => {
        const archive = await createZip(outputItems.map((it) => ({ path: it.path, data: it.blob })));
        download(archive, `${fileStem(fileName)}-embedded-images.zip`);
      });
    }

    function sendAll() {
      if (!outputItems.length) return;
      openSendFilesDialog(outputItems.map((it) => new File([it.blob], it.path, { type: it.blob.type || 'image/png' })));
    }

    ctx.onCleanup(() => {
      clearUrls();
      viewer?.destroy();
    });

    const drop = pdfDrop(([file]) => load(file), { multiple: false, label: 'Drop a PDF here to extract embedded pictures' });
    root.append(stack(drop.el, work));
    if (ctx.files.length) load(ctx.files[0]);
  },
};
