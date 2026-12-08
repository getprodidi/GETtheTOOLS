import { el } from '../lib/dom.js';
import { toCSV } from '../lib/csv.js';
import { button, copyWithToast, downloadText, field, numberInput, select, stack, table } from '../ui.js';

const POOLS = {
  intl: {
    first: ['Alex', 'Maya', 'Liam', 'Sora', 'Elena', 'Noah', 'Kiran', 'Chloe', 'Mateo', 'Nadia', 'Lucas', 'Hana', 'Omar', 'Iris', 'Ethan', 'Zara'],
    last: ['Morgan', 'Patel', 'Takahashi', 'Lindqvist', 'Rivera', 'Kowalski', 'Chen', 'Bennett', 'Alvarez', 'Nair', 'Sato', 'Mercier', 'Kim', 'Hansen', 'Silva', 'Wright'],
  },
  id: {
    first: ['Adi', 'Rina', 'Bima', 'Sari', 'Dimas', 'Putri', 'Raka', 'Tari', 'Fajar', 'Nadia', 'Bagas', 'Laras', 'Yusuf', 'Intan', 'Ilham', 'Melati'],
    last: ['Pratama', 'Wijaya', 'Santoso', 'Nugroho', 'Kusuma', 'Permata', 'Saputra', 'Lestari', 'Hidayat', 'Wibowo', 'Rahma', 'Siregar', 'Gunawan', 'Utami'],
  },
};

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export default {
  mount(root) {
    let locale = 'intl';
    let count = 12;
    let domain = 'example.org';
    let records = [];

    const localeSel = select([['intl', 'International mix'], ['id', 'Indonesian names']], locale, (v) => { locale = v; generate(); });
    const countIn = numberInput(count, { min: 1, max: 200, step: 1, onInput: () => { count = Math.max(1, Math.min(200, Number(countIn.value) || 10)); generate(); } });
    const domIn = el('input', { class: 'input', type: 'text', value: domain, 'aria-label': 'Email domain', onInput: () => { domain = domIn.value.trim() || 'example.org'; generate(); } });
    const tableSlot = el('div');

    function generate() {
      const pool = POOLS[locale];
      records = [];
      for (let i = 0; i < count; i += 1) {
        const fn = pick(pool.first);
        const ln = pick(pool.last);
        const suffix = 10 + Math.floor(Math.random() * 90);
        const handle = `${fn}.${ln}${suffix}`.toLowerCase().replace(/[^a-z0-9.]/g, '');
        records.push([`${fn} ${ln}`, `@${handle.replace('.', '_')}`, `${handle}@${domain}`]);
      }
      tableSlot.replaceChildren(table(['Full Name', 'Username', 'Email'], records));
    }

    root.append(stack(
      el('div', { class: 'options' },
        el('div', { class: 'grid-2' }, field('Name pool', localeSel), field('Count', countIn)),
        field('Email domain', domIn),
        el('div', { class: 'toolbar' },
          button('Generate names', generate, { variant: 'primary', size: 'sm' }),
          button('Copy names', () => copyWithToast(records.map((r) => r[0]).join('\n'), 'Names copied'), { size: 'sm' }),
          button('Download CSV', () => downloadText(toCSV(records, { headers: ['name', 'username', 'email'] }), 'random-names.csv', 'text/csv;charset=utf-8'), { icon: 'download', size: 'sm' }))),
      tableSlot,
    ));

    generate();
  },
};
