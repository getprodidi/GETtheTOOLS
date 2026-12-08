import { el } from '../lib/dom.js';
import { parseUserAgentString } from '../lib/wave3.js';
import { button, copyWithToast, stack, stats, table, textarea } from '../ui.js';

export default {
  mount(root, ctx) {
    const uaIn = textarea({
      value: ctx.text || navigator.userAgent,
      rows: 3,
      placeholder: 'Paste any User-Agent header string to inspect',
      'aria-label': 'User-Agent string',
      onInput: parseUa,
    });
    const statSlot = el('div');
    const envSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });

    function parseUa() {
      const s = uaIn.value.trim();
      if (!s) {
        statSlot.replaceChildren();
        status.textContent = 'Enter a User-Agent string.';
        status.className = 'tool-status';
        return;
      }
      const p = parseUserAgentString(s);
      statSlot.replaceChildren(stats([
        ['Browser', `${p.browser}${p.browserVersion ? ` ${p.browserVersion}` : ''}`],
        ['Engine', p.engine],
        ['Operating System', p.os],
        ['Device Class', p.device],
      ]));
      status.textContent = 'User-Agent parsed locally.';
      status.className = 'tool-status is-ok';
    }

    function paintBrowserEnv() {
      const cap = (cond) => (cond ? 'Supported' : 'No');
      const rows = [
        ['Viewport / Screen', `${window.innerWidth}×${window.innerHeight} CSS px (screen ${screen.width}×${screen.height} @ ${window.devicePixelRatio || 1}x)`],
        ['Language / Timezone', `${navigator.language} (${Intl.DateTimeFormat().resolvedOptions().timeZone})`],
        ['Hardware Concurrency', navigator.hardwareConcurrency ? `${navigator.hardwareConcurrency} logical cores` : 'Hidden'],
        ['Device Memory', navigator.deviceMemory ? `${navigator.deviceMemory} GB` : 'Hidden'],
        ['Color Scheme / Reduced Motion', `${matchMedia('(prefers-color-scheme: dark)').matches ? 'Dark' : 'Light'} / ${matchMedia('(prefers-reduced-motion: reduce)').matches ? 'Reduced' : 'Normal'}`],
        ['WebAssembly / Worker / ServiceWorker', `${cap(typeof WebAssembly === 'object')} / ${cap(typeof Worker === 'function')} / ${cap('serviceWorker' in navigator)}`],
        ['WebAudio / Clipboard / WebRTC', `${cap(Boolean(window.AudioContext || window.webkitAudioContext))} / ${cap(Boolean(navigator.clipboard))} / ${cap(Boolean(window.RTCPeerConnection))}`],
      ];
      envSlot.replaceChildren(
        el('h3', { class: 'options__title', style: { marginBottom: '8px' } }, 'This browser environment'),
        table(['Capability', 'Local readout'], rows),
      );
    }

    root.append(stack(
      uaIn,
      el('div', { class: 'toolbar' },
        button('Use this browser UA', () => { uaIn.value = navigator.userAgent; parseUa(); }, { size: 'sm' }),
        button('Copy UA', () => uaIn.value && copyWithToast(uaIn.value, 'User-Agent copied'), { size: 'sm' })),
      status,
      statSlot,
      envSlot,
    ));

    parseUa();
    paintBrowserEnv();
  },
};
