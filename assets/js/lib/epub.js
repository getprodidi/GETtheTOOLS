// Pure-JS EPUB unpacker, OPF/TOC parser, HTML sanitizer/converter, and sample EPUB builder.
// Depends only on vendored fflate.mjs for ZIP decompression and compression.

import { strFromU8, strToU8, unzipSync, zipSync } from '../../vendor/fflate.mjs';

function resolvePath(baseDir, relPath) {
  const cleanRel = decodeURIComponent(String(relPath || '').split('#')[0]);
  const parts = (baseDir ? `${baseDir}/${cleanRel}` : cleanRel).split('/');
  const out = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return out.join('/');
}

function getTagText(xml, tag) {
  const re = new RegExp(`<(?:[a-z0-9_-]+:)?${tag}\\b[^>]*>([\\s\\S]*?)<\\/(?:[a-z0-9_-]+:)?${tag}>`, 'i');
  const m = xml.match(re);
  return m ? decodeXmlEntities(m[1].replace(/<[^>]+>/g, '').trim()) : '';
}

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

function parseAttrs(tagStr) {
  const attrs = {};
  const re = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = re.exec(tagStr)) !== null) {
    attrs[m[1].toLowerCase()] = decodeXmlEntities(m[2] ?? m[3] ?? '');
  }
  return attrs;
}

export function stripHtmlToText(html) {
  return decodeXmlEntities(
    String(html || '')
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<\/(p|div|h[1-6]|li|blockquote|tr|section|article)>/gi, '\n\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim(),
  );
}

export function htmlToSimpleMarkdown(html) {
  let s = String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '');
  const bodyMatch = s.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  if (bodyMatch) s = bodyMatch[1];
  s = s
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, (_, t) => `\n# ${stripHtmlToText(t)}\n\n`)
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, (_, t) => `\n## ${stripHtmlToText(t)}\n\n`)
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, (_, t) => `\n### ${stripHtmlToText(t)}\n\n`)
    .replace(/<(?:strong|b)[^>]*>([\s\S]*?)<\/(?:strong|b)>/gi, '**$1**')
    .replace(/<(?:em|i)[^>]*>([\s\S]*?)<\/(?:em|i)>/gi, '*$1*')
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, '`$1`')
    .replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, t) => `\n> ${stripHtmlToText(t).replace(/\n+/g, '\n> ')}\n\n`)
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_, t) => `- ${stripHtmlToText(t).replace(/\n+/g, ' ')}\n`)
    .replace(/<\/(p|div|section|article)>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  return decodeXmlEntities(s).replace(/\n{3,}/g, '\n\n').trim();
}

export function sanitizeChapterHtml(rawHtml) {
  let body = String(rawHtml || '');
  const bodyMatch = body.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  if (bodyMatch) body = bodyMatch[1];
  return body
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/href\s*=\s*["']\s*javascript:[^"']*["']/gi, 'href="#"')
    // Demote h1 inside chapters so the page preserves a single document h1.
    .replace(/<h1(\b[^>]*)>/gi, '<h2$1>')
    .replace(/<\/h1>/gi, '</h2>');
}

