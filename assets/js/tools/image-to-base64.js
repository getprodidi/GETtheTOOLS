import { el } from '../lib/dom.js';
import { readDataURL } from '../lib/files.js';
import { fileStem, formatBytes } from '../lib/format.js';
import { loadImage } from '../lib/imaging.js';
import { field, fileDrop, resultActions, segmented, stack, stats, textarea, toast } from '../ui.js';

export default {
  mount(root, ctx) {
    let format = 'data-uri';
    let current = null;

    const previewImg = el('img', { alt: 'Preview', style: { maxHeight: '220px', width: 'auto', borderRadius: '6px', border: '1px solid var(--line)' } });
    const summary = el('div');
    const output = textarea({ readOnly: true, rows: 9, class: 'textarea textarea--output textarea--mono', 'aria-label': 'Base64 output' });
    const actions = resultActions({
      getText: () => output.value,
      filename: () => `${current ? fileStem(current.file.name) : 'image'}-base64.txt`,
    });
    const workspace = stack(
      previewImg,
      summary,
      segmented('img-b64-format', [
        ['data-uri', 'Data URI'],
        ['raw', 'Raw Base64'],
        ['html', 'HTML <img>'],
        ['css', 'CSS url()'],
      ], format, (v) => { format = v; renderOutput(); }, { label: 'Output format' }),
      field('Encoded output', output),
      actions.el,
    );
    workspace.hidden = true;

    function renderOutput() {
      if (!current) {
        output.value = '';
        actions.sync();
        return;
      }
      const { dataUrl, base64, dims, file } = current;
      if (format === 'raw') output.value = base64;
      else if (format === 'html') {
        const sizeAttrs = dims ? ` width="${dims.width}" height="${dims.height}"` : '';
        output.value = `<img src="${dataUrl}" alt="${file.name.replace(/"/g, '&quot;')}"${sizeAttrs}>`;
      } else if (format === 'css') {
        output.value = `background-image: url("${dataUrl}");`;
      } else {
        output.value = dataUrl;
      }
      actions.sync();
    }

    async function openFile(file) {
      try {
        const dataUrl = await readDataURL(file);
        const comma = dataUrl.indexOf(',');
        const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
        let dims = null;
        try {
          const decoded = await loadImage(file);
          dims = { width: decoded.width, height: decoded.height };
          decoded.close();
        } catch {
          // Some formats (e.g. ICO) may still Data-URI encode even if dimensions cannot be read.
        }
        current = { file, dataUrl, base64, dims };
        previewImg.src = dataUrl;
        summary.replaceChildren(stats([
          ['File size', formatBytes(file.size)],
          ['Dimensions', dims ? `${dims.width} × ${dims.height}` : 'Unknown'],
          ['Output length', `${dataUrl.length.toLocaleString('en-US')} chars`],
        ]));
        workspace.hidden = false;
        renderOutput();
      } catch (err) {
        toast(err.message || 'Could not read that image.', 'error');
      }
    }

    const drop = fileDrop({
      accept: 'image/*',
      multiple: false,
      label: 'Drop an image here',
      hint: 'Converts PNG, JPEG, WebP, GIF or SVG into a Base64 string or Data URI.',
      buttonLabel: 'Choose an image',
      onFiles: ([file]) => openFile(file),
    });

    root.append(stack(drop.el, workspace));
    if (ctx.files.length) openFile(ctx.files[0]);
  },
};
