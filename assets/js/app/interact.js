// Page behaviour. The markup comes from render.js; this attaches events to it.
import { el, qs, qsa } from '../lib/dom.js';
import { iconHTML } from '../lib/icons.js?v=636';
import { debounce, escapeHtml as esc } from '../lib/format.js';
import { pluralTools, t } from './i18n.js';
import { href, go, normalizePath } from './nav.js';
import { TOOLS, searchTools, toolBySlug, toolsForFiles } from './registry.js?v=636';
import { browseBodyHTML } from './render.js?v=636';
import { setLang } from './shell.js?v=636';
import { state } from './state.js';
import { applyTheme, exportBackup, favorites, importBackup, recent, settings, studioPresets } from './store.js';
import { downloadText, icon, notice, toast } from '../ui.js';
import { filesFromDataTransfer } from '../lib/files.js';
import { thumbnailDataUrl } from '../lib/imaging.js';

const isTyping = (target) => Boolean(target.closest?.('input, textarea, select, [contenteditable="true"]'));
const isHome = () => normalizePath(location.pathname) === '/';

function describe(files) {
  if (files.length === 1) return files[0].name;
  if (files.length === 2) return `${files[0].name} & ${files[1].name}`;
  return `${files.length} files (${files[0].name}, ${files[1].name}, +${files.length - 2})`;
}

// Set while the home page is open, so a drop anywhere on the page can reuse its results panel.
let homeShow = null;

export function wireHome(main) {
  const zone = qs('[data-dropzone]', main);
  const fileInput = qs('[data-file-input]', main);
  const results = qs('[data-drop-results]', main);
  const lang = settings.get().lang;

  const show = (files) => {
    if (!files.length) return;
    const matches = toolsForFiles(files);
    const known = new Set(matches.flatMap((match) => match.files));
    const box = el('div', { class: 'matches' });

    if (matches.length) {
      const list = el('ul', { class: 'matches__list' });
      list.addEventListener('click', (event) => {
        const link = event.target.closest('a[data-slug]');
        const match = matches.find((item) => item.tool.slug === link?.dataset.slug);
        if (match) state.setFiles(match.files);
      });
      for (const match of matches) {
        const partial = match.files.length < files.length;
        list.append(el('li', null, el('a', { class: 'matches__tool', href: href(`tools/${match.tool.slug}/`), 'data-slug': match.tool.slug },
          el('span', { class: 'matches__name' }, match.tool.name),
          el('span', { class: 'matches__desc' }, partial ? t(lang, 'opensSomeFiles', { count: match.files.length, total: files.length }) : match.tool.description))));
      }
      box.append(el('p', { class: 'matches__title' },
        matches.length === 1 ? t(lang, 'oneToolCan') : t(lang, 'manyToolsCan', { count: matches.length }),
        t(lang, 'openVerb'),
        el('strong', null, describe(files))));
      box.append(list);
    }

    const unknown = files.filter((file) => !known.has(file));
    if (unknown.length) {
      box.append(notice(t(lang, 'unsupportedFiles', {
        names: describe(unknown),
        what: unknown.length === 1 ? t(lang, 'thatFileType') : t(lang, 'thoseFileTypes'),
      }), 'warn'));
    }
    results.hidden = false;
    results.replaceChildren(box);
  };

  qs('[data-action="choose-files"]', zone).addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    show([...fileInput.files]);
    fileInput.value = '';
  });
  zone.addEventListener('dragover', (event) => {
    event.preventDefault();
    zone.classList.add('dropzone--over');
  });
  zone.addEventListener('dragleave', (event) => {
    if (!zone.contains(event.relatedTarget)) zone.classList.remove('dropzone--over');
  });
  zone.addEventListener('drop', async (event) => {
    event.preventDefault();
    event.stopPropagation();
    zone.classList.remove('dropzone--over');
    show(await filesFromDataTransfer(event.dataTransfer));
  });
  qs('[data-action="paste-text"]', zone).addEventListener('click', openPasteDialog);

  const form = qs('[data-home-search]', main);
  const input = qs('input', form);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const query = input.value.trim();
    const [best] = query ? searchTools(query) : [];
    if (best && best.name.toLowerCase() === query.toLowerCase()) go(href(`tools/${best.slug}/`));
    else go(`${href('browse/')}${query ? `?q=${encodeURIComponent(query)}` : ''}`);
  });
  const onSlash = (event) => {
    if (event.key === '/' && !isTyping(event.target) && !document.querySelector('dialog[open]')) {
      event.preventDefault();
      input.focus();
    }
  };
  document.addEventListener('keydown', onSlash);
  state.onLeave(() => {
    document.removeEventListener('keydown', onSlash);
    homeShow = null;
  });

  homeShow = show;
  show(state.takeFiles());

  const favHost = qs('[data-home-favorites]', main);
  if (favHost) {
    const favTools = favorites.list().map(toolBySlug).filter(Boolean).slice(0, 8);
    if (favTools.length) {
      favHost.innerHTML = `<section class="quick" aria-labelledby="home-fav-title"><div class="section-bar"><h2 id="home-fav-title">${esc(t(lang, 'homeFavorites'))}</h2><a class="section-bar__link" href="${href('favorites/')}">${esc(t(lang, 'navFavorites'))}</a></div><nav class="quick__links" aria-label="${esc(t(lang, 'homeFavorites'))}">${favTools.map((tool) => `<a class="tool-link" href="${href(`tools/${tool.slug}/`)}">${esc(tool.name)}</a>`).join('')}</nav></section>`;
    }
  }
}

