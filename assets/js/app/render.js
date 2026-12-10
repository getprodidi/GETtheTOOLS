// Page markup as strings. The page generator writes these into static HTML files and the
// browser app reuses them when navigating, so both stay identical. No DOM access here.

import { CATEGORIES, MOST_USED, QUICK_ACTIONS, SITE, TOOLS, categoryBySlug, searchTools, toolBySlug, toolsIn } from './registry.js?v=637';
import { catBlurb, catName, pluralTools, t } from './i18n.js';
import { FILE_KINDS, acceptsKind, kindCounts, toolKinds } from '../lib/filekinds.js';
import { iconHTML } from '../lib/icons.js?v=637';
import { escapeHtml as esc } from '../lib/format.js';

const toolHref = (tool, root = '') => `${root}tools/${tool.slug}/`;
const toolLink = (tool, root) => `<a class="tool-link" href="${toolHref(tool, root)}">${esc(tool.name)}</a>`;
const brandLogoHTML = (size = 22) => `<svg class="brand__glyph" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><rect x="0.75" y="0.75" width="30.5" height="30.5" rx="7.5" fill="#0a0a0a" stroke="rgba(255,255,255,0.24)" stroke-width="1.5"/><path d="M12 10.5V8.4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2.1" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/><rect x="6.5" y="10.8" width="19" height="14.2" rx="3" fill="none" stroke="#ffffff" stroke-width="2.2"/><path d="M6.5 16.5h19" stroke="#ffffff" stroke-width="2"/><rect x="13.8" y="14.2" width="4.4" height="4.6" rx="1.1" fill="#ffffff"/></svg>`;
const brandWordmarkHTML = (size = 22) => `${brandLogoHTML(size)}<span class="brand__text"><span class="brand__mark">${esc(SITE.mark)}</span><span class="brand__mid">${esc(SITE.mid)}</span><span class="brand__mark">${esc(SITE.rest)}</span></span>`;

export function sidebarCategoryToolsHTML(categorySlug, { root = '', activeTool = '', lang = 'en' } = {}) {
  const tools = toolsIn(categorySlug);
  const preview = tools.slice(0, 6);
  const active = activeTool ? tools.find((item) => item.slug === activeTool) : null;
  if (active && !preview.some((item) => item.slug === active.slug)) {
    preview[preview.length - 1] = active;
  }
  return `${preview.map((tool) => `<li><a class="side-sublink${activeTool === tool.slug ? ' is-active' : ''}" data-tool-link="${tool.slug}" href="${toolHref(tool, root)}"${activeTool === tool.slug ? ' aria-current="page"' : ''}>${esc(tool.name)}</a></li>`).join('')}<li><a class="side-sublink side-sublink--all" href="${root}${categorySlug}/">${esc(t(lang, 'allCatTools', { count: tools.length }))}</a></li>`;
}

