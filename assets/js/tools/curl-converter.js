import { el } from '../lib/dom.js';
import { filenameFor, generate, parseCurl, TARGETS } from '../lib/batch14-http.js';
import { checkbox, codeBlock, downloadText, field, segmented, stack, textarea } from '../ui.js';
import { button } from '../ui.js';
import { openSendTextDialog } from '../app/chain.js';

const SAMPLE = `curl -X POST https://api.example.com/v1/items \\
  -H "Authorization: Bearer tok_live_demo" \\
  -H "Content-Type: application/json" \\
  -d '{"name":"Grid notebook","qty":2}'`;

export default {
  mount(root, ctx) {
    let target = 'fetch';
    let awaitResponse = true;
    const input = textarea({
      value: ctx.text || SAMPLE, rows: 8, mono: true, placeholder: 'Paste a curl command starting with curl ...', 'aria-label': 'cURL command', onInput: convert,
    });
    const targetSel = segmented('curl-target', TARGETS.map(([val, lbl]) => [val, lbl]), target, (v) => { target = v; convert(); }, { label: 'Target language' });
    const awaitBox = checkbox('Include async / await response parsing', awaitResponse, (v) => { awaitResponse = v; convert(); });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const out = codeBlock('');

    function convert() {
      const raw = input.value.trim();
      if (!raw) {
        out.pre.textContent = '';
        status.textContent = 'Paste a cURL command to convert.';
        status.className = 'tool-status';
        return;
      }
      try {
        const req = parseCurl(raw);
        out.pre.textContent = generate(target, req, { awaitResponse });
        status.textContent = req.warnings.length
          ? `${req.method} ${req.url} (${req.warnings[0]})`
          : `Converted ${req.method} ${req.url} to ${target}.`;
        status.className = 'tool-status is-ok';
      } catch (err) {
        out.pre.textContent = '';
        status.textContent = err.message;
        status.className = 'tool-status is-error';
      }
    }

    root.append(stack(
      field('cURL command', input),
      el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Output code'), targetSel, awaitBox),
      el('div', { class: 'toolbar' },
        button('Download file', () => out.pre.textContent && downloadText(out.pre.textContent, filenameFor(target)), { icon: 'download' }),
        button('Send code to tool', () => out.pre.textContent && openSendTextDialog(out.pre.textContent), { icon: 'arrowRight' }),
        button('Load example', () => { input.value = SAMPLE; convert(); })),
      status,
      out.el,
    ));

    if (ctx.files?.[0]) ctx.files[0].text().then((t) => { input.value = t; convert(); });
    else convert();
  },
};
