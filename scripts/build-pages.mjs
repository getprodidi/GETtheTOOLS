// Writes one static HTML file per page from the catalog. Each page has its own address, title
// and description, and paints its content before JavaScript runs.
// Run after adding or changing a tool:  node scripts/build-pages.mjs
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATEGORIES, SITE, TOOLS, toolsIn } from '../assets/js/app/registry.js';
import { t } from '../assets/js/app/i18n.js';
import * as view from '../assets/js/app/render.js';
import { escapeHtml as esc } from '../assets/js/lib/format.js';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const ORIGIN = SITE.origin.replace(/\/+$/, '');
const OG_IMAGE = `${ORIGIN}/assets/og-card.png`;
const NOINDEX_PATHS = new Set(['recent/', 'favorites/', 'settings/']);

// Applies saved theme, language, and sidebar rail state before first paint so visitors get no layout jump or dark flash.
const THEME_SCRIPT = "try{var raw=localStorage.getItem('getthetools:settings')||localStorage.getItem('allinone:settings')||localStorage.getItem('alltools:settings')||'{}';var s=JSON.parse(raw);var t=s.theme;if(t==='light'||(t==='system'&&!matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.dataset.theme='light';if(s.lang==='id')document.documentElement.lang='id';if(s.sidebarCollapsed)document.documentElement.dataset.sidebar='collapsed'}catch(e){}";
// Shows a clear notice when someone opens the HTML files directly via file:// where browsers block ES modules.
const FILE_NOTICE_SCRIPT = "if(location.protocol==='file:')addEventListener('DOMContentLoaded',function(){var m=document.getElementById('app');if(!m)return;var msg='Open GETtheTOOLS through the local server (http://127.0.0.1:8080/). Run start.bat on Windows, ./start.sh on macOS/Linux, or \"node scripts/server.mjs\", because browsers block JavaScript modules when opening HTML files directly.';var b=m.querySelector('[data-tool-body]');if(b){b.innerHTML='';var p=document.createElement('p');p.className='notice notice--warn';p.textContent=msg;b.appendChild(p);return;}var n=document.createElement('p');n.className='notice notice--warn';n.style.marginBottom='16px';n.textContent=msg;m.prepend(n);});";

function navFor(path) {
  if (!path) return 'home';
  if (path === 'recent/' || path === 'favorites/' || path === 'settings/' || path === 'privacy/') return path.slice(0, -1);
  return 'browse';
}

function rootFor(entry) {
  if (entry.file === '404.html') return '/';
  return '../'.repeat(entry.path.split('/').filter(Boolean).length);
}

function jsonLdTag(data) {
  if (!data) return '';
  const body = JSON.stringify(data).replace(/</g, '\\u003c');
  return `\n<script type="application/ld+json">${body}</script>`;
}