export function sidebarHTML({ root = '', active = '', activeCategory = '', activeTool = '', lang = 'en' } = {}) {
  const workspace = [
    { key: 'home', path: '', label: t(lang, 'navHome'), icon: 'home' },
    { key: 'browse', path: 'browse/', label: t(lang, 'navBrowse'), icon: 'grid', count: String(TOOLS.length) },
    { key: 'recent', path: 'recent/', label: t(lang, 'navRecent'), icon: 'clock', countKey: 'recent' },
    { key: 'favorites', path: 'favorites/', label: t(lang, 'navFavorites'), icon: 'star', countKey: 'favorites' },
  ];

  const workspaceRows = workspace.map((item) => {
    const isActive = active === item.key && !activeCategory && !activeTool;
    const badge = item.count
      ? `<span class="side-count">${esc(item.count)}</span>`
      : item.countKey
        ? `<span class="side-count" data-side-count="${item.countKey}" hidden>0</span>`
        : '';
    return `<a class="side-link${isActive ? ' is-active' : ''}" data-nav="${item.key}" href="${root}${item.path}" aria-label="${esc(item.label)}" title="${esc(item.label)}"${isActive ? ' aria-current="page"' : ''}>${iconHTML(item.icon, 16)}<span class="side-label">${esc(item.label)}</span>${badge}</a>`;
  }).join('');

  const categoryRows = CATEGORIES.filter((cat) => toolsIn(cat.slug).length).map((cat) => {
    const tools = toolsIn(cat.slug);
    const label = catName(lang, cat.slug, cat.name);
    const isActiveCat = activeCategory === cat.slug;
    const isOpen = isActiveCat;
    return `<div class="side-cat" data-cat-group="${cat.slug}">
      <div class="side-cat__row">
        <a class="side-link${isActiveCat ? ' is-active' : ''}" data-cat="${cat.slug}" href="${root}${cat.slug}/" aria-label="${esc(label)} (${tools.length})" title="${esc(label)} (${tools.length})"${isActiveCat && !activeTool ? ' aria-current="page"' : ''}>${iconHTML(cat.icon, 16)}<span class="side-label">${esc(label)}</span><span class="side-count">${tools.length}</span></a>
        <button class="side-cat__toggle" type="button" data-action="toggle-cat" data-cat-toggle="${cat.slug}" aria-expanded="${String(isOpen)}" aria-controls="side-cat-${cat.slug}" aria-label="${esc(t(lang, isOpen ? 'collapseCat' : 'expandCat', { name: label }))}" title="${esc(t(lang, isOpen ? 'collapseCat' : 'expandCat', { name: label }))}">${iconHTML('chevronDown', 14)}</button>
      </div>
      <ul class="side-sublist" id="side-cat-${cat.slug}"${isOpen ? '' : ' hidden'}>${sidebarCategoryToolsHTML(cat.slug, { root, activeTool, lang })}</ul>
    </div>`;
  }).join('');

  const footerLink = (key, path, label, iconName) => {
    const isActive = active === key;
    return `<a class="side-link${isActive ? ' is-active' : ''}" data-nav="${key}" href="${root}${path}" aria-label="${esc(label)}" title="${esc(label)}"${isActive ? ' aria-current="page"' : ''}>${iconHTML(iconName, 16)}<span class="side-label">${esc(label)}</span></a>`;
  };

  return `<aside class="sidebar" id="app-sidebar" aria-label="${esc(t(lang, 'sidebarNav'))}">
  <div class="sidebar__head">
    <a class="brand sidebar__brand" href="${root}" aria-label="${esc(t(lang, 'brandHome', { name: SITE.name }))}">${brandWordmarkHTML()}</a>
    <button class="icon-btn sidebar__collapse" type="button" data-action="collapse-sidebar" aria-expanded="true" aria-controls="app-sidebar" aria-label="${esc(t(lang, 'collapseSidebar'))}" title="${esc(t(lang, 'collapseSidebar'))}">${iconHTML('panelLeft', 18)}</button>
    <button class="icon-btn sidebar__close" type="button" data-action="close-sidebar" aria-label="${esc(t(lang, 'closeMenu'))}" title="${esc(t(lang, 'closeMenu'))}">${iconHTML('close', 18)}</button>
  </div>
  <div class="sidebar__search-wrap">
    <button class="side-search" type="button" data-action="open-search" aria-label="${esc(t(lang, 'searchDialog'))}" title="${esc(t(lang, 'searchDialog'))}">${iconHTML('search', 16)}<span class="side-label">${esc(t(lang, 'search'))}</span><kbd class="kbd" data-kbd>Ctrl K</kbd></button>
  </div>
  <nav class="sidebar__scroll" aria-label="${esc(t(lang, 'sidebarNav'))}">
    <section class="side-group" aria-labelledby="side-group-workspace">
      <h2 class="side-group__title" id="side-group-workspace">${esc(t(lang, 'workspaceGroup'))}</h2>
      <div class="side-group__items">${workspaceRows}</div>
    </section>
    <section class="side-group" data-side-pinned aria-labelledby="side-group-pinned" hidden>
      <h2 class="side-group__title" id="side-group-pinned">${esc(t(lang, 'pinnedGroup'))}</h2>
      <ul class="side-list" data-side-pinned-list></ul>
    </section>
    <section class="side-group" aria-labelledby="side-group-cats">
      <h2 class="side-group__title" id="side-group-cats">${esc(t(lang, 'categoriesGroup'))}</h2>
      <div class="side-group__items">${categoryRows}</div>
    </section>
  </nav>
  <div class="sidebar__foot">
    <div class="side-group__items">
      <a class="side-link side-link--donate" href="${esc(SITE.donateUrl)}" target="_blank" rel="noopener noreferrer" aria-label="Donate" title="Donate">${iconHTML('heart', 16)}<span class="side-label">Donate</span></a>
      ${footerLink('settings', 'settings/', t(lang, 'settings'), 'settings')}
      ${footerLink('privacy', 'privacy/', t(lang, 'footerPrivacy'), 'shield')}
    </div>
    <div class="sidebar__social" role="group" aria-label="Social media">
      <a class="side-social" href="${esc(SITE.linkedinUrl)}" target="_blank" rel="noopener noreferrer" aria-label="LinkedIn" title="LinkedIn">${iconHTML('linkedin', 15)}<span class="side-label">LinkedIn</span></a>
      <a class="side-social" href="${esc(SITE.githubUrl)}" target="_blank" rel="noopener noreferrer" aria-label="GitHub" title="GitHub">${iconHTML('github', 15)}<span class="side-label">GitHub</span></a>
    </div>
    <p class="sidebar__status"><span class="local-dot" aria-hidden="true"></span><span class="side-label">${esc(t(lang, 'localBadge'))}</span></p>
  </div>
</aside>`;
}

