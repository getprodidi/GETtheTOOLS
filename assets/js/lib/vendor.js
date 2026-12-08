// Paths inside this project, resolved from this file's location so the site works at a domain
// root or inside a sub-folder, on any static host.
const ROOT = new URL('../../../', import.meta.url);

/** Absolute URL of the site root, e.g. http://localhost:8080/ */
export const siteRoot = () => ROOT.href;

/** Path of the site root from the domain, e.g. "/" or "/tools/". Always ends with a slash. */
export const sitePath = () => ROOT.pathname;

/** URL of a file given relative to the project root. */
export const assetUrl = (path) => new URL(path, ROOT).href;

export const importVendor = (path) => import(assetUrl(`assets/vendor/${path}`));

/** Loads a classic (UMD) script once. Use for libraries that only ship as a global. */
export function loadScript(path) {
  const url = assetUrl(path);
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${url}"]`);
    if (existing) {
      if (existing.dataset.loaded) resolve();
      else existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error(`Could not load ${path}`)), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = url;
    script.onload = () => {
      script.dataset.loaded = '1';
      resolve();
    };
    script.onerror = () => {
      script.remove();
      reject(new Error(`Could not load ${path}`));
    };
    document.head.append(script);
  });
}

/** Loads a vendored stylesheet once. */
export function loadStyle(path) {
  const url = assetUrl(path);
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`link[rel="stylesheet"][href="${url}"]`);
    if (existing) {
      if (existing.dataset.loaded) resolve();
      else existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error(`Could not load ${path}`)), { once: true });
      return;
    }
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = url;
    link.onload = () => {
      link.dataset.loaded = '1';
      resolve();
    };
    link.onerror = () => {
      link.remove();
      reject(new Error(`Could not load ${path}`));
    };
    document.head.append(link);
  });
}
