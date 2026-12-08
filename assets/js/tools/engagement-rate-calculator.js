import { el } from '../lib/dom.js';
import { field, numberInput, segmented, stack, stats, table } from '../ui.js';

export default {
  mount(root) {
    let basis = 'followers';

    const audienceInput = numberInput(5000, { min: 1, step: 1, onInput: render });
    const postsInput = numberInput(1, { min: 1, step: 1, onInput: render });
    const likesInput = numberInput(180, { min: 0, step: 1, onInput: render });
    const commentsInput = numberInput(24, { min: 0, step: 1, onInput: render });
    const sharesInput = numberInput(12, { min: 0, step: 1, onInput: render });
    const savesInput = numberInput(18, { min: 0, step: 1, onInput: render });

    const audienceField = field('Followers', audienceInput);
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const cards = el('div');
    const breakdown = el('div');

    function render() {
      audienceField.querySelector('.field__label').textContent = basis === 'followers' ? 'Followers' : 'Reach or impressions';
      const audience = Number(audienceInput.value);
      const posts = Math.round(Number(postsInput.value));
      const likes = Number(likesInput.value) || 0;
      const comments = Number(commentsInput.value) || 0;
      const shares = Number(sharesInput.value) || 0;
      const saves = Number(savesInput.value) || 0;

      if (!Number.isFinite(audience) || audience <= 0 || !Number.isInteger(posts) || posts < 1 || likes < 0 || comments < 0 || shares < 0 || saves < 0) {
        status.textContent = 'Enter a positive audience size, at least 1 post, and non-negative interaction counts.';
        status.className = 'tool-status is-error';
        cards.replaceChildren();
        breakdown.replaceChildren();
        return;
      }

      status.textContent = '';
      status.className = 'tool-status';
      const total = likes + comments + shares + saves;
      const perPost = total / posts;
      const rate = (perPost / audience) * 100;

      cards.replaceChildren(stats([
        ['Engagement rate', `${rate.toFixed(2)}%`],
        ['Total engagements', total.toLocaleString('en-US')],
        ['Engagements per post', perPost.toLocaleString('en-US', { maximumFractionDigits: 1 })],
      ]));

      const rows = [
        ['Likes', likes],
        ['Comments', comments],
        ['Shares / reposts', shares],
        ['Saves / bookmarks', saves],
      ].map(([label, count]) => [
        label,
        count.toLocaleString('en-US'),
        total > 0 ? `${((count / total) * 100).toFixed(1)}%` : '0%',
      ]);

      breakdown.replaceChildren(
        el('p', { class: 'field__hint', style: { marginBottom: '8px' } },
          `Formula: (${total.toLocaleString('en-US')} engagements ÷ ${posts} ${posts === 1 ? 'post' : 'posts'}) ÷ ${audience.toLocaleString('en-US')} ${basis === 'followers' ? 'followers' : 'reach'} × 100 = ${rate.toFixed(2)}%.`),
        table(['Interaction', 'Count', 'Share of total'], rows));
    }

    root.append(stack(
      segmented('eng-basis', [['followers', 'By followers'], ['reach', 'By reach / impressions']], basis, (v) => {
        basis = v;
        render();
      }, { label: 'Measure against' }),
      el('div', { class: 'grid-2' }, audienceField, field('Number of posts', postsInput)),
      el('div', { class: 'grid-2' },
        field('Likes', likesInput),
        field('Comments', commentsInput),
        field('Shares / reposts', sharesInput),
        field('Saves / bookmarks', savesInput)),
      status,
      cards,
      breakdown,
    ));
    render();
  },
};
