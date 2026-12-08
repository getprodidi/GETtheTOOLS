// Address helpers. Every page is a real URL (/tools/pdf-merge/), so links are plain paths.
import { sitePath } from '../lib/vendor.js';

/** Path of the site root without its trailing slash: "" at a domain root, "/toolbox" in a sub-folder. */
const BASE = sitePath().replace(/\/$/, '');

/** Resolves a path relative to the site root into a path-absolute URL such as /tools/pdf-merge/. */
export const href = (relative = '') => `${BASE}/${relative.replace(/^\/+/, '')}`;

/** Reduces any path inside this site to a slash-wrapped route such as /tools/pdf-merge/. */
export function normalizePath(pathname) {
  const base = sitePath();
  let path = pathname.startsWith(base) ? pathname.slice(base.length - 1) : pathname;
  try {
    path = decodeURIComponent(path);
  } catch {
    // Leave a malformed path alone; it will simply not match any route.
  }
  if (!path.startsWith('/')) path = `/${path}`;
  if (!path.endsWith('/')) path += '/';
  return path;
}

/** navigates without reloading the page. */
export function go(url, { replace = false } = {}) {
  if (replace) history.replaceState(null, '', url);
  else history.pushState(null, '', url);
  window.dispatchEvent(new CustomEvent('getthetools:navigate'));
}

export const currentQuery = () => new URLSearchParams(location.search);
