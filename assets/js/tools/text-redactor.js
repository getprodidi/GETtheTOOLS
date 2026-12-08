import { el } from '../lib/dom.js';
import { redactPiiText } from '../lib/data-gen.js';
import { checkbox, field, select, textInput, textTool } from '../ui.js';

const SAMPLE = `Support ticket #4812
Reporter: Mina Hartono (mina.hartono@example.com)
Phone: +1 415 555 0198
Server IP: 192.168.10.42
Card suffix test: 4532 1234 5678 9012`;

export default {
  mount(root, ctx) {
    const opts = { emails: true, phones: true, cards: true, ips: true, urls: false, custom: 'Mina Hartono', maskChar: '[REDACTED]' };
    const customIn = textInput(opts.custom, { placeholder: 'Comma-separated names, project keys, etc.', 'aria-label': 'Custom terms to redact', onInput: () => { opts.custom = customIn.value; tool.run(); } });
    const maskSel = select([['[REDACTED]', 'Typed tag ([EMAIL], [PHONE], ...)'], ['████', 'Solid black blocks (████████)']], opts.maskChar, (v) => { opts.maskChar = v; tool.run(); });

    const box = (k, lbl) => checkbox(lbl, opts[k], (v) => { opts[k] = v; tool.run(); });

    const tool = textTool({
      placeholder: 'Paste logs, emails, or text containing sensitive info',
      outputLabel: 'Redacted output',
      filename: 'redacted.txt',
      sample: SAMPLE,
      options: () => el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'What to mask'),
        el('div', { class: 'grid-3' }, box('emails', 'Email addresses'), box('phones', 'Phone numbers'), box('cards', 'Credit card sequences'), box('ips', 'IPv4 addresses'), box('urls', 'HTTP URLs')),
        el('div', { class: 'grid-2' }, field('Custom terms (comma-separated)', customIn), field('Replacement mask', maskSel))),
      transform(raw) {
        if (!raw) return '';
        const res = redactPiiText(raw, opts);
        tool.setOutputLabel(`Redacted output (${res.count} items masked)`);
        return res.text;
      },
    });

    root.append(tool.el);
    if (ctx.files?.[0]) ctx.files[0].text().then((t) => tool.set(t));
    else tool.set(ctx.text || SAMPLE);
  },
};
