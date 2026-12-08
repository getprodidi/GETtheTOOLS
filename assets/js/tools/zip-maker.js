import { el } from '../lib/dom.js';
import { formatBytes, randomId } from '../lib/format.js';
import { filePath } from '../lib/files.js';
import { createZip } from '../lib/zip.js';
import { button, busy, download, field, fileDrop, icon, select, stack, textInput } from '../ui.js';

export default {
  mount(root, ctx) {
    const files = [];
    const list = el('ul', { class: 'file-list' });
    const summary = el('p', { class: 'muted' });
    const name = textInput('', { placeholder: 'archive.zip' });
    const level = select([['6', 'Balanced'], ['9', 'Smallest (slower)'], ['1', 'Fastest'], ['0', 'No compression']], '6', () => {});
    const create = button('Create ZIP', run, { variant: 'primary', icon: 'download' });

    const paint = () => {
      list.replaceChildren(...files.map((item) => el('li', { class: 'file-row' },
        el('span', { class: 'file-row__icon' }, icon('file', 20)),
        el('div', { class: 'file-row__body' },
          el('span', { class: 'file-row__name' }, item.path),
          el('span', { class: 'file-row__meta' }, formatBytes(item.file.size))),
        el('div', { class: 'file-row__actions' },
          button('', () => {
            files.splice(files.indexOf(item), 1);
            paint();
          }, { size: 'sm', icon: 'trash', title: 'Remove', 'aria-label': `Remove ${item.path}` })))));
      const total = files.reduce((sum, item) => sum + item.file.size, 0);
      summary.textContent = files.length
        ? `${files.length} ${files.length === 1 ? 'file' : 'files'}, ${formatBytes(total)}. Folders become folders inside the archive.`
        : 'No files yet.';
      create.disabled = files.length === 0;
    };

    const add = (incoming) => {
      for (const file of incoming) {
        const item = { id: randomId(), file, path: filePath(file) };
        const existing = files.findIndex((entry) => entry.path === item.path);
        if (existing >= 0) files[existing] = item;
        else files.push(item);
      }
      paint();
    };

    async function run() {
      await busy(create, async () => {
        const archive = await createZip(files.map((item) => ({ path: item.path, data: item.file })), { level: Number(level.value) });
        download(archive, `${(name.value.trim() || 'archive.zip').replace(/\.zip$/i, '')}.zip`);
      });
      paint();
    }

    const drop = fileDrop({
      label: 'Drop files or folders here',
      hint: 'Add as many as you like. A dropped folder keeps its structure.',
      folders: true,
      onFiles: add,
    });
    root.append(stack(
      drop.el,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Options'),
        el('div', { class: 'row' }, field('Archive name', name), field('Compression', level))),
      list,
      el('div', { class: 'toolbar' }, create),
      summary,
    ));
    paint();
    if (ctx.files.length) add(ctx.files);
  },
};
