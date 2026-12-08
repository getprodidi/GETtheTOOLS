// Header and sidebar behaviour: theme, language, drawer/rail state, shortcuts and search palette.
import { SITE, TOOLS, categoryBySlug, searchTools, toolBySlug, toolsIn } from './registry.js?v=628';
import { catName, normalizeLang, t } from './i18n.js';
import { el } from '../lib/dom.js';
import { escapeHtml as esc } from '../lib/format.js';
import { go, href } from './nav.js';
import { releaseTickerGroupHTML, sidebarCategoryToolsHTML } from './render.js?v=628';
import { applyLang, applySidebarState, applyTheme, favorites, isDark, recent, settings } from './store.js';
import { toast } from '../ui.js';

const TICKER_PAUSE_KEY = 'getthetools:ticker-paused';
const TICKER_DISMISS_KEY = 'getthetools:ticker-dismissed';

const SHELL_ACTIONS = new Set([
  'toggle-theme',
  'toggle-lang',
  'open-search',
  'collapse-sidebar',
  'open-sidebar',
  'close-sidebar',
  'toggle-cat',
  'toggle-ticker',
  'dismiss-ticker',
]);
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const desktopMedia = window.matchMedia('(min-width: 1024px)');

let palette = null;

function updateCollapseControl(lang) {
  const collapsed = Boolean(settings.get().sidebarCollapsed);
  const btn = document.querySelector('[data-action="collapse-sidebar"]');
  if (!btn) return;
  const label = t(lang, collapsed ? 'expandSidebar' : 'collapseSidebar');
  btn.setAttribute('aria-expanded', String(!collapsed));
  btn.setAttribute('aria-label', label);
  btn.setAttribute('title', label);
}

export function openMobileSidebar() {
  if (desktopMedia.matches) return;
  const sidebar = document.getElementById('app-sidebar');
  const backdrop = document.querySelector('.sidebar-backdrop');
  const trigger = document.querySelector('[data-action="open-sidebar"]');
  const shellMain = document.querySelector('.shell-main');
  if (!sidebar) return;
  sidebar.classList.add('is-open');
  if (backdrop) backdrop.hidden = false;
  if (shellMain) shellMain.inert = true;
  if (trigger) trigger.setAttribute('aria-expanded', 'true');
  document.documentElement.classList.add('sidebar-mobile-open');
  sidebar.querySelector('.sidebar__close')?.focus();
}

export function closeMobileSidebar({ restoreFocus = false } = {}) {
  const sidebar = document.getElementById('app-sidebar');
  const backdrop = document.querySelector('.sidebar-backdrop');
  const trigger = document.querySelector('[data-action="open-sidebar"]');
  const shellMain = document.querySelector('.shell-main');
  if (!sidebar?.classList.contains('is-open')) return;
  sidebar.classList.remove('is-open');
  if (backdrop) backdrop.hidden = true;
  if (shellMain) shellMain.inert = false;
  if (trigger) trigger.setAttribute('aria-expanded', 'false');
  document.documentElement.classList.remove('sidebar-mobile-open');
  if (restoreFocus) trigger?.focus();
}

function toggleDesktopSidebar() {
  const next = !settings.get().sidebarCollapsed;
  settings.update({ sidebarCollapsed: next });
  applySidebarState(next);
  updateCollapseControl(settings.get().lang);
}

function toggleCategoryGroup(button) {
  const slug = button.dataset.catToggle;
  const list = slug ? document.getElementById(`side-cat-${slug}`) : null;
  if (!list) return;
  const open = button.getAttribute('aria-expanded') !== 'true';
  button.setAttribute('aria-expanded', String(open));
  list.hidden = !open;
  const cat = categoryBySlug(slug);
  const lang = settings.get().lang;
  const name = cat ? catName(lang, cat.slug, cat.name) : slug;
  const label = t(lang, open ? 'collapseCat' : 'expandCat', { name });
  button.setAttribute('aria-label', label);
  button.setAttribute('title', label);
}

