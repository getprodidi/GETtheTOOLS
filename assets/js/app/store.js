// Per-visitor preferences, kept in this browser's local storage.
import { normalizeLang } from './i18n.js';

const KEYS = {
  favorites: 'getthetools:favorites',
  recent: 'getthetools:recent',
  settings: 'getthetools:settings',
};
const LEGACY_KEYS = {
  favorites: ['allinone:favorites', 'alltools:favorites'],
  recent: ['allinone:recent', 'alltools:recent'],
  settings: ['allinone:settings', 'alltools:settings'],
};
const RECENT_LIMIT = 24;
const PRESET_KEYS = [
  ['ss', 'getthetools:ss-presets', 'allinone:ss-presets'],
  ['pe', 'getthetools:pe-presets', 'allinone:pe-presets'],
  ['pipeline', 'getthetools:pipeline-recipes', 'allinone:pipeline-recipes'],
];

function read(key, fallback, legacyKey) {
  try {
    const raw = localStorage.getItem(key);
    if (raw !== null) {
      const value = JSON.parse(raw);
      return value ?? fallback;
    }
    const candidates = Array.isArray(legacyKey) ? legacyKey : legacyKey ? [legacyKey] : [];
    for (const oldKey of candidates) {
      const legacyRaw = localStorage.getItem(oldKey);
      if (legacyRaw !== null) {
        const legacyValue = JSON.parse(legacyRaw);
        if (legacyValue !== null) {
          localStorage.setItem(key, JSON.stringify(legacyValue));
          return legacyValue;
        }
      }
    }
    return fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage is full or blocked. The site still works; it just does not remember anything.
  }
}

export const favorites = {
  list() {
    const value = read(KEYS.favorites, [], LEGACY_KEYS.favorites);
    return Array.isArray(value) ? value.filter((slug) => typeof slug === 'string') : [];
  },
  has: (slug) => favorites.list().includes(slug),
  /** Toggles and returns true when the tool is now saved. */
  toggle(slug) {
    const list = favorites.list();
    const index = list.indexOf(slug);
    if (index >= 0) list.splice(index, 1);
    else list.unshift(slug);
    write(KEYS.favorites, list);
    document.dispatchEvent(new CustomEvent('getthetools:savedchange'));
    return index < 0;
  },
  clear: () => {
    write(KEYS.favorites, []);
    document.dispatchEvent(new CustomEvent('getthetools:savedchange'));
  },
};

export const recent = {
  list() {
    const value = read(KEYS.recent, [], LEGACY_KEYS.recent);
    return Array.isArray(value) ? value.filter((entry) => entry && typeof entry.slug === 'string') : [];
  },
  /**
   * Records the tool as just used. The patch can carry the name of the file that was opened and a
   * small thumbnail of it. A new file without a thumbnail clears the old picture, so the two
   * always describe the same file.
   */
  touch(slug, patch = {}) {
    const current = recent.list();
    const previous = current.find((entry) => entry.slug === slug) || {};
    const next = { ...previous, slug, at: Date.now(), ...patch };
    if (patch.file && !patch.thumb) delete next.thumb;
    const list = [next, ...current.filter((entry) => entry.slug !== slug)];
    write(KEYS.recent, list.slice(0, RECENT_LIMIT));
    document.dispatchEvent(new CustomEvent('getthetools:savedchange'));
  },
  forget(slug) {
    write(KEYS.recent, recent.list().filter((entry) => entry.slug !== slug));
    document.dispatchEvent(new CustomEvent('getthetools:savedchange'));
  },
  clear: () => {
    write(KEYS.recent, []);
    document.dispatchEvent(new CustomEvent('getthetools:savedchange'));
  },
};

export const settings = {
  get: () => ({ theme: 'dark', lang: 'en', sidebarCollapsed: false, ...read(KEYS.settings, {}, LEGACY_KEYS.settings) }),
  update(patch) {
    const next = { ...settings.get(), ...patch };
    write(KEYS.settings, next);
    return next;
  },
};

const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
let currentTheme = 'system';

/** Applies "system", "light" or "dark". Dark is the default canvas, so only light is marked on the document. */
export function applyTheme(theme) {
  currentTheme = theme === 'light' || theme === 'dark' ? theme : 'system';
  const dark = currentTheme === 'dark' || (currentTheme === 'system' && systemDark.matches);
  if (dark) delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = dark ? '#0a0a0a' : '#ffffff';
}

