import { el } from '../lib/dom.js';
import { button, copyField, field, stack, stats, textInput } from '../ui.js';
import { openSendTextDialog } from '../app/chain.js';

const SAMPLE = 'https://api.example.com:8443/v2/orders?status=open&utm_source=newsletter&fbclid=xyz123&sort=desc#summary';
const TRACKING = new Set(['fbclid', 'gclid', 'dclid', 'gbraid', 'wbraid', 'msclkid', 'mc_cid', 'mc_eid', 'yclid', 'igshid', '_hsenc', '_hsmi']);
const isTracker = (k) => k.toLowerCase().startsWith('utm_') || TRACKING.has(k.toLowerCase());

export default {
  mount(root, ctx) {
    let params = [];
    const urlIn = textInput(ctx.text || SAMPLE, { placeholder: 'https://example.com/path?a=1', 'aria-label': 'URL input', onInput: parseInput });
    const outField = copyField('Rebuilt URL');
    const statSlot = el('div');
    const paramList = el('div', { class: 'stack' });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    function parseInput() {
      const raw = urlIn.value.trim();
      if (!raw) {
        params = []; paramList.replaceChildren(); statSlot.replaceChildren(); outField.set('');
        status.textContent = 'Paste a full URL starting with http:// or https://.';
        status.className = 'tool-status';
        return;
      }
      try {
        const u = new URL(raw);
        params = [...u.searchParams.entries()].map(([k, v]) => ({ k, v }));
        renderDetails(u);
      } catch {
        paramList.replaceChildren(); statSlot.replaceChildren(); outField.set('');
        status.textContent = 'Invalid URL. Include the protocol, for example https://example.com.';
        status.className = 'tool-status is-error';
      }
    }

    function rebuildFromParams() {
      try {
        const u = new URL(urlIn.value.trim());
        u.search = '';
        for (const p of params) {
          if (p.k.trim()) u.searchParams.append(p.k, p.v);
        }
        urlIn.value = u.toString();
        renderDetails(u);
      } catch {
        parseInput();
      }
    }

    function renderDetails(u) {
      statSlot.replaceChildren(stats([
        ['Protocol', u.protocol.replace(':', '')],
        ['Host', u.hostname],
        ['Port', u.port || '(default)'],
        ['Path', u.pathname],
        ['Hash', u.hash || '(none)'],
        ['Params', String(params.length)],
      ]));

      paramList.replaceChildren(...params.map((p, idx) => (
        el('div', { class: 'grid-3', style: { alignItems: 'center' } },
          textInput(p.k, { placeholder: 'key', 'aria-label': 'Query parameter key', onInput: (e) => { p.k = e.target.value; rebuildFromParams(); } }),
          textInput(p.v, { placeholder: 'value', 'aria-label': 'Query parameter value', onInput: (e) => { p.v = e.target.value; rebuildFromParams(); } }),
          button('Remove', () => { params.splice(idx, 1); rebuildFromParams(); }, { size: 'sm' }))
      )));

      outField.set(u.toString());
      const trackingCount = params.filter((p) => isTracker(p.k)).length;
      status.textContent = trackingCount ? `Parsed URL cleanly (${trackingCount} tracking parameters detected).` : 'Parsed URL cleanly.';
      status.className = 'tool-status is-ok';
    }

    root.append(stack(
      field('URL', urlIn),
      el('div', { class: 'toolbar' },
        button('Strip tracking params (utm_, fbclid, gclid)', () => {
          params = params.filter((p) => !isTracker(p.k));
          rebuildFromParams();
        }, { variant: 'primary' }),
        button('Add query param', () => {
          params.push({ k: 'param', v: 'value' });
          rebuildFromParams();
        }),
        button('Send URL to tool', () => outField && urlIn.value && openSendTextDialog(urlIn.value), { icon: 'arrowRight' }),
        button('Load example', () => { urlIn.value = SAMPLE; parseInput(); })),
      status,
      outField.el,
      statSlot,
      el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Editable query parameters'), paramList),
    ));

    parseInput();
  },
};
