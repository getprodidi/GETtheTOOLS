import { el } from '../lib/dom.js';
import { fileStem, formatBytes } from '../lib/format.js';
import { createZip, readZip } from '../lib/zip.js';
import { button, busy, download, fileDrop, icon, notice, stack, textInput, toast } from '../ui.js';

export default {
  mount(root, ctx) {
    let entries = [];
    let archiveName = 'archive.zip';
    let filter = '';

    const summary = el('p', { class: 'muted' });
    const noticeSlot = el('div');
    const filterInput = textInput('', {
      type: 'search',
      placeholder: 'Filter files by name or folder…',
      class: 'input input--filter',
      'aria-label': 'Filter archive contents',
      onInput: () => { filter = filterInput.value.trim().toLowerCase(); paint(); },
    });
    const list = el('ul', { class: 'file-list' });
    const repackBtn = button('Download shown files as ZIP', repack, { icon: 'download' });
    const workspace = stack(
      el('div', { class: 'toolbar' }, filterInput, el('span', { class: 'toolbar__spacer' }), repackBtn),
      summary,
      noticeSlot,
      list,
    );
    workspace.hidden = true;

    function visibleEntries() {
      return filter ? entries.filter((item) => item.name.toLowerCase().includes(filter)) : entries;
    }

    function paint() {
      const shown = visibleEntries();
      const totalBytes = entries.reduce((sum, item) => sum + item.data.byteLength, 0);
      summary.textContent = `${archiveName}: ${entries.length} ${entries.length === 1 ? 'file' : 'files'} (${formatBytes(totalBytes)} uncompressed)`
        + (filter ? ` · ${shown.length} shown` : '');
      repackBtn.disabled = shown.length === 0;

      list.replaceChildren(...shown.map((entry) => {
        const baseName = entry.name.split('/').pop() || 'file';
        return el('li', { class: 'file-row' },
          el('span', { class: 'file-row__icon' }, icon('file', 20)),
          el('div', { class: 'file-row__body' },
            el('span', { class: 'file-row__name' }, entry.name),
            el('span', { class: 'file-row__meta' }, formatBytes(entry.data.byteLength))),
          el('div', { class: 'file-row__actions' },
            button('Download', () => download(new Blob([entry.data]), baseName), {
              size: 'sm', icon: 'download', 'aria-label': `Download ${entry.name}`,
            })));
      }));
    }

    async function repack() {
      const shown = visibleEntries();
      if (!shown.length) return;
      await busy(repackBtn, async () => {
        const zip = await createZip(shown.map((item) => ({ path: item.name, data: item.data })));
        download(zip, `${fileStem(archiveName)}-extracted.zip`);
      });
    }

    async function openFile(file) {
      noticeSlot.replaceChildren();
      try {
        entries = await readZip(file);
        archiveName = file.name;
        filter = '';
        filterInput.value = '';
        workspace.hidden = false;
        if (!entries.length) {
          noticeSlot.append(notice('This ZIP archive contains no files.', 'info'));
        }
        paint();
      } catch (err) {
        entries = [];
        workspace.hidden = true;
        toast(err.message, 'error');
      }
    }

    const drop = fileDrop({
      accept: '.zip,application/zip,application/x-zip-compressed',
      multiple: false,
      label: 'Drop a ZIP archive here',
      hint: 'Inspect the files inside and download any of them without uploading the archive.',
      buttonLabel: 'Choose a ZIP file',
      onFiles: ([file]) => openFile(file),
    });

    root.append(stack(drop.el, workspace));
    if (ctx.files.length) openFile(ctx.files[0]);
  },
};
