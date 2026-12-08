import { chmodFromBits, chmodFromOctal, chmodFromSymbolic } from '../lib/network.js';
import { el } from '../lib/dom.js';
import { button, copyField, field, notice, stack, textInput } from '../ui.js';

const PRESETS = [
  ['755', '755 (Executable / public dir)'],
  ['644', '644 (Standard file)'],
  ['600', '600 (Private key / secret)'],
  ['700', '700 (Private directory)'],
  ['775', '775 (Shared group executable)'],
  ['4755', '4755 (Setuid executable)'],
];

export default {
  mount(root, ctx) {
    let state = chmodFromOctal('755');
    if (ctx.text?.trim()) {
      try {
        const s = ctx.text.trim();
        state = /^[0-7]{3,4}$/.test(s) ? chmodFromOctal(s) : chmodFromSymbolic(s);
      } catch {
        // Ignore unrelated incoming text.
      }
    }

    const octalIn = textInput(state.octal3, { class: 'input input--mono', onInput: onOctalInput, 'aria-label': 'Octal permission mode' });
    const symIn = textInput(state.symbolic, { class: 'input input--mono', onInput: onSymInput, 'aria-label': 'Symbolic permission mode' });
    const errorSlot = el('div');
    const cmdField = copyField('chmod command');

    function mkBox(group, perm, onChange, text = '') {
      const input = el('input', { type: 'checkbox', 'aria-label': `${group} ${perm}`, onChange });
      const wrap = el('label', { class: 'check' }, input, text && el('span', null, text));
      wrap._input = input;
      return wrap;
    }

    const boxes = {
      owner: { r: mkBox('Owner', 'Read', () => onBoxes()), w: mkBox('Owner', 'Write', () => onBoxes()), x: mkBox('Owner', 'Execute', () => onBoxes()) },
      group: { r: mkBox('Group', 'Read', () => onBoxes()), w: mkBox('Group', 'Write', () => onBoxes()), x: mkBox('Group', 'Execute', () => onBoxes()) },
      other: { r: mkBox('Public', 'Read', () => onBoxes()), w: mkBox('Public', 'Write', () => onBoxes()), x: mkBox('Public', 'Execute', () => onBoxes()) },
      special: {
        suid: mkBox('Special', 'Setuid (4000)', () => onBoxes(), 'Setuid (4)'),
        sgid: mkBox('Special', 'Setgid (2000)', () => onBoxes(), 'Setgid (2)'),
        sticky: mkBox('Special', 'Sticky bit (1000)', () => onBoxes(), 'Sticky bit (1)'),
      },
    };

    function applyState(next, source) {
      state = next;
      errorSlot.replaceChildren();
      for (const role of ['owner', 'group', 'other']) {
        for (const bit of ['r', 'w', 'x']) boxes[role][bit]._input.checked = state[role][bit];
      }
      boxes.special.suid._input.checked = state.special.suid;
      boxes.special.sgid._input.checked = state.special.sgid;
      boxes.special.sticky._input.checked = state.special.sticky;

      const shownOctal = state.octal4.startsWith('0') ? state.octal3 : state.octal4;
      if (source !== 'octal') octalIn.value = shownOctal;
      if (source !== 'symbolic') symIn.value = state.symbolic;
      cmdField.set(`chmod ${shownOctal} file`);
    }

    function onBoxes() {
      applyState(chmodFromBits({
        owner: { r: boxes.owner.r._input.checked, w: boxes.owner.w._input.checked, x: boxes.owner.x._input.checked },
        group: { r: boxes.group.r._input.checked, w: boxes.group.w._input.checked, x: boxes.group.x._input.checked },
        other: { r: boxes.other.r._input.checked, w: boxes.other.w._input.checked, x: boxes.other.x._input.checked },
        special: { suid: boxes.special.suid._input.checked, sgid: boxes.special.sgid._input.checked, sticky: boxes.special.sticky._input.checked },
      }), 'boxes');
    }

    function onOctalInput() {
      try {
        applyState(chmodFromOctal(octalIn.value), 'octal');
      } catch (err) {
        errorSlot.replaceChildren(notice(err.message, 'error'));
      }
    }

    function onSymInput() {
      try {
        applyState(chmodFromSymbolic(symIn.value), 'symbolic');
      } catch (err) {
        errorSlot.replaceChildren(notice(err.message, 'error'));
      }
    }

    const matrix = el('div', { class: 'table-wrap' },
      el('table', { class: 'table' },
        el('thead', null, el('tr', null, el('th', null, 'Scope'), el('th', null, 'Read (4)'), el('th', null, 'Write (2)'), el('th', null, 'Execute (1)'))),
        el('tbody', null,
          el('tr', null, el('td', null, 'Owner (u)'), el('td', null, boxes.owner.r), el('td', null, boxes.owner.w), el('td', null, boxes.owner.x)),
          el('tr', null, el('td', null, 'Group (g)'), el('td', null, boxes.group.r), el('td', null, boxes.group.w), el('td', null, boxes.group.x)),
          el('tr', null, el('td', null, 'Others (o)'), el('td', null, boxes.other.r), el('td', null, boxes.other.w), el('td', null, boxes.other.x)))));

    const specialRow = el('div', { class: 'checks' }, boxes.special.suid, boxes.special.sgid, boxes.special.sticky);

    const presetRow = el('div', { class: 'chips' }, PRESETS.map(([mode, label]) => (
      button(label, () => { applyState(chmodFromOctal(mode), 'preset'); }, { size: 'sm', class: 'chip' })
    )));

    root.append(stack(
      el('div', { class: 'grid-2' },
        field('Octal mode (e.g. 755 or 0644)', octalIn),
        field('Symbolic notation (e.g. rwxr-xr-x)', symIn)),
      errorSlot,
      matrix,
      field('Special flags', specialRow),
      field('Common presets', presetRow),
      cmdField.el,
    ));
    applyState(state, 'init');
  },
};