export function syncSidebarMeta() {
  const favSlugs = favorites.list();
  const recentCount = recent.list().length;

  const recentBadge = document.querySelector('[data-side-count="recent"]');
  if (recentBadge) {
    recentBadge.textContent = String(recentCount);
    recentBadge.hidden = recentCount === 0;
  }

  const favBadge = document.querySelector('[data-side-count="favorites"]');
  if (favBadge) {
    favBadge.textContent = String(favSlugs.length);
    favBadge.hidden = favSlugs.length === 0;
  }

  const pinnedSection = document.querySelector('[data-side-pinned]');
  const pinnedList = document.querySelector('[data-side-pinned-list]');
  if (pinnedSection && pinnedList) {
    const pinned = favSlugs.map(toolBySlug).filter(Boolean).slice(0, 5);
    pinnedSection.hidden = pinned.length === 0;
    pinnedList.innerHTML = pinned.map((tool) => (
      `<li><a class="side-sublink side-sublink--pinned" data-pinned-slug="${tool.slug}" href="${href(`tools/${tool.slug}/`)}" title="${esc(tool.name)}">${esc(tool.name)}</a></li>`
    )).join('');
  }
}

export function syncSidebarActive({ nav = '', category = '', toolSlug = '', context = '' } = {}) {
  const lang = settings.get().lang;
  const crumb = document.querySelector('[data-header-context]');
  if (crumb) crumb.textContent = context || t(lang, 'navHome');

  document.querySelectorAll('#app-sidebar [data-nav]').forEach((link) => {
    const active = Boolean(nav) && link.dataset.nav === nav && !category && !toolSlug;
    link.classList.toggle('is-active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });

  document.querySelectorAll('#app-sidebar [data-cat]').forEach((link) => {
    const activeCat = Boolean(category) && link.dataset.cat === category;
    link.classList.toggle('is-active', activeCat);
    if (activeCat && !toolSlug) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });

  if (category) {
    const list = document.getElementById(`side-cat-${category}`);
    const toggle = document.querySelector(`[data-cat-toggle="${category}"]`);
    if (list) {
      list.innerHTML = sidebarCategoryToolsHTML(category, { root: href(''), activeTool: toolSlug, lang });
      list.hidden = false;
    }
    if (toggle) {
      toggle.setAttribute('aria-expanded', 'true');
      const cat = categoryBySlug(category);
      const name = cat ? catName(lang, cat.slug, cat.name) : category;
      const label = t(lang, 'collapseCat', { name });
      toggle.setAttribute('aria-label', label);
      toggle.setAttribute('title', label);
    }
  }

  document.querySelectorAll('#app-sidebar [data-pinned-slug]').forEach((link) => {
    const active = Boolean(toolSlug) && link.dataset.pinnedSlug === toolSlug;
    link.classList.toggle('is-active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}

export function refreshChrome(rawLang) {
  const lang = normalizeLang(rawLang);
  const skip = document.querySelector('.skip');
  if (skip) skip.textContent = t(lang, 'skip');

  document.querySelectorAll('.brand').forEach((brand) => {
    brand.setAttribute('aria-label', t(lang, 'brandHome', { name: SITE.name }));
  });

  const menuBtn = document.querySelector('[data-action="open-sidebar"]');
  if (menuBtn) {
    menuBtn.setAttribute('aria-label', t(lang, 'menu'));
    const menuLabel = menuBtn.querySelector('span');
    if (menuLabel) menuLabel.textContent = t(lang, 'menu');
  }

  const closeBtn = document.querySelector('.sidebar__close');
  if (closeBtn) {
    closeBtn.setAttribute('aria-label', t(lang, 'closeMenu'));
    closeBtn.setAttribute('title', t(lang, 'closeMenu'));
  }

  const sidebar = document.getElementById('app-sidebar');
  if (sidebar) {
    sidebar.setAttribute('aria-label', t(lang, 'sidebarNav'));
    const scrollNav = sidebar.querySelector('.sidebar__scroll');
    if (scrollNav) scrollNav.setAttribute('aria-label', t(lang, 'sidebarNav'));
    updateCollapseControl(lang);

    const sideSearch = sidebar.querySelector('.side-search');
    if (sideSearch) {
      sideSearch.setAttribute('aria-label', t(lang, 'searchDialog'));
      sideSearch.setAttribute('title', t(lang, 'searchDialog'));
      const lbl = sideSearch.querySelector('.side-label');
      if (lbl) lbl.textContent = t(lang, 'search');
    }

    const titles = {
      'side-group-workspace': t(lang, 'workspaceGroup'),
      'side-group-pinned': t(lang, 'pinnedGroup'),
      'side-group-cats': t(lang, 'categoriesGroup'),
    };
    for (const [id, text] of Object.entries(titles)) {
      const node = document.getElementById(id);
      if (node) node.textContent = text;
    }

    const navLabels = {
      home: t(lang, 'navHome'),
      browse: t(lang, 'navBrowse'),
      recent: t(lang, 'navRecent'),
      favorites: t(lang, 'navFavorites'),
      settings: t(lang, 'settings'),
      privacy: t(lang, 'footerPrivacy'),
    };
    sidebar.querySelectorAll('[data-nav]').forEach((link) => {
      const text = navLabels[link.dataset.nav];
      if (!text) return;
      link.setAttribute('aria-label', text);
      link.setAttribute('title', text);
      const lbl = link.querySelector('.side-label');
      if (lbl) lbl.textContent = text;
    });

    sidebar.querySelectorAll('[data-cat]').forEach((link) => {
      const slug = link.dataset.cat;
      const cat = categoryBySlug(slug);
      if (!cat) return;
      const text = catName(lang, cat.slug, cat.name);
      const count = toolsIn(cat.slug).length;
      link.setAttribute('aria-label', `${text} (${count})`);
      link.setAttribute('title', `${text} (${count})`);
      const lbl = link.querySelector('.side-label');
      if (lbl) lbl.textContent = text;
      const toggle = sidebar.querySelector(`[data-cat-toggle="${slug}"]`);
      if (toggle) {
        const open = toggle.getAttribute('aria-expanded') === 'true';
        const toggleLabel = t(lang, open ? 'collapseCat' : 'expandCat', { name: text });
        toggle.setAttribute('aria-label', toggleLabel);
        toggle.setAttribute('title', toggleLabel);
      }
      const allLink = sidebar.querySelector(`#side-cat-${slug} .side-sublink--all`);
      if (allLink) allLink.textContent = t(lang, 'allCatTools', { count });
    });

    const statusLabel = sidebar.querySelector('.sidebar__status .side-label');
    if (statusLabel) statusLabel.textContent = t(lang, 'localBadge');
  }

  const langBtn = document.querySelector('[data-action="toggle-lang"]');
  if (langBtn) {
    langBtn.textContent = t(lang, 'langShort');
    langBtn.setAttribute('aria-label', t(lang, 'switchLang'));
    langBtn.setAttribute('title', t(lang, 'switchLang'));
  }

  const themeBtn = document.querySelector('[data-action="toggle-theme"]');
  if (themeBtn) themeBtn.setAttribute('aria-label', t(lang, 'switchTheme'));

  const searchSpan = document.querySelector('[data-action="open-search"]:not(.side-search) span');
  if (searchSpan) searchSpan.textContent = t(lang, 'search');

  const settingsLink = document.querySelector('header .nav__actions a.icon-btn');
  if (settingsLink) {
    settingsLink.setAttribute('aria-label', t(lang, 'settings'));
    settingsLink.setAttribute('title', t(lang, 'settings'));
  }

  if (palette) {
    palette.dialog.setAttribute('aria-label', t(lang, 'searchDialog'));
    palette.input.setAttribute('placeholder', t(lang, 'searchPlaceholder'));
    palette.input.setAttribute('aria-label', t(lang, 'searchPlaceholder'));
    palette.list.setAttribute('aria-label', t(lang, 'toolDirectory'));
    palette.empty.textContent = t(lang, 'searchEmpty');
    const cmdBarLabel = palette.dialog.querySelector('.palette__cmds-label');
    if (cmdBarLabel) cmdBarLabel.textContent = t(lang, 'paletteCmdsLabel');
    const foot = document.getElementById('palette-foot');
    if (foot) foot.textContent = t(lang, 'paletteHint', { count: TOOLS.length });
    if (palette.dialog.open) paintList();
  }

  const footNote = document.querySelector('.foot__note');
  if (footNote) footNote.innerHTML = `<span class="brand__mark">${esc(SITE.name)}</span> ${esc(t(lang, 'footerNote'))}`;

  const footNav = document.querySelector('.foot__links');
  if (footNav) {
    footNav.setAttribute('aria-label', t(lang, 'footerNav'));
    const labels = [t(lang, 'footerBrowse'), t(lang, 'footerFavorites'), t(lang, 'footerSettings'), t(lang, 'footerPrivacy')];
    footNav.querySelectorAll('a:not([data-external-link])').forEach((link, idx) => {
      if (labels[idx]) link.textContent = labels[idx];
    });
  }

  syncReleaseTicker(lang);
}

function syncReleaseTicker(rawLang) {
  const bar = document.querySelector('[data-release-bar]');
  if (!bar) return;
  const lang = normalizeLang(rawLang);
  const ver = bar.dataset.releaseBar || 'v628';
  let dismissed = false;
  let paused = false;
  try {
    dismissed = localStorage.getItem(TICKER_DISMISS_KEY) === ver;
    paused = localStorage.getItem(TICKER_PAUSE_KEY) === '1';
  } catch {}
  bar.hidden = dismissed;
  bar.classList.toggle('is-paused', paused);
  bar.setAttribute('aria-label', t(lang, 'releaseRegion'));

  const badge = bar.querySelector('[data-release-label]');
  if (badge) badge.textContent = t(lang, 'releaseLabel');

  const root = href('');
  const mainGroup = bar.querySelector('[data-release-group="main"]');
  const cloneGroup = bar.querySelector('[data-release-group="clone"]');
  if (mainGroup) mainGroup.innerHTML = releaseTickerGroupHTML({ root, lang, clone: false });
  if (cloneGroup) cloneGroup.innerHTML = releaseTickerGroupHTML({ root, lang, clone: true });

  const toggleBtn = bar.querySelector('[data-action="toggle-ticker"]');
  if (toggleBtn) {
    toggleBtn.setAttribute('aria-pressed', String(paused));
    toggleBtn.textContent = t(lang, paused ? 'releasePlay' : 'releasePause');
    const aria = t(lang, paused ? 'releasePlayAria' : 'releasePauseAria');
    toggleBtn.setAttribute('aria-label', aria);
    toggleBtn.setAttribute('title', aria);
  }
  const closeBtn = bar.querySelector('[data-action="dismiss-ticker"]');
  if (closeBtn) {
    const aria = t(lang, 'releaseDismissAria');
    closeBtn.setAttribute('aria-label', aria);
    closeBtn.setAttribute('title', aria);
  }
}

export function wireShell() {
  const initial = settings.get();
  applyTheme(initial.theme);
  applyLang(initial.lang);
  applySidebarState(initial.sidebarCollapsed);
  updateCollapseControl(initial.lang);
  syncSidebarMeta();
  syncReleaseTicker(initial.lang);

  document.querySelectorAll('[data-kbd]').forEach((kbd) => {
    kbd.textContent = isMac ? '⌘ K' : 'Ctrl K';
  });

  desktopMedia.addEventListener('change', (event) => {
    if (event.matches) closeMobileSidebar();
  });

  document.addEventListener('click', (event) => {
    const target = event.target.closest('[data-action]');
    if (!target || !SHELL_ACTIONS.has(target.dataset.action)) return;
    event.preventDefault();
    const action = target.dataset.action;
    if (action === 'toggle-theme') toggleTheme();
    else if (action === 'toggle-lang') toggleLang();
    else if (action === 'open-search') {
      closeMobileSidebar();
      openPalette();
    } else if (action === 'collapse-sidebar') toggleDesktopSidebar();
    else if (action === 'open-sidebar') openMobileSidebar();
    else if (action === 'close-sidebar') closeMobileSidebar({ restoreFocus: true });
    else if (action === 'toggle-cat') toggleCategoryGroup(target);
    else if (action === 'toggle-ticker') {
      const bar = document.querySelector('[data-release-bar]');
      if (bar) {
        const nextPaused = !bar.classList.contains('is-paused');
        try { localStorage.setItem(TICKER_PAUSE_KEY, nextPaused ? '1' : '0'); } catch {}
        syncReleaseTicker(settings.get().lang);
      }
    } else if (action === 'dismiss-ticker') {
      const bar = document.querySelector('[data-release-bar]');
      if (bar) {
        const ver = bar.dataset.releaseBar || 'v628';
        try { localStorage.setItem(TICKER_DISMISS_KEY, ver); } catch {}
        bar.hidden = true;
      }
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && document.getElementById('app-sidebar')?.classList.contains('is-open')) {
      event.preventDefault();
      closeMobileSidebar({ restoreFocus: true });
      return;
    }
    const inField = Boolean(
      event.target?.closest?.('input, textarea, select, [contenteditable="true"]')
      && !event.target?.closest?.('dialog:not([open])'),
    );
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      closeMobileSidebar();
      openPalette();
      return;
    }
    if (event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === 't') {
      event.preventDefault();
      toggleTheme();
      return;
    }
    if (event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === 'l') {
      event.preventDefault();
      toggleLang();
      return;
    }
    if (event.key === '?' && !event.ctrlKey && !event.metaKey && !inField && !document.querySelector('dialog[open]')) {
      event.preventDefault();
      openShortcutsDialog();
    }
  });

  document.addEventListener('getthetools:savedchange', syncSidebarMeta);

  const dialog = document.getElementById('search-dialog');
  if (dialog) {
    palette = {
      dialog,
      input: dialog.querySelector('input'),
      list: dialog.querySelector('ul'),
      empty: dialog.querySelector('.palette__empty'),
      items: [],
      cursor: 0,
    };
    wirePalette(palette);
  }

  if (normalizeLang(initial.lang) !== 'en') refreshChrome(initial.lang);
}

export function toggleTheme() {
  settings.update({ theme: isDark() ? 'light' : 'dark' });
  applyTheme(settings.get().theme);
  document.dispatchEvent(new CustomEvent('getthetools:themechange'));
}

export function setLang(next) {
  const lang = normalizeLang(next);
  settings.update({ lang });
  applyLang(lang);
  refreshChrome(lang);
  document.dispatchEvent(new CustomEvent('getthetools:langchange'));
}

export function toggleLang() {
  setLang(settings.get().lang === 'id' ? 'en' : 'id');
}

function shellCommands(lang) {
  return [
    { id: 'theme', name: t(lang, 'cmdToggleTheme'), desc: t(lang, 'cmdToggleThemeDesc'), cat: t(lang, 'cmdCat'), run: toggleTheme },
    { id: 'lang', name: t(lang, 'cmdToggleLang'), desc: t(lang, 'cmdToggleLangDesc'), cat: t(lang, 'cmdCat'), run: toggleLang },
    { id: 'sidebar', name: t(lang, 'cmdSidebar'), desc: t(lang, 'cmdSidebarDesc'), cat: t(lang, 'cmdCat'), run: toggleDesktopSidebar },
    { id: 'screenshot', name: t(lang, 'cmdScreenshot'), desc: t(lang, 'cmdScreenshotDesc'), cat: t(lang, 'cmdCat'), run: () => go(href('tools/screenshot-studio/')) },
    { id: 'photo', name: t(lang, 'cmdPhotoEditor'), desc: t(lang, 'cmdPhotoEditorDesc'), cat: t(lang, 'cmdCat'), run: () => go(href('tools/photo-editor/')) },
    { id: 'shortcuts', name: t(lang, 'cmdShortcuts'), desc: t(lang, 'cmdShortcutsDesc'), cat: t(lang, 'cmdCat'), run: openShortcutsDialog },
    { id: 'browse', name: t(lang, 'cmdBrowse'), desc: t(lang, 'cmdBrowseDesc'), cat: t(lang, 'cmdCat'), run: () => go(href('browse/')) },
    { id: 'favorites', name: t(lang, 'cmdFavorites'), desc: t(lang, 'cmdFavoritesDesc'), cat: t(lang, 'cmdCat'), run: () => go(href('favorites/')) },
    { id: 'recent', name: t(lang, 'cmdRecent'), desc: t(lang, 'cmdRecentDesc'), cat: t(lang, 'cmdCat'), run: () => go(href('recent/')) },
    { id: 'settings', name: t(lang, 'cmdSettings'), desc: t(lang, 'cmdSettingsDesc'), cat: t(lang, 'cmdCat'), run: () => go(href('settings/')) },
    { id: 'privacy', name: t(lang, 'cmdPrivacy'), desc: t(lang, 'cmdPrivacyDesc'), cat: t(lang, 'cmdCat'), run: () => go(href('privacy/')) },
    { id: 'donate', name: t(lang, 'cmdDonate'), desc: t(lang, 'cmdDonateDesc'), cat: t(lang, 'cmdCat'), run: () => window.open(SITE.donateUrl, '_blank', 'noopener,noreferrer') },
    { id: 'clear-recent', name: t(lang, 'cmdClearRecent'), desc: t(lang, 'cmdClearRecentDesc'), cat: t(lang, 'cmdCat'), run: () => { recent.clear(); toast(t(lang, 'clearedRecent')); } },
  ];
}

function queryItems(raw, lang) {
  const q = String(raw || '').trim();
  if (q.startsWith('>')) {
    const terms = q.slice(1).trim().toLowerCase().split(/\s+/).filter(Boolean);
    return shellCommands(lang)
      .filter((cmd) => terms.every((term) => `${cmd.name} ${cmd.desc} ${cmd.id}`.toLowerCase().includes(term)))
      .slice(0, 8);
  }
  return searchTools(q).slice(0, 8);
}

function openShortcutsDialog() {
  const lang = settings.get().lang;
  const mod = isMac ? 'Cmd' : 'Ctrl';
  const rows = [
    [`${mod} K`, t(lang, 'shortcutOpenSearch')],
    ['/', t(lang, 'shortcutFocusHome')],
    ['?', t(lang, 'shortcutShortcuts')],
    ['Alt T', t(lang, 'shortcutTheme')],
    ['Alt L', t(lang, 'shortcutLang')],
    ['Esc', t(lang, 'shortcutClose')],
  ];
  const dialog = el('dialog', { class: 'dialog', 'aria-label': t(lang, 'shortcutsTitle') },
    el('h2', null, t(lang, 'shortcutsTitle')),
    el('p', { class: 'muted' }, t(lang, 'shortcutsHint')),
    el('div', { class: 'shortcut-list' }, rows.map(([key, label]) => (
      el('div', { class: 'shortcut-row' }, el('span', null, label), el('kbd', { class: 'kbd' }, key))
    ))),
    el('div', { class: 'dialog__actions' },
      el('button', { class: 'btn btn--dark', type: 'button', onClick: () => dialog.close() }, 'OK')));
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

function paintList() {
  const { items, list, input, empty } = palette;
  const lang = settings.get().lang;
  list.innerHTML = items.map((item, index) => {
    const sel = index === palette.cursor;
    if (item.run) {
      return `<li role="option" id="palette-option-${index}" aria-selected="${sel}"><button type="button" data-cmd="${esc(item.id)}"><span class="palette__main"><span class="palette__name">${esc(item.name)}</span><span class="palette__desc">${esc(item.desc)}</span></span><span class="palette__cat">${esc(item.cat)}</span></button></li>`;
    }
    const cat = categoryBySlug(item.category);
    return `<li role="option" id="palette-option-${index}" aria-selected="${sel}"><a href="${href(`tools/${item.slug}/`)}" data-slug="${item.slug}"><span class="palette__main"><span class="palette__name">${esc(item.name)}</span><span class="palette__desc">${esc(item.description)}</span></span><span class="palette__cat">${esc(catName(lang, cat.slug, cat.name))}</span></a></li>`;
  }).join('');
  empty.hidden = items.length > 0;
  input.setAttribute('aria-activedescendant', items.length ? `palette-option-${palette.cursor}` : '');
}

function openPalette() {
  if (!palette) return;
  if (palette.dialog.open) {
    palette.input.focus();
    return;
  }
  const lang = settings.get().lang;
  const foot = document.getElementById('palette-foot');
  if (foot) foot.textContent = t(lang, 'paletteHint', { count: TOOLS.length });
  palette.input.value = '';
  palette.items = queryItems('', lang);
  palette.cursor = 0;
  paintList();
  palette.dialog.showModal();
  palette.input.focus();
}

function wirePalette(p) {
  if (!p.dialog.querySelector('.palette__cmds')) {
    const quickBar = el('div', { class: 'palette__cmds' },
      el('span', { class: 'palette__cmds-label' }, t(settings.get().lang, 'paletteCmdsLabel')),
      el('button', { type: 'button', class: 'palette__cmd-chip', onClick: () => { p.input.value = '>'; p.input.dispatchEvent(new Event('input')); p.input.focus(); } }, '> Commands'),
      el('button', { type: 'button', class: 'palette__cmd-chip', onClick: () => { toggleTheme(); p.dialog.close(); } }, 'Theme'),
      el('button', { type: 'button', class: 'palette__cmd-chip', onClick: () => { toggleDesktopSidebar(); p.dialog.close(); } }, 'Sidebar'),
      el('button', { type: 'button', class: 'palette__cmd-chip', onClick: () => { toggleLang(); p.dialog.close(); } }, 'EN / ID'),
      el('button', { type: 'button', class: 'palette__cmd-chip', onClick: () => { p.dialog.close(); openShortcutsDialog(); } }, '? Shortcuts'));
    p.list.before(quickBar);
  }

  const move = (delta) => {
    if (!p.items.length) return;
    p.cursor = (p.cursor + delta + p.items.length) % p.items.length;
    [...p.list.children].forEach((li, index) => li.setAttribute('aria-selected', String(index === p.cursor)));
    p.list.children[p.cursor].scrollIntoView({ block: 'nearest' });
    p.input.setAttribute('aria-activedescendant', `palette-option-${p.cursor}`);
  };

  p.input.addEventListener('input', () => {
    p.items = queryItems(p.input.value, settings.get().lang);
    p.cursor = 0;
    paintList();
  });

  p.input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      move(1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      move(-1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const item = p.items[p.cursor];
      if (!item) return;
      p.input.blur();
      p.dialog.close();
      if (item.run) item.run();
      else go(href(`tools/${item.slug}/`));
    }
  });

  // A click on a result closes the dialog; tool links go through the router, commands run inline.
  p.list.addEventListener('click', (event) => {
    const cmdBtn = event.target.closest('button[data-cmd]');
    if (cmdBtn) {
      const cmd = p.items.find((item) => item.id === cmdBtn.dataset.cmd);
      p.dialog.close();
      cmd?.run();
      return;
    }
    if (event.target.closest('a')) p.dialog.close();
  });

  p.dialog.addEventListener('click', (event) => {
    if (event.target === p.dialog) p.dialog.close();
  });

  p.dialog.addEventListener('cancel', () => {
    p.input.blur();
  });
  p.dialog.addEventListener('close', () => {
    if (document.activeElement === p.input) p.input.blur();
  });
}
