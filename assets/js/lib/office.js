// Pure OOXML (.docx / .pptx) and PDF-to-HTML helpers. Safe in Node and the browser without network access.

const XML_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

export function decodeXmlEntities(text) {
  return String(text ?? '').replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, ref) => {
    if (ref[0] === '#') {
      const code = ref[1] === 'x' || ref[1] === 'X' ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    }
    return XML_ENTITIES[ref] ?? '';
  });
}

function escapeHtmlSafe(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function readAttr(tag, name) {
  const re = new RegExp(`\\b${name}=(?:"([^"]*)"|'([^']*)')`);
  const m = re.exec(tag);
  return m ? decodeXmlEntities(m[1] ?? m[2] ?? '') : '';
}

function extractParagraphText(pXml, textTag = 'w:t') {
  let out = '';
  const re = new RegExp(`<(${textTag}|w:tab|w:br|a:br)(?:\\s[^>]*)?\\/?>|<\\/(${textTag})>`, 'g');
  let cursor = 0;
  let inText = false;
  let m;
  while ((m = re.exec(pXml)) !== null) {
    if (inText && m[2] === textTag) {
      out += decodeXmlEntities(pXml.slice(cursor, m.index));
      inText = false;
      continue;
    }
    const open = m[1];
    if (!open) continue;
    if (open === 'w:tab') out += '\t';
    else if (open === 'w:br' || open === 'a:br') out += '\n';
    else if (open === textTag) {
      if (m[0].endsWith('/>')) continue;
      inText = true;
      cursor = m.index + m[0].length;
    }
  }
  return out;
}

/** Parses word/document.xml into ordered blocks: heading, paragraph, bullet, and table. */
export function parseDocxXml(xml) {
  const src = String(xml ?? '');
  const bodyMatch = /<w:body\b[^>]*>([\s\S]*?)<\/w:body>/i.exec(src);
  const body = bodyMatch ? bodyMatch[1] : src;
  const blocks = [];

  // Iterate top-level children <w:p> and <w:tbl> while preserving order.
  const tokenRe = /<w:(p|tbl)\b[\s\S]*?<\/w:\1>|<w:(p|tbl)\b[^>]*\/>/g;
  // Because nested <w:p> exists inside <w:tbl>, consume sequentially via index jumps.
  let pos = 0;
  while (pos < body.length) {
    const nextP = body.indexOf('<w:p', pos);
    const nextTbl = body.indexOf('<w:tbl', pos);
    if (nextP === -1 && nextTbl === -1) break;

    if (nextTbl !== -1 && (nextP === -1 || nextTbl < nextP)) {
      const ch = body[nextTbl + 6];
      if (ch && ch !== '>' && !/\s/.test(ch)) { pos = nextTbl + 6; continue; }
      const closeTbl = body.indexOf('</w:tbl>', nextTbl);
      if (closeTbl === -1) break;
      const tblXml = body.slice(nextTbl, closeTbl + 8);
      const rows = [];
      for (const trMatch of tblXml.matchAll(/<w:tr\b[\s\S]*?<\/w:tr>/g)) {
        const row = [];
        for (const tcMatch of trMatch[0].matchAll(/<w:tc\b[\s\S]*?<\/w:tc>/g)) {
          const cellParas = [...tcMatch[0].matchAll(/<w:p\b[\s\S]*?<\/w:p>/g)]
            .map((pm) => extractParagraphText(pm[0], 'w:t').trim())
            .filter(Boolean);
          row.push(cellParas.join('\n'));
        }
        if (row.length) rows.push(row);
      }
      if (rows.length) blocks.push({ type: 'table', rows });
      pos = closeTbl + 8;
      continue;
    }

    const ch = body[nextP + 4];
    if (ch && ch !== '>' && ch !== '/' && !/\s/.test(ch)) { pos = nextP + 4; continue; }
    const gt = body.indexOf('>', nextP);
    if (gt === -1) break;
    if (body[gt - 1] === '/') {
      pos = gt + 1;
      continue;
    }
    const closeP = body.indexOf('</w:p>', gt);
    if (closeP === -1) break;
    const pXml = body.slice(nextP, closeP + 6);
    const text = extractParagraphText(pXml, 'w:t').trim();
    if (text) {
      const styleM = /<w:pStyle\b[^>]*>/i.exec(pXml);
      const styleVal = styleM ? readAttr(styleM[0], 'w:val') : '';
      const bold = /<w:b(?:\s+w:val="(?:1|true)"|\s*\/?>)/i.test(pXml) && !/<w:b\s+w:val="(?:0|false)"/i.test(pXml);
      const italic = /<w:i(?:\s+w:val="(?:1|true)"|\s*\/?>)/i.test(pXml) && !/<w:i\s+w:val="(?:0|false)"/i.test(pXml);
      const hasNum = /<w:numPr\b/i.test(pXml);
      let level = 0;
      if (/^Title$/i.test(styleVal)) level = 1;
      else if (/^Subtitle$/i.test(styleVal)) level = 2;
      else {
        const hm = /^Heading([1-6])$/i.exec(styleVal);
        if (hm) level = Number(hm[1]);
      }
      if (level > 0) blocks.push({ type: 'heading', level, text, bold: true, italic });
      else if (hasNum) blocks.push({ type: 'bullet', text, bold, italic });
      else blocks.push({ type: 'paragraph', text, bold, italic });
    }
    pos = closeP + 6;
  }
  void tokenRe;
  return blocks;
}

/** Parses ppt/slides/slide*.xml into slide title and ordered body paragraphs. */
export function parsePptxSlideXml(xml) {
  const src = String(xml ?? '');
  let title = '';
  const paragraphs = [];

  for (const spMatch of src.matchAll(/<p:sp\b[\s\S]*?<\/p:sp>/g)) {
    const sp = spMatch[0];
    const phMatch = /<p:ph\b[^>]*>/i.exec(sp);
    const phType = phMatch ? readAttr(phMatch[0], 'type') : '';
    const isTitle = phType === 'title' || phType === 'ctrTitle';

    for (const pMatch of sp.matchAll(/<a:p\b[\s\S]*?<\/a:p>/g)) {
      const pXml = pMatch[0];
      const text = extractParagraphText(pXml, 'a:t').trim();
      if (!text) continue;
      const pPr = /<a:pPr\b[^>]*>/i.exec(pXml);
      const level = pPr ? (Number(readAttr(pPr[0], 'lvl')) || 0) : 0;
      if (isTitle && !title) title = text;
      else paragraphs.push({ text, level, isSubtitle: phType === 'subTitle' });
    }
  }
  return { title, paragraphs };
}

/** Converts extracted PDF page text items [{ str, x, y, height }] into semantic HTML. */
export function pdfPageTextToHtml(pages, title = 'PDF Document') {
  const weights = new Map();
  for (const page of pages) {
    for (const item of page.items || []) {
      const len = item.str ? item.str.trim().length : 0;
      if (len > 0 && item.height > 4) {
        const key = Math.round(item.height * 2) / 2;
        weights.set(key, (weights.get(key) || 0) + len);
      }
    }
  }
  let medianH = 12;
  let bestWeight = -1;
  for (const [h, w] of weights.entries()) {
    if (w > bestWeight || (w === bestWeight && h < medianH)) { bestWeight = w; medianH = h; }
  }

  const sections = [];
  let headingCount = 0;
  let paragraphCount = 0;

  for (const page of pages) {
    const sorted = [...(page.items || [])]
      .filter((it) => it.str && it.str.length > 0)
      .sort((a, b) => (Math.abs(b.y - a.y) > Math.max(3, (b.height || medianH) * 0.45) ? b.y - a.y : a.x - b.x));

    const lines = [];
    for (const item of sorted) {
      const h = item.height || medianH;
      const last = lines[lines.length - 1];
      if (last && Math.abs(last.y - item.y) <= Math.max(3, Math.max(last.height, h) * 0.45)) {
        const gap = item.x - last.endX;
        last.text += (gap > h * 0.25 && !last.text.endsWith(' ') && !item.str.startsWith(' ') ? ' ' : '') + item.str;
        last.endX = Math.max(last.endX, item.x + (item.width || item.str.length * h * 0.45));
        last.height = Math.max(last.height, h);
      } else {
        lines.push({
          y: item.y,
          endX: item.x + (item.width || item.str.length * h * 0.45),
          height: h,
          text: item.str,
        });
      }
    }

    const htmlLines = [`  <section data-page="${page.pageNum}">`];
    let listOpen = false;
    const closeList = () => { if (listOpen) { htmlLines.push('    </ul>'); listOpen = false; } };

    for (const line of lines) {
      const clean = line.text.replace(/\s+/g, ' ').trim();
      if (!clean) continue;
      if (/^[•\-\*]\s+/.test(clean)) {
        if (!listOpen) { htmlLines.push('    <ul>'); listOpen = true; }
        htmlLines.push(`      <li>${escapeHtmlSafe(clean.replace(/^[•\-\*]\s+/, ''))}</li>`);
        paragraphCount += 1;
      } else {
        closeList();
        if (line.height >= medianH * 1.45 && clean.length < 140) {
          htmlLines.push(`    <h2>${escapeHtmlSafe(clean)}</h2>`);
          headingCount += 1;
        } else if (line.height >= medianH * 1.2 && clean.length < 120) {
          htmlLines.push(`    <h3>${escapeHtmlSafe(clean)}</h3>`);
          headingCount += 1;
        } else {
          htmlLines.push(`    <p>${escapeHtmlSafe(clean)}</p>`);
          paragraphCount += 1;
        }
      }
    }
    closeList();
    htmlLines.push('  </section>');
    sections.push(htmlLines.join('\n'));
  }

  const bodyHtml = sections.join('\n');
  const fullHtml = [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '  <meta charset="utf-8">',
    `  <title>${escapeHtmlSafe(title)}</title>`,
    '  <style>body{font:16px/1.6 system-ui,sans-serif;max-width:74ch;margin:2rem auto;padding:0 1rem;color:#111}section+section{margin-top:2rem;padding-top:1.5rem;border-top:1px solid #ddd}h2,h3{line-height:1.25;margin:1.2em 0 .4em}p{margin:.6em 0}</style>',
    '</head>',
    '<body>',
    bodyHtml,
    '</body>',
    '</html>',
  ].join('\n');
  return { bodyHtml, fullHtml, headingCount, paragraphCount };
}
