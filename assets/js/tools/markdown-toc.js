import { el } from '../lib/dom.js';
import { buildMarkdownTocAndLinks } from '../lib/wave3.js';
import { button, copyWithToast, field, select, stack, stats, table, textarea } from '../ui.js';

const SAMPLE = `# GETtheTOOLS Guide

Welcome to [GETtheTOOLS](https://getthetools.local/browse/) docs and ![Hero badge](/assets/icons/app-192.png).

## Installation

### Browser Cache

Details at [Settings](https://getthetools.local/settings/).

#### Offline Verification

## Privacy Guarantee`;

export default {
  mount(root, ctx) {
    let maxDepth = 4;
    const inBox = textarea({
      value: ctx.text || SAMPLE,
      rows: 9,
      placeholder: 'Paste Markdown text to generate a TOC and extract every link & image',
      'aria-label': 'Markdown source',
      onInput: analyze,
    });
    const depthSel = select([['2', 'H1 - H2'], ['3', 'H1 - H3'], ['4', 'H1 - H4'], ['6', 'All H1 - H6']], '4', (v) => { maxDepth = Number(v); analyze(); });
    const tocOut = textarea({ value: '', rows: 6, readOnly: true, mono: true, 'aria-label': 'Generated Markdown TOC' });
    const statSlot = el('div');
    const warnSlot = el('div');
    const tableSlot = el('div');

    function analyze() {
      const res = buildMarkdownTocAndLinks(inBox.value, { maxDepth });
      tocOut.value = res.toc;
      statSlot.replaceChildren(stats([
        ['Headings', String(res.headings.length)],
        ['Links', String(res.links.length)],
        ['Images', String(res.images.length)],
        ['Level warnings', String(res.warnings.length)],
      ]));
      warnSlot.replaceChildren(...res.warnings.map((w) => el('p', { class: 'tool-status is-error' }, w)));
      const linkRows = [
        ...res.links.map((l) => ['Link', String(l.line), l.label || '(untitled)', l.url]),
        ...res.images.map((im) => ['Image', String(im.line), im.alt || '(no alt)', im.url]),
      ];
      tableSlot.replaceChildren(...(linkRows.length ? [table(['Kind', 'Line', 'Text / Alt', 'Target URL'], linkRows)] : []));
    }

    root.append(stack(
      inBox,
      el('div', { class: 'toolbar' },
        field('Heading depth', depthSel),
        button('Copy TOC', () => tocOut.value && copyWithToast(tocOut.value, 'TOC copied'), { variant: 'primary', size: 'sm' }),
        button('Load example', () => { inBox.value = SAMPLE; analyze(); }, { size: 'sm' })),
      tocOut,
      statSlot,
      warnSlot,
      tableSlot,
    ));

    analyze();
  },
};
