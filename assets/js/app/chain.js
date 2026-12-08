// Tool-to-tool handoff dialogs so the output of one tool can open directly inside another.
import { el } from '../lib/dom.js';
import { t } from './i18n.js';
import { go, href, normalizePath } from './nav.js';
import { TOOLS, toolsForFiles } from './registry.js?v=628';
import { state } from './state.js';
import { settings } from './store.js';

export function currentToolSlug() {
  const path = normalizePath(location.pathname);
  return path.startsWith('/tools/') ? path.slice(7, -1) : '';
}

function buildDialog(title, hint, content) {
  const lang = settings.get().lang;
  const dialog = el('dialog', { class: 'dialog' },
    el('h2', null, title),
    el('p', { class: 'muted' }, hint),
    content,
    el('div', { class: 'dialog__actions' },
      el('button', { class: 'btn', type: 'button', onClick: () => dialog.close() }, t(lang, 'pasteCancel'))));
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

export function openSendTextDialog(text, { excludeSlug = currentToolSlug() } = {}) {
  const lang = settings.get().lang;
  const candidates = TOOLS.filter((tool) => tool.text && tool.slug !== excludeSlug);
  const filterInput = el('input', {
    class: 'input', type: 'search', placeholder: t(lang, 'sendFilterPlaceholder'),
    'aria-label': t(lang, 'sendFilterPlaceholder'), autocomplete: 'off', spellcheck: false,
  });
  const list = el('div', { class: 'chips' });

  const paint = () => {
    const q = filterInput.value.trim().toLowerCase();
    const shown = q ? candidates.filter((tool) => `${tool.name} ${tool.keywords}`.toLowerCase().includes(q)) : candidates;
    list.replaceChildren(...(shown.length
      ? shown.map((tool) => el('button', {
        class: 'chip', type: 'button',
        onClick: () => {
          state.setText(text);
          dialog.close();
          go(href(`tools/${tool.slug}/`));
        },
      }, tool.name))
      : [el('p', { class: 'muted' }, t(lang, 'sendNoMatch'))]));
  };

  filterInput.addEventListener('input', paint);
  const dialog = buildDialog(
    t(lang, 'sendTextTitle'),
    t(lang, 'sendTextHint', { count: new Intl.NumberFormat('en-US').format(String(text || '').length) }),
    el('div', { class: 'stack' }, filterInput, list),
  );
  paint();
  filterInput.focus();
}

export function openSendFilesDialog(files, { excludeSlug = currentToolSlug() } = {}) {
  const lang = settings.get().lang;
  const fileList = [...(files || [])];
  const matches = toolsForFiles(fileList).filter((item) => item.tool.slug !== excludeSlug);
  const holder = matches.length
    ? el('ul', { class: 'matches__list' }, matches.map((match) => (
      el('li', null, el('button', {
        class: 'matches__tool', type: 'button', style: { width: '100%', textAlign: 'left', border: '0', background: 'none' },
        onClick: () => {
          state.setFiles(match.files);
          dialog.close();
          go(href(`tools/${match.tool.slug}/`));
        },
      },
      el('span', { class: 'matches__name' }, match.tool.name),
      el('span', { class: 'matches__desc' }, match.tool.description)))
    )))
    : el('p', { class: 'notice notice--warn' }, t(lang, 'sendNoMatch'));

  const dialog = buildDialog(
    t(lang, 'sendFilesTitle'),
    t(lang, 'sendFilesHint', { count: fileList.length }),
    holder,
  );
}