const RELEASE_TICKER_ITEMS = [
  { slug: 'invoice-generator', en: 'Invoice Generator Pro (3 Templates, 140+ Currencies, Multi-Tax, QR, Signature, PDF)', id: 'Invoice Generator Pro (3 Template, 140+ Mata Uang, PPN/Multi-Pajak, QR, Tanda Tangan, PDF)' },
  { slug: 'id-photo-maker', en: 'Pas Photo & ID Print Sheet Maker (300 DPI Red/Blue Backdrop, 4R/A4)', id: 'Pas Foto & Cetak Lembar 4R/A4 (Latar Merah/Biru 300 DPI)' },
  { slug: 'certificate-studio', en: 'Bulk Certificate & Event Badge Studio (CSV, QR, ZIP, Multi-Page PDF)', id: 'Studio Sertifikat Massal & Badge Acara (CSV, QR, ZIP, PDF)' },
  { slug: 'subtitle-studio', en: 'Subtitle & Captions Studio (SRT/VTT/LRC, Sync, FPS Scale)', id: 'Studio Subtitle & Takarir (SRT/VTT/LRC, Sinkron Video, FPS)' },
  { slug: 'teleprompter', en: 'Fullscreen Teleprompter Studio (WPM Scroll, Glass Mirror Flip)', id: 'Studio Teleprompter Layar Penuh (Kecepatan WPM, Mirror Kaca)' },
  { slug: 'har-analyzer', en: 'HAR Network Waterfall Analyzer (cURL Export & Token Redaction)', id: 'Analis Waterfall Jaringan HAR (Ekspor cURL & Redaksi Token)' },
  { slug: 'shamir-steg-studio', en: 'Shamir K-of-N Secret Splitter & PNG AES Steganography', id: 'Pemecah Rahasia Shamir K-of-N & Steganografi PNG AES-256' },
  { slug: 'image-vectorizer', en: 'Image to SVG Vector Tracer (Monochrome & K-Means Multi-Color)', id: 'Konverter Gambar ke Vektor SVG (Monokrom & Multi-Warna)' },
  { slug: 'css-layout-motion-studio', en: 'CSS Cubic-Bezier, @keyframes & Grid/Flex Visual Studio', id: 'Studio CSS Cubic-Bezier, @keyframes & Tata Letak Grid/Flex' },
];

export function releaseTickerGroupHTML({ root = '', lang = 'en', clone = false } = {}) {
  const isId = lang === 'id';
  const tabAttr = clone ? ' tabindex="-1"' : '';
  return RELEASE_TICKER_ITEMS.map((item) => (
    `<a class="release-bar__item" href="${root}tools/${item.slug}/" data-release-slug="${item.slug}"${tabAttr}><span class="release-bar__sep" aria-hidden="true">/</span><span>${esc(isId ? item.id : item.en)}</span></a>`
  )).join('');
}

export function releaseBannerHTML({ root = '', lang = 'en' } = {}) {
  return `<div class="release-bar" data-release-bar="v637" role="region" aria-label="${esc(t(lang, 'releaseRegion'))}">
  <span class="release-bar__badge" data-release-label>${esc(t(lang, 'releaseLabel'))}</span>
  <div class="release-bar__viewport">
    <div class="release-bar__track">
      <div class="release-bar__group" data-release-group="main">${releaseTickerGroupHTML({ root, lang, clone: false })}</div>
      <div class="release-bar__group release-bar__group--clone" data-release-group="clone" aria-hidden="true">${releaseTickerGroupHTML({ root, lang, clone: true })}</div>
    </div>
  </div>
  <div class="release-bar__controls">
    <button class="release-bar__btn" type="button" data-action="toggle-ticker" aria-pressed="false" aria-label="${esc(t(lang, 'releasePauseAria'))}" title="${esc(t(lang, 'releasePauseAria'))}">${esc(t(lang, 'releasePause'))}</button>
    <button class="release-bar__btn release-bar__btn--close" type="button" data-action="dismiss-ticker" aria-label="${esc(t(lang, 'releaseDismissAria'))}" title="${esc(t(lang, 'releaseDismissAria'))}">${iconHTML('close', 14)}</button>
  </div>
</div>`;
}