/** Applies "collapsed" or expanded desktop rail state on <html> so initial paint has no flash. */
export function applySidebarState(collapsed) {
  if (collapsed) document.documentElement.dataset.sidebar = 'collapsed';
  else delete document.documentElement.dataset.sidebar;
}

/** Sets <html lang="en|id"> to reflect the active interface language. */
export function applyLang(lang) {
  document.documentElement.lang = normalizeLang(lang);
}

export const isDark = () => document.documentElement.dataset.theme !== 'light';

export const studioPresets = {
  count() {
    return PRESET_KEYS.reduce((total, [, storageKey, legacyKey]) => {
      const list = read(storageKey, [], legacyKey);
      return total + (Array.isArray(list) ? list.length : 0);
    }, 0);
  },
  exportAll() {
    const out = {};
    for (const [alias, storageKey, legacyKey] of PRESET_KEYS) {
      const list = read(storageKey, [], legacyKey);
      if (Array.isArray(list) && list.length) out[alias] = list.slice(0, 20);
    }
    return out;
  },
  importAll(bundle) {
    if (!bundle || typeof bundle !== 'object' || Array.isArray(bundle)) return 0;
    let total = 0;
    for (const [alias, storageKey] of PRESET_KEYS) {
      if (!Array.isArray(bundle[alias])) continue;
      const clean = bundle[alias]
        .filter((p) => p && typeof p.name === 'string' && p.data && typeof p.data === 'object')
        .slice(0, 20)
        .map((p) => ({
          id: typeof p.id === 'string' && p.id ? p.id : `p-${Date.now().toString(36)}`,
          name: p.name.slice(0, 40),
          data: p.data,
        }));
      write(storageKey, clean);
      total += clean.length;
    }
    return total;
  },
  clear() {
    for (const [, storageKey, legacyKey] of PRESET_KEYS) {
      try { localStorage.removeItem(storageKey); if (legacyKey) localStorage.removeItem(legacyKey); } catch { /* ignore */ }
    }
    document.dispatchEvent(new CustomEvent('getthetools:savedchange'));
  },
};

export function exportBackup() {
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    settings: settings.get(),
    favorites: favorites.list(),
    recent: recent.list(),
    presets: studioPresets.exportAll(),
  };
}

export function importBackup(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('The backup file must contain a JSON object.');
  }
  const hasKnownKey = 'settings' in data || 'favorites' in data || 'recent' in data || 'presets' in data;
  if (!hasKnownKey) {
    throw new Error('This JSON file does not contain GETtheTOOLS backup data.');
  }

  const wantedTheme = data.settings?.theme;
  const nextTheme = wantedTheme === 'light' || wantedTheme === 'dark' || wantedTheme === 'system' ? wantedTheme : 'dark';
  const nextLang = normalizeLang(data.settings?.lang);
  const nextSidebar = Boolean(data.settings?.sidebarCollapsed);
  const nextSettings = { ...settings.get(), theme: nextTheme, lang: nextLang, sidebarCollapsed: nextSidebar };
  const nextFavorites = Array.isArray(data.favorites)
    ? [...new Set(data.favorites.filter((slug) => typeof slug === 'string' && slug))]
    : favorites.list();
  const nextRecent = Array.isArray(data.recent)
    ? data.recent
      .filter((entry) => entry && typeof entry.slug === 'string' && entry.slug)
      .slice(0, RECENT_LIMIT)
      .map((entry) => ({
        slug: entry.slug,
        at: Number.isFinite(entry.at) ? entry.at : Date.now(),
        ...(typeof entry.file === 'string' && entry.file ? { file: entry.file.slice(0, 120) } : {}),
        ...(typeof entry.thumb === 'string' && entry.thumb.startsWith('data:image/') && entry.thumb.length <= 200000 ? { thumb: entry.thumb } : {}),
      }))
    : recent.list();

  write(KEYS.settings, nextSettings);
  write(KEYS.favorites, nextFavorites);
  write(KEYS.recent, nextRecent);
  const presetsCount = 'presets' in data ? studioPresets.importAll(data.presets) : studioPresets.count();
  applyTheme(nextTheme);
  applyLang(nextLang);
  applySidebarState(nextSidebar);
  document.dispatchEvent(new CustomEvent('getthetools:savedchange'));
  return { favoritesCount: nextFavorites.length, recentCount: nextRecent.length, presetsCount, settings: nextSettings };
}

systemDark.addEventListener('change', () => {
  if (currentTheme === 'system') applyTheme('system');
});
