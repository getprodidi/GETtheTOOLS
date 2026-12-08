import { base32Encode, generateTotp, parseOtpAuthUri } from '../lib/crypto.js';
import { el } from '../lib/dom.js';
import { button, copyWithToast, field, notice, segmented, select, stack, textInput } from '../ui.js';

export default {
  mount(root, ctx) {
    const state = { digits: 6, period: 30, algorithm: 'SHA-1' };
    let currentCode = '';
    let timer = null;

    const secretIn = textInput(ctx.text?.trim() || 'JBSWY3DPEHPK3PXP', {
      class: 'input input--mono', placeholder: 'Base32 secret or otpauth://totp/... URI',
      onInput: handleInput, 'aria-label': 'TOTP secret or URI',
    });
    const digitsSeg = segmented('totp-digits', [['6', '6 digits'], ['8', '8 digits']], '6', (v) => {
      state.digits = Number(v);
      refresh();
    }, { label: 'Code length' });
    const periodSel = select([['30', '30 seconds'], ['60', '60 seconds']], '30', (v) => {
      state.period = Number(v);
      refresh();
    });
    const algoSel = select([['SHA-1', 'SHA-1 (standard)'], ['SHA-256', 'SHA-256'], ['SHA-512', 'SHA-512']], 'SHA-1', (v) => {
      state.algorithm = v;
      refresh();
    });

    const codeEl = el('div', { class: 'totp-code', 'aria-live': 'polite' }, '------');
    const gaugeFill = el('div', { class: 'gauge__fill', style: { width: '100%' } });
    const remainEl = el('p', { class: 'muted' });
    const errorSlot = el('div');
    const copyBtn = button('Copy code', () => currentCode && copyWithToast(currentCode), { variant: 'primary', icon: 'copy' });

    function handleInput() {
      const val = secretIn.value.trim();
      if (val.toLowerCase().startsWith('otpauth://')) {
        try {
          const parsed = parseOtpAuthUri(val);
          secretIn.value = parsed.secret;
          state.digits = parsed.digits === 8 ? 8 : 6;
          state.period = parsed.period === 60 ? 60 : 30;
          state.algorithm = ['SHA-1', 'SHA-256', 'SHA-512'].includes(parsed.algorithm) ? parsed.algorithm : 'SHA-1';
          digitsSeg.querySelector(`input[value="${state.digits}"]`).checked = true;
          periodSel.value = String(state.period);
          algoSel.value = state.algorithm;
        } catch (err) {
          errorSlot.replaceChildren(notice(err.message, 'error'));
          return;
        }
      }
      refresh();
    }

    async function refresh() {
      errorSlot.replaceChildren();
      const raw = secretIn.value.trim();
      if (!raw) {
        currentCode = '';
        codeEl.textContent = '------';
        remainEl.textContent = 'Enter a Base32 secret or generate a test key.';
        gaugeFill.style.width = '0%';
        copyBtn.disabled = true;
        return;
      }
      try {
        const res = await generateTotp(raw, state);
        currentCode = res.code;
        codeEl.textContent = res.code.length === 6 ? `${res.code.slice(0, 3)} ${res.code.slice(3)}` : `${res.code.slice(0, 4)} ${res.code.slice(4)}`;
        const pct = Math.max(0, Math.min(100, (res.remaining / res.period) * 100));
        gaugeFill.style.width = `${pct.toFixed(1)}%`;
        gaugeFill.classList.toggle('is-over', res.remaining <= 5);
        remainEl.textContent = `Refreshes in ${res.remaining}s (every ${res.period}s)`;
        copyBtn.disabled = false;
      } catch (err) {
        currentCode = '';
        codeEl.textContent = '------';
        remainEl.textContent = '';
        gaugeFill.style.width = '0%';
        copyBtn.disabled = true;
        errorSlot.replaceChildren(notice(err.message, 'error'));
      }
    }

    timer = setInterval(() => refresh(), 1000);
    ctx.onCleanup(() => clearInterval(timer));

    root.append(stack(
      field('Base32 secret or otpauth:// URI', el('div', { class: 'row' },
        el('div', { style: { flex: '1 1 240px' } }, secretIn),
        button('Generate random secret', () => {
          const raw = globalThis.crypto.getRandomValues(new Uint8Array(20));
          secretIn.value = base32Encode(raw);
          refresh();
        }, { size: 'sm', icon: 'key' }))),
      el('div', { class: 'options' },
        digitsSeg,
        el('div', { class: 'grid-2' },
          field('Time step', periodSel),
          field('Algorithm', algoSel))),
      errorSlot,
      el('div', { class: 'panel stack' },
        el('span', { class: 'field__label' }, 'One-time code'),
        codeEl,
        el('div', { class: 'gauge' }, gaugeFill),
        remainEl,
        el('div', { class: 'toolbar' }, copyBtn)),
    ));
    handleInput();
  },
};