export function headerHTML({ root = '', context = '', lang = 'en' } = {}) {
  const brand = `<a class="brand nav__brand" href="${root}" aria-label="${esc(t(lang, 'brandHome', { name: SITE.name }))}">${brandWordmarkHTML()}</a>`;

  return `<header class="site-head">
  <div class="container nav">
    <button class="menu-btn" type="button" data-action="open-sidebar" aria-expanded="false" aria-controls="app-sidebar" aria-label="${esc(t(lang, 'menu'))}">${iconHTML('menu', 18)}<span>${esc(t(lang, 'menu'))}</span></button>
    ${brand}
    <p class="nav__crumb" data-header-context>${esc(context || t(lang, 'navHome'))}</p>
    <div class="nav__actions">
      <a class="donate-btn" href="${esc(SITE.donateUrl)}" target="_blank" rel="noopener noreferrer" aria-label="Donate" title="Donate">${iconHTML('heart', 15)}<span>Donate</span></a>
      <button class="lang-btn" type="button" data-action="toggle-lang" aria-label="${esc(t(lang, 'switchLang'))}" title="${esc(t(lang, 'switchLang'))}">${esc(t(lang, 'langShort'))}</button>
      <button class="icon-btn" type="button" data-action="toggle-theme" aria-label="${esc(t(lang, 'switchTheme'))}">${iconHTML('moon', 20, 'icon-theme-dark')}${iconHTML('sun', 20, 'icon-theme-light')}</button>
      <button class="search-btn" type="button" data-action="open-search">${iconHTML('search', 18)}<span>${esc(t(lang, 'search'))}</span><kbd class="kbd" data-kbd>Ctrl K</kbd></button>
      <a class="icon-btn" href="${root}settings/" aria-label="${esc(t(lang, 'settings'))}" title="${esc(t(lang, 'settings'))}">${iconHTML('settings', 20)}</a>
    </div>
  </div>
</header>
${releaseBannerHTML({ root, lang })}
<dialog class="palette" id="search-dialog" aria-label="${esc(t(lang, 'searchDialog'))}">
  <div class="palette__bar">${iconHTML('search', 18)}<input class="palette__input" type="text" placeholder="${esc(t(lang, 'searchPlaceholder'))}" aria-label="${esc(t(lang, 'searchPlaceholder'))}" autocomplete="off" spellcheck="false"><kbd class="kbd">Esc</kbd></div>
  <ul class="palette__list" role="listbox" aria-label="${esc(t(lang, 'toolDirectory'))}"></ul>
  <p class="palette__empty" hidden>${esc(t(lang, 'searchEmpty'))}</p>
  <p class="palette__foot" id="palette-foot">${esc(t(lang, 'paletteHint', { count: TOOLS.length }))}</p>
</dialog>`;
}

export function footerHTML({ root = '', lang = 'en' } = {}) {
  const links = [
    ['browse/', t(lang, 'footerBrowse')],
    ['favorites/', t(lang, 'footerFavorites')],
    ['settings/', t(lang, 'footerSettings')],
    ['privacy/', t(lang, 'footerPrivacy')],
  ];
  return `<footer class="site-foot"><div class="container foot">
  <p class="foot__note"><span class="brand__mark">${esc(SITE.name)}</span> ${esc(t(lang, 'footerNote'))}</p>
  <nav class="foot__links" aria-label="${esc(t(lang, 'footerNav'))}">${links.map(([path, label]) => `<a href="${root}${path}">${esc(label)}</a>`).join('')}<a href="${esc(SITE.donateUrl)}" target="_blank" rel="noopener noreferrer" data-external-link>Donate</a></nav>
</div></footer>`;
}

const DROP_ILLUSTRATION = `<div class="dropzone__art" aria-hidden="true">${iconHTML('upload', 34)}</div>`;

function categoryBlock(category, root, lang) {
  const tools = toolsIn(category.slug);
  if (!tools.length) return '';
  return `<section class="cat">
  <h3 class="cat__title"><a href="${root}${category.slug}/">${iconHTML(category.icon, 18)}${esc(catName(lang, category.slug, category.name))}</a><span class="cat__count">${esc(pluralTools(lang, tools.length))}</span></h3>
  <ul class="cat__list">${tools.slice(0, 6).map((tool) => `<li>${toolLink(tool, root)}</li>`).join('')}</ul>
</section>`;
}

