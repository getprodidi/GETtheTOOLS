import { el } from '../lib/dom.js';
import { formatBytes } from '../lib/format.js';
import { gcd } from '../lib/calc.js';
import { loadImage } from '../lib/imaging.js';
import { toCSV } from '../lib/csv.js';
import { button, downloadText, fileDrop, stack, stats, table } from '../ui.js';

export default {
  mount(root, ctx) {
    let rows = [];
    const statSlot = el('div');
    const tableSlot = el('div');
    const csvBtn = button('Download CSV report', () => {
      if (!rows.length) return;
      const csvText = toCSV(['File', 'Width', 'Height', 'Aspect', 'Megapixels', 'Orientation', 'Transparency', 'Size bytes'], rows.map((r) => r.csv));
      downloadText(csvText, 'image-dimensions.csv', 'text/csv;charset=utf-8');
    }, { variant: 'primary', icon: 'download' });
    const clearBtn = button('Clear', () => { rows = []; paint(); });
    csvBtn.disabled = clearBtn.disabled = true;

    function detectTransparency(bitmap) {
      const w = Math.min(128, bitmap.width);
      const h = Math.min(128, bitmap.height);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const ctxC = c.getContext('2d');
      ctxC.drawImage(bitmap.source ?? bitmap, 0, 0, w, h);
      const d = ctxC.getImageData(0, 0, w, h).data;
      for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true;
      return false;
    }

    function paint() {
      csvBtn.disabled = clearBtn.disabled = !rows.length;
      if (!rows.length) {
        statSlot.replaceChildren();
        tableSlot.replaceChildren();
        return;
      }
      const totalBytes = rows.reduce((s, r) => s + r.size, 0);
      statSlot.replaceChildren(stats([
        ['Images', String(rows.length)],
        ['Total size', formatBytes(totalBytes)],
        ['With transparency', String(rows.filter((r) => r.alpha).length)],
      ]));
      tableSlot.replaceChildren(table(
        ['File', 'Dimensions', 'Aspect', 'Megapixels', 'Orientation', 'Alpha', 'File size'],
        rows.map((r) => [r.name, `${r.w} × ${r.h}`, r.aspect, r.mp, r.orient, r.alpha ? 'Yes' : 'No', formatBytes(r.size)]),
      ));
    }

    async function inspectFiles(files) {
      for (const file of files) {
        const bitmap = await loadImage(file);
        const g = gcd(bitmap.width, bitmap.height) || 1;
        const aspect = `${bitmap.width / g}:${bitmap.height / g}`;
        const mp = `${((bitmap.width * bitmap.height) / 1e6).toFixed(2)} MP`;
        const orient = bitmap.width > bitmap.height ? 'Landscape' : bitmap.width < bitmap.height ? 'Portrait' : 'Square';
        const alpha = detectTransparency(bitmap);
        bitmap.close();
        rows.push({
          name: file.name, w: bitmap.width, h: bitmap.height, aspect, mp, orient, alpha, size: file.size,
          csv: [file.name, bitmap.width, bitmap.height, aspect, mp, orient, alpha ? 'yes' : 'no', file.size],
        });
      }
      paint();
    }

    const drop = fileDrop({ accept: 'image/*', multiple: true, label: 'Drop images to inspect dimensions and aspect ratios', onFiles: inspectFiles });
    root.append(stack(drop.el, el('div', { class: 'toolbar' }, csvBtn, clearBtn), statSlot, tableSlot));
    if (ctx.files?.length) inspectFiles(ctx.files);
  },
};
