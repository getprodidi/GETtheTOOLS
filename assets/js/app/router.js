// Finds the page for the current address, renders it and attaches its behaviour.
import { siteRoot } from '../lib/vendor.js';
import { freezeReducedMotionIcons } from '../lib/icons.js?v=628';
import { catBlurb, catName, t } from './i18n.js';
import { go, href, normalizePath } from './nav.js';
import { SITE, categoryBySlug, isKnownPath, toolBySlug, toolsIn } from './registry.js?v=628';
import * as view from './render.js?v=628';
import { closeMobileSidebar, syncSidebarActive, wireShell } from './shell.js?v=628';
import * as page from './interact.js?v=628';
import { state } from './state.js';
import { settings } from './store.js';

function resolve(path, query, lang) {
  const root = href('');
  if (path === '/') {
    return {
      nav: 'home',
      context: t(lang, 'navHome'),
      title: t(lang, 'homeTitle', { name: SITE.name }),
      description: SITE.description,
      html: () => view.homeHTML({ root, lang }),
      wire: page.wireHome,
    };
  }

  const name = path.slice(1, -1);
  if (name === 'browse') {
    const filter = { query: query.get('q') || '', category: query.get('category') || '', kind: query.get('type') || '' };
    return {
      nav: 'browse',
      context: t(lang, 'navBrowse'),
      title: filter.query
        ? t(lang, 'browseSearchTitle', { query: filter.query, name: SITE.name })
        : t(lang, 'browseTitle', { name: SITE.name }),
      description: t(lang, 'browseDesc'),
      html: () => view.browseHTML({ root, lang, ...filter }),
      wire: page.wireBrowse,
    };
  }
  if (name === 'recent') {
    return {
      nav: 'recent',
      context: t(lang, 'navRecent'),
      title: t(lang, 'recentTitle', { name: SITE.name }),
      description: t(lang, 'recentDesc'),
      html: () => view.recentHTML({ lang }),
      wire: (main) => page.wireSavedList(main, 'recent'),
    };
  }
  if (name === 'favorites') {
    return {
      nav: 'favorites',
      context: t(lang, 'navFavorites'),
      title: t(lang, 'favoritesTitle', { name: SITE.name }),
      description: t(lang, 'favoritesDesc'),
      html: () => view.favoritesHTML({ lang }),
      wire: (main) => page.wireSavedList(main, 'favorites'),
    };
  }
  if (name === 'settings') {
    return {
      nav: 'settings',
      context: t(lang, 'settings'),
      title: t(lang, 'settingsTitle', { name: SITE.name }),
      description: t(lang, 'settingsDesc'),
      html: () => view.settingsHTML({ lang }),
      wire: page.wireSettings,
    };
  }
  if (name === 'privacy') {
    return {
      nav: 'privacy',
      context: t(lang, 'footerPrivacy'),
      title: t(lang, 'privacyTitle', { name: SITE.name }),
      description: t(lang, 'privacyDesc'),
      html: () => view.privacyHTML({ root, lang }),
    };
  }

  const tool = name.startsWith('tools/') ? toolBySlug(name.slice(6)) : null;
  if (tool) {
    const cat = categoryBySlug(tool.category);
    const cLabel = cat ? catName(lang, cat.slug, cat.name) : tool.category;
    return {
      nav: 'browse',
      category: tool.category,
      toolSlug: tool.slug,
      context: `${cLabel} / ${tool.name}`,
      title: `${tool.name} | ${SITE.name}`,
      description: tool.description,
      html: () => view.toolPageHTML(tool, { root, lang }),
      wire: (main) => page.wireTool(main, tool),
    };
  }

  const category = categoryBySlug(name);
  if (category) {
    const count = toolsIn(category.slug).length;
    const label = catName(lang, category.slug, category.name);
    const blurb = catBlurb(lang, category.slug, category.blurb);
    return {
      nav: 'browse',
      category: category.slug,
      context: label,
      title: t(lang, 'categoryToolsTitle', { name: label, site: SITE.name }),
      description: `${count} ${label.toLowerCase()} | ${blurb}`,
      html: () => view.categoryHTML(category, { root, lang }),
      wire: page.wireCategory,
    };
  }

  return {
    nav: '',
    notFound: true,
    context: t(lang, 'notFoundHeading'),
    title: t(lang, 'notFoundTitle', { name: SITE.name }),
    description: '',
    html: () => view.notFoundHTML({ root, lang }),
  };
}

export function render({ initial = false, force = false } = {}) {
  const path = normalizePath(location.pathname);
  const lang = settings.get().lang;
  const route = resolve(path, new URLSearchParams(location.search), lang);
  const main = document.getElementById('app');

  if (initial && !force && route.notFound && main?.dataset.path === path && main.querySelector('[data-tool], .tool-cards, .prose')) {
    const url = new URL(location.href);
    if (!url.searchParams.has('_fresh')) {
      url.searchParams.set('_fresh', String(Date.now()));
      location.replace(url.toString());
      return;
    }
  }

  state.leave();
  // Static HTML is authored in English; re-render when changing routes, switching language, or initialising a non-English session.
  if (force || !(initial && main.dataset.path === path && lang === 'en')) {
    main.innerHTML = route.html();
    main.dataset.path = path;
  }

  closeMobileSidebar();
  syncSidebarActive({
    nav: route.nav,
    category: route.category || '',
    toolSlug: route.toolSlug || '',
    context: route.context || '',
  });
  document.title = route.title;
  document.querySelector('meta[name="description"]')?.setAttribute('content', route.description);
  route.wire?.(main);
  freezeReducedMotionIcons(document);

  if (!initial && !force) {
    window.scrollTo(0, 0);
    const heading = main.querySelector('h1');
    if (heading) {
      heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    }
  }
}

// Plain links work without JavaScript. With it, known pages are swapped in without a reload.
function onLinkClick(event) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest('a[href]');
  if (!link || link.target === '_blank' || link.hasAttribute('download')) return;
  const url = new URL(link.href, location.href);
  if (url.origin !== location.origin || !url.href.startsWith(siteRoot())) return;
  if (!isKnownPath(normalizePath(url.pathname))) return;
  event.preventDefault();
  go(url.href);
}

export function boot() {
  // Lock relative shell, manifest, icon and stylesheet URLs to rooted paths before pushState changes route depth.
  for (const node of document.querySelectorAll('link[rel="icon"], link[rel="manifest"], link[rel="stylesheet"], header a[href], .release-bar a[href], aside a[href], footer a[href]')) {
    const raw = node.getAttribute('href');
    if (raw == null || raw.startsWith('#') || raw.startsWith('http://') || raw.startsWith('https://')) continue;
    const url = new URL(node.href);
    node.setAttribute('href', `${url.pathname}${url.search}${url.hash}`);
  }
  const url = new URL(location.href);
  if (url.searchParams.has('_fresh')) {
    url.searchParams.delete('_fresh');
    history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  }
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register(href('sw.js')).then((reg) => reg.update()).catch(() => {});
  }
  wireShell();
  document.addEventListener('click', onLinkClick);
  window.addEventListener('popstate', () => render());
  window.addEventListener('getthetools:navigate', () => render());
  document.addEventListener('getthetools:langchange', () => render({ force: true }));
  page.wireGlobalDrop();
  render({ initial: true });
}
