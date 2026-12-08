import { el } from '../lib/dom.js';
import { bumpSemver, compareSemver, parseSemver, satisfiesSemverRange } from '../lib/dev-helpers.js';
import { button, copyField, field, stack, stats, textInput, textarea } from '../ui.js';

export default {
  mount(root, ctx) {
    const verIn = textInput(ctx.text || '1.4.2', { placeholder: 'e.g. 2.1.0-beta.1+build.9', 'aria-label': 'Version input', onInput: updateAll });
    const rangeIn = textInput('^1.2.0', { placeholder: 'e.g. ^1.2.0 || >=2.0.0 <3.0.0', 'aria-label': 'npm version range', onInput: updateAll });
    const listIn = textarea({ value: '1.0.0\n2.1.0-alpha.1\n1.12.0\n2.1.0\n1.2.0', rows: 5, mono: true, 'aria-label': 'Versions to sort', onInput: sortList });

    const statSlot = el('div');
    const rangeStatus = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const bumpPatchField = copyField('Next patch');
    const bumpMinorField = copyField('Next minor');
    const bumpMajorField = copyField('Next major');
    const bumpPreField = copyField('Next prerelease');
    const sortedOut = copyField('Sorted SemVer list (ascending)');

    function updateAll() {
      const parsed = parseSemver(verIn.value);
      if (!parsed) {
        statSlot.replaceChildren();
        bumpPatchField.set(''); bumpMinorField.set(''); bumpMajorField.set(''); bumpPreField.set('');
        rangeStatus.textContent = 'Enter a valid SemVer version (major.minor.patch).';
        rangeStatus.className = 'tool-status is-error';
        return;
      }
      statSlot.replaceChildren(stats([
        ['Major', String(parsed.major)],
        ['Minor', String(parsed.minor)],
        ['Patch', String(parsed.patch)],
        ['Prerelease', parsed.prerelease.length ? parsed.prerelease.join('.') : 'none'],
        ['Build', parsed.build || 'none'],
      ]));
      bumpPatchField.set(bumpSemver(parsed.raw, 'patch'));
      bumpMinorField.set(bumpSemver(parsed.raw, 'minor'));
      bumpMajorField.set(bumpSemver(parsed.raw, 'major'));
      bumpPreField.set(bumpSemver(parsed.raw, 'prerelease'));

      const ok = satisfiesSemverRange(parsed.raw, rangeIn.value);
      rangeStatus.textContent = `${parsed.raw} ${ok ? 'SATISFIES' : 'DOES NOT satisfy'} "${rangeIn.value.trim()}"`;
      rangeStatus.className = `tool-status ${ok ? 'is-ok' : 'is-error'}`;
    }

    function sortList() {
      const lines = listIn.value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const valid = lines.map((l) => ({ raw: l, parsed: parseSemver(l) })).filter((x) => x.parsed);
      valid.sort((a, b) => compareSemver(a.parsed, b.parsed));
      sortedOut.set(valid.map((x) => x.raw).join(', '));
    }

    root.append(stack(
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Version & range test'),
        el('div', { class: 'grid-2' }, field('Semantic version', verIn), field('Range comparator', rangeIn))),
      rangeStatus,
      statSlot,
      bumpPatchField.el,
      bumpMinorField.el,
      bumpMajorField.el,
      bumpPreField.el,
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Compare & sort versions'),
        field('One version per line', listIn),
        sortedOut.el),
    ));

    updateAll();
    sortList();
  },
};
