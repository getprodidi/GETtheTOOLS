import { el } from '../lib/dom.js';
import { htmlToMarkdown } from '../lib/data-gen.js';
import { button, copyWithToast, downloadText, stack, stats, textarea } from '../ui.js';

const SAMPLE = `<article>
  <h1>Local-first Architecture</h1>
  <p>Run <strong>fast</strong> tools right in the browser with <em>zero uploads</em> and <a href="https://example.org/docs">clean docs</a>.</p>
  <ul>
    <li>Instant processing</li>
    <li><code>Offline-ready</code> assets</li>
  </ul>
  <blockquote>Your files stay on your device.</blockquote>
</article>`;

export default {
  mount(root, ctx) {
    const inBox = textarea({
      value: ctx.text || SAMPLE,
      rows: 8,
      placeholder: 'Paste HTML markup here to convert into clean Markdown',
      'aria-label': 'HTML input',
      onInput: convert,
    });
    const outBox = textarea({ value: '', rows: 8, readOnly: true, mono: true, 'aria-label': 'Markdown output' });
    const statSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    function convert() {
      const raw = inBox.value.trim();
      if (!raw) {
        outBox.value = '';
        statSlot.replaceChildren();
        status.textContent = 'Paste HTML to convert.';
        status.className = 'tool-status';
        return;
      }
      const md = htmlToMarkdown(raw);
      outBox.value = md;
      statSlot.replaceChildren(stats([
        ['HTML length', `${raw.length} chars`],
        ['Markdown length', `${md.length} chars`],
        ['Lines', String(md ? md.split('\n').length : 0)],
      ]));
      status.textContent = 'Converted HTML to Markdown safely (scripts and styles stripped).';
      status.className = 'tool-status is-ok';
    }

    root.append(stack(
      inBox,
      el('div', { class: 'toolbar' },
        button('Copy Markdown', () => outBox.value && copyWithToast(outBox.value, 'Markdown copied'), { variant: 'primary', size: 'sm' }),
        button('Download .md', () => outBox.value && downloadText(`${outBox.value}\n`, 'converted.md', 'text/markdown;charset=utf-8'), { size: 'sm' }),
        button('Load example', () => { inBox.value = SAMPLE; convert(); }, { size: 'sm' })),
      outBox,
      status,
      statSlot,
    ));

    convert();
  },
};