function structuredDataFor(entry, canonical) {
  if (entry.file === '404.html' || NOINDEX_PATHS.has(entry.path)) return null;
  if (entry.path === '') {
    return {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebSite',
          name: SITE.name,
          url: `${ORIGIN}/`,
          description: SITE.description,
          potentialAction: {
            '@type': 'SearchAction',
            target: `${ORIGIN}/browse/?q={search_term_string}`,
            'query-input': 'required name=search_term_string',
          },
        },
        {
          '@type': 'Organization',
          name: SITE.name,
          url: `${ORIGIN}/`,
          logo: `${ORIGIN}/assets/icons/icon-512.png`,
          sameAs: [SITE.linkedinUrl, SITE.githubUrl],
        },
      ],
    };
  }
  if (entry.toolObj) {
    const tool = entry.toolObj;
    const cat = CATEGORIES.find((c) => c.slug === tool.category);
    return {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebApplication',
          name: tool.name,
          url: canonical,
          description: tool.description,
          applicationCategory: 'UtilitiesApplication',
          operatingSystem: 'Any',
          browserRequirements: 'Requires JavaScript',
          isAccessibleForFree: true,
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${ORIGIN}/` },
            { '@type': 'ListItem', position: 2, name: cat ? cat.name : tool.category, item: `${ORIGIN}/${tool.category}/` },
            { '@type': 'ListItem', position: 3, name: tool.name, item: canonical },
          ],
        },
        {
          '@type': 'FAQPage',
          mainEntity: [
            {
              '@type': 'Question',
              name: t('en', 'faqPrivacyQ', { name: tool.name }),
              acceptedAnswer: { '@type': 'Answer', text: t('en', 'faqPrivacyA', { name: tool.name }) },
            },
            {
              '@type': 'Question',
              name: t('en', 'faqOfflineQ', { name: tool.name }),
              acceptedAnswer: { '@type': 'Answer', text: t('en', 'faqOfflineA', { name: tool.name }) },
            },
          ],
        },
      ],
    };
  }
  if (entry.catObj) {
    const cat = entry.catObj;
    return {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'CollectionPage',
          name: `${cat.name} tools`,
          url: canonical,
          description: entry.description,
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${ORIGIN}/` },
            { '@type': 'ListItem', position: 2, name: cat.name, item: canonical },
          ],
        },
      ],
    };
  }
  return null;
}

