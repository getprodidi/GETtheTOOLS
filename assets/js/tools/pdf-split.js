import { el } from '../lib/dom.js';
import { getPdfLib, openPdf, pdfBlob, pdfName } from '../lib/pdf.js';
import { pagePicker, pdfDrop } from '../lib/pdfui.js';
import { createZip } from '../lib/zip.js';
import { button, busy, checkbox, download, field, notice, numberInput, segmented, stack, textInput, toast } from '../ui.js';

/** "1-3, 5, 8-10" becomes [[1,2,3], [5], [8,9,10]]. */
function parseRanges(text, pageCount) {
  const groups = [];
  for (const token of text.split(/[,;]+/).map((part) => part.trim()).filter(Boolean)) {
    const match = token.match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!match) throw new Error(`"${token}" is not a page number or range.`);
    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : start;
    if (start < 1 || end > pageCount || start > end) throw new Error(`"${token}" is outside pages 1 to ${pageCount}.`);
    groups.push(Array.from({ length: end - start + 1 }, (_, index) => start + index));
  }
  if (!groups.length) throw new Error('Enter at least one page or range.');
  return groups;
}

/** Divides 1..total into parts of near-equal size. */
function equalParts(total, parts) {
  const count = Math.max(1, Math.min(parts, total));
  const base = Math.floor(total / count);
  const extra = total % count;
  const groups = [];
  let start = 1;
  for (let index = 0; index < count; index += 1) {
    const length = base + (index < extra ? 1 : 0);
    groups.push(Array.from({ length }, (_, offset) => start + offset));
    start += length;
  }
  return groups;
}

const rangeLabel = (pages) => (pages.length === 1 ? `page-${pages[0]}` : `pages-${pages[0]}-${pages[pages.length - 1]}`);

export default {
  mount(root, ctx) {
    const state = { pdf: null, mode: 'pick', selected: new Set([1]), separate: false };
    const work = stack();
    work.hidden = true;
    const pickerSlot = el('div');
    const rangeInput = textInput('1-1');
    const partsInput = numberInput(2, { min: 2, max: 2, step: 1 });
    const separateToggle = checkbox('One PDF per selected page', false, (on) => {
      state.separate = on;
      sync();
    });
    const split = button('Split PDF', run, { variant: 'primary', icon: 'scissors' });
    const slots = {
      pick: el('div', { class: 'stack' }, separateToggle, pickerSlot),
      ranges: field('Page ranges', rangeInput, 'Separate ranges with commas, for example 1-3, 5, 8-10. Each range becomes its own PDF.'),
      parts: field('Number of parts', partsInput),
    };
    let picker = null;

    // The pages each output file will contain, or [] when the current settings are not usable yet.
    const groups = () => {
      const pdf = state.pdf;
      if (!pdf) return [];
      if (state.mode === 'pick') {
        const pages = [...state.selected].sort((a, b) => a - b);
        return state.separate ? pages.map((number) => [number]) : (pages.length ? [pages] : []);
      }
      if (state.mode === 'ranges') {
        try {
          return parseRanges(rangeInput.value, pdf.pageCount);
        } catch {
          return [];
        }
      }
      return equalParts(pdf.pageCount, Math.max(2, Math.round(Number(partsInput.value) || 2)));
    };

    const sync = () => {
      for (const [mode, slot] of Object.entries(slots)) slot.hidden = mode !== state.mode;
      split.disabled = !state.pdf || !groups().length;
    };

    const load = async (file) => {
      picker?.destroy();
      state.pdf?.viewer.destroy();
      state.pdf = null;
      state.selected = new Set([1]);
      work.hidden = false;
      pickerSlot.replaceChildren(el('p', { class: 'busy' }, el('span', { class: 'spinner' }), `Opening ${file.name}…`));
      sync();
      try {
        state.pdf = await openPdf(file);
      } catch (err) {
        pickerSlot.replaceChildren(notice(err.message, 'error'));
        return;
      }
      picker = pagePicker(state.pdf, state.selected, sync);
      pickerSlot.replaceChildren(picker.el);
      rangeInput.value = `1-${Math.ceil(state.pdf.pageCount / 2)}`;
      partsInput.max = String(state.pdf.pageCount);
      sync();
    };

    async function run() {
      await busy(split, async () => {
        const pdf = state.pdf;
        let pages;
        try {
          pages = state.mode === 'ranges' ? parseRanges(rangeInput.value, pdf.pageCount) : groups();
        } catch (err) {
          toast(err.message, 'error');
          return;
        }
        if (!pages.length) {
          toast('Choose at least one page.', 'error');
          return;
        }
        const PDFLib = await getPdfLib();
        const stem = pdf.name.replace(/\.pdf$/i, '');
        const outputs = [];
        for (const group of pages) {
          const document = await PDFLib.PDFDocument.create();
          const copied = await document.copyPages(pdf.reader, group.map((number) => number - 1));
          copied.forEach((page) => document.addPage(page));
          outputs.push({ group, blob: await pdfBlob(document) });
        }
        if (outputs.length === 1) {
          download(outputs[0].blob, pdfName(pdf.name, outputs[0].group.length === 1 ? `page-${outputs[0].group[0]}` : `${outputs[0].group.length}-pages`));
          return;
        }
        const archive = await createZip(outputs.map((item, index) => ({
          path: `${stem}-${state.mode === 'parts' ? `part-${index + 1}` : rangeLabel(item.group)}.pdf`,
          data: item.blob,
        })));
        download(archive, `${stem}-split.zip`);
      });
      sync();
    }

    rangeInput.addEventListener('input', sync);
    partsInput.addEventListener('input', sync);
    const modeSwitch = segmented('split-mode', [['pick', 'Pick pages'], ['ranges', 'Type ranges'], ['parts', 'Equal parts']], state.mode, (value) => {
      state.mode = value;
      sync();
    }, { label: 'How should the file be split?' });

    const drop = pdfDrop(([file]) => load(file), { multiple: false, label: 'Drop a PDF here' });
    work.append(modeSwitch, slots.pick, slots.ranges, slots.parts, split);
    root.append(stack(drop.el, work));
    ctx.onCleanup(() => {
      picker?.destroy();
      state.pdf?.viewer.destroy();
    });
    if (ctx.files.length) load(ctx.files[0]);
  },
};