function openPasteDialog() {
  const lang = settings.get().lang;
  const textarea = el('textarea', {
    class: 'textarea textarea--mono', rows: 8, placeholder: t(lang, 'pasteTextareaPlaceholder'), spellcheck: false, 'aria-label': t(lang, 'pasteTextareaLabel'),
  });
  const tools = el('div', { class: 'chips' }, TOOLS.filter((tool) => tool.text).map((tool) => (
    el('a', { class: 'chip', href: href(`tools/${tool.slug}/`) }, tool.name)
  )));
  tools.addEventListener('click', (event) => {
    if (!event.target.closest('a')) return;
    state.setText(textarea.value);
    dialog.close();
  });
  const dialog = el('dialog', { class: 'dialog' },
    el('h2', null, t(lang, 'pasteDialogTitle')),
    el('p', { class: 'muted' }, t(lang, 'pasteDialogHint')),
    textarea,
    el('p', { class: 'field__label' }, t(lang, 'pasteOpenWith')),
    tools,
    el('div', { class: 'dialog__actions' }, el('button', { class: 'btn', type: 'button', onClick: () => dialog.close() }, t(lang, 'pasteCancel'))));
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  textarea.focus();
}

export function wireBrowse(main) {
  const form = qs('[data-browse-filter]', main);
  const input = qs('input', form);
  const body = qs('[data-browse-body]', main);
  const initialParams = new URLSearchParams(location.search);
  if (initialParams.has('q') && !input.value) input.value = initialParams.get('q') || '';
  const sync = (kind) => {
    const params = new URLSearchParams(location.search);
    const query = input.value.trim();
    const category = params.get('category') || '';
    const type = kind === undefined ? (params.get('type') || '') : kind;
    if (query) params.set('q', query);
    else params.delete('q');
    if (type) params.set('type', type);
    else params.delete('type');
    const suffix = params.toString();
    history.replaceState(null, '', `${href('browse/')}${suffix ? `?${suffix}` : ''}`);
    body.innerHTML = browseBodyHTML({ root: href(''), query, category, kind: type, lang: settings.get().lang });
    // The list was swapped in place, so tell screen reader users how much is left.
    const shown = body.querySelectorAll('.tool-card').length;
    const status = qs('[data-browse-status]', main);
    if (status) status.textContent = t(settings.get().lang, 'browseStatus', { tools: pluralTools(settings.get().lang, shown) });
  };
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    sync();
  });
  input.addEventListener('input', debounce(() => sync(), 80));
  body.addEventListener('click', (event) => {
    const chip = event.target.closest('[data-kind]');
    if (!chip) return;
    sync(chip.dataset.kind);
    // The chips are re-rendered, so put focus back on the one that was pressed.
    qs(`[data-kind="${chip.dataset.kind}"]`, body)?.focus();
  });
  if (location.search) sync();
}

