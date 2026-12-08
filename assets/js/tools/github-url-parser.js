import { el } from '../lib/dom.js';
import { parseGitHubUrl } from '../lib/wave3.js';
import { button, copyField, field, stack, stats, textInput } from '../ui.js';

const SAMPLE = 'https://github.com/nodejs/node/blob/main/package.json';

export default {
  mount(root, ctx) {
    const urlIn = textInput(ctx.text?.trim() || SAMPLE, {
      placeholder: 'https://github.com/owner/repo/blob/branch/path/to/file',
      'aria-label': 'GitHub URL',
      onInput: parseNow,
    });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const statSlot = el('div');
    const rawF = copyField('Raw file URL');
    const cdnF = copyField('jsDelivr CDN URL');
    const httpsF = copyField('HTTPS git clone');
    const sshF = copyField('SSH git clone');
    const zipF = copyField('Source archive (.zip)');
    const tarF = copyField('Source archive (.tar.gz)');

    function parseNow() {
      const v = urlIn.value.trim();
      if (!v) {
        statSlot.replaceChildren();
        status.textContent = 'Enter a GitHub repository, file, folder, or pull request URL.';
        status.className = 'tool-status';
        return;
      }
      try {
        const g = parseGitHubUrl(v);
        statSlot.replaceChildren(stats([
          ['Owner', g.owner],
          ['Repository', g.repo],
          ['Type', g.kind],
          ['Ref / Path', g.path ? `${g.ref} : ${g.path}` : (g.number ? `#${g.number}` : g.ref)],
        ]));
        rawF.set(g.rawUrl);
        cdnF.set(g.jsdelivrUrl || '-');
        httpsF.set(`git clone ${g.httpsClone}`);
        sshF.set(`git clone ${g.sshClone}`);
        zipF.set(g.zipUrl);
        tarF.set(g.tarUrl);
        status.textContent = `Parsed ${g.owner}/${g.repo}.`;
        status.className = 'tool-status is-ok';
      } catch (err) {
        statSlot.replaceChildren();
        status.textContent = err.message;
        status.className = 'tool-status is-error';
      }
    }

    root.append(stack(
      field('GitHub URL', urlIn),
      el('div', { class: 'toolbar' }, button('Load example', () => { urlIn.value = SAMPLE; parseNow(); }, { size: 'sm' })),
      status,
      statSlot,
      rawF.el,
      cdnF.el,
      httpsF.el,
      sshF.el,
      zipF.el,
      tarF.el,
    ));

    parseNow();
  },
};
