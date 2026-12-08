import { el } from '../lib/dom.js';
import { ipv6Summary } from '../lib/dev-helpers.js';
import { button, copyField, field, stack, stats, table, textInput } from '../ui.js';

export default {
  mount(root, ctx) {
    const addrIn = textInput(ctx.text || '2001:0db8:0000:0000:0000:ff00:0042:8329/64', {
      placeholder: 'e.g. 2001:db8::1/64 or ::1', 'aria-label': 'IPv6 address or CIDR', onInput: update,
    });
    const compOut = copyField('Compressed IPv6 (RFC 5952)');
    const expOut = copyField('Expanded 128-bit form');
    const netOut = copyField('Network prefix');
    const statSlot = el('div');
    const rangeSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    function update() {
      const raw = addrIn.value.trim();
      if (!raw) {
        compOut.set(''); expOut.set(''); netOut.set('');
        statSlot.replaceChildren(); rangeSlot.replaceChildren();
        status.textContent = 'Enter an IPv6 address (optionally with /prefix).';
        status.className = 'tool-status';
        return;
      }
      try {
        const s = ipv6Summary(raw);
        compOut.set(s.compressed);
        expOut.set(s.expanded);
        netOut.set(`${s.network}/${s.prefix}`);
        const addrLabel = s.addresses.length > 15 ? `2^${128 - s.prefix}` : Number(s.addresses).toLocaleString('en-US');
        statSlot.replaceChildren(stats([
          ['Prefix length', `/${s.prefix}`],
          ['Host bits', String(128 - s.prefix)],
          ['Total addresses', addrLabel],
        ]));
        rangeSlot.replaceChildren(table(['Boundary', 'Expanded IPv6'], [
          ['Range start', s.rangeStart],
          ['Range end', s.rangeEnd],
        ]));
        status.textContent = `Valid IPv6 /${s.prefix} block.`;
        status.className = 'tool-status is-ok';
      } catch (err) {
        compOut.set(''); expOut.set(''); netOut.set('');
        statSlot.replaceChildren(); rangeSlot.replaceChildren();
        status.textContent = err.message;
        status.className = 'tool-status is-error';
      }
    }

    root.append(stack(
      field('IPv6 address or CIDR', addrIn),
      el('div', { class: 'toolbar' },
        button('2001:db8::/32', () => { addrIn.value = '2001:db8::1/32'; update(); }, { size: 'sm' }),
        button('fe80::1/64 (Link-local)', () => { addrIn.value = 'fe80::1/64'; update(); }, { size: 'sm' }),
        button('::ffff:192.0.2.1/128', () => { addrIn.value = '::ffff:192.0.2.1/128'; update(); }, { size: 'sm' })),
      status,
      compOut.el,
      expOut.el,
      netOut.el,
      statSlot,
      rangeSlot,
    ));

    update();
  },
};
