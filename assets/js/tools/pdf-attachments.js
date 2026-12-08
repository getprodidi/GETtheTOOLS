import { el } from '../lib/dom.js';
import { formatBytes, fileStem } from '../lib/format.js';
import { openPdf } from '../lib/pdf.js';
import { pdfDrop } from '../lib/pdfui.js';
import { createZip } from '../lib/zip.js';
import { busy, button, download, notice, stack, table } from '../ui.js';

export default {
  mount(root, ctx) {
    let items = [];
    let stem = 'pdf';
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const listSlot = el('div');
    const zipBtn = button('Download all as ZIP', saveZip, { variant: 'primary', icon: 'download' });
    zipBtn.disabled = true;

    async function inspect(file) {
      if (!file) return;
      items = [];
      listSlot.replaceChildren();
      zipBtn.disabled = true;
      status.textContent = 'Scanning PDF for embedded files...';
      status.className = 'tool-status';
      try {
        const pdf = await openPdf(file);
        stem = fileStem(file.name);
        const attMap = await pdf.viewer.getAttachments();
        const entries = attMap ? Object.values(attMap) : [];
        if (!entries.length) {
          listSlot.replaceChildren(notice('No embedded attachments were found in this PDF.', 'info'));
          status.textContent = `${file.name} contains 0 embedded files.`;
          status.className = 'tool-status';
          return;
        }
        items = entries.map((att, idx) => ({
          name: att.filename || `attachment-${idx + 1}.bin`,
          bytes: att.content instanceof Uint8Array ? att.content : new Uint8Array(att.content),
          desc: att.description || '',
        }));

        listSlot.replaceChildren(table(
          ['Attachment name', 'Size', 'Description', 'Action'],
          items.map((item) => [
            item.name,
            formatBytes(item.bytes.length),
            item.desc || '-',
            button('Download', () => download(new Blob([item.bytes], { type: 'application/octet-stream' }), item.name), { size: 'sm' }),
          ]),
        ));
        zipBtn.disabled = false;
        status.textContent = `Found ${items.length} embedded ${items.length === 1 ? 'file' : 'files'}.`;
        status.className = 'tool-status is-ok';
      } catch (err) {
        status.textContent = err.message;
        status.className = 'tool-status is-error';
      }
    }

    async function saveZip() {
      if (!items.length) return;
      await busy(zipBtn, async () => {
        const zipBlob = await createZip(items.map((i) => ({ path: i.name, data: i.bytes })));
        download(zipBlob, `${stem}-attachments.zip`);
      });
    }

    const drop = pdfDrop(([f]) => inspect(f), { multiple: false, label: 'Drop a PDF to list and extract attachments' });
    root.append(stack(drop.el, el('div', { class: 'toolbar' }, zipBtn), status, listSlot));
    if (ctx.files?.[0]) inspect(ctx.files[0]);
  },
};
