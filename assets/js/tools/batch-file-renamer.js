import { el } from '../lib/dom.js';
import { clamp, fileExt, fileStem, formatBytes } from '../lib/format.js';
import { convertCase, replaceText } from '../lib/text.js';
import { createZip } from '../lib/zip.js';
import { button, busy, checkbox, download, field, fileDrop, numberInput, select, stack, table, textInput } from '../ui.js';

const CASE_OPTIONS = [
  ['keep', 'Keep original'],
  ['lower', 'lowercase'],
  ['upper', 'UPPERCASE'],
  ['kebab', 'kebab-case'],
  ['snake', 'snake_case'],
  ['title', 'Title Case'],
];

export default {
  mount(root, ctx) {
    const files = [];
    const rules = {
      prefix: '',
      suffix: '',
      find: '',
      replace: '',
      useRegex: false,
      ignoreCase: false,
      nameCase: 'keep',
      numbering: 'none',
      startNumber: 1,
      padDigits: 2,
      newExt: '',
    };

    const prefixIn = textInput('', { placeholder: 'e.g. 2026-', onInput: () => { rules.prefix = prefixIn.value; paint(); } });
    const suffixIn = textInput('', { placeholder: 'e.g. -final', onInput: () => { rules.suffix = suffixIn.value; paint(); } });
    const findIn = textInput('', { placeholder: 'Text or pattern to find', onInput: () => { rules.find = findIn.value; paint(); } });
    const replaceIn = textInput('', { placeholder: 'Replacement text', onInput: () => { rules.replace = replaceIn.value; paint(); } });
    const regexBox = checkbox('Regular expression', false, (on) => { rules.useRegex = on; paint(); });
    const caseBox = checkbox('Ignore letter case', false, (on) => { rules.ignoreCase = on; paint(); });
    const caseSel = select(CASE_OPTIONS, rules.nameCase, (v) => { rules.nameCase = v; paint(); });
    const numSel = select([['none', 'No numbering'], ['prefix', 'At the start (01-name)'], ['suffix', 'At the end (name-01)']], rules.numbering, (v) => {
      rules.numbering = v;
      paint();
    });
    const startIn = numberInput(1, { min: 0, step: 1, onInput: () => { rules.startNumber = Math.max(0, Math.round(Number(startIn.value) || 0)); paint(); } });
    const padIn = numberInput(2, { min: 1, max: 6, step: 1, onInput: () => { rules.padDigits = Math.round(clamp(Number(padIn.value) || 1, 1, 6)); paint(); } });
    const extIn = textInput('', { placeholder: 'Leave blank to keep original', onInput: () => { rules.newExt = extIn.value.replace(/^\.+/, ''); paint(); } });

    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const preview = el('div');
    const saveBtn = button('Download renamed files (ZIP)', saveZip, { variant: 'primary', icon: 'download' });
    const clearBtn = button('Clear files', () => { files.length = 0; paint(); });

    function renameOne(file, index) {
      let stem = fileStem(file.name);
      const origExt = fileExt(file.name);

      if (rules.find) {
        stem = replaceText(stem, rules.find, rules.replace, {
          regex: rules.useRegex,
          ignoreCase: rules.ignoreCase,
        }).text;
      }
      if (rules.nameCase !== 'keep') {
        stem = convertCase(stem, rules.nameCase);
      }
      const counter = String(rules.startNumber + index).padStart(rules.padDigits, '0');
      let finalStem = `${rules.prefix}${stem}${rules.suffix}`;
      if (rules.numbering === 'prefix') finalStem = `${counter}-${finalStem}`;
      else if (rules.numbering === 'suffix') finalStem = `${finalStem}-${counter}`;

      const ext = rules.newExt ? rules.newExt : origExt;
      return ext ? `${finalStem}.${ext}` : finalStem;
    }

    function computeTargets() {
      let regexErr = '';
      let names = [];
      try {
        names = files.map((file, index) => renameOne(file, index));
      } catch (err) {
        regexErr = err.message.replace(/^Invalid regular expression: [\s\S]*?: /, 'Invalid pattern: ');
      }
      return { names, regexErr };
    }

    function paint() {
      clearBtn.disabled = files.length === 0;
      if (!files.length) {
        preview.replaceChildren();
        status.textContent = 'Add files to preview the new names.';
        status.className = 'tool-status';
        saveBtn.disabled = true;
        return;
      }

      const { names, regexErr } = computeTargets();
      if (regexErr) {
        preview.replaceChildren();
        status.textContent = regexErr;
        status.className = 'tool-status is-error';
        saveBtn.disabled = true;
        return;
      }

      const counts = new Map();
      for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
      const hasDuplicates = [...counts.values()].some((c) => c > 1);
      const hasEmpty = names.some((n) => !n.trim());

      preview.replaceChildren(table(['#', 'Original name', 'New name', 'Size', ''],
        files.map((file, index) => {
          const next = names[index];
          const conflict = !next.trim() || counts.get(next) > 1;
          return [
            index + 1,
            file.name,
            el('span', { style: conflict ? { color: 'var(--danger)', fontWeight: '600' } : null }, next || '(empty name)'),
            formatBytes(file.size),
            button('', () => { files.splice(index, 1); paint(); }, { size: 'sm', icon: 'trash', title: 'Remove', 'aria-label': `Remove ${file.name}` }),
          ];
        })));

      if (hasEmpty) {
        status.textContent = 'One or more files have an empty new name. Adjust the rules so every file keeps a name.';
        status.className = 'tool-status is-error';
        saveBtn.disabled = true;
      } else if (hasDuplicates) {
        status.textContent = 'Two or more files end up with the same name. Add numbering or adjust the pattern so every file stays unique.';
        status.className = 'tool-status is-error';
        saveBtn.disabled = true;
      } else {
        status.textContent = `${files.length} ${files.length === 1 ? 'file' : 'files'} ready.`;
        status.className = 'tool-status';
        saveBtn.disabled = false;
      }
    }

    async function saveZip() {
      const { names, regexErr } = computeTargets();
      if (regexErr || !files.length) return;
      await busy(saveBtn, async () => {
        const archive = await createZip(files.map((file, index) => ({ path: names[index], data: file })));
        download(archive, 'renamed-files.zip');
      });
    }

    const drop = fileDrop({
      label: 'Drop files here to rename',
      hint: 'The renamed files are packed into a ZIP download so nothing on disk is overwritten.',
      onFiles: (incoming) => {
        files.push(...incoming);
        paint();
      },
    });

    root.append(stack(
      drop.el,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Rename rules'),
        el('div', { class: 'grid-3' },
          field('Prefix', prefixIn),
          field('Suffix (before extension)', suffixIn),
          field('Replace extension', extIn)),
        el('div', { class: 'grid-2' },
          field('Find in name', findIn),
          field('Replace with', replaceIn)),
        el('div', { class: 'checks' }, regexBox, caseBox),
        el('div', { class: 'grid-2' },
          field('Name case', caseSel),
          field('Numbering', numSel)),
        el('div', { class: 'row' },
          field('Start number', startIn),
          field('Zero-padding digits', padIn))),
      status,
      el('div', { class: 'toolbar' }, saveBtn, clearBtn),
      preview,
    ));

    paint();
    if (ctx.files.length) {
      files.push(...ctx.files);
      paint();
    }
  },
};
