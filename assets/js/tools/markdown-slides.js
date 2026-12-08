import { el } from '../lib/dom.js';
import { SAMPLE_DECK, SLIDE_THEMES, buildStandaloneDeckHtml, parseSlideDeck } from '../lib/slides.js';
import { importVendor, loadScript, loadStyle } from '../lib/vendor.js';
import { button, downloadText, pickFiles, select, textarea, toast } from '../ui.js';

const STORAGE_KEY = 'getthetools:slides:v1';

export default {
  mount(root, ctx = {}) {
    let source = ctx.text?.trim() || localStorage.getItem(STORAGE_KEY) || SAMPLE_DECK;
    let themeKey = 'obsidian';
    let currentIdx = 0;
    let deck = { meta: { title: 'Slide Deck', paginate: true }, slides: [] };
    let markedMod = null;
    let katexReady = false;
    let timerSec = 0;
    let timerHandle = null;

    const statusEl = el('div', { class: 'tool-status' }, 'Separate slides with "---" on its own line. Use <!-- notes: ... --> for speaker notes.');
    const stageCard = el('div', { class: 'slides-stage', tabindex: '0', 'aria-label': 'Active slide preview' });
    const stageInner = el('div', { class: 'slides-stage__inner' });
    const stagePage = el('div', { class: 'slides-stage__page' });
    stageCard.append(stageInner, stagePage);

    const notesBox = el('div', { class: 'slides-notes' });
    const railEl = el('div', { class: 'slides-rail', role: 'tablist', 'aria-label': 'Slide thumbnails' });
    const timerBadge = el('span', { class: 'slides-timer' }, '00:00');

    const editor = textarea({
      value: source,
      rows: 20,
      mono: true,
      placeholder: '# Slide 1\n\n---\n\n## Slide 2',
      'aria-label': 'Markdown slides source',
      onInput: (e) => {
        source = e.target.value;
        try { localStorage.setItem(STORAGE_KEY, source); } catch {}
        rebuild();
      },
    });
    editor.classList.add('latex-textarea');

    const themeSel = select(
      Object.entries(SLIDE_THEMES).map(([k, v]) => [k, v.name]),
      themeKey,
      (val) => { themeKey = val; renderCurrent(); },
      { 'aria-label': 'Slide deck theme' },
    );

    function renderMarkdownWithMath(md) {
      const mathTokens = [];
      let work = String(md || '').replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => {
        const idx = mathTokens.length;
        mathTokens.push({ display: true, tex: tex.trim() });
        return `@@MATH_${idx}@@`;
      }).replace(/(?<!\$)\$([^\n$]+?)\$(?!\$)/g, (_, tex) => {
        const idx = mathTokens.length;
        mathTokens.push({ display: false, tex: tex.trim() });
        return `@@MATH_${idx}@@`;
      });

      let html = markedMod ? markedMod.marked.parse(work, { gfm: true, breaks: false }) : work.replace(/\n/g, '<br>');
      // Demote h1 inside slide preview to h2 so the page keeps a single document h1.
      html = html.replace(/<h1(\b[^>]*)>/gi, '<h2 class="slide-h1"$1>').replace(/<\/h1>/gi, '</h2>');
      html = html.replace(/<script[\s\S]*?<\/script>/gi, '');

      html = html.replace(/@@MATH_(\d+)@@/g, (_, idxStr) => {
        const tok = mathTokens[Number(idxStr)];
        if (!tok) return '';
        if (katexReady && window.katex) {
          try {
            return window.katex.renderToString(tok.tex, { displayMode: tok.display, throwOnError: false });
          } catch {}
        }
        return `<code>${tok.tex}</code>`;
      });
      return html;
    }

    function applyThemeVars(target) {
      const th = SLIDE_THEMES[themeKey] || SLIDE_THEMES.obsidian;
      target.style.setProperty('--sl-bg', th.bg);
      target.style.setProperty('--sl-surface', th.surface);
      target.style.setProperty('--sl-ink', th.ink);
      target.style.setProperty('--sl-muted', th.muted);
      target.style.setProperty('--sl-accent', th.accent);
      target.style.setProperty('--sl-border', th.border);
      target.style.setProperty('--sl-code', th.codeBg);
    }

    function renderCurrent() {
      applyThemeVars(stageCard);
      if (!deck.slides.length) {
        stageInner.innerHTML = '<p>Write Markdown on the left to build your first slide.</p>';
        stagePage.textContent = '0 / 0';
        notesBox.textContent = 'Speaker notes will appear here when you add <!-- notes: ... --> to a slide.';
        return;
      }
      currentIdx = Math.max(0, Math.min(deck.slides.length - 1, currentIdx));
      const slide = deck.slides[currentIdx];
      stageInner.innerHTML = renderMarkdownWithMath(slide.markdown);
      stagePage.textContent = `${currentIdx + 1} / ${deck.slides.length}`;
      notesBox.textContent = slide.notes || 'No speaker notes on this slide. Add <!-- notes: your note --> in Markdown.';

      railEl.replaceChildren(
        ...deck.slides.map((s, i) => el('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': String(i === currentIdx),
          class: `slides-thumb${i === currentIdx ? ' is-active' : ''}`,
          onClick: () => { currentIdx = i; renderCurrent(); },
        }, el('span', { class: 'slides-thumb__num' }, String(i + 1)), el('span', { class: 'slides-thumb__title' }, s.title))),
      );
    }

    function rebuild() {
      deck = parseSlideDeck(source);
      if (deck.meta.theme && SLIDE_THEMES[deck.meta.theme]) {
        themeKey = deck.meta.theme;
        themeSel.value = themeKey;
      }
      renderCurrent();
      statusEl.textContent = `${deck.slides.length} slide(s) ready. Use Prev/Next or Arrow keys when presenting.`;
    }

    function exportHtml() {
      const rendered = deck.slides.map((s) => renderMarkdownWithMath(s.markdown).replace(/<h2 class="slide-h1"/g, '<h1').replace(/<\/h2>/g, (m, off, full) => full.slice(Math.max(0, off - 80), off).includes('slide-h1') ? '</h1>' : '</h2>'));
      const html = buildStandaloneDeckHtml({
        title: deck.meta.title || 'Slide Deck',
        themeKey,
        renderedSlides: rendered,
        paginate: deck.meta.paginate,
      });
      downloadText(html, 'presentation.html', 'text/html;charset=utf-8');
      toast('Exported standalone HTML deck');
    }

    function printDeck() {
      const rendered = deck.slides.map((s) => renderMarkdownWithMath(s.markdown));
      const html = buildStandaloneDeckHtml({
        title: deck.meta.title || 'Slide Deck',
        themeKey,
        renderedSlides: rendered,
        paginate: deck.meta.paginate,
      });
      const win = window.open('', '_blank', 'width=1100,height=740');
      if (!win) return toast('Allow pop-ups to print or save as PDF', 'error');
      win.document.write(html);
      win.document.close();
      win.focus();
      setTimeout(() => win.print(), 300);
    }

    function togglePresent() {
      if (document.fullscreenElement === stageCard) {
        document.exitFullscreen?.();
        return;
      }
      stageCard.requestFullscreen?.().catch(() => toast('Fullscreen blocked by browser', 'error'));
      stageCard.focus();
    }

    function toggleTimer() {
      if (timerHandle) {
        clearInterval(timerHandle);
        timerHandle = null;
        return;
      }
      timerHandle = setInterval(() => {
        timerSec++;
        const mm = String(Math.floor(timerSec / 60)).padStart(2, '0');
        const ss = String(timerSec % 60).padStart(2, '0');
        timerBadge.textContent = `${mm}:${ss}`;
      }, 1000);
    }

    const onKey = (e) => {
      if (document.activeElement === editor) return;
      if (document.fullscreenElement !== stageCard && !root.contains(document.activeElement)) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); currentIdx++; renderCurrent(); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); currentIdx--; renderCurrent(); }
      else if (e.key.toLowerCase() === 'f') { e.preventDefault(); togglePresent(); }
    };
    window.addEventListener('keydown', onKey);

    const topBar = el('div', { class: 'studio__bar' },
      button('Sample deck', () => { source = SAMPLE_DECK; editor.value = source; currentIdx = 0; rebuild(); }, { size: 'sm' }),
      button('Open .md', async () => {
        const [f] = await pickFiles({ accept: '.md,.markdown,.txt,text/*' });
        if (!f) return;
        source = await f.text();
        editor.value = source;
        currentIdx = 0;
        rebuild();
      }, { size: 'sm', icon: 'upload' }),
      themeSel,
      button('Prev', () => { currentIdx--; renderCurrent(); }, { size: 'sm' }),
      button('Next', () => { currentIdx++; renderCurrent(); }, { size: 'sm' }),
      button('Present (F)', togglePresent, { variant: 'primary', size: 'sm', icon: 'play' }),
      button('Timer', toggleTimer, { size: 'sm', icon: 'clock' }),
      timerBadge,
      button('Export HTML', exportHtml, { size: 'sm', icon: 'download' }),
      button('Print / PDF', printDeck, { size: 'sm', icon: 'printer' }),
    );

    const ide = el('div', { class: 'mmd-ide' },
      el('div', { class: 'latex-editor-pane' },
        el('div', { class: 'latex-editor-head' }, el('span', { class: 'latex-editor__file' }, 'slides.md')),
        el('div', { class: 'latex-editor-body' }, editor),
      ),
      el('div', { class: 'latex-preview-pane', style: 'padding:14px;gap:12px;' },
        stageCard,
        railEl,
        el('div', { class: 'slides-notes-wrap' }, el('strong', null, 'Speaker notes'), notesBox),
      ),
    );

    const shell = el('div', { class: 'studio' }, topBar, ide);
    root.replaceChildren(el('div', { class: 'stack' }, shell, statusEl));

    Promise.all([
      importVendor('marked.esm.js').then((m) => { markedMod = m; }),
      loadStyle('assets/vendor/katex/katex.min.css').catch(() => {}),
      loadScript('assets/vendor/katex/katex.min.js').then(() => { katexReady = true; }).catch(() => {}),
    ]).finally(() => {
      if (ctx.files?.[0]) {
        ctx.files[0].text().then((t) => { source = t; editor.value = t; rebuild(); }).catch(() => rebuild());
      } else {
        rebuild();
      }
    });

    return () => {
      window.removeEventListener('keydown', onKey);
      if (timerHandle) clearInterval(timerHandle);
    };
  },
};
