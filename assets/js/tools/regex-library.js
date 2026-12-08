import { el } from '../lib/dom.js';
import { button, copyWithToast, field, stack, table, textInput } from '../ui.js';
import { openSendTextDialog } from '../app/chain.js';

const PATTERNS = [
  ['Email address', '^[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+$', 'mina.hartono@example.com'],
  ['HTTP / HTTPS URL', 'https?:\\/\\/[^\\s<>"]+', 'https://getthetools.local/tools/json-formatter/'],
  ['UUID v4', '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$', '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d'],
  ['IPv4 address', '^(?:25[0-5]|2[0-4]\\d|[01]?\\d\\d?)(?:\\.(?:25[0-5]|2[0-4]\\d|[01]?\\d\\d?)){3}$', '192.168.1.42'],
  ['Hex color (#RGB / #RRGGBB)', '^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$', '#1f2937'],
  ['ISO 8601 date (YYYY-MM-DD)', '^\\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\\d|3[01])$', '2026-12-05'],
  ['SemVer version', '^v?\\d+\\.\\d+\\.\\d+(?:-[0-9A-Za-z.-]+)?(?:\\+[0-9A-Za-z.-]+)?$', '2.4.0-rc.1'],
  ['URL slug (kebab-case)', '^[a-z0-9]+(?:-[a-z0-9]+)*$', 'image-resizer-batch'],
  ['JWT token structure', '^[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+$', 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig'],
  ['Strong password hint (8+, A/a/0)', '^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d).{8,}$', 'GridRail2026'],
];

export default {
  mount(root, ctx) {
    let selectedIdx = 0;
    const filterIn = textInput('', { placeholder: 'Filter patterns, e.g. email, uuid, date, slug', 'aria-label': 'Filter regex library', onInput: paintTable });
    const sampleIn = textInput(ctx.text || PATTERNS[0][2], { placeholder: 'Type test value here', 'aria-label': 'Live test sample', onInput: runTest });
    const activePatternLabel = el('code', { class: 'copy-field__value' }, PATTERNS[0][1]);
    const matchStatus = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const listSlot = el('div');

    function selectPattern(idx) {
      selectedIdx = idx;
      activePatternLabel.textContent = PATTERNS[idx][1];
      sampleIn.value = PATTERNS[idx][2];
      runTest();
    }

    function runTest() {
      const [title, source] = PATTERNS[selectedIdx];
      try {
        const re = new RegExp(source);
        const hit = sampleIn.value.match(re);
        matchStatus.textContent = hit ? `${title}: MATCH ("${hit[0]}")` : `${title}: No match for this sample.`;
        matchStatus.className = `tool-status ${hit ? 'is-ok' : 'is-error'}`;
      } catch (err) {
        matchStatus.textContent = err.message;
        matchStatus.className = 'tool-status is-error';
      }
    }

    function paintTable() {
      const q = filterIn.value.trim().toLowerCase();
      const rows = PATTERNS.map((p, idx) => ({ p, idx })).filter(({ p }) => !q || `${p[0]} ${p[1]}`.toLowerCase().includes(q));
      listSlot.replaceChildren(table(
        ['Use case', 'Pattern', 'Actions'],
        rows.map(({ p: [title, pat], idx }) => [
          title,
          el('code', null, pat),
          el('div', { class: 'row' },
            button('Test', () => selectPattern(idx), { size: 'sm' }),
            button('Copy', () => copyWithToast(pat), { size: 'sm' })),
        ]),
      ));
    }

    root.append(stack(
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Quick tester'),
        activePatternLabel,
        field('Test input', sampleIn),
        el('div', { class: 'toolbar' },
          button('Copy pattern', () => copyWithToast(PATTERNS[selectedIdx][1]), { icon: 'copy' }),
          button('Send pattern to Regex tester', () => openSendTextDialog(PATTERNS[selectedIdx][1]), { icon: 'arrowRight' })),
        matchStatus),
      field('Filter pattern library', filterIn),
      listSlot,
    ));

    paintTable();
    runTest();
  },
};