export function homeHTML({ root = '', lang = 'en' } = {}) {
  return `<section class="hero">
  <div class="hero__intro">
    <h1 class="hero__title">${brandWordmarkHTML(30)}</h1>
    <p class="hero__lede">${esc(t(lang, 'homeLede'))}</p>
    <dl class="hero__stats">
      <div><dt>${esc(t(lang, 'statsTools'))}</dt><dd>${TOOLS.length}</dd></div>
      <div><dt>${esc(t(lang, 'statsCategories'))}</dt><dd>${CATEGORIES.length}</dd></div>
      <div><dt>${esc(t(lang, 'statsUploads'))}</dt><dd>0</dd></div>
    </dl>
    <form class="search" data-home-search role="search">${iconHTML('search', 18)}<input class="search__input" type="search" name="q" placeholder="${esc(t(lang, 'findToolPlaceholder'))}" aria-label="${esc(t(lang, 'findToolPlaceholder'))}" autocomplete="off" spellcheck="false"><kbd class="kbd">/</kbd></form>
  </div>
  <div class="dropzone hero__drop" data-dropzone>
    ${DROP_ILLUSTRATION}
    <p class="dropzone__title">${esc(t(lang, 'dropTitle'))}</p>
    <p class="dropzone__hint">${esc(t(lang, 'dropHint'))}</p>
    <div class="dropzone__actions"><button class="btn btn--dark" type="button" data-action="choose-files">${iconHTML('folder', 16)}${esc(t(lang, 'chooseFiles'))}</button><button class="btn" type="button" data-action="paste-text">${esc(t(lang, 'pasteText'))}</button></div>
    <div class="dropzone__results" data-drop-results hidden></div>
    <input type="file" multiple hidden data-file-input>
  </div>
</section>
<div class="hatch" aria-hidden="true"></div>
<section class="quick" aria-labelledby="quick-title">
  <div class="section-bar"><h2 id="quick-title">${esc(t(lang, 'quickActions'))}</h2></div>
  <nav class="quick__links" aria-label="${esc(t(lang, 'quickActions'))}">${QUICK_ACTIONS.map((slug) => toolLink(toolBySlug(slug), root)).join('')}</nav>
</section>
<div data-home-favorites></div>
<section class="most-used" aria-labelledby="most-title">
  <div class="section-bar"><h2 id="most-title">${esc(t(lang, 'mostUsed'))}</h2><a class="section-bar__link" href="${root}browse/">${esc(t(lang, 'browseAll'))}</a></div>
  <div class="most-grid">${MOST_USED.map((slug, idx) => {
    const tool = toolBySlug(slug);
    if (!tool) return '';
    const num = String(idx + 1).padStart(2, '0');
    const cLabel = catName(lang, tool.category, categoryBySlug(tool.category)?.name || tool.category);
    return `<a class="most-card" href="${toolHref(tool, root)}"><span class="most-card__num">${num}</span><span class="most-card__body"><span class="most-card__name">${esc(tool.name)}</span><span class="most-card__cat">${esc(cLabel)}</span></span></a>`;
  }).join('')}</div>
</section>
<section class="directory" aria-labelledby="directory-title">
  <div class="section-bar"><h2 id="directory-title">${esc(t(lang, 'toolDirectory'))}</h2><a class="section-bar__link" href="${root}browse/">${esc(t(lang, 'browseAll'))}</a></div>
  <div class="tiles">${CATEGORIES.filter((category) => toolsIn(category.slug).length).map((category) => (
    `<a class="tile" href="${root}${category.slug}/">${iconHTML(category.icon, 24)}<span class="tile__name">${esc(catName(lang, category.slug, category.name))}</span><span class="tile__count">${esc(pluralTools(lang, toolsIn(category.slug).length))}</span></a>`
  )).join('')}</div>
  <div class="directory__grid">${CATEGORIES.map((category) => categoryBlock(category, root, lang)).join('')}</div>
</section>`;
}

function toolCards(tools, root) {
  return `<ul class="tool-cards">${tools.map((tool) => (
    `<li data-slug="${tool.slug}" data-name="${esc(tool.name.toLowerCase())}" data-kinds="${esc(toolKinds(tool).join(','))}"><a class="tool-card" href="${toolHref(tool, root)}"><span class="tool-card__name">${esc(tool.name)}</span><span class="tool-card__desc">${esc(tool.description)}</span></a></li>`
  )).join('')}</ul>`;
}

/** The filter chips above the results: one for every file kind at least one tool in scope can open. */
function kindChips({ category, kind, lang }) {
  const pool = category ? toolsIn(category) : TOOLS;
  const counts = kindCounts(pool);
  const label = (item) => t(lang, `kind${item.id[0].toUpperCase()}${item.id.slice(1)}`);
  const chip = (id, text, count) => (
    `<button class="chip" type="button" data-kind="${id}" aria-pressed="${String((kind || '') === id)}">${esc(text)}<span class="chip__count">${count}</span></button>`
  );
  return `<div class="chips" role="group" aria-label="${esc(t(lang, 'worksWithLabel'))}">${chip('', t(lang, 'kindAll'), counts.all)}${FILE_KINDS.filter((item) => counts[item.id] > 0).map((item) => chip(item.id, label(item), counts[item.id])).join('')}</div>`;
}

