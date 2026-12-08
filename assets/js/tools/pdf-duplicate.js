import { el } from '../lib/dom.js';
import { getPdfLib, openPdf, pdfBlob, pdfName } from '../lib/pdf.js';
import { pagePicker, pdfDrop } from '../lib/pdfui.js';
import { busy, button, download, field, notice, numberInput, segmented, stack, stats } from '../ui.js';

export default {
  mount(root, ctx) {
    let pdf = null;
    let picker = null;
    const selected = new Set([1]);
    const state = { scope: 'selected', copies: 2, order: 'after-each' };

    const info = el('p', { class: 'muted' });
    const summarySlot = el('div');
    const pickerSlot = el('div');
    const warnSlot = el('div');

    const copiesIn = numberInput(state.copies, {
      min: 2, max: 10, step: 1,
      onInput: () => {
        state.copies = Math.min(10, Math.max(2, Math.round(Number(copiesIn.value) || 2)));
        sync();
      },
    });
    const orderSeg = segmented('dup-order', [
      ['after-each', 'Repeat side by side (1, 1, 2, 2)'],
      ['at-end', 'Collect copies at end (1, 2, 1, 2)'],
    ], state.order, (v) => { state.order = v; sync(); }, { label: 'Copy placement' });
    const scopeSeg = segmented('dup-scope', [
      ['selected', 'Selected pages'],
      ['all', 'All pages'],
    ], state.scope, (v) => {
      state.scope = v;
      pickerSlot.hidden = v !== 'selected';
      sync();
    }, { label: 'Pages to copy' });

    const saveBtn = button('Duplicate pages and download PDF', save, { variant: 'primary', icon: 'download' });
    saveBtn.disabled = true;

    const work = stack(
      info,
      el('div', { class: 'options' },
        scopeSeg,
        field('Total copies per selected page', copiesIn, '2 turns every chosen page into 2 copies; 3 makes 3 copies.'),
        orderSeg),
      summarySlot,
      warnSlot,
      el('div', { class: 'toolbar' },
        button('Select all', () => {
          if (!pdf) return;
          for (let i = 1; i <= pdf.pageCount; i += 1) selected.add(i);
          picker?.paint();
          sync();
        }, { size: 'sm' }),
        button('Clear selection', () => {
          selected.clear();
          picker?.paint();
          sync();
        }, { size: 'sm' })),
      pickerSlot,
      el('div', { class: 'toolbar' }, saveBtn),
    );
    work.hidden = true;

    function buildSequence() {
      if (!pdf) return [];
      const total = pdf.pageCount;
      const picked = state.scope === 'all'
        ? new Set(Array.from({ length: total }, (_, i) => i + 1))
        : selected;
      if (!picked.size) return [];

      const seq = [];
      if (state.order === 'after-each') {
        for (let p = 1; p <= total; p += 1) {
          const reps = picked.has(p) ? state.copies : 1;
          for (let c = 0; c < reps; c += 1) seq.push(p - 1);
        }
      } else {
        for (let p = 1; p <= total; p += 1) seq.push(p - 1);
        const list = [...picked].sort((a, b) => a - b);
        for (let c = 1; c < state.copies; c += 1) {
          for (const p of list) seq.push(p - 1);
        }
      }
      return seq;
    }

    function sync() {
      const seq = buildSequence();
      saveBtn.disabled = !pdf || !seq.length;
      if (!pdf) return;
      summarySlot.replaceChildren(stats([
        ['Original pages', String(pdf.pageCount)],
        ['Result pages', String(seq.length)],
      ]));
    }

    async function load(file) {
      picker?.destroy();
      pdf?.viewer.destroy();
      pdf = null;
      selected.clear();
      selected.add(1);
      work.hidden = false;
      warnSlot.replaceChildren();
      pickerSlot.replaceChildren(el('p', { class: 'busy' }, el('span', { class: 'spinner' }), `Opening ${file.name}…`));
      saveBtn.disabled = true;
      try {
        pdf = await openPdf(file);
        info.textContent = `${pdf.name} (${pdf.pageCount} ${pdf.pageCount === 1 ? 'page' : 'pages'}).`;
        picker = pagePicker(pdf, selected, sync);
        pickerSlot.replaceChildren(picker.el);
        pickerSlot.hidden = state.scope !== 'selected';
        sync();
      } catch (err) {
        pickerSlot.replaceChildren();
        warnSlot.replaceChildren(notice(err.message, 'error'));
      }
    }

    async function save() {
      const seq = buildSequence();
      if (!pdf || !seq.length) return;
      await busy(saveBtn, async () => {
        const PDFLib = await getPdfLib();
        const bytes = new Uint8Array(await pdf.file.arrayBuffer());
        const srcDoc = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
        const outDoc = await PDFLib.PDFDocument.create();
        const copied = await outDoc.copyPages(srcDoc, seq);
        for (const page of copied) outDoc.addPage(page);
        download(await pdfBlob(outDoc), pdfName(pdf.name, 'duplicated'));
      });
    }

    ctx.onCleanup(() => {
      picker?.destroy();
      pdf?.viewer.destroy();
    });

    const drop = pdfDrop(([file]) => load(file), { multiple: false, label: 'Drop a PDF here to duplicate pages' });
    root.append(stack(drop.el, work));
    if (ctx.files.length) load(ctx.files[0]);
  },
};
