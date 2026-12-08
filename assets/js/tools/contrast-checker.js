import { el } from '../lib/dom.js';
import { contrastRatio, formatHex, parseColor } from '../lib/color.js';
import { button, colorInput, field, notice, stack, stats, table } from '../ui.js';

export default {
  mount(root) {
    let fg = parseColor('#1d1b17');
    let bg = parseColor('#f6f4ef');
    let fgText = '#1d1b17';
    let bgText = '#f6f4ef';

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const sample = el('div', { class: 'contrast-sample' },
      el('p', { style: { fontSize: '24px', fontWeight: '600', lineHeight: '1.25' } }, 'Large heading text (24px bold)'),
      el('p', { style: { fontSize: '16px' } }, 'Body text at 16 pixels. Readable text should meet at least 4.5:1 for normal copy and 3:1 for large headings.'),
      el('div', { class: 'row' }, el('span', {
        style: {
          display: 'inline-block', padding: '6px 12px', borderRadius: '6px',
          border: '2px solid currentColor', fontSize: '14px', fontWeight: '600',
        },
      }, 'UI border and label')));
    const summary = el('div');
    const alphaNote = el('div');
    const checks = el('div');

    const fgInput = colorInput(fgText, ({ color, text, valid }) => {
      fg = valid ? color : null;
      fgText = text;
      render();
    });
    const bgInput = colorInput(bgText, ({ color, text, valid }) => {
      bg = valid ? color : null;
      bgText = text;
      render();
    });

    function swap() {
      const nextFg = bgText;
      const nextBg = fgText;
      fgInput.set(nextFg);
      bgInput.set(nextBg);
    }

    function render() {
      alphaNote.replaceChildren();
      if (!fg || !bg) {
        status.textContent = 'Enter valid colors for both foreground and background.';
        status.className = 'tool-status is-error';
        summary.replaceChildren();
        checks.replaceChildren();
        return;
      }
      status.textContent = '';
      status.className = 'tool-status';
      const fgOpaque = formatHex({ ...fg, a: 1 });
      const bgOpaque = formatHex({ ...bg, a: 1 });
      sample.style.color = fgOpaque;
      sample.style.background = bgOpaque;

      if ((fg.a ?? 1) < 1 || (bg.a ?? 1) < 1) {
        alphaNote.append(notice('Alpha transparency is ignored here; contrast is measured using opaque RGB channels.', 'info'));
      }

      const ratio = contrastRatio(fg, bg);
      const label = `${ratio.toFixed(2)} : 1`;
      const aaNormal = ratio >= 4.5;
      const aaLarge = ratio >= 3.0;
      const aaaNormal = ratio >= 7.0;
      const aaaLarge = ratio >= 4.5;

      summary.replaceChildren(stats([
        ['Contrast ratio', label],
        ['AA normal text', aaNormal ? 'Pass' : 'Fail'],
        ['AA large text', aaLarge ? 'Pass' : 'Fail'],
        ['AAA normal text', aaaNormal ? 'Pass' : 'Fail'],
      ]));

      const mark = (ok) => el('strong', { style: { color: ok ? 'var(--ok)' : 'var(--danger)' } }, ok ? 'Pass' : 'Fail');
      checks.replaceChildren(table(['Requirement', 'Minimum ratio', 'Status'], [
        ['WCAG AA: Normal text (under 18pt / 24px)', '4.5 : 1', mark(aaNormal)],
        ['WCAG AA: Large text (24px+ or 18.7px+ bold)', '3.0 : 1', mark(aaLarge)],
        ['WCAG AA: UI components and icons', '3.0 : 1', mark(aaLarge)],
        ['WCAG AAA: Normal text', '7.0 : 1', mark(aaaNormal)],
        ['WCAG AAA: Large text', '4.5 : 1', mark(aaaLarge)],
      ]));
    }

    root.append(stack(
      el('div', { class: 'row', style: { alignItems: 'end' } },
        el('div', { style: { flex: '1 1 220px' } }, field('Text / foreground color', fgInput.el)),
        button('Swap', swap, { icon: 'swap', title: 'Swap foreground and background' }),
        el('div', { style: { flex: '1 1 220px' } }, field('Background color', bgInput.el))),
      status,
      alphaNote,
      sample,
      summary,
      checks,
    ));
    render();
  },
};
