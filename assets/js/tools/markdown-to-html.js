import { el } from '../lib/dom.js';
import { htmlToMarkdown } from '../lib/data-gen.js';
import { sanitizeHtml } from '../lib/pdfbatch-print.js';
import { slugify } from '../lib/text.js';
import { importVendor } from '../lib/vendor.js';
import { segmented, textTool } from '../ui.js';

const SAMPLE_MD = `# Local Toolbox Guide

Welcome to the [GETtheTOOLS guide](https://example.com/guide).

## Quick steps

1. Open any file in your browser.
2. Transform or inspect it **completely offline**.

![Diagram](./diagram.png)

## Troubleshooting

Check the [privacy summary](/privacy/) for details.`;

let markedPromise = null;
const getMarked = () => (markedPromise ??= importVendor('marked.esm.js').then((m) => m.parse));

export default {
  mount(root, ctx) {
    let mode = 'md-to-html';
    const modeSel = segmented('md-mode', [
      ['md-to-html', 'Markdown -> HTML'],
      ['html-to-md', 'HTML -> Markdown'],
      ['toc', 'Table of contents'],
      ['links', 'Extract links & images'],
    ], mode, (v) => { mode = v; tool.run(); }, { label: 'Mode' });

    const tool = textTool({
      placeholder: 'Paste Markdown or HTML markup here',
      outputLabel: 'Converted output',
      filename: () => (mode === 'md-to-html' ? 'converted.html' : 'output.md'),
      monoInput: true,
      openAccept: '.md,.markdown,.html,.htm,.txt,text/*',
      sample: SAMPLE_MD,
      options: () => el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Markdown workbench'), modeSel),
      async transform(raw) {
        if (!raw.trim()) return '';
        if (mode === 'html-to-md') return htmlToMarkdown(raw);
        if (mode === 'toc') {
          const lines = raw.replace(/\r\n/g, '\n').split('\n');
          const toc = [];
          for (const line of lines) {
            const m = /^\s*(#{1,6})\s+(.+?)\s*#*$/.exec(line);
            if (!m) continue;
            const depth = m[1].length;
            const title = m[2].replace(/[`*_]/g, '').trim();
            toc.push(`${'  '.repeat(depth - 1)}- [${title}](#${slugify(title)})`);
          }
          return toc.length ? toc.join('\n') : 'No Markdown headings (# .. ######) found.';
        }
        if (mode === 'links') {
          const items = [];
          for (const m of raw.matchAll(/(!?)\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g)) {
            items.push(`${m[1] ? 'Image' : 'Link'}: ${m[2] || '(unlabelled)'} -> ${m[3]}`);
          }
          for (const m of raw.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
            items.push(`HTML link: ${m[2].replace(/<[^>]+>/g, '').trim() || '(link)'} -> ${m[1]}`);
          }
          return items.length ? items.join('\n') : 'No Markdown or HTML links found.';
        }
        const parse = await getMarked();
        return sanitizeHtml(parse(raw, { gfm: true }), { keepStyles: false }).html;
      },
    });

    root.append(tool.el);
    if (ctx.files?.[0]) ctx.files[0].text().then((t) => tool.set(t));
    else tool.set(ctx.text || SAMPLE_MD);
  },
};
