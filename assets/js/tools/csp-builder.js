import { el } from '../lib/dom.js';
import { auditCsp, parseCsp } from '../lib/dev-helpers.js';
import { button, codeBlock, downloadText, field, notice, stack, textInput, textarea } from '../ui.js';
import { openSendTextDialog } from '../app/chain.js';

const PRESETS = {
  strict: "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'; upgrade-insecure-requests",
  spa: "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' https:; object-src 'none'; frame-ancestors 'none'",
  permissive: "default-src 'self' *; script-src 'self' 'unsafe-inline' 'unsafe-eval' *; style-src 'self' 'unsafe-inline'",
};

export default {
  mount(root, ctx) {
    const rawIn = textarea({
      value: ctx.text || PRESETS.strict,
      rows: 4,
      mono: true,
      placeholder: "default-src 'self'; object-src 'none'",
      'aria-label': 'Content-Security-Policy header value',
      onInput: syncFromHeader,
    });

    const directiveInputs = new Map();
    const keys = [
      ['default-src', 'Fallback (default-src)'],
      ['script-src', 'Scripts (script-src)'],
      ['style-src', 'Styles (style-src)'],
      ['img-src', 'Images (img-src)'],
      ['font-src', 'Fonts (font-src)'],
      ['connect-src', 'Fetch / XHR (connect-src)'],
      ['frame-ancestors', 'Framing (frame-ancestors)'],
      ['object-src', 'Plugins (object-src)'],
    ];

    const warnSlot = el('div', { class: 'stack' });
    const out = codeBlock('');

    function buildFromFields() {
      const parts = [];
      for (const [k] of keys) {
        const val = directiveInputs.get(k).value.trim();
        if (val) parts.push(`${k} ${val}`);
      }
      // Keep any extra directives already in rawIn
      const existing = parseCsp(rawIn.value);
      for (const [k, vals] of existing) {
        if (!directiveInputs.has(k)) parts.push(vals.length ? `${k} ${vals.join(' ')}` : k);
      }
      rawIn.value = parts.join('; ');
      paintAudit();
    }

    function syncFromHeader() {
      const map = parseCsp(rawIn.value);
      for (const [k, inp] of directiveInputs) inp.value = (map.get(k) || []).join(' ');
      paintAudit();
    }

    function paintAudit() {
      const map = parseCsp(rawIn.value);
      const warnings = auditCsp(map);
      warnSlot.replaceChildren(...(warnings.length
        ? warnings.map((w) => notice(w, 'warn'))
        : [notice('No common weak directives detected (default-src set, object-src none, no unsafe-inline/wildcard).', 'ok')]));
      const val = rawIn.value.trim();
      out.pre.textContent = val
        ? `# HTTP response header\nContent-Security-Policy: ${val}\n\n<!-- HTML meta fallback -->\n<meta http-equiv="Content-Security-Policy" content="${val.replace(/"/g, '&quot;')}">`
        : '';
    }

    const fieldGrid = el('div', { class: 'grid-2' }, keys.map(([k, label]) => {
      const inp = textInput('', { onInput: buildFromFields, 'aria-label': label });
      directiveInputs.set(k, inp);
      return field(label, inp);
    }));

    root.append(stack(
      el('div', { class: 'toolbar' },
        button('Strict zero-inline', () => { rawIn.value = PRESETS.strict; syncFromHeader(); }, { size: 'sm' }),
        button('Modern SPA', () => { rawIn.value = PRESETS.spa; syncFromHeader(); }, { size: 'sm' }),
        button('Audit weak policy example', () => { rawIn.value = PRESETS.permissive; syncFromHeader(); }, { size: 'sm' })),
      field('Policy header string', rawIn),
      el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Edit individual directives'), fieldGrid),
      warnSlot,
      el('div', { class: 'toolbar' },
        button('Download header snippet', () => out.pre.textContent && downloadText(out.pre.textContent, 'csp-header.txt'), { variant: 'primary', icon: 'download' }),
        button('Send to tool', () => out.pre.textContent && openSendTextDialog(out.pre.textContent), { icon: 'arrowRight' })),
      out.el,
    ));

    syncFromHeader();
  },
};