/** The filterable part of the Browse page. Re-rendered on its own as the visitor types or filters. */
export function browseBodyHTML({ root = '', query = '', category = '', kind = '', lang = 'en' } = {}) {
  const live = CATEGORIES.filter((c) => toolsIn(c.slug).length);
  const kindOf = FILE_KINDS.find((item) => item.id === kind) || null;
  const keep = (tool) => !kindOf || acceptsKind(tool.accept, kindOf);
  const chip = (slug, label, count) => {
    const params = new URLSearchParams();
    if (query) params.set('q', query);
    if (slug) params.set('category', slug);
    if (kind) params.set('type', kind);
    const suffix = params.toString() ? `?${params}` : '';
    return `<a class="chip${slug === category ? ' is-active' : ''}" href="${root}browse/${suffix}"${slug === category ? ' aria-current="true"' : ''}>${esc(label)}<span class="chip__count">${count}</span></a>`;
  };
  const chips = `<div class="chips" role="group" aria-label="${esc(t(lang, 'browseCategoryLabel'))}">${chip('', t(lang, 'browseAllChip'), TOOLS.length)}${live.map((c) => chip(c.slug, catName(lang, c.slug, c.name), toolsIn(c.slug).length)).join('')}</div>`;

  let body = '';
  if (query.trim()) {
    const matches = searchTools(query, { category: category || undefined }).filter(keep);
    body = matches.length ? toolCards(matches, root)
      : `<p class="empty">${esc(t(lang, 'browseEmptyBefore'))}${esc(query)}${esc(t(lang, 'browseEmptyMid'))}<a href="${root}browse/">${esc(t(lang, 'browseEmptyClear'))}</a>.</p>`;
  } else if (kindOf) {
    // A kind filter cuts across categories, so the results are one list under the kind's name.
    const matches = (category ? toolsIn(category) : TOOLS).filter(keep);
    const kindLabel = t(lang, `kind${kindOf.id[0].toUpperCase()}${kindOf.id.slice(1)}`);
    body = matches.length
      ? `<section class="cat-section"><h2 class="cat-section__title">${iconHTML(kindOf.icon, 18)}${esc(kindLabel)}<span class="cat__count">${esc(pluralTools(lang, matches.length))}</span></h2>${toolCards(matches, root)}</section>`
      : `<p class="empty">${esc(t(lang, 'kindEmpty', { kind: kindLabel }))} <a href="${root}browse/">${esc(t(lang, 'kindEmptyClear'))}</a>.</p>`;
  } else {
    const groups = (category ? live.filter((c) => c.slug === category) : live)
      .map((c) => ({ category: c, tools: toolsIn(c.slug).filter(keep) }))
      .filter((group) => group.tools.length);
    body = groups.length ? groups.map((group) => (
      `<section class="cat-section"><h2 class="cat-section__title">${iconHTML(group.category.icon, 18)}${esc(catName(lang, group.category.slug, group.category.name))}<span class="cat__count">${esc(pluralTools(lang, group.tools.length))}</span></h2>${toolCards(group.tools, root)}</section>`
    )).join('') : `<p class="empty"><a href="${root}browse/">${esc(t(lang, 'browseEmptyClear'))}</a>.</p>`;
  }
  return `<div class="filter-bar"><span class="filter-bar__label">${esc(t(lang, 'worksWithLabel'))}</span>${kindChips({ category, kind, lang })}</div><div class="filter-bar"><span class="filter-bar__label">${esc(t(lang, 'browseCategoryLabel'))}</span>${chips}</div><div class="browse-results">${body}</div>`;
}

export function browseHTML({ root = '', query = '', category = '', kind = '', lang = 'en' } = {}) {
  return `<header class="page-head">
  <h1>${esc(t(lang, 'footerBrowse'))}</h1>
  <p>${esc(t(lang, 'browseSub', { tools: pluralTools(lang, TOOLS.length) }))}</p>
</header>
<form class="browse-bar" data-browse-filter role="search"><label class="search">${iconHTML('search', 18)}<input class="search__input" type="search" name="q" value="${esc(query)}" placeholder="${esc(t(lang, 'browseFilterPlaceholder'))}" aria-label="${esc(t(lang, 'browseFilterLabel'))}" autocomplete="off" spellcheck="false"></label></form>
<div data-browse-body>${browseBodyHTML({ root, query, category, kind, lang })}</div>
<p class="sr-only" role="status" data-browse-status></p>`;
}