/** Sorting and file-kind filtering on a category page. */
export function wireCategory(main) {
  const bar = qs('[data-sort-bar]', main);
  const kindBar = qs('[data-cat-kind]', main);
  const status = qs('[data-cat-status]', main);
  const list = qs('.tool-cards', main);
  if (!bar || !list) return;
  const items = [...list.children];
  const byName = (a, b) => a.dataset.name.localeCompare(b.dataset.name);
  let activeSort = settings.get().sort;
  if (activeSort !== 'az' && activeSort !== 'recent') activeSort = 'default';
  let activeKind = '';

  const apply = (mode = activeSort, kind = activeKind) => {
    activeSort = mode;
    activeKind = kind;
    const order = recent.list().map((entry) => entry.slug);
    const rank = (item) => {
      const at = order.indexOf(item.dataset.slug);
      return at === -1 ? order.length : at;
    };
    const sorted = [...items];
    if (mode === 'az') sorted.sort(byName);
    else if (mode === 'recent') sorted.sort((a, b) => rank(a) - rank(b) || byName(a, b));
    let shown = 0;
    sorted.forEach((item) => {
      const kinds = item.dataset.kinds ? item.dataset.kinds.split(',') : [];
      const visible = !kind || kinds.includes(kind);
      item.hidden = !visible;
      if (visible) shown += 1;
      list.append(item);
    });
    qsa('[data-sort]', bar).forEach((button) => {
      const on = button.dataset.sort === mode;
      button.classList.toggle('is-active', on);
      button.setAttribute('aria-pressed', String(on));
    });
    if (kindBar) {
      qsa('[data-kind]', kindBar).forEach((button) => {
        const on = button.dataset.kind === kind;
        button.classList.toggle('is-active', on);
        button.setAttribute('aria-pressed', String(on));
      });
    }
    if (status) status.textContent = t(settings.get().lang, 'catShown', { tools: pluralTools(settings.get().lang, shown) });
    settings.update({ sort: mode });
  };

  bar.addEventListener('click', (event) => {
    const button = event.target.closest('[data-sort]');
    if (button) apply(button.dataset.sort, activeKind);
  });
  kindBar?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-kind]');
    if (button) apply(activeSort, button.dataset.kind);
  });
  apply(activeSort, '');
}

export function wireSavedList(main, kind) {
  const holder = qs(`[data-list="${kind}"]`, main);
  const lang = settings.get().lang;
  const emptyHTML = `<p class="empty">${esc(t(lang, kind === 'recent' ? 'recentEmpty' : 'favoritesEmpty'))}</p>`;
  const paint = () => {
    const entries = kind === 'recent' ? recent.list() : favorites.list().map((slug) => ({ slug }));
    const rows = entries.map((entry) => ({ entry, tool: toolBySlug(entry.slug) })).filter((row) => row.tool);
    holder.innerHTML = rows.length ? `<ul class="tool-cards tool-cards--removable">${rows.map(({ entry, tool }) => {
      const thumb = kind === 'recent' && typeof entry.thumb === 'string' && entry.thumb.startsWith('data:image/')
        ? `<img class="tool-card__thumb" src="${esc(entry.thumb)}" alt="" width="44" height="44" decoding="async">`
        : '';
      const file = kind === 'recent' && entry.file ? `<span class="tool-card__file">${esc(entry.file)}</span>` : '';
      return `<li><a class="tool-card${thumb ? ' tool-card--saved' : ''}" href="${href(`tools/${tool.slug}/`)}">${thumb}<span class="tool-card__text"><span class="tool-card__name">${esc(tool.name)}</span><span class="tool-card__desc">${esc(tool.description)}</span>${file}</span></a><button class="icon-btn" type="button" data-forget="${tool.slug}" aria-label="${esc(t(lang, 'removeItem', { name: tool.name }))}">${iconHTML('close', 16)}</button></li>`;
    }).join('')}</ul>` : emptyHTML;
  };
  paint();
  holder.addEventListener('click', (event) => {
    const button = event.target.closest('[data-forget]');
    if (!button) return;
    if (kind === 'recent') recent.forget(button.dataset.forget);
    else favorites.toggle(button.dataset.forget);
    paint();
  });
}

export function wireSettings(main) {
  const form = qs('[data-settings]', main);
  const importInput = qs('[data-import-input]', form);
  const paint = () => {
    const current = settings.get();
    qsa('input[name="theme"]', form).forEach((radio) => { radio.checked = radio.value === current.theme; });
    qsa('input[name="lang"]', form).forEach((radio) => { radio.checked = radio.value === current.lang; });
    qs('[data-count="recent"]', form).textContent = recent.list().length;
    qs('[data-count="favorites"]', form).textContent = favorites.list().length;
    const presetBadge = qs('[data-count="presets"]', form);
    if (presetBadge) presetBadge.textContent = studioPresets.count();
  };
  paint();
  form.addEventListener('change', (event) => {
    if (event.target.name === 'theme') {
      settings.update({ theme: event.target.value });
      applyTheme(event.target.value);
    } else if (event.target.name === 'lang') {
      setLang(event.target.value);
    }
  });
  importInput?.addEventListener('change', async () => {
    const file = importInput.files[0];
    importInput.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const res = importBackup(parsed);
      setLang(res.settings.lang);
      document.dispatchEvent(new CustomEvent('getthetools:themechange'));
      toast(t(res.settings.lang, 'backupImported', { favorites: res.favoritesCount, recent: res.recentCount }));
    } catch (err) {
      toast(err.message || 'Could not read backup file.', 'error');
    }
  });
  const onThemeChange = paint;
  document.addEventListener('getthetools:themechange', onThemeChange);
  state.onLeave(() => document.removeEventListener('getthetools:themechange', onThemeChange));
  main.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    const action = button?.dataset.action;
    const lang = settings.get().lang;
    if (action === 'clear-recent') {
      recent.clear();
      paint();
      toast(t(lang, 'clearedRecent'));
    } else if (action === 'clear-favorites') {
      favorites.clear();
      paint();
      toast(t(lang, 'clearedFavorites'));
    } else if (action === 'clear-presets') {
      studioPresets.clear();
      paint();
      toast(t(lang, 'clearedPresets'));
    } else if (action === 'export-backup') {
      const data = JSON.stringify(exportBackup(), null, 2);
      downloadText(data, `getthetools-backup-${new Date().toISOString().slice(0, 10)}.json`, 'application/json;charset=utf-8');
      toast(t(lang, 'backupExported'));
    } else if (action === 'import-backup') {
      importInput?.click();
    }
  });
}