export function parseEpubBytes(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const files = unzipSync(u8);
  const fileKeys = Object.keys(files);
  const getFileText = (path) => {
    const exact = files[path] || files[fileKeys.find((k) => k.toLowerCase() === path.toLowerCase())];
    return exact ? strFromU8(exact) : '';
  };
  const getFileBytes = (path) => {
    return files[path] || files[fileKeys.find((k) => k.toLowerCase() === path.toLowerCase())] || null;
  };

  const containerXml = getFileText('META-INF/container.xml');
  const rootMatch = containerXml.match(/full-path\s*=\s*["']([^"']+)["']/i);
  const opfPath = rootMatch ? rootMatch[1] : fileKeys.find((k) => /\.opf$/i.test(k));
  if (!opfPath) throw new Error('Invalid EPUB: missing container.xml or .opf package file');

  const opfXml = getFileText(opfPath);
  if (!opfXml) throw new Error(`Could not read package file: ${opfPath}`);
  const opfDir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/')) : '';

  const metadata = {
    title: getTagText(opfXml, 'title') || 'Untitled Book',
    creator: getTagText(opfXml, 'creator') || 'Unknown Author',
    language: getTagText(opfXml, 'language') || 'en',
    publisher: getTagText(opfXml, 'publisher') || '',
    description: getTagText(opfXml, 'description') || '',
  };

  // Parse manifest items.
  const manifest = new Map();
  const itemRe = /<item\b([^>]+?)\/?>/gi;
  let m;
  let coverId = '';
  const coverMeta = opfXml.match(/<meta\b[^>]*name=["']cover["'][^>]*content=["']([^"']+)["']/i)
    || opfXml.match(/<meta\b[^>]*content=["']([^"']+)["'][^>]*name=["']cover["']/i);
  if (coverMeta) coverId = coverMeta[1];

  let navHref = '';
  let ncxHref = '';
  let coverHref = '';

  while ((m = itemRe.exec(opfXml)) !== null) {
    const attrs = parseAttrs(m[1]);
    if (!attrs.id || !attrs.href) continue;
    const fullPath = resolvePath(opfDir, attrs.href);
    const entry = {
      id: attrs.id,
      href: fullPath,
      mediaType: attrs['media-type'] || '',
      properties: attrs.properties || '',
    };
    manifest.set(attrs.id, entry);
    if (entry.properties.split(/\s+/).includes('nav')) navHref = fullPath;
    if (entry.mediaType === 'application/x-dtbncx+xml') ncxHref = fullPath;
    if (entry.properties.split(/\s+/).includes('cover-image') || entry.id === coverId) {
      if (entry.mediaType.startsWith('image/')) coverHref = fullPath;
    }
  }

  // Parse TOC labels from EPUB 3 nav or EPUB 2 NCX.
  const tocLabels = new Map();
  if (navHref) {
    const navDir = navHref.includes('/') ? navHref.slice(0, navHref.lastIndexOf('/')) : '';
    const navXml = getFileText(navHref);
    const aRe = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    while ((m = aRe.exec(navXml)) !== null) {
      const target = resolvePath(navDir, m[1]);
      const label = stripHtmlToText(m[2]).replace(/\s+/g, ' ').trim();
      if (target && label && !tocLabels.has(target)) tocLabels.set(target, label);
    }
  } else if (ncxHref) {
    const ncxDir = ncxHref.includes('/') ? ncxHref.slice(0, ncxHref.lastIndexOf('/')) : '';
    const ncxXml = getFileText(ncxHref);
    const npRe = /<navPoint\b[\s\S]*?<text>([\s\S]*?)<\/text>[\s\S]*?<content\b[^>]*src=["']([^"']+)["']/gi;
    while ((m = npRe.exec(ncxXml)) !== null) {
      const label = decodeXmlEntities(m[1]).trim();
      const target = resolvePath(ncxDir, m[2]);
      if (target && label && !tocLabels.has(target)) tocLabels.set(target, label);
    }
  }

  // Parse reading order spine.
  const spineIds = [];
  const itemrefRe = /<itemref\b([^>]+?)\/?>/gi;
  while ((m = itemrefRe.exec(opfXml)) !== null) {
    const attrs = parseAttrs(m[1]);
    if (attrs.idref) spineIds.push(attrs.idref);
  }

  const chapters = [];
  spineIds.forEach((idref, idx) => {
    const item = manifest.get(idref);
    if (!item || !/html|xml/i.test(item.mediaType)) return;
    const rawHtml = getFileText(item.href);
    if (!rawHtml) return;
    const hMatch = rawHtml.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i);
    const title = tocLabels.get(item.href)
      || (hMatch ? stripHtmlToText(hMatch[1]).replace(/\s+/g, ' ').trim() : '')
      || `Chapter ${idx + 1}`;
    const text = stripHtmlToText(rawHtml);
    const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
    chapters.push({
      id: idref,
      href: item.href,
      title,
      html: sanitizeChapterHtml(rawHtml),
      markdown: htmlToSimpleMarkdown(rawHtml),
      text,
      words,
    });
  });

  if (!chapters.length) throw new Error('No readable chapters found in EPUB spine');

  const coverBytes = coverHref ? getFileBytes(coverHref) : null;
  const coverMime = coverHref ? ([...manifest.values()].find((i) => i.href === coverHref)?.mediaType || 'image/jpeg') : '';

  return {
    metadata,
    chapters,
    totalWords: chapters.reduce((sum, c) => sum + c.words, 0),
    cover: coverBytes ? { bytes: coverBytes, mime: coverMime, path: coverHref } : null,
  };
}

export function createSampleEpubBytes() {
  const containerXml = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`;

  const opf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="uid">urn:uuid:getthetools-sample-epub-001</dc:identifier>
    <dc:title>Field Notes on Local-First Software</dc:title>
    <dc:creator>GETtheTOOLS Editorial</dc:creator>
    <dc:language>en</dc:language>
    <dc:publisher>GETtheTOOLS Sample Press</dc:publisher>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
    <item id="ch2" href="ch2.xhtml" media-type="application/xhtml+xml"/>
    <item id="ch3" href="ch3.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="ch1"/>
    <itemref idref="ch2"/>
    <itemref idref="ch3"/>
  </spine>
</package>`;

  const nav = `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<body><nav epub:type="toc"><ol>
  <li><a href="ch1.xhtml">1. Why Local-First Matters</a></li>
  <li><a href="ch2.xhtml">2. Reading Without Trackers</a></li>
  <li><a href="ch3.xhtml">3. Portable Formats &amp; Longevity</a></li>
</ol></nav></body></html>`;

  const ch1 = `<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml"><body>
<h1>1. Why Local-First Matters</h1>
<p>Software that runs directly on your machine responds at the speed of local memory rather than network latency. Files stay private, drafts survive dropped Wi-Fi, and tools keep working years after a remote service shuts down.</p>
<p>Modern browsers now expose WebAssembly, WebGL, File APIs, and IndexedDB in a sandboxed runtime that requires zero installation.</p>
</body></html>`;

  const ch2 = `<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml"><body>
<h1>2. Reading Without Trackers</h1>
<p>An EPUB book is simply a ZIP archive containing an OPF package manifest, a navigation document, and clean XHTML chapters.</p>
<blockquote>Good reading tools stay out of the way: clear typography, generous margins, fast full-text search, and one-click export to plain Markdown or text.</blockquote>
</body></html>`;

  const ch3 = `<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml"><body>
<h1>3. Portable Formats &amp; Longevity</h1>
<p>Open standards outlast proprietary clouds. By converting documents between EPUB, Markdown, HTML, and plain text locally, you keep full ownership over every note and highlight.</p>
<ul><li>Inspect metadata and chapter word counts</li><li>Search across every chapter offline</li><li>Export clean Markdown or TXT with one click</li></ul>
</body></html>`;

  return zipSync({
    mimetype: [strToU8('application/epub+zip'), { level: 0 }],
    'META-INF/container.xml': strToU8(containerXml),
    'OEBPS/content.opf': strToU8(opf),
    'OEBPS/nav.xhtml': strToU8(nav),
    'OEBPS/ch1.xhtml': strToU8(ch1),
    'OEBPS/ch2.xhtml': strToU8(ch2),
    'OEBPS/ch3.xhtml': strToU8(ch3),
  });
}
