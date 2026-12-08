import { el } from '../lib/dom.js';
import { createSampleEpubBytes, parseEpubBytes } from '../lib/epub.js';
import { button, download, downloadText, pickFiles, select, textInput, toast } from '../ui.js';

export default {
  mount(root, ctx = {}) {
    let book = null;
    let activeIdx = 0;
    let fontSize = 17;
    let fontFamily = 'serif';
    let readerTheme = 'inherit';
    let searchQuery = '';

    const statusEl = el('div', { class: 'tool-status' }, 'Open a local .epub file or load the sample e-book to read, search, and convert offline.');
    const metaBox = el('div', { class: 'epub-meta' });
    const tocList = el('ul', { class: 'latex-list', 'aria-label': 'Table of contents' });
    const searchResults = el('div', { class: 'epub-search-hits', hidden: true });
    const chapterTitleEl = el('div', { class: 'epub-chapter-head' });
    const articleEl = el('article', { class: 'epub-reader-body' });

    const searchInput = textInput('', {
      placeholder: 'Search across chapters...',
      'aria-label': 'Search inside EPUB',
      onInput: (e) => {
        searchQuery = e.target.value.trim().toLowerCase();
        renderSearch();
      },
    });

    function renderSearch() {
      if (!book || !searchQuery) {
        searchResults.hidden = true;
        searchResults.replaceChildren();
        return;
      }
      const hits = [];
      book.chapters.forEach((ch, idx) => {
        const lower = ch.text.toLowerCase();
        const pos = lower.indexOf(searchQuery);
        if (pos !== -1) {
          const start = Math.max(0, pos - 40);
          const snippet = ch.text.slice(start, pos + searchQuery.length + 70).replace(/\s+/g, ' ');
          hits.push({ idx, title: ch.title, snippet });
        }
      });
      searchResults.hidden = false;
      if (!hits.length) {
        searchResults.replaceChildren(el('p', { class: 'muted', style: 'font-size:12px;' }, `No matches for "${searchQuery}".`));
        return;
      }
      searchResults.replaceChildren(
        el('p', { class: 'muted', style: 'font-size:11.5px;margin-bottom:4px;' }, `${hits.length} chapter match(es)`),
        ...hits.slice(0, 12).map((h) => el('button', {
          type: 'button',
          class: 'epub-hit-btn',
          onClick: () => { activeIdx = h.idx; renderChapter(); },
        }, el('strong', null, h.title), el('span', null, `...${h.snippet}...`))),
      );
    }

    function applyReaderStyle() {
      articleEl.style.fontSize = `${fontSize}px`;
      articleEl.style.fontFamily = fontFamily === 'serif'
        ? 'Georgia, Cambria, "Times New Roman", serif'
        : fontFamily === 'mono'
          ? 'var(--font-mono)'
          : 'var(--font-sans)';
      articleEl.dataset.readerTheme = readerTheme;
    }

    function renderChapter() {
      if (!book) {
        metaBox.replaceChildren(el('p', { class: 'muted', style: 'font-size:13px;' }, 'No EPUB loaded yet.'));
        tocList.replaceChildren();
        chapterTitleEl.textContent = 'Empty reader';
        articleEl.innerHTML = '<p class="muted">Drop an .epub file here or click "Sample EPUB" above to test reading and export.</p>';
        return;
      }
      activeIdx = Math.max(0, Math.min(book.chapters.length - 1, activeIdx));
      const ch = book.chapters[activeIdx];
      chapterTitleEl.textContent = `${book.metadata.title} (${activeIdx + 1} / ${book.chapters.length}) : ${ch.title}`;
      articleEl.innerHTML = ch.html;
      applyReaderStyle();

      tocList.replaceChildren(
        ...book.chapters.map((c, i) => el('li', { class: `latex-list__row${i === activeIdx ? ' is-active' : ''}` },
          el('button', {
            type: 'button',
            class: 'latex-list__btn',
            onClick: () => { activeIdx = i; renderChapter(); },
          }, el('span', null, c.title), el('span', { class: 'latex-outline__ln' }, `${c.words}w`)))),
      );
    }

    function loadBookBytes(bytes, filename = 'book.epub') {
      try {
        book = parseEpubBytes(bytes);
        activeIdx = 0;
        const coverNode = book.cover
          ? el('img', {
            src: URL.createObjectURL(new Blob([book.cover.bytes], { type: book.cover.mime })),
            alt: `Cover of ${book.metadata.title}`,
            width: 84,
            height: 118,
            class: 'epub-cover',
          })
          : null;
        metaBox.replaceChildren(
          coverNode,
          el('div', { class: 'stack', style: 'gap:4px;' },
            el('strong', null, book.metadata.title),
            el('span', { class: 'muted', style: 'font-size:12.5px;' }, book.metadata.creator),
            el('span', { class: 'muted', style: 'font-size:11.5px;font-family:var(--font-mono);' },
              `${book.chapters.length} chapters · ${book.totalWords.toLocaleString()} words · ${book.metadata.language}`),
          ),
        );
        renderChapter();
        renderSearch();
        statusEl.textContent = `Loaded ${filename}: ${book.chapters.length} chapters, ${book.totalWords.toLocaleString()} words.`;
        statusEl.className = 'tool-status is-ok';
      } catch (err) {
        statusEl.textContent = err.message;
        statusEl.className = 'tool-status is-error';
        toast(err.message, 'error');
      }
    }

    function exportAll(fmt) {
      if (!book) return toast('Open an EPUB first', 'error');
      const stem = book.metadata.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'book';
      if (fmt === 'md') {
        const md = `# ${book.metadata.title}\n\n*${book.metadata.creator}*\n\n${book.chapters.map((c) => c.markdown).join('\n\n---\n\n')}`;
        downloadText(md, `${stem}.md`, 'text/markdown;charset=utf-8');
        toast('Exported Markdown');
      } else if (fmt === 'txt') {
        const txt = `${book.metadata.title}\n${book.metadata.creator}\n\n${book.chapters.map((c) => `${c.title}\n\n${c.text}`).join('\n\n====================\n\n')}`;
        downloadText(txt, `${stem}.txt`, 'text/plain;charset=utf-8');
        toast('Exported plain text');
      } else if (fmt === 'html') {
        const html = `<!DOCTYPE html><html lang="${book.metadata.language}"><head><meta charset="utf-8"><title>${book.metadata.title}</title><style>body{max-width:44rem;margin:2rem auto;padding:0 1.25rem;font:17px/1.7 Georgia,serif;color:#111;background:#fafafa}</style></head><body><h1>${book.metadata.title}</h1><p><em>${book.metadata.creator}</em></p>${book.chapters.map((c) => `<section>${c.html}</section>`).join('<hr>')}</body></html>`;
        downloadText(html, `${stem}.html`, 'text/html;charset=utf-8');
        toast('Exported single-file HTML');
      } else if (fmt === 'cover') {
        if (!book.cover) return toast('This EPUB does not include a cover image', 'error');
        const ext = book.cover.mime.includes('png') ? 'png' : 'jpg';
        download(new Blob([book.cover.bytes], { type: book.cover.mime }), `${stem}-cover.${ext}`);
        toast('Downloaded cover image');
      }
    }

    const topBar = el('div', { class: 'studio__bar' },
      button('Open .epub', async () => {
        const [f] = await pickFiles({ accept: '.epub,application/epub+zip' });
        if (!f) return;
        loadBookBytes(await f.arrayBuffer(), f.name);
      }, { variant: 'primary', size: 'sm', icon: 'upload' }),
      button('Sample EPUB', () => loadBookBytes(createSampleEpubBytes(), 'field-notes-sample.epub'), { size: 'sm' }),
      select([['serif', 'Font: Serif'], ['sans', 'Font: Sans'], ['mono', 'Font: Mono']], fontFamily, (v) => { fontFamily = v; applyReaderStyle(); }, { 'aria-label': 'Reader font family' }),
      select([['inherit', 'Paper: Auto'], ['sepia', 'Paper: Sepia'], ['light', 'Paper: Bright'], ['dark', 'Paper: Night']], readerTheme, (v) => { readerTheme = v; applyReaderStyle(); }, { 'aria-label': 'Reader paper theme' }),
      button('A-', () => { fontSize = Math.max(13, fontSize - 1); applyReaderStyle(); }, { size: 'sm', 'aria-label': 'Decrease font size' }),
      button('A+', () => { fontSize = Math.min(26, fontSize + 1); applyReaderStyle(); }, { size: 'sm', 'aria-label': 'Increase font size' }),
      button('Prev ch.', () => { activeIdx--; renderChapter(); }, { size: 'sm' }),
      button('Next ch.', () => { activeIdx++; renderChapter(); }, { size: 'sm' }),
      button('Export MD', () => exportAll('md'), { size: 'sm', icon: 'download' }),
      button('Export TXT', () => exportAll('txt'), { size: 'sm', icon: 'download' }),
      button('Export HTML', () => exportAll('html'), { size: 'sm', icon: 'download' }),
      button('Cover', () => exportAll('cover'), { size: 'sm' }),
    );

    const ide = el('div', { class: 'epub-grid' },
      el('aside', { class: 'epub-sidebar', 'aria-label': 'Book metadata and contents' },
        metaBox,
        searchInput,
        searchResults,
        el('div', { class: 'latex-side-head', style: 'margin-top:6px;' }, 'Chapters'),
        tocList,
      ),
      el('div', { class: 'epub-main' }, chapterTitleEl, articleEl),
    );

    const shell = el('div', { class: 'studio' }, topBar, ide);
    root.replaceChildren(el('div', { class: 'stack' }, shell, statusEl));

    if (ctx.files?.[0]) {
      ctx.files[0].arrayBuffer().then((b) => loadBookBytes(b, ctx.files[0].name));
    } else {
      loadBookBytes(createSampleEpubBytes(), 'field-notes-sample.epub');
    }

    return () => {};
  },
};
