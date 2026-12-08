import { toCSV } from '../lib/csv.js';
import { el } from '../lib/dom.js';
import { button, copyField, downloadText, field, notice, stack, table, textInput } from '../ui.js';

const PRESETS = [
  ['Newsletter', { source: 'newsletter', medium: 'email', campaign: 'monthly_digest' }],
  ['Social post', { source: 'linkedin', medium: 'social', campaign: 'product_launch' }],
  ['Search ad', { source: 'google', medium: 'cpc', campaign: 'brand_search' }],
  ['Partner link', { source: 'partner', medium: 'referral', campaign: 'co_marketing' }],
];

export default {
  mount(root, ctx) {
    const savedLinks = [];
    const baseIn = textInput(ctx.text?.trim().startsWith('http') ? ctx.text.trim() : 'https://example.com/pricing', {
      placeholder: 'https://example.com/page', onInput: update, 'aria-label': 'Destination URL',
    });
    const srcIn = textInput('newsletter', { placeholder: 'e.g. newsletter, google, x', onInput: update });
    const medIn = textInput('email', { placeholder: 'e.g. email, cpc, social', onInput: update });
    const cmpIn = textInput('spring_release', { placeholder: 'e.g. spring_release', onInput: update });
    const termIn = textInput('', { placeholder: 'Optional keyword', onInput: update });
    const contIn = textInput('', { placeholder: 'Optional CTA or banner variant', onInput: update });

    const errorSlot = el('div');
    const urlField = copyField('Campaign URL');
    const paramsSlot = el('div');
    const savedSlot = el('div');
    const addBtn = button('Save to batch list', addSaved, { icon: 'plus' });
    const csvBtn = button('Download CSV list', downloadList, { icon: 'download' });
    csvBtn.disabled = true;

    let currentUrl = '';

    function buildUrl() {
      const raw = baseIn.value.trim();
      if (!raw) throw new Error('Enter a destination web address starting with https:// or http://.');
      let parsed;
      try {
        parsed = new URL(raw);
      } catch {
        throw new Error('Enter a full web address including https:// or http://.');
      }
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        throw new Error('Only http:// and https:// URLs are supported.');
      }
      const pairs = [
        ['utm_source', srcIn.value.trim()],
        ['utm_medium', medIn.value.trim()],
        ['utm_campaign', cmpIn.value.trim()],
        ['utm_term', termIn.value.trim()],
        ['utm_content', contIn.value.trim()],
      ];
      for (const [k, v] of pairs) {
        if (v) parsed.searchParams.set(k, v);
        else parsed.searchParams.delete(k);
      }
      return parsed;
    }

    function update() {
      errorSlot.replaceChildren();
      try {
        const url = buildUrl();
        currentUrl = url.toString();
        urlField.set(currentUrl);
        addBtn.disabled = false;
        const rows = [...url.searchParams.entries()];
        paramsSlot.replaceChildren(rows.length
          ? table(['Query parameter', 'Value'], rows.map(([k, v]) => [el('code', null, k), v]))
          : notice('Fill at least one UTM field above to append tracking parameters.', 'info'));
      } catch (err) {
        currentUrl = '';
        urlField.set('');
        addBtn.disabled = true;
        errorSlot.replaceChildren(notice(err.message, 'error'));
        paramsSlot.replaceChildren();
      }
    }

    function paintSaved() {
      csvBtn.disabled = savedLinks.length === 0;
      if (!savedLinks.length) {
        savedSlot.replaceChildren();
        return;
      }
      savedSlot.replaceChildren(field('Saved campaign links', table(
        ['Source', 'Medium', 'Campaign', 'URL', ''],
        savedLinks.map((item, idx) => [
          item.source,
          item.medium,
          item.campaign,
          el('code', null, item.url),
          button('', () => { savedLinks.splice(idx, 1); paintSaved(); }, { size: 'sm', icon: 'trash', 'aria-label': 'Remove saved link' }),
        ]),
      )));
    }

    function addSaved() {
      if (!currentUrl) return;
      savedLinks.push({
        source: srcIn.value.trim(),
        medium: medIn.value.trim(),
        campaign: cmpIn.value.trim(),
        term: termIn.value.trim(),
        content: contIn.value.trim(),
        url: currentUrl,
      });
      paintSaved();
    }

    function downloadList() {
      if (!savedLinks.length) return;
      const csv = toCSV(
        savedLinks.map((s) => [s.source, s.medium, s.campaign, s.term, s.content, s.url]),
        { headers: ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'url'] },
      );
      downloadText(csv, 'utm-links.csv', 'text/csv;charset=utf-8');
    }

    const presets = el('div', { class: 'chips' }, PRESETS.map(([label, p]) => (
      button(label, () => {
        srcIn.value = p.source;
        medIn.value = p.medium;
        cmpIn.value = p.campaign;
        update();
      }, { size: 'sm', class: 'chip' })
    )));

    root.append(stack(
      field('Destination URL', baseIn),
      el('div', { class: 'options' },
        el('div', { class: 'grid-3' },
          field('Campaign source (utm_source)', srcIn),
          field('Campaign medium (utm_medium)', medIn),
          field('Campaign name (utm_campaign)', cmpIn)),
        el('div', { class: 'grid-2' },
          field('Campaign term (utm_term)', termIn),
          field('Campaign content (utm_content)', contIn)),
        el('div', { class: 'field' }, el('span', { class: 'field__label' }, 'Channel presets'), presets)),
      errorSlot,
      urlField.el,
      el('div', { class: 'toolbar' }, addBtn, csvBtn),
      paramsSlot,
      savedSlot,
    ));
    update();
  },
};
