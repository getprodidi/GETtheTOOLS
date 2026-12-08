import { el } from '../lib/dom.js';
import { fileStem } from '../lib/format.js';
import { parseDocxXml } from '../lib/office.js';
import { getPdfLib, pdfBlob } from '../lib/pdf.js';
import { readZip } from '../lib/zip.js';
import { button, download, field, fileDrop, select, stack, stats } from '../ui.js';

export default {
  mount(root, ctx) {
    let blocks = [];
    let stem = 'document';
    let pageFormat = 'a4';

    const pageSel = select([['a4', 'A4 (595 × 842 pt)'], ['letter', 'US Letter (612 × 792 pt)']], pageFormat, (v) => { pageFormat = v; });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Open a .docx Word document to parse its structure and export a selectable PDF.');
    const statSlot = el('div');
    const preview = el('pre', { class: 'output', style: { maxHeight: '260px', overflow: 'auto' } });
    preview.hidden = true;
    const convertBtn = button('Export DOCX to PDF', buildPdf, { variant: 'primary', icon: 'download' });
    convertBtn.disabled = true;

    async function openDocx(file) {
      if (!file) return;
      stem = fileStem(file.name);
      try {
        const entries = await readZip(file);
        const docXmlEntry = entries.find((e) => e.name.toLowerCase() === 'word/document.xml');
        if (!docXmlEntry) throw new Error('Missing word/document.xml inside this file. Make sure it is a valid .docx archive.');
        const xml = new TextDecoder().decode(docXmlEntry.data);
        blocks = parseDocxXml(xml);
        if (!blocks.length) throw new Error('No readable text paragraphs found in this document.');

        preview.textContent = blocks.slice(0, 60).map((b) => {
          if (b.type === 'heading') return `${'#'.repeat(b.level)} ${b.text}`;
          if (b.type === 'bullet') return `- ${b.text}`;
          if (b.type === 'table') return b.rows.map((r) => `| ${r.join(' | ')} |`).join('\n');
          return b.text;
        }).join('\n\n');
        preview.hidden = false;
        statSlot.replaceChildren(stats([
          ['Blocks parsed', String(blocks.length)],
          ['Headings', String(blocks.filter((b) => b.type === 'heading').length)],
          ['Tables', String(blocks.filter((b) => b.type === 'table').length)],
        ]));
        convertBtn.disabled = false;
        status.textContent = `Loaded ${file.name}. Ready to export selectable PDF.`;
        status.className = 'tool-status is-ok';
      } catch (err) {
        blocks = [];
        convertBtn.disabled = true;
        preview.hidden = true;
        status.textContent = err.message || 'Could not read DOCX file.';
        status.className = 'tool-status is-error';
      }
    }

    function wrapLines(text, font, size, maxW) {
      const safe = String(text ?? '').replace(/[^\x20-\x7e\n]/g, '?');
      const lines = [];
      for (const rawLine of safe.split('\n')) {
        const words = rawLine.split(/\s+/).filter(Boolean);
        if (!words.length) { lines.push(''); continue; }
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
      if (!blocks.length) return;
      const { PDFDocument, rgb, StandardFonts } = await getPdfLib();
      const doc = await PDFDocument.create();
      const regular = await doc.embedFont(StandardFonts.Helvetica);
      const boldFont = await doc.embedFont(StandardFonts.HelveticaBold);
      const italicFont = await doc.embedFont(StandardFonts.HelveticaOblique);

      const dims = pageFormat === 'letter' ? [612, 792] : [595.28, 841.89];
      const margin = 52;
      const maxW = dims[0] - margin * 2;
      let page = doc.addPage(dims);
      let y = dims[1] - margin;

      const ensureRoom = (needed) => {
        if (y - needed < margin) {
          page = doc.addPage(dims);
          y = dims[1] - margin;
        }
      };

      for (const block of blocks) {
        if (block.type === 'table') {
          for (const row of block.rows) {
            const txt = row.join('  |  ');
            for (const line of wrapLines(txt, regular, 10, maxW)) {
              ensureRoom(15);
              page.drawText(line, { x: margin, y: y - 10, size: 10, font: regular, color: rgb(0.15, 0.15, 0.15) });
              y -= 15;
            }
          }
          y -= 8;
          continue;
        }
        const size = block.type === 'heading' ? Math.max(13, 22 - block.level * 2) : 11;
        const lh = size * 1.4;
        const font = block.type === 'heading' || block.bold ? boldFont : block.italic ? italicFont : regular;
        const prefix = block.type === 'bullet' ? '* ' : '';
        const x = block.type === 'bullet' ? margin + 12 : margin;
        const lines = wrapLines(`${prefix}${block.text}`, font, size, maxW - (block.type === 'bullet' ? 12 : 0));
        if (block.type === 'heading') y -= 6;
        for (const line of lines) {
          ensureRoom(lh);
          page.drawText(line, { x, y: y - size, size, font, color: rgb(0.08, 0.08, 0.08) });
          y -= lh;
        }
        y -= block.type === 'heading' ? 6 : 5;
      }

      download(await pdfBlob(doc), `${stem}.pdf`);
      status.textContent = `Saved ${stem}.pdf (${doc.getPageCount()} pages).`;
      status.className = 'tool-status is-ok';
    }

    const drop = fileDrop({
      accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      label: 'Drop a Microsoft Word (.docx) file',
      onFiles: ([f]) => f && openDocx(f),
    });

    root.append(stack(
      drop.el,
      el('div', { class: 'options' }, el('div', { class: 'toolbar' }, field('Page size', pageSel), convertBtn)),
      status,
      statSlot,
      preview,
    ));

    if (ctx.files?.[0]) openDocx(ctx.files[0]);
  },
};