export function categoryHTML(category, { root = '', lang = 'en' } = {}) {
  const tools = toolsIn(category.slug);
  const name = catName(lang, category.slug, category.name);
  const blurb = catBlurb(lang, category.slug, category.blurb);
  const featured = tools.length > 3 ? `<section class="featured-section" aria-label="${esc(t(lang, 'featuredTools', { name }))}">
  <div class="featured-grid">${tools.slice(0, 3).map((tool) => (
    `<a class="featured-card" href="${toolHref(tool, root)}"><span class="featured-card__name">${esc(tool.name)}</span><span class="featured-card__desc">${esc(tool.description)}</span></a>`
  )).join('')}</div>
</section>` : '';
  const hasKinds = FILE_KINDS.some((k) => kindCounts(tools)[k.id] > 0);
  const kindFilter = hasKinds ? `<div class="filter-bar" data-cat-kind><span class="filter-bar__label">${esc(t(lang, 'worksWithLabel'))}</span>${kindChips({ category: category.slug, kind: '', lang })}</div>` : '';
  return `<header class="page-head">
  <nav class="crumbs" aria-label="${esc(t(lang, 'breadcrumb'))}"><a href="${root}browse/">${esc(t(lang, 'navBrowse'))}</a>${iconHTML('chevronRight', 14)}<span aria-current="page">${esc(name)}</span></nav>
  <h1>${iconHTML(category.icon, 28, 'page-head__icon')}${esc(name)}</h1>
  <p>${esc(t(lang, 'categorySub', { tools: pluralTools(lang, tools.length), blurb }))}</p>
</header>
${featured}${kindFilter}<div class="list-bar" data-sort-bar role="group" aria-label="${esc(t(lang, 'sortLabel'))}">
  <span class="list-bar__label">${esc(t(lang, 'sortLabel'))}</span>
  <button class="chip" type="button" data-sort="default" aria-pressed="true">${esc(t(lang, 'sortDefault'))}</button>
  <button class="chip" type="button" data-sort="az" aria-pressed="false">${esc(t(lang, 'sortAz'))}</button>
  <button class="chip" type="button" data-sort="recent" aria-pressed="false">${esc(t(lang, 'sortRecent'))}</button>
</div>
<p class="sr-only" role="status" data-cat-status></p>
${toolCards(tools, root)}`;
}

/** Related tools, falling back to the rest of the tool's own category. */
export function relatedTools(tool, limit = 4) {
  const chosen = (tool.related || []).filter((slug) => toolBySlug(slug) && slug !== tool.slug).map(toolBySlug);
  for (const other of toolsIn(tool.category)) {
    if (chosen.length >= limit) break;
    if (other.slug !== tool.slug && !chosen.includes(other)) chosen.push(other);
  }
  return chosen.slice(0, limit);
}

export function toolPageHTML(tool, { root = '', lang = 'en' } = {}) {
  const category = categoryBySlug(tool.category);
  const related = relatedTools(tool);
  return `<article>
  <nav class="crumbs" aria-label="${esc(t(lang, 'breadcrumb'))}"><a href="${root}browse/">${esc(t(lang, 'navBrowse'))}</a>${iconHTML('chevronRight', 14)}<a href="${root}${category.slug}/">${esc(catName(lang, category.slug, category.name))}</a>${iconHTML('chevronRight', 14)}<span aria-current="page">${esc(tool.name)}</span></nav>
  <header class="tool-head">
    <div class="tool-head__text">
      <h1>${esc(tool.name)}</h1>
      <p class="tool-head__desc">${esc(tool.description)}</p>
      <p class="local-note"><span class="local-dot" aria-hidden="true"></span>${esc(t(lang, 'localNote'))}</p>
    </div>
    <button class="fav" type="button" data-action="favorite" aria-pressed="false"><span class="fav__star">${iconHTML('star', 18)}</span><span data-fav-label>${esc(t(lang, 'save'))}</span></button>
  </header>
  <div class="tool" data-tool="${tool.slug}"><div class="tool__body" data-tool-body><p class="busy"><span class="spinner"></span>${esc(t(lang, 'loadingTool', { name: tool.name.toLowerCase() }))}</p></div></div>
  <div class="hatch" aria-hidden="true"></div>
  <section class="about" aria-labelledby="about-title"><div class="section-bar"><h2 id="about-title">${esc(t(lang, 'aboutTool', { name: tool.name }))}</h2></div>${tool.about.map((p) => `<p>${esc(p)}</p>`).join('')}</section>
  <section class="faq" aria-labelledby="faq-title"><div class="section-bar"><h2 id="faq-title">${esc(t(lang, 'faqTitle'))}</h2></div><div class="faq__list"><details class="faq__item"><summary class="faq__q">${esc(t(lang, 'faqPrivacyQ', { name: tool.name }))}</summary><p class="faq__a">${esc(t(lang, 'faqPrivacyA', { name: tool.name }))}</p></details><details class="faq__item"><summary class="faq__q">${esc(t(lang, 'faqOfflineQ', { name: tool.name }))}</summary><p class="faq__a">${esc(t(lang, 'faqOfflineA', { name: tool.name }))}</p></details></div></section>
  <section class="related" aria-labelledby="related-title"><div class="section-bar"><h2 id="related-title">${esc(t(lang, 'relatedTools'))}</h2></div><ul class="quick__links">${related.map((other) => `<li>${toolLink(other, root)}</li>`).join('')}</ul></section>
</article>`;
}

export function recentHTML({ lang = 'en' } = {}) {
  return `<header class="page-head"><h1>${esc(t(lang, 'recentHeading'))}</h1><p>${esc(t(lang, 'recentDesc'))}</p></header>
<div data-list="recent"><p class="empty">${esc(t(lang, 'recentEmpty'))}</p></div>`;
}

