import { el } from '../lib/dom.js';
import { generateMockDataset } from '../lib/data-gen.js';
import { shuffle } from '../lib/random.js';
import { button, copyField, field, numberInput, segmented, stack, table, textarea } from '../ui.js';

const SAMPLE_LIST = 'Mina\nSami\nRafi\nNadia\nElena\nTariq\nLina\nKenji';

export default {
  mount(root, ctx) {
    let tab = 'picker';
    const tabSel = segmented('rp-tab', [
      ['picker', 'List picker & team shuffle'],
      ['names', 'Random test names & emails'],
    ], tab, (v) => {
      tab = v;
      pickerPane.hidden = v !== 'picker';
      namesPane.hidden = v !== 'names';
    }, { label: 'Mode' });

    // 1. Fair Picker
    const itemsIn = textarea({ value: ctx.text || SAMPLE_LIST, rows: 7, placeholder: 'One name or item per line', 'aria-label': 'Candidate list' });
    const drawCountIn = numberInput(1, { min: 1, max: 50, step: 1 });
    const teamCountIn = numberInput(2, { min: 2, max: 20, step: 1 });
    const winnerField = copyField('Picked result');
    const teamSlot = el('div');

    function getCandidates() {
      return itemsIn.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    }

    function pickWinners() {
      const list = getCandidates();
      if (!list.length) { winnerField.set(''); return; }
      const n = Math.max(1, Math.min(list.length, Number(drawCountIn.value) || 1));
      const picked = shuffle(list).slice(0, n);
      winnerField.set(picked.join(', '));
      teamSlot.replaceChildren();
    }

    function splitTeams() {
      const list = getCandidates();
      if (!list.length) return;
      const groups = Math.max(2, Math.min(list.length, Number(teamCountIn.value) || 2));
      const mixed = shuffle(list);
      const buckets = Array.from({ length: groups }, () => []);
      mixed.forEach((item, idx) => buckets[idx % groups].push(item));
      winnerField.set(`${buckets.length} balanced random teams`);
      teamSlot.replaceChildren(table(
        ['Team', 'Members'],
        buckets.map((members, i) => [`Team ${i + 1} (${members.length})`, members.join(', ')]),
      ));
    }

    const pickerPane = el('div', { class: 'stack' },
      field('Entries (one per line)', itemsIn),
      el('div', { class: 'grid-2' }, field('Winners to pick', drawCountIn), field('Number of teams', teamCountIn)),
      el('div', { class: 'toolbar' },
        button('Pick winner(s)', pickWinners, { variant: 'primary' }),
        button('Split into teams', splitTeams),
        button('Load sample names', () => { itemsIn.value = SAMPLE_LIST; pickWinners(); })),
      winnerField.el,
      teamSlot);

    // 2. Random test people
    const personCountIn = numberInput(8, { min: 1, max: 50, step: 1 });
    const namesSlot = el('div');
    const namesOut = copyField('Generated names');

    function makeNames() {
      const count = Math.max(1, Math.min(50, Number(personCountIn.value) || 8));
      const seed = Math.floor(Math.random() * 900000) + 1;
      const rows = generateMockDataset([
        { name: 'name', type: 'name' },
        { name: 'email', type: 'email' },
        { name: 'company', type: 'company' },
        { name: 'city', type: 'city' },
      ], count, seed);
      namesOut.set(rows.map((r) => r.name).join(', '));
      namesSlot.replaceChildren(table(['Full name', 'Email', 'Company', 'City'], rows.map((r) => [r.name, r.email, r.company, r.city])));
    }

    const namesPane = el('div', { class: 'stack' },
      el('div', { class: 'grid-2' }, field('How many test profiles', personCountIn), button('Generate profiles', makeNames, { variant: 'primary', icon: 'refresh' })),
      namesOut.el,
      namesSlot);
    namesPane.hidden = true;

    root.append(stack(tabSel, pickerPane, namesPane));
    pickWinners();
    makeNames();
  },
};
