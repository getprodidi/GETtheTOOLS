// Pure-JS Markdown slide deck splitter, frontmatter/notes parser, and standalone HTML exporter.

export const SAMPLE_DECK = `---
title: Local-First Web Architecture
theme: obsidian
paginate: true
---

# Local-First Web Architecture

Building fast browser applications with **zero server uploads**.

- Instant load on static hosting
- Strict privacy by design
- Works offline via Service Worker

<!-- notes: Welcome everyone. Keep this intro under 45 seconds before moving to the benchmark slide. -->

---

## Why Move Compute to the Browser?

Modern devices ship with multi-core CPUs, WebAssembly, and WebGL.

| Workload | Cloud Roundtrip | Browser Local |
| --- | --- | --- |
| Image resize (10 MB) | 1.8 s upload + process | 85 ms |
| SQLite query (50k rows) | Network + server pool | 12 ms |
| OpenPGP encryption | Never send private keys | 100% offline |

<!-- notes: Point out that zero-upload privacy is also cheaper to host because the VPS only serves static assets. -->

---

## Math & Code Support

Inline and display equations compile locally with KaTeX:

$$E = \\sum_{i=1}^{n} w_i x_i + b, \\quad \\sigma(z) = \\frac{1}{1 + e^{-z}}$$

\`\`\`js
export function compressLocally(blob, quality = 0.85) {
  return createImageBitmap(blob).then((bmp) => renderToWebP(bmp, quality));
}
\`\`\`

<!-- notes: Mention that both KaTeX and Marked are bundled offline with zero CDN calls. -->

---

## Keyboard Presenter Controls

1. Press **ArrowRight** or **Space** for the next slide
2. Press **ArrowLeft** to step back
3. Press **F** to toggle fullscreen presentation mode
4. Export to **Standalone HTML** or **Print / PDF** anytime

> Everything stays on your machine.`;

export const SLIDE_THEMES = {
  obsidian: {
    name: 'Obsidian Chrome',
    bg: '#09090c',
    surface: '#14141a',
    ink: '#f4f4f6',
    muted: '#9e9eae',
    accent: '#eceef2',
    border: '#2c2c38',
    codeBg: '#121218',
  },
  paper: {
    name: 'Swiss Paper',
    bg: '#f8f8fa',
    surface: '#ffffff',
    ink: '#0d0d11',
    muted: '#555562',
    accent: '#111115',
    border: '#d8d8e2',
    codeBg: '#ededf3',
  },
  slate: {
    name: 'Editorial Slate',
    bg: '#10151c',
    surface: '#18202b',
    ink: '#eef2f6',
    muted: '#94a3b8',
    accent: '#38bdf8',
    border: '#2a3646',
    codeBg: '#0c1117',
  },
  emerald: {
    name: 'Terminal Forest',
    bg: '#08120e',
    surface: '#102019',
    ink: '#ecfdf5',
    muted: '#86b5a2',
    accent: '#34d399',
    border: '#1f3a2e',
    codeBg: '#060d0a',
  },
  ivory: {
    name: 'Warm Editorial',
    bg: '#f6f3ec',
    surface: '#fffdf8',
    ink: '#1c1917',
    muted: '#665f57',
    accent: '#9a3412',
    border: '#dfd8ca',
    codeBg: '#ece7dc',
  },
};

export function parseSlideDeck(source) {
  let text = String(source || '').replace(/\r\n/g, '\n');
  const meta = { title: 'Slide Deck', theme: 'obsidian', paginate: true };

  if (text.startsWith('---\n')) {
    const endIdx = text.indexOf('\n---', 4);
    if (endIdx !== -1) {
      const fm = text.slice(4, endIdx);
      for (const line of fm.split('\n')) {
        const kv = line.match(/^\s*([a-zA-Z0-9_-]+)\s*:\s*(.+?)\s*$/);
        if (!kv) continue;
        const key = kv[1].toLowerCase();
        const val = kv[2].replace(/^['"]|['"]$/g, '');
        if (key === 'paginate') meta.paginate = val !== 'false';
        else meta[key] = val;
      }
      text = text.slice(endIdx + 4).replace(/^\n+/, '');
    }
  }

  const rawSlides = [];
  let buf = [];
  let inFence = false;
  for (const line of text.split('\n')) {
    if (/^\s*(?:```|~~~)/.test(line)) inFence = !inFence;
    if (!inFence && /^\s*---\s*$/.test(line)) {
      rawSlides.push(buf.join('\n').trim());
      buf = [];
    } else {
      buf.push(line);
    }
  }
  if (buf.length) rawSlides.push(buf.join('\n').trim());

  const slides = rawSlides
    .filter(Boolean)
    .map((chunk, index) => {
      const notes = [];
      const md = chunk.replace(/<!--\s*notes?\s*:([\s\S]*?)-->/gi, (_, body) => {
        notes.push(body.trim());
        return '';
      }).trim();
      const titleMatch = md.match(/^#{1,3}\s+(.+)$/m);
      return {
        index,
        title: titleMatch ? titleMatch[1].replace(/[*_`]/g, '').trim() : `Slide ${index + 1}`,
        markdown: md,
        notes: notes.join('\n\n'),
      };
    });

  return { meta, slides };
}

function escHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function buildStandaloneDeckHtml({ title, themeKey, renderedSlides, paginate = true }) {
  const th = SLIDE_THEMES[themeKey] || SLIDE_THEMES.obsidian;
  const sections = renderedSlides.map((html, i) => (
    `<section class="deck-slide${i === 0 ? ' is-active' : ''}" data-idx="${i}">
      <div class="deck-inner">${html}</div>
      ${paginate ? `<div class="deck-page">${i + 1} / ${renderedSlides.length}</div>` : ''}
    </section>`
  )).join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escHtml(title || 'Slide Deck')}</title>
<style>
  * { box-sizing: border-box; }
  html, body { margin: 0; height: 100%; background: ${th.bg}; color: ${th.ink}; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; }
  .deck-slide { display: none; position: relative; width: 100vw; height: 100vh; padding: 6vh 7vw; flex-direction: column; justify-content: center; overflow: auto; }
  .deck-slide.is-active { display: flex; }
  .deck-inner { max-width: 1080px; width: 100%; margin: 0 auto; font-size: clamp(18px, 2.2vw, 28px); line-height: 1.5; }
  .deck-inner h1 { font-size: clamp(34px, 5vw, 64px); margin: 0 0 0.4em; letter-spacing: -0.03em; line-height: 1.1; }
  .deck-inner h2 { font-size: clamp(26px, 3.6vw, 46px); margin: 0 0 0.5em; letter-spacing: -0.02em; }
  .deck-inner p, .deck-inner ul, .deck-inner ol { margin: 0 0 0.7em; }
  .deck-inner pre { background: ${th.codeBg}; border: 1px solid ${th.border}; border-radius: 10px; padding: 18px 22px; overflow: auto; font-size: 0.72em; }
  .deck-inner code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .deck-inner table { width: 100%; border-collapse: collapse; margin: 0.8em 0; font-size: 0.78em; }
  .deck-inner th, .deck-inner td { border: 1px solid ${th.border}; padding: 10px 14px; text-align: left; }
  .deck-inner th { background: ${th.surface}; }
  .deck-inner blockquote { margin: 0.8em 0; padding: 12px 20px; border-left: 4px solid ${th.accent}; background: ${th.surface}; }
  .deck-page { position: fixed; right: 24px; bottom: 18px; font-family: ui-monospace, monospace; font-size: 13px; color: ${th.muted}; }
  .deck-nav { position: fixed; left: 20px; bottom: 14px; display: flex; gap: 8px; }
  .deck-nav button { padding: 6px 12px; border: 1px solid ${th.border}; border-radius: 6px; background: ${th.surface}; color: ${th.ink}; cursor: pointer; font-size: 13px; }
  @media print { .deck-nav { display: none; } .deck-slide { display: flex !important; page-break-after: always; height: 100vh; } }
</style>
</head>
<body>
${sections}
<div class="deck-nav"><button id="prev">Prev</button><button id="next">Next</button></div>
<script>
  const slides = [...document.querySelectorAll('.deck-slide')];
  let idx = 0;
  function show(n) {
    idx = Math.max(0, Math.min(slides.length - 1, n));
    slides.forEach((s, i) => s.classList.toggle('is-active', i === idx));
  }
  document.getElementById('prev').onclick = () => show(idx - 1);
  document.getElementById('next').onclick = () => show(idx + 1);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); show(idx + 1); }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); show(idx - 1); }
    if (e.key === 'Home') show(0);
    if (e.key === 'End') show(slides.length - 1);
  });
</script>
</body>
</html>`;
}