export async function wireTool(main, tool) {
  const lang = settings.get().lang;
  const favorite = qs('[data-action="favorite"]', main);
  const paint = () => {
    const saved = favorites.has(tool.slug);
    favorite.setAttribute('aria-pressed', String(saved));
    qs('[data-fav-label]', favorite).textContent = t(settings.get().lang, saved ? 'saved' : 'save');
  };
  paint();
  favorite.addEventListener('click', () => {
    const saved = favorites.toggle(tool.slug);
    paint();
    toast(t(settings.get().lang, saved ? 'addedFav' : 'removedFav', { name: tool.name }));
  });
  const incoming = state.takeFiles();
  recent.touch(tool.slug, incoming.length ? { file: incoming[0].name.slice(0, 80) } : {});

  const body = qs('[data-tool-body]', main);
  const cleanups = [];
  state.onLeave(() => cleanups.splice(0).forEach((fn) => {
    try {
      fn();
    } catch (err) {
      console.error(err);
    }
  }));

  try {
    const module = await import(`../tools/${tool.module}.js?v=636`);
    const definition = tool.export ? module[tool.export] : module.default;
    body.replaceChildren();
    await definition.mount(body, {
      files: incoming,
      text: state.takeText(),
      lang,
      toast,
      onCleanup: (fn) => cleanups.push(fn),
    });
    // The thumbnail is only for the Recent list, so it is made after the tool is on screen.
    const picture = incoming.find((file) => /^image\//.test(file.type));
    if (picture) {
      thumbnailDataUrl(picture, 88)
        .then((thumb) => recent.touch(tool.slug, { thumb }))
        .catch(() => {});
    }
  } catch (err) {
    console.error(err);
    body.replaceChildren(el('div', { class: 'notice notice--error' },
      el('div', null, el('strong', null, 'This tool failed to load.'), el('p', null, err.message || String(err))),
      el('button', { class: 'btn', type: 'button', onClick: () => location.reload() }, 'Reload the page')));
  }
}

/** Lets files be dropped anywhere outside a tool's own drop zone to find a tool for them. */
export function wireGlobalDrop() {
  let armed = false;
  let overlay = null;
  const hasFiles = (event) => [...(event.dataTransfer?.types || [])].includes('Files');
  const overDropzone = (event) => Boolean(event.target.closest?.('[data-dropzone]'));
  const isToolPage = () => normalizePath(location.pathname).startsWith('/tools/');
  const hide = () => overlay?.classList.remove('is-visible');
  const sync = (event) => {
    overlay ??= el('div', { class: 'drop-overlay', 'aria-hidden': 'true' }, icon('upload', 40), el('p', null, t(settings.get().lang, 'dropOverlay')));
    if (!overlay.isConnected) document.body.append(overlay);
    const label = overlay.querySelector('p');
    if (label) label.textContent = t(settings.get().lang, 'dropOverlay');
    const visible = armed && !overDropzone(event);
    overlay.classList.toggle('is-visible', visible);
  };

  window.addEventListener('dragenter', (event) => {
    if (!hasFiles(event) || isToolPage()) return;
    armed = true;
    sync(event);
  });
  window.addEventListener('dragover', (event) => {
    if (!armed) return;
    if (!overDropzone(event)) event.preventDefault();
    sync(event);
  });
  window.addEventListener('dragleave', (event) => {
    if (!armed) return;
    if (!event.relatedTarget) {
      armed = false;
      hide();
    } else sync(event);
  });
  // Capture phase: runs before a drop zone's own handler and leaves those alone.
  window.addEventListener('drop', (event) => {
    if (overDropzone(event)) {
      armed = false;
      hide();
      return;
    }
    if (!armed) return;
    armed = false;
    hide();
    event.preventDefault();
    event.stopPropagation();
    const transfer = event.dataTransfer;
    filesFromDataTransfer(transfer).then((files) => {
      if (!files.length) return;
      if (homeShow && isHome()) homeShow(files);
      else {
        state.setFiles(files);
        go(href(''));
      }
    });
  }, true);
}
