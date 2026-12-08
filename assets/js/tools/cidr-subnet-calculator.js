import { parseCidr } from '../lib/network.js';
import { el } from '../lib/dom.js';
import { button, copyField, field, notice, slider, stack, table, textInput } from '../ui.js';

const PRESETS = ['192.168.1.10/24', '10.0.0.0/16', '172.16.0.5/20', '198.51.100.0/28', '203.0.113.4/31'];

export default {
  mount(root, ctx) {
    const cidrInput = textInput(ctx.text?.trim() || '192.168.1.10/24', {
      class: 'input input--mono', placeholder: '192.168.1.10/24', onInput: () => update(false), 'aria-label': 'IPv4 CIDR block',
    });
    const prefixSlider = slider({
      label: 'Prefix length (/CIDR)', min: 0, max: 32, step: 1, value: 24,
      format: (v) => `/${v}`,
      onInput: (prefix) => {
        const ipPart = (cidrInput.value.split('/')[0] || '192.168.1.0').trim();
        cidrInput.value = `${ipPart}/${prefix}`;
        update(true);
      },
    });
    const rangeInput = prefixSlider.querySelector('input');
    const rangeOut = prefixSlider.querySelector('output');

    const errorSlot = el('div');
    const fields = {
      network: copyField('Network'),
      broadcast: copyField('Broadcast'),
      mask: copyField('Subnet mask'),
      wildcard: copyField('Wildcard'),
      range: copyField('Usable range'),
      hosts: copyField('Usable hosts'),
      meta: copyField('Class & scope'),
    };
    const binarySlot = el('div');

    const presetRow = el('div', { class: 'chips' }, PRESETS.map((sample) => (
      button(sample, () => { cidrInput.value = sample; update(false); }, { size: 'sm', class: 'chip' })
    )));

    function update(fromSlider) {
      errorSlot.replaceChildren();
      try {
        const info = parseCidr(cidrInput.value);
        if (!fromSlider) {
          rangeInput.value = String(info.prefix);
          rangeOut.textContent = `/${info.prefix}`;
        }
        fields.network.set(`${info.network}/${info.prefix}`);
        fields.broadcast.set(info.broadcast);
        fields.mask.set(info.mask);
        fields.wildcard.set(info.wildcard);
        fields.range.set(`${info.firstUsable} to ${info.lastUsable}`);
        fields.hosts.set(`${new Intl.NumberFormat('en-US').format(info.usableHosts)} usable (${new Intl.NumberFormat('en-US').format(info.totalHosts)} total addresses)`);
        fields.meta.set(`${info.ipClass}, ${info.scope}`);
        binarySlot.replaceChildren(table(['Value', 'Dotted decimal', 'Binary'], [
          ['Input IP', info.inputIp, el('code', null, info.ipBinary)],
          ['Subnet mask', info.mask, el('code', null, info.maskBinary)],
        ]));
      } catch (err) {
        errorSlot.replaceChildren(notice(err.message, 'error'));
        Object.values(fields).forEach((f) => f.set(''));
        binarySlot.replaceChildren();
      }
    }

    root.append(stack(
      field('IPv4 address and prefix (CIDR)', cidrInput),
      el('div', { class: 'options' }, prefixSlider, el('div', { class: 'chips' }, presetRow)),
      errorSlot,
      ...Object.values(fields).map((f) => f.el),
      field('Binary breakdown', binarySlot),
    ));
    update(false);
  },
};