export function favoritesHTML({ lang = 'en' } = {}) {
  return `<header class="page-head"><h1>${esc(t(lang, 'favoritesHeading'))}</h1><p>${esc(t(lang, 'favoritesDesc'))}</p></header>
<div data-list="favorites"><p class="empty">${esc(t(lang, 'favoritesEmpty'))}</p></div>`;
}

export function settingsHTML({ lang = 'en' } = {}) {
  const radio = (name, value, label, def) => (
    `<label><input type="radio" name="${name}" value="${value}"${value === def ? ' checked' : ''}><span>${esc(label)}</span></label>`
  );
  return `<header class="page-head"><h1>${esc(t(lang, 'settingsHeading'))}</h1><p>${esc(t(lang, 'settingsDesc'))}</p></header>
<form class="panel stack" data-settings>
  <fieldset class="field"><legend class="field__label">${esc(t(lang, 'themeLabel'))}</legend>
    <div class="segmented" role="radiogroup" aria-label="${esc(t(lang, 'themeLabel'))}">${radio('theme', 'system', t(lang, 'themeSystem'), 'dark')}${radio('theme', 'light', t(lang, 'themeLight'), 'dark')}${radio('theme', 'dark', t(lang, 'themeDark'), 'dark')}</div>
    <span class="field__hint">${esc(t(lang, 'themeHint'))}</span>
  </fieldset>
  <fieldset class="field"><legend class="field__label">${esc(t(lang, 'langLabel'))}</legend>
    <div class="segmented" role="radiogroup" aria-label="${esc(t(lang, 'langLabel'))}">${radio('lang', 'en', t(lang, 'langEn'), lang)}${radio('lang', 'id', t(lang, 'langId'), lang)}</div>
    <span class="field__hint">${esc(t(lang, 'langHint'))}</span>
  </fieldset>
  <div class="field"><span class="field__label">${esc(t(lang, 'backupLabel'))}</span>
    <div class="row">
      <button class="btn" type="button" data-action="export-backup">${iconHTML('download', 16)}${esc(t(lang, 'backupExport'))}</button>
      <button class="btn" type="button" data-action="import-backup">${iconHTML('upload', 16)}${esc(t(lang, 'backupImport'))}</button>
      <input type="file" accept=".json,application/json" hidden data-import-input>
    </div>
    <span class="field__hint">${esc(t(lang, 'backupHint'))}</span>
  </div>
  <div class="field"><span class="field__label">${esc(t(lang, 'storedLabel'))}</span>
    <ul class="storage-list">
      <li><span>${esc(t(lang, 'storedRecent'))} <span class="chip__count" data-count="recent">0</span></span><button class="btn btn--sm" type="button" data-action="clear-recent">${esc(t(lang, 'clearBtn'))}</button></li>
      <li><span>${esc(t(lang, 'storedFavorites'))} <span class="chip__count" data-count="favorites">0</span></span><button class="btn btn--sm" type="button" data-action="clear-favorites">${esc(t(lang, 'clearBtn'))}</button></li>
      <li><span>${esc(t(lang, 'storedPresets'))} <span class="chip__count" data-count="presets">0</span></span><button class="btn btn--sm" type="button" data-action="clear-presets">${esc(t(lang, 'clearBtn'))}</button></li>
    </ul>
  </div>
</form>`;
}

export function privacyHTML({ root = '', lang = 'en' } = {}) {
  return `<header class="page-head"><h1>${esc(t(lang, 'privacyHeading'))}</h1><p>${esc(t(lang, 'privacyDesc'))}</p></header>
<div class="prose stack">
  <section><h2>${esc(t(lang, 'privacyS1Title'))}</h2><p>${esc(t(lang, 'privacyS1Body'))}</p></section>
  <section><h2>${esc(t(lang, 'privacyS2Title'))}</h2><p>${esc(t(lang, 'privacyS2BodyBefore'))}<a href="${root}settings/">${esc(t(lang, 'settingsHeading'))}</a>${esc(t(lang, 'privacyS2BodyAfter'))}</p></section>
  <section><h2>${esc(t(lang, 'privacyS3Title'))}</h2><p>${esc(t(lang, 'privacyS3Body'))}</p></section>
  <section><h2>${esc(t(lang, 'privacyS4Title'))}</h2><p>${esc(t(lang, 'privacyS4Body'))}</p></section>
</div>`;
}

export function notFoundHTML({ root = '', lang = 'en' } = {}) {
  return `<header class="page-head"><h1>${esc(t(lang, 'notFoundHeading'))}</h1><p>${esc(t(lang, 'notFoundDesc'))}</p></header>
<p><a class="btn btn--dark" href="${root}">${esc(t(lang, 'goToolbox'))}</a> <a class="btn" href="${root}browse/">${esc(t(lang, 'footerBrowse'))}</a></p>`;
}
