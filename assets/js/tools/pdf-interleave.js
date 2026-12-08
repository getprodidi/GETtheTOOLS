import { el } from '../lib/dom.js';
import { fileStem } from '../lib/format.js';
import { getPdfLib, openPdf, pdfBlob } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { busy, button, checkbox, download, field, notice, segmented, stack, stats } from '../ui.js';

export default {
  mount(root, ctx) {
    let frontPdf = null;
    let backPdf = null;
    const state = { reverseBack: true, extra: 'append' };

    const frontInfo = el('p', { class: 'field__hint' }, 'No front-sides PDF chosen yet.');
    const backInfo = el('p', { class: 'field__hint' }, 'No back-sides PDF chosen yet.');
    const summarySlot = el('div');
    const warnSlot = el('div');

    const reverseCheck = checkbox('Reverse back-side page order (duplex scanner fix)', state.reverseBack, (on) => {
      state.reverseBack = on;
      sync();
    });
    const extraSeg = segmented('interleave-extra', [
      ['append', 'Keep extra trailing pages'],
      ['stop', 'Stop at shorter file'],
    ], state.extra, (v) => { state.extra = v; sync(); }, { label: 'When page counts differ' });

    const mergeBtn = button('Interleave and download PDF', run, { variant: 'primary', icon: 'download' });
    mergeBtn.disabled = true;

    const frontDrop = pdfDrop(([file]) => loadSide('front', file), { multiple: false, label: 'Front sides PDF (pages 1, 3, 5…)' });
    const backDrop = pdfDrop(([file]) => loadSide('back', file), { multiple: false, label: 'Back sides PDF (pages 2, 4, 6…)' });

    function mergedLength() {
      if (!frontPdf || !backPdf) return 0;
      const a = frontPdf.pageCount;
      const b = backPdf.pageCount;
      return state.extra === 'stop' ? Math.min(a, b) * 2 : a + b;
    }

    function sync() {
      warnSlot.replaceChildren();
      if (!frontPdf || !backPdf) {
        summarySlot.replaceChildren();
        mergeBtn.disabled = true;
        return;
      }
      const total = mergedLength();
      summarySlot.replaceChildren(stats([
        ['Front pages', String(frontPdf.pageCount)],
        ['Back pages', String(backPdf.pageCount)],
        ['Merged pages', String(total)],
      ]));
      if (frontPdf.pageCount !== backPdf.pageCount) {
        warnSlot.replaceChildren(notice(
          `Page counts differ (${frontPdf.pageCount} front vs ${backPdf.pageCount} back). ${state.extra === 'stop' ? `Stopping after ${Math.min(frontPdf.pageCount, backPdf.pageCount)} pairs.` : 'Extra pages from the longer file will follow at the end.'}`,
          'warn',
        ));
      }
      mergeBtn.disabled = total === 0;
    }

    async function loadSide(side, file) {
      const targetInfo = side === 'front' ? frontInfo : backInfo;
      targetInfo.textContent = `Opening ${file.name}…`;
      try {
        const opened = await openPdf(file);
        if (side === 'front') {
          frontPdf?.viewer.destroy();
          frontPdf = opened;
        } else {
          backPdf?.viewer.destroy();
          backPdf = opened;
        }
        targetInfo.textContent = `${opened.name} (${opened.pageCount} ${opened.pageCount === 1 ? 'page' : 'pages'}).`;
      } catch (err) {
        targetInfo.textContent = err.message;
      }
      sync();
    }

    async function run() {
      if (!frontPdf || !backPdf) return;
      await busy(mergeBtn, async () => {
        const PDFLib = await getPdfLib();
        const [frontBytes, backBytes] = await Promise.all([
          frontPdf.file.arrayBuffer(),
          backPdf.file.arrayBuffer(),
        ]);
        const fDoc = await PDFLib.PDFDocument.load(new Uint8Array(frontBytes), { ignoreEncryption: true });
        const bDoc = await PDFLib.PDFDocument.load(new Uint8Array(backBytes), { ignoreEncryption: true });
        const outDoc = await PDFLib.PDFDocument.create();

        const fCount = fDoc.getPageCount();
        const bCount = bDoc.getPageCount();
        const frontIndices = Array.from({ length: fCount }, (_, i) => i);
        const backIndices = Array.from({ length: bCount }, (_, i) => (state.reverseBack ? bCount - 1 - i : i));

        const fCopied = await outDoc.copyPages(fDoc, frontIndices);
        const bCopied = await outDoc.copyPages(bDoc, backIndices);

        const limit = state.extra === 'stop' ? Math.min(fCount, bCount) : Math.max(fCount, bCount);
        for (let i = 0; i < limit; i += 1) {
          if (i < fCopied.length) outDoc.addPage(fCopied[i]);
          if (i < bCopied.length) outDoc.addPage(bCopied[i]);
        }

        const outName = `${fileStem(frontPdf.name)}-interleaved.pdf`;
        download(await pdfBlob(outDoc), outName);
      });
    }

    ctx.onCleanup(() => {
      frontPdf?.viewer.destroy();
      backPdf?.viewer.destroy();
    });

    root.append(stack(
      el('div', { class: 'grid-2' },
        field('1. Front pages', stack(frontDrop.el, frontInfo)),
        field('2. Back pages', stack(backDrop.el, backInfo))),
      el('div', { class: 'options' }, reverseCheck, extraSeg),
      summarySlot,
      warnSlot,
      el('div', { class: 'toolbar' }, mergeBtn),
    ));

    if (ctx.files.length >= 1) loadSide('front', ctx.files[0]);
    if (ctx.files.length >= 2) loadSide('back', ctx.files[1]);
  },
};
