import { formatSql, minifySql } from '../lib/codefmt.js';
import { el } from '../lib/dom.js';
import { checkbox, field, segmented, select, stack, textTool } from '../ui.js';

const SAMPLE = `select u.id, u.email, count(o.id) as order_count, sum(o.total) as revenue from users u left join orders o on o.user_id = u.id where u.active = true and o.created_at >= '2026-01-01' group by u.id, u.email having count(o.id) > 0 order by revenue desc limit 25;`;

export default {
  mount(root, ctx) {
    const state = { mode: 'format', indent: 2, uppercase: true };
    let tool;

    const indentSelect = select([['2', '2 spaces'], ['4', '4 spaces']], '2', (v) => {
      state.indent = Number(v);
      tool.run();
    });
    const upperCheck = checkbox('Uppercase SQL keywords', true, (on) => {
      state.uppercase = on;
      tool.run();
    });

    tool = textTool({
      placeholder: 'Paste SQL queries here',
      outputLabel: 'Formatted SQL',
      monoInput: true,
      filename: 'query.sql',
      mime: 'text/plain;charset=utf-8',
      openAccept: '.sql,.txt,text/*',
      sample: SAMPLE,
      options: () => el('div', { class: 'options' },
        segmented('sql-mode', [['format', 'Format'], ['minify', 'Minify']], state.mode, (v) => {
          state.mode = v;
          tool.setOutputLabel(v === 'format' ? 'Formatted SQL' : 'Minified SQL');
          tool.run();
        }, { label: 'Mode' }),
        el('div', { class: 'row' },
          field('Indentation', indentSelect),
          upperCheck)),
      transform(raw) {
        if (!raw.trim()) return '';
        return state.mode === 'minify'
          ? minifySql(raw)
          : formatSql(raw, { indent: state.indent, uppercase: state.uppercase });
      },
    });

    root.append(stack(tool.el));
    if (ctx.text) tool.set(ctx.text);
  },
};
