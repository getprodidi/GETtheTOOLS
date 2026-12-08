import { el } from '../lib/dom.js';
import { escapeHtml as esc } from '../lib/format.js';
import { codeBlock, field, fileDrop, stack, stats, textInput, textarea } from '../ui.js';

function domainOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return url.replace(/^https?:\/\//i, '').split('/')[0] || 'example.com';
  }
}

export default {
  mount(root, ctx) {
    let previewUrl = '';
    const titleIn = textInput(ctx.text?.trim().split('\n')[0] || 'GETtheTOOLS: Everyday Utilities Running Locally', { placeholder: 'Page title', onInput: update });
    const descIn = textarea({
      value: 'Compress images, split PDFs, clean CSVs, and run developer utilities in your browser with zero uploads.',
      rows: 3, placeholder: 'Page description shown below the link', onInput: update,
    });
    const urlIn = textInput('https://example.com/toolbox/', { placeholder: 'https://example.com/page/', onInput: update });
    const siteIn = textInput('GETtheTOOLS', { placeholder: 'Site name', onInput: update });
    const imgAltIn = textInput('Screenshot preview of GETtheTOOLS workspace', { placeholder: 'Image alt description', onInput: update });

    const gaugesSlot = el('div');
    const largeCard = el('div', { class: 'social-card' });
    const compactCard = el('div', { class: 'social-card social-card--compact' });
    const searchSnippet = el('div', { class: 'panel' });
    const metaOut = codeBlock('');

    const imgDrop = fileDrop({
      accept: 'image/*', multiple: false, compact: true,
      label: 'Optional: drop a local preview image (1200 × 630 recommended)',
      hint: 'Stays local for previewing. Never fetched over the network.',
      onFiles: ([file]) => {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        previewUrl = URL.createObjectURL(file);
        update();
      },
    });

    function mediaBox() {
      if (previewUrl) {
        return el('img', { class: 'social-card__media', src: previewUrl, alt: imgAltIn.value || titleIn.value });
      }
      return el('div', { class: 'social-card__media' }, '1200 × 630 preview image');
    }

    function update() {
      const title = titleIn.value.trim() || 'Untitled page';
      const desc = descIn.value.trim() || 'No description entered yet.';
      const url = urlIn.value.trim() || 'https://example.com/';
      const site = siteIn.value.trim() || domainOf(url);
      const host = domainOf(url);

      gaugesSlot.replaceChildren(stats([
        ['Title length', `${titleIn.value.length} / 60 chars`],
        ['Description length', `${descIn.value.length} / 155 chars`],
      ]));

      largeCard.replaceChildren(
        mediaBox(),
        el('div', { class: 'social-card__body' },
          el('span', { class: 'social-card__domain' }, host),
          el('span', { class: 'social-card__title' }, title),
          el('span', { class: 'social-card__desc' }, desc)),
      );

      compactCard.replaceChildren(
        mediaBox(),
        el('div', { class: 'social-card__body' },
          el('span', { class: 'social-card__domain' }, host),
          el('span', { class: 'social-card__title' }, title),
          el('span', { class: 'social-card__desc' }, desc)),
      );

      searchSnippet.replaceChildren(
        el('div', { class: 'field__hint' }, url),
        el('div', { style: { fontSize: '18px', fontWeight: '600', color: 'var(--accent-ink)', margin: '2px 0 4px' } }, title),
        el('p', { class: 'muted', style: { fontSize: '14.5px' } }, desc),
      );

      metaOut.pre.textContent = [
        `<title>${esc(title)}</title>`,
        `<meta name="description" content="${esc(desc)}">`,
        `<meta property="og:type" content="website">`,
        `<meta property="og:site_name" content="${esc(site)}">`,
        `<meta property="og:url" content="${esc(url)}">`,
        `<meta property="og:title" content="${esc(title)}">`,
        `<meta property="og:description" content="${esc(desc)}">`,
        `<meta property="og:image" content="${esc(url.replace(/\/$/, ''))}/og-image.png">`,
        `<meta name="twitter:card" content="summary_large_image">`,
        `<meta name="twitter:title" content="${esc(title)}">`,
        `<meta name="twitter:description" content="${esc(desc)}">`,
        `<meta name="twitter:image:alt" content="${esc(imgAltIn.value.trim() || title)}">`,
      ].join('\n');
    }

    ctx.onCleanup(() => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    });

    root.append(stack(
      el('div', { class: 'options' },
        field('Title (og:title)', titleIn),
        field('Description (og:description)', descIn),
        el('div', { class: 'grid-3' },
          field('Page URL', urlIn),
          field('Site name', siteIn),
          field('Image alt text', imgAltIn)),
        imgDrop.el),
      gaugesSlot,
      field('Large social share card preview', largeCard),
      field('Compact card preview', compactCard),
      field('Search engine result preview', searchSnippet),
      field('Open Graph & Twitter meta tags', metaOut.el),
    ));
    update();
  },
};
