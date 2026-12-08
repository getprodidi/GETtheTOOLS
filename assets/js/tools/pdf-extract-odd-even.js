import { el } from '../lib/dom.js';
import { fileStem } from '../lib/format.js';
import { getPdfLib, openPdf, pdfBlob, pdfName } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { createZip } from '../lib/zip.js';
import { busy, button, download, notice, segmented, stack, stats } from '../ui.js';

export default {
  mount(root, ctx) {
    let pdf = null;
    const state = { startOddAt: 1, output: 'both' };

    const info = el('p', { class: 'muted' });
    const summarySlot = el('div');
    const warnSlot = el('div');

    const paritySeg = segmented('odd-start', [
      ['1', 'Page 1 is odd (1, 3, 5…)'],
      ['2', 'Page 1 is even (back-side first scan)'],
    ], '1', (v) => { state.startOddAt = Number(v); sync(); }, { label: 'Side numbering' });

    const outSeg = segmented('odd-out', [
      ['both', 'Both sets (ZIP)'],
      ['odd', 'Odd pages only'],
      ['even', 'Even pages only'],
    ], state.output, (v) => { state.output = v; sync(); }, { label: 'Files to export' });

    const runBtn = button('Extract pages', run, { variant: 'primary', icon: 'download' });
    runBtn.disabled = true;

    const work = stack(
      info,
      el('div', { class: 'options' }, paritySeg, outSeg),
      summarySlot,
      warnSlot,
      el('div', { class: 'toolbar' }, runBtn),
    );
    work.hidden = true;

    function splitIndices() {
      if (!pdf) return { odd: [], even: [] };
      const odd = [];
      const even = [];
      for (let i = 0; i < pdf.pageCount; i += 1) {
        const isFirstGroup = (i % 2 === 0);
        if ((state.startOddAt === 1 && isFirstGroup) || (state.startOddAt === 2 && !isFirstGroup)) {
          odd.push(i);
        } else {
          even.push(i);
        }
      }
      return { odd, even };
    }

    function sync() {
      warnSlot.replaceChildren();
      if (!pdf) {
        runBtn.disabled = true;
        return;
      }
      const { odd, even } = splitIndices();
      summarySlot.replaceChildren(stats([
        ['Total pages', String(pdf.pageCount)],
        ['Odd set', String(odd.length)],
        ['Even set', String(even.length)],
      ]));

      let neededCount = 0;
      if (state.output === 'odd') neededCount = odd.length;
      else if (state.output === 'even') neededCount = even.length;
      else neededCount = odd.length && even.length ? odd.length + even.length : 0;

      if (!odd.length || !even.length) {
        if (state.output === 'even' && !even.length) {
          warnSlot.replaceChildren(notice('This PDF has only 1 page, so there are no even pages to extract.', 'warn'));
        } else if (state.output === 'both' && pdf.pageCount < 2) {
          warnSlot.replaceChildren(notice('A single-page PDF has no second set to bundle into a ZIP.', 'warn'));
        }
      }

      runBtn.disabled = neededCount === 0;
      if (state.output === 'both') runBtn.textContent = 'Download odd and even ZIP';
      else if (state.output === 'odd') runBtn.textContent = `Download odd pages (${odd.length})`;
      else runBtn.textContent = `Download even pages (${even.length})`;
    }

    async function load(file) {
      pdf?.viewer.destroy();
      pdf = null;
      work.hidden = false;
      warnSlot.replaceChildren();
      runBtn.disabled = true;
      info.textContent = `Opening ${file.name}…`;
      try {
        pdf = await openPdf(file);
        info.textContent = `${pdf.name} (${pdf.pageCount} ${pdf.pageCount === 1 ? 'page' : 'pages'}).`;
        sync();
      } catch (err) {
        info.textContent = '';
        warnSlot.replaceChildren(notice(err.message, 'error'));
      }
    }

    async function buildSubsetBlob(PDFLib, srcDoc, indices) {
      const outDoc = await PDFLib.PDFDocument.create();
      const pages = await outDoc.copyPages(srcDoc, indices);
      for (const page of pages) outDoc.addPage(page);
      return pdfBlob(outDoc);
    }

    async function run() {
      if (!pdf) return;
      const { odd, even } = splitIndices();
      await busy(runBtn, async () => {
        const PDFLib = await getPdfLib();
        const bytes = new Uint8Array(await pdf.file.arrayBuffer());
        const srcDoc = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
        if (state.output === 'odd') {
          download(await buildSubsetBlob(PDFLib, srcDoc, odd), pdfName(pdf.name, 'odd'));
        } else if (state.output === 'even') {
          download(await buildSubsetBlob(PDFLib, srcDoc, even), pdfName(pdf.name, 'even'));
        } else {
          const [oddBlob, evenBlob] = await Promise.all([
            buildSubsetBlob(PDFLib, srcDoc, odd),
            buildSubsetBlob(PDFLib, srcDoc, even),
          ]);
          const zip = await createZip([
            { path: pdfName(pdf.name, 'odd'), data: oddBlob },
            { path: pdfName(pdf.name, 'even'), data: evenBlob },
          ]);
          download(zip, `${fileStem(pdf.name)}-odd-even.zip`);
        }
      });
    }

    ctx.onCleanup(() => pdf?.viewer.destroy());
    const drop = pdfDrop(([file]) => load(file), { multiple: false, label: 'Drop a PDF here to separate odd and even pages' });
    root.append(stack(drop.el, work));
    if (ctx.files.length) load(ctx.files[0]);
  },
};
