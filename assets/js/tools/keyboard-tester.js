import { el } from '../lib/dom.js';
import { button, stack, stats, table } from '../ui.js';

const LOCATIONS = ['Standard (0)', 'Left (1)', 'Right (2)', 'Numpad (3)'];

export default {
  mount(root) {
    const history = [];
    const statSlot = el('div');
    const histSlot = el('div');
    const stage = el('div', {
      tabIndex: 0,
      role: 'region',
      'aria-label': 'Keyboard capture zone',
      style: {
        padding: '32px 20px',
        border: '1px solid var(--line-strong)',
        borderRadius: 'var(--r-m)',
        background: 'var(--surface)',
        textAlign: 'center',
      },
    },
    el('p', { class: 'muted', style: { marginBottom: '12px' } }, 'Press any key anywhere on this page (click here first if focus is elsewhere).'),
    el('div', { class: 'timer-display', style: { fontSize: '36px' } }, 'Waiting...'));

    const bigKey = stage.querySelector('.timer-display');

    function paintStats(e) {
      if (!e) {
        statSlot.replaceChildren(stats([
          ['event.key', '-'], ['event.code', '-'], ['keyCode', '-'], ['Modifiers', 'None'], ['Location', '-'],
        ]));
        return;
      }
      const mods = [e.ctrlKey && 'Ctrl', e.shiftKey && 'Shift', e.altKey && 'Alt', e.metaKey && 'Meta'].filter(Boolean).join(' + ') || 'None';
      bigKey.textContent = e.key === ' ' ? 'Space' : e.key;
      statSlot.replaceChildren(stats([
        ['event.key', e.key === ' ' ? '" " (Space)' : e.key],
        ['event.code', e.code || '-'],
        ['keyCode', String(e.keyCode)],
        ['Modifiers', mods],
        ['Location', LOCATIONS[e.location] || String(e.location)],
      ]));
    }

    function paintHistory() {
      histSlot.replaceChildren(history.length
        ? table(['#', 'event.key', 'event.code', 'keyCode', 'Modifiers'], history.map((h, i) => [String(history.length - i), h.key, h.code, h.which, h.mods]))
        : el('span'));
    }

    const onKeyDown = (e) => {
      if (document.querySelector('dialog[open]')) return;
      paintStats(e);
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key) && e.target === stage) {
        e.preventDefault();
      }
      const mods = [e.ctrlKey && 'Ctrl', e.shiftKey && 'Shift', e.altKey && 'Alt', e.metaKey && 'Meta'].filter(Boolean).join('+') || '-';
      history.unshift({ key: e.key === ' ' ? 'Space' : e.key, code: e.code, which: String(e.keyCode), mods });
      if (history.length > 20) history.pop();
      paintHistory();
    };

    window.addEventListener('keydown', onKeyDown);

    root.append(stack(
      stage,
      statSlot,
      el('div', { class: 'toolbar' }, button('Clear key history', () => {
        history.length = 0;
        bigKey.textContent = 'Waiting...';
        paintStats(null);
        paintHistory();
      })),
      histSlot,
    ));

    paintStats(null);
    return () => window.removeEventListener('keydown', onKeyDown);
  },
};
