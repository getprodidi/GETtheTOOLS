import { el } from '../lib/dom.js';
import { niceScale, numericValues, toNumber } from '../lib/batch-12-csv.js';
import { readTable } from '../lib/batch-12-csvui.js';
import { canvasToBlob } from '../lib/imaging.js';
import { button, download, field, openTextButton, select, stack, textarea } from '../ui.js';

const SAMPLE = `Month,Revenue,Expenses
Jan,12400,8200
Feb,14900,8900
Mar,16200,9100
Apr,15800,9400
May,19400,10200
Jun,22100,11000`;

const PALETTE = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899'];

export default {
  mount(root, ctx) {
    let headers = [];
    let rows = [];
    const input = textarea({ value: ctx.text || SAMPLE, rows: 7, mono: true, placeholder: 'Paste CSV table', 'aria-label': 'CSV table data', onInput: parseAndSync });

    const typeSel = select([['bar', 'Bar chart'], ['line', 'Line chart'], ['pie', 'Pie chart'], ['histogram', 'Histogram (numeric distribution)']], 'bar', draw);
    const labelColSel = select([], '0', draw);
    const valColSel = select([], '1', draw);
    const themeSel = select([['dark', 'Dark card canvas'], ['light', 'Light paper canvas']], 'dark', draw);

    const canvas = el('canvas', { class: 'preview-canvas', width: 840, height: 440 });
    const stage = el('div', { class: 'preview-stage' }, canvas);
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const saveBtn = button('Download PNG', async () => download(await canvasToBlob(canvas, 'image/png', 1), 'csv-chart.png'), { variant: 'primary', icon: 'download' });

    function parseAndSync() {
      const raw = input.value.trim();
      if (!raw) {
        headers = []; rows = [];
        labelColSel.replaceChildren(); valColSel.replaceChildren();
        stage.hidden = true; saveBtn.disabled = true;
        return;
      }
      const parsed = readTable(raw, { delimiter: 'auto', header: true });
      headers = parsed.headers;
      rows = parsed.rows;
      const oldL = labelColSel.value;
      const oldV = valColSel.value;
      labelColSel.replaceChildren(...headers.map((h, i) => el('option', { value: String(i) }, h || `Column ${i + 1}`)));
      valColSel.replaceChildren(...headers.map((h, i) => el('option', { value: String(i) }, h || `Column ${i + 1}`)));
      labelColSel.value = oldL && Number(oldL) < headers.length ? oldL : '0';
      const firstNumCol = headers.findIndex((_, i) => numericValues(rows.map((r) => r[i])).length > 0);
      valColSel.value = oldV && Number(oldV) < headers.length ? oldV : String(firstNumCol >= 0 ? firstNumCol : Math.min(1, headers.length - 1));
      draw();
    }

    function draw() {
      if (!rows.length || !headers.length) return;
      const li = Number(labelColSel.value) || 0;
      const vi = Number(valColSel.value) || 0;
      const dark = themeSel.value === 'dark';
      const bg = dark ? '#111113' : '#ffffff';
      const fg = dark ? '#e4e4e7' : '#18181b';
      const gridCol = dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)';

      const W = 840, H = 440;
      canvas.width = W; canvas.height = H;
      const c = canvas.getContext('2d');
      c.fillStyle = bg;
      c.fillRect(0, 0, W, H);

      const vals = rows.map((r) => toNumber(r[vi]) ?? 0).slice(0, 30);
      const labels = rows.map((r, i) => String(r[li] || `#${i + 1}`)).slice(0, 30);
      if (!vals.length) {
        status.textContent = 'No rows to plot.';
        return;
      }

      const kind = typeSel.value;
      if (kind === 'pie') {
        const sum = vals.filter((v) => v > 0).reduce((a, b) => a + b, 0);
        if (sum <= 0) {
          status.textContent = 'Pie charts need positive numbers in the selected value column.';
          status.className = 'tool-status is-error';
          return;
        }
        let ang = -Math.PI / 2;
        const cx = 240, cy = H / 2, rad = 155;
        vals.forEach((v, i) => {
          if (v <= 0) return;
          const slice = (v / sum) * Math.PI * 2;
          c.fillStyle = PALETTE[i % PALETTE.length];
          c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, rad, ang, ang + slice); c.closePath(); c.fill();
          ang += slice;
        });
        c.font = '13px sans-serif'; c.textBaseline = 'middle';
        vals.slice(0, 12).forEach((v, i) => {
          if (v <= 0) return;
          const ly = 54 + i * 28;
          c.fillStyle = PALETTE[i % PALETTE.length];
          c.fillRect(450, ly - 6, 12, 12);
          c.fillStyle = fg;
          c.fillText(`${labels[i].slice(0, 22)} (${((v / sum) * 100).toFixed(1)}%)`, 470, ly);
        });
        stage.hidden = false; saveBtn.disabled = false;
        status.textContent = `Plotted ${vals.length} segments from "${headers[vi]}".`;
        status.className = 'tool-status is-ok';
        return;
      }

      let plotLabels = labels;
      let plotVals = vals;
      if (kind === 'histogram') {
        const nums = numericValues(rows.map((r) => r[vi]));
        if (!nums.length) {
          status.textContent = 'Select a numeric column for histogram binning.';
          status.className = 'tool-status is-error';
          return;
        }
        const minV = Math.min(...nums);
        const maxV = Math.max(...nums);
        const bins = Math.min(10, Math.max(3, Math.ceil(Math.sqrt(nums.length))));
        const span = Math.max(1e-6, maxV - minV);
        const step = span / bins;
        plotVals = Array(bins).fill(0);
        plotLabels = Array.from({ length: bins }, (_, b) => `${Number((minV + b * step).toFixed(1))}`);
        for (const n of nums) {
          const bi = Math.min(bins - 1, Math.floor((n - minV) / step));
          plotVals[bi] += 1;
        }
      }

      const pad = { l: 74, r: 28, t: 36, b: 64 };
      const cw = W - pad.l - pad.r;
      const ch = H - pad.t - pad.b;
      const scale = niceScale(Math.min(0, ...plotVals), Math.max(1, ...plotVals), 5);
      const yOf = (v) => pad.t + ch - ((v - scale.min) / Math.max(1e-9, scale.max - scale.min)) * ch;

      c.strokeStyle = gridCol; c.lineWidth = 1;
      c.font = '12px monospace'; c.fillStyle = fg; c.textAlign = 'right'; c.textBaseline = 'middle';
      for (const tick of scale.ticks) {
        const y = yOf(tick);
        c.beginPath(); c.moveTo(pad.l, y); c.lineTo(W - pad.r, y); c.stroke();
        c.fillText(String(tick), pad.l - 10, y);
      }

      const zeroY = yOf(Math.max(scale.min, Math.min(scale.max, 0)));
      if (kind === 'bar' || kind === 'histogram') {
        const slot = cw / plotVals.length;
        const barW = Math.max(4, slot * 0.68);
        c.fillStyle = PALETTE[0];
        plotVals.forEach((v, i) => {
          const x = pad.l + i * slot + (slot - barW) / 2;
          const y = yOf(v);
          c.fillRect(x, Math.min(y, zeroY), barW, Math.max(1, Math.abs(zeroY - y)));
        });
      } else if (kind === 'line') {
        c.strokeStyle = PALETTE[1]; c.lineWidth = 3;
        c.beginPath();
        plotVals.forEach((v, i) => {
          const x = pad.l + (plotVals.length === 1 ? cw / 2 : (i / (plotVals.length - 1)) * cw);
          const y = yOf(v);
          if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
        });
        c.stroke();
        c.fillStyle = PALETTE[1];
        plotVals.forEach((v, i) => {
          const x = pad.l + (plotVals.length === 1 ? cw / 2 : (i / (plotVals.length - 1)) * cw);
          c.beginPath(); c.arc(x, yOf(v), 4.5, 0, Math.PI * 2); c.fill();
        });
      }

      c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'top'; c.font = '11px sans-serif';
      const stepLabel = Math.max(1, Math.ceil(plotLabels.length / 10));
      plotLabels.forEach((lbl, i) => {
        if (i % stepLabel !== 0) return;
        const x = kind === 'line'
          ? pad.l + (plotVals.length === 1 ? cw / 2 : (i / (plotVals.length - 1)) * cw)
          : pad.l + (i + 0.5) * (cw / plotLabels.length);
        c.fillText(lbl.slice(0, 14), x, H - pad.b + 12);
      });

      stage.hidden = false; saveBtn.disabled = false;
      status.textContent = `Rendered ${kind} from ${plotVals.length} points.`;
      status.className = 'tool-status is-ok';
    }

    root.append(stack(
      input,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Chart series'),
        el('div', { class: 'grid-2' }, field('Chart type', typeSel), field('Canvas style', themeSel)),
        el('div', { class: 'grid-2' }, field('Category / X column', labelColSel), field('Numeric value column', valColSel))),
      el('div', { class: 'toolbar' },
        saveBtn,
        openTextButton((t) => { input.value = t; parseAndSync(); }, { accept: '.csv,.tsv,.txt,text/*' }),
        button('Load example', () => { input.value = SAMPLE; parseAndSync(); })),
      status,
      stage,
    ));

    if (ctx.files?.[0]) ctx.files[0].text().then((t) => { input.value = t; parseAndSync(); });
    else parseAndSync();
  },
};