function pageHTML(entry) {
  const { path, title, description, main, category = '', toolSlug = '', context = '' } = entry;
  const up = rootFor(entry);
  const body = typeof main === 'function' ? main(up) : main;
  const is404 = entry.file === '404.html';
  const active = is404 ? '' : navFor(path);
  const canonical = is404 ? '' : `${ORIGIN}/${path}`;
  const robotsMeta = is404
    ? '\n<meta name="robots" content="noindex, nofollow">'
    : (NOINDEX_PATHS.has(path) ? '\n<meta name="robots" content="noindex, follow">' : '');
  const canonicalTag = canonical ? `\n<link rel="canonical" href="${esc(canonical)}">` : '';
  const ogUrlTag = canonical ? `\n<meta property="og:url" content="${esc(canonical)}">` : '';
  const ldJson = jsonLdTag(structuredDataFor(entry, canonical));

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">${robotsMeta}${canonicalTag}
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:site_name" content="${esc(SITE.name)}">
<meta property="og:type" content="website">${ogUrlTag}
<meta property="og:image" content="${OG_IMAGE}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(SITE.name)} local browser toolbox">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${OG_IMAGE}">
<meta name="theme-color" content="#070709">
<link rel="icon" href="${up}favicon.ico" sizes="any">
<link rel="icon" href="${up}assets/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${up}apple-touch-icon.png">
<link rel="manifest" href="${up}manifest.webmanifest">
<link rel="stylesheet" href="${up}assets/css/app.css?v=637">
<link rel="preload" href="${up}assets/vendor/fonts/geist-variable.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${up}assets/vendor/fonts/geist-mono-variable.woff2" as="font" type="font/woff2" crossorigin>${ldJson}
<script>${THEME_SCRIPT}</script>
</head>
<body>
<a class="skip" href="#app">Skip to content</a>
<div class="app-shell">
${view.sidebarHTML({ root: up, active, activeCategory: category, activeTool: toolSlug })}
<div class="sidebar-backdrop" data-action="close-sidebar" hidden></div>
<div class="shell-main">
${view.headerHTML({ root: up, context })}
<main id="app" class="page" data-path="/${path}">${body}</main>
${view.footerHTML({ root: up })}
</div>
</div>
<script type="module" src="${up}assets/js/main.js?v=637"></script>
<script>${FILE_NOTICE_SCRIPT}</script>
</body>
</html>
`;
}

const pages = [
  { path: '', priority: '1.0', context: 'Home', title: `${SITE.name} | Your local toolbox`, description: SITE.description, main: (root) => view.homeHTML({ root }) },
  { path: 'browse/', priority: '0.9', context: 'Browse', title: `Browse all tools | ${SITE.name}`, description: 'Every tool in the toolbox, filterable by name and category.', main: (root) => view.browseHTML({ root }) },
  { path: 'recent/', context: 'Recent', title: `Recent tools | ${SITE.name}`, description: 'Tools you opened recently on this device.', main: () => view.recentHTML() },
  { path: 'favorites/', context: 'Favorites', title: `Favorite tools | ${SITE.name}`, description: 'Tools you saved for quick access on this device.', main: () => view.favoritesHTML() },
  { path: 'settings/', context: 'Settings', title: `Settings | ${SITE.name}`, description: 'Theme and stored preferences for this browser.', main: () => view.settingsHTML() },
  { path: 'privacy/', priority: '0.5', context: 'Privacy', title: `Privacy | ${SITE.name}`, description: 'Your files never leave this device. What this site stores and what it sends.', main: (root) => view.privacyHTML({ root }) },
  { path: '404.html', file: '404.html', context: 'Page not found', title: `Page not found | ${SITE.name}`, description: 'The requested page could not be found on GETtheTOOLS.', main: (root) => view.notFoundHTML({ root }) },
  ...CATEGORIES.filter((category) => toolsIn(category.slug).length).map((category) => ({
    path: `${category.slug}/`,
    priority: '0.8',
    category: category.slug,
    catObj: category,
    context: category.name,
    title: `${category.name} tools | ${SITE.name}`,
    description: `${toolsIn(category.slug).length} ${category.name.toLowerCase()} tools that run in your browser. ${category.blurb}`,
    main: (root) => view.categoryHTML(category, { root }),
  })),
  ...TOOLS.map((tool) => {
    const cat = CATEGORIES.find((c) => c.slug === tool.category);
    return {
      path: `tools/${tool.slug}/`,
      priority: '0.7',
      category: tool.category,
      toolSlug: tool.slug,
      toolObj: tool,
      context: `${cat ? cat.name : tool.category} / ${tool.name}`,
      title: `${tool.name} | ${SITE.name}`,
      description: tool.description,
      main: (root) => view.toolPageHTML(tool, { root }),
    };
  }),
];

function writeIfChanged(file, content) {
  if (!existsSync(file) || readFileSync(file, 'utf8') !== content) {
    writeFileSync(file, content);
    return true;
  }
  return false;
}

let written = 0;
for (const entry of pages) {
  const file = entry.file ? join(ROOT, entry.file) : join(ROOT, entry.path, 'index.html');
  const html = pageHTML(entry);
  mkdirSync(join(file, '..'), { recursive: true });
  if (writeIfChanged(file, html)) written += 1;
}

// Write robots.txt and sitemap.xml for search crawlers.
const robotsTxt = `User-agent: *\nAllow: /\nDisallow: /_stats/\n\nSitemap: ${ORIGIN}/sitemap.xml\n`;
writeIfChanged(join(ROOT, 'robots.txt'), robotsTxt);

const lastmod = new Date().toISOString().slice(0, 10);
const indexable = pages.filter((p) => p.file !== '404.html' && !NOINDEX_PATHS.has(p.path));
const sitemapXml = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...indexable.map((p) => `  <url><loc>${ORIGIN}/${p.path}</loc><lastmod>${lastmod}</lastmod><priority>${p.priority || '0.7'}</priority></url>`),
  '</urlset>',
  '',
].join('\n');
writeIfChanged(join(ROOT, 'sitemap.xml'), sitemapXml);

// Remove pages of tools that no longer exist in the catalog.
const toolsDir = join(ROOT, 'tools');
if (existsSync(toolsDir)) {
  const live = new Set(TOOLS.map((tool) => tool.slug));
  for (const name of readdirSync(toolsDir)) {
    if (!live.has(name)) rmSync(join(toolsDir, name), { recursive: true, force: true });
  }
}

console.log(`${pages.length} pages, ${written} written or updated; sitemap.xml (${indexable.length} URLs) and robots.txt ready.`);
