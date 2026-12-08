import { slugify } from '../lib/text.js';
import { field, select, textTool } from '../ui.js';

// One slug per line, so a list of titles can be converted at once.
const perLine = (text, separator) => text.split(/\r?\n/).map((line) => slugify(line, separator)).join('\n');

export default {
  mount(root, ctx) {
    const settings = { separator: '-' };
    let tool;
    tool = textTool({
      placeholder: 'Type a title, for example: 10 Tips for Better Sleep (2026)',
      outputLabel: 'Slug', filename: 'slug.txt', sample: '10 Tips for Better Sleep (2026)', monoOutput: false,
      openAccept: '.txt,text/*',
      transform: (text) => perLine(text, settings.separator),
      options: () => field('Separator', select([
        ['-', 'Dash: my-post-title'], ['_', 'Underscore: my_post_title'], ['.', 'Dot: my.post.title'],
      ], settings.separator, (value) => {
        settings.separator = value;
        tool.run();
      })),
    });
    root.append(tool.el);
    if (ctx.text) tool.set(ctx.text);
    else if (ctx.files.length) ctx.files[0].text().then(tool.set);
  },
};
