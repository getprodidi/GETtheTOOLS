import { el } from '../lib/dom.js';
import { button, field, openTextButton, stack, stats, textarea } from '../ui.js';

const PLATFORMS = [
  ['X / Twitter', 280],
  ['Bluesky', 300],
  ['Threads', 500],
  ['Mastodon', 500],
  ['Instagram caption', 2200],
  ['LinkedIn post', 3000],
  ['TikTok caption', 4000],
  ['YouTube title', 100],
  ['YouTube description', 5000],
  ['SMS message', 160],
];

export default {
  mount(root, ctx) {
    const input = textarea({
      value: '', rows: 7, placeholder: 'Write or paste your post here',
      onInput: render, 'aria-label': 'Post text',
    });
    const counts = el('div');
    const meters = el('div', { class: 'grid-2' });

    function render() {
      const text = input.value;
      const chars = text.length;
      const words = text.trim() ? text.trim().split(/\s+/).length : 0;
      const lines = text ? text.split(/\r?\n/).length : 0;
      const hashtags = (text.match(/(?:^|\s)#[\p{L}\p{N}_]+/gu) || []).length;
      const mentions = (text.match(/(?:^|\s)@[\p{L}\p{N}_.]+/gu) || []).length;
      const links = (text.match(/https?:\/\/\S+/gi) || []).length;

      counts.replaceChildren(stats([
        ['Characters', chars.toLocaleString('en-US')],
        ['Words', words.toLocaleString('en-US')],
        ['Lines', lines.toLocaleString('en-US')],
        ['Hashtags', hashtags.toLocaleString('en-US')],
        ['Mentions', mentions.toLocaleString('en-US')],
        ['Links', links.toLocaleString('en-US')],
      ]));

      meters.replaceChildren(...PLATFORMS.map(([name, limit]) => {
        const over = chars > limit;
        const pct = Math.min(100, (chars / limit) * 100);
        const remaining = limit - chars;
        const detail = over ? `${Math.abs(remaining).toLocaleString('en-US')} over limit` : `${remaining.toLocaleString('en-US')} left`;
        return el('div', { class: 'panel', style: { padding: 'var(--s-4)' } },
          el('div', { class: 'row', style: { justifyContent: 'space-between', marginBottom: '8px' } },
            el('strong', { style: { fontSize: '14.5px' } }, name),
            el('span', { class: over ? 'tool-status is-error' : 'muted', style: { fontSize: '13px', minHeight: 0 } },
              `${chars.toLocaleString('en-US')} / ${limit.toLocaleString('en-US')} (${detail})`)),
          el('div', { class: 'gauge' },
            el('div', { class: `gauge__fill${over ? ' is-over' : ''}`, style: { width: `${pct}%` } })));
      }));
    }

    root.append(stack(
      field('Post text', input),
      el('div', { class: 'toolbar' },
        openTextButton((content) => { input.value = content; render(); }, { accept: '.txt,.md,text/*' }),
        button('Clear', () => { input.value = ''; render(); input.focus(); })),
      counts,
      el('h3', { class: 'options__title' }, 'Platform limits'),
      meters,
    ));

    if (ctx.text) input.value = ctx.text;
    else if (ctx.files.length) ctx.files[0].text().then((content) => { input.value = content; render(); });
    render();
  },
};
