import { el } from '../lib/dom.js';
import { fileStem } from '../lib/format.js';
import { parsePptxSlideXml } from '../lib/office.js';
import { getPdfLib, pdfBlob } from '../lib/pdf.js';
import { readZip } from '../lib/zip.js';
import { button, download, fileDrop, stack, stats } from '../ui.js';

export default {
  mount(root, ctx) {
    let slides = [];
    let stem = 'slides';

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Open a .pptx PowerPoint deck to convert slides into a landscape PDF.');
    const statSlot = el('div');
    const preview = el('pre', { class: 'output', style: { maxHeight: '260px', overflow: 'auto' } });
    preview.hidden = true;
    const convertBtn = button('Export PPTX to PDF', buildPdf, { variant: 'primary', icon: 'download' });
    convertBtn.disabled = true;

    async function openPptx(file) {
      if (!file) return;
      stem = fileStem(file.name);
      try {
        const entries = await readZip(file);
        const slideFiles = entries
          .filter((e) => /^ppt\/slides\/slide(\d+)\.xml$/i.test(e.name))
          .sort((a, b) => {
            const na = Number(/slide(\d+)\.xml$/i.exec(a.name)[1]);
            const nb = Number(/slide(\d+)\.xml$/i.exec(b.name)[1]);
            return na - nb;
          });
        if (!slideFiles.length) throw new Error('No ppt/slides/slide*.xml files found in this archive.');

        const dec = new TextDecoder();
        slides = slideFiles.map((s, idx) => ({
          num: idx + 1,
          ...parsePptxSlideXml(dec.decode(s.data)),
        }));

        preview.textContent = slides.slice(0, 12).map((s) => (
          `[Slide ${s.num}] ${s.title || '(Untitled)'}\n${s.paragraphs.map((p) => `${'  '.repeat(p.level)}- ${p.text}`).join('\n')}`
        )).join('\n\n');
        preview.hidden = false;
        statSlot.replaceChildren(stats([
          ['Slides', String(slides.length)],
          ['Titled slides', String(slides.filter((s) => s.title).length)],
          ['Text blocks', String(slides.reduce((a, s) => a + s.paragraphs.length, 0))],
        ]));
        convertBtn.disabled = false;
        status.textContent = `Loaded ${slides.length} slides from ${file.name}.`;
        status.className = 'tool-status is-ok';
      } catch (err) {
        slides = [];
        convertBtn.disabled = true;
        preview.hidden = true;
        status.textContent = err.message || 'Could not parse PPTX file.';
        status.className = 'tool-status is-error';
      }
    }

    function wrap(text, font, size, maxW) {
      const safe = String(text ?? '').replace(/[^\x20-\x7e\n]/g, '?');
      const lines = [];
      for (const raw of safe.split('\n')) {
        const words = raw.split(/\s+/).filter(Boolean);
        if (!words.length) continue;
        let line = words[0];
        for (let i = 1; i < words.length; i += 1) {
          const cand = `${line} ${words[i]}`;
          if (font.widthOfTextAtSize(cand, size) <= maxW) line = cand;
          else { lines.push(line); line = words[i]; }
        }
        lines.push(line);
      }
      return lines;
    }

    async function buildPdf() {
      if (!slides.length) return;
      const { PDFDocument, rgb, StandardFonts } = await getPdfLib();
      const doc = await PDFDocument.create();
      const regular = await doc.embedFont(StandardFonts.Helvetica);
      const bold = await doc.embedFont(StandardFonts.HelveticaBold);

      // 16:9 presentation page in PDF points (960 x 540).
      const W = 960;
      const H = 540;
      const margin = 56;
      const maxW = W - margin * 2;

      for (const slide of slides) {
        const page = doc.addPage([W, H]);
        page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: rgb(0.985, 0.985, 0.985) });
        page.drawRectangle({ x: 0, y: H - 10, width: W, height: 10, color: rgb(0.14, 0.14, 0.18) });

        let y = H - 60;
        const heading = slide.title || `Slide ${slide.num}`;
        for (const line of wrap(heading, bold, 26, maxW)) {
          page.drawText(line, { x: margin, y: y - 26, size: 26, font: bold, color: rgb(0.08, 0.08, 0.1) });
          y -= 34;
        }
        y -= 16;

        for (const p of slide.paragraphs) {
          if (y < 54) break;
          const sz = p.isSubtitle ? 18 : 15;
          const x = margin + Math.min(4, p.level) * 20;
          const prefix = p.isSubtitle ? '' : '* ';
          for (const line of wrap(`${prefix}${p.text}`, regular, sz, W - x - margin)) {
            if (y < 54) break;
            page.drawText(line, { x, y: y - sz, size: sz, font: regular, color: rgb(0.2, 0.2, 0.22) });
            y -= sz * 1.45;
          }
          y -= 8;
        }

        page.drawText(`${slide.num} / ${slides.length}`, { x: W - margin - 42, y: 24, size: 11, font: regular, color: rgb(0.45, 0.45, 0.5) });
      }

      download(await pdfBlob(doc), `${stem}.pdf`);
      status.textContent = `Exported ${slides.length}-slide deck to ${stem}.pdf.`;
      status.className = 'tool-status is-ok';
    }

    const drop = fileDrop({
      accept: '.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation',
      label: 'Drop a PowerPoint (.pptx) file',
      onFiles: ([f]) => f && openPptx(f),
    });

    root.append(stack(
      drop.el,
      el('div', { class: 'toolbar' }, convertBtn),
      status,
      statSlot,
      preview,
    ));

    if (ctx.files?.[0]) openPptx(ctx.files[0]);
  },
};
