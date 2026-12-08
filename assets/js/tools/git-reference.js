import { el } from '../lib/dom.js';
import { slugify } from '../lib/text.js';
import { button, checkbox, codeBlock, copyField, copyWithToast, downloadText, field, segmented, select, stack, table, textInput } from '../ui.js';

const GITIGNORE = {
  Node: 'node_modules/\ndist/\n.env\n.env.*\nnpm-debug.log*\n.DS_Store',
  Python: '__pycache__/\n*.py[cod]\n.venv/\nvenv/\n.pytest_cache/\n.env',
  Go: 'bin/\n*.exe\n*.test\n*.out\nvendor/',
  Rust: 'target/\n**/*.rs.bk\nCargo.lock',
  macOS: '.DS_Store\n.AppleDouble\n.LSOverride',
  Windows: 'Thumbs.db\nDesktop.ini\nehthumbs.db',
  VSCode: '.vscode/*\n!.vscode/settings.json\n!.vscode/extensions.json',
};

const RECIPES = [
  ['Undo last commit (keep changes staged)', 'git reset --soft HEAD~1'],
  ['Amend last commit message or staged files', 'git commit --amend --no-edit'],
  ['Discard unstaged edits on one file', 'git restore <file>'],
  ['Unstage a staged file cleanly', 'git restore --staged <file>'],
  ['Create and switch to a new branch', 'git switch -c <branch>'],
  ['Temporarily shelve uncommitted changes', 'git stash push -m "wip"'],
  ['Inspect compact branch commit graph', 'git log --oneline --graph --decorate -n 15'],
  ['Find which commit introduced a bug', 'git bisect start'],
];

export default {
  mount(root) {
    let tab = 'commit';
    const tabSel = segmented('git-tab', [
      ['commit', 'Commit & branch builder'],
      ['ignore', '.gitignore generator'],
      ['recipes', 'Undo & daily recipes'],
    ], tab, (v) => {
      tab = v;
      commitPane.hidden = v !== 'commit';
      ignorePane.hidden = v !== 'ignore';
      recipesPane.hidden = v !== 'recipes';
    }, { label: 'Section' });

    // 1. Commit + Branch builder
    const typeSel = select([
      ['feat', 'feat (new feature)'],
      ['fix', 'fix (bug fix)'],
      ['docs', 'docs (documentation)'],
      ['refactor', 'refactor (code change)'],
      ['perf', 'perf (performance)'],
      ['test', 'test (tests)'],
      ['chore', 'chore (build / tooling)'],
    ], 'feat', renderCommit);
    const scopeIn = textInput('auth', { placeholder: 'optional module scope', 'aria-label': 'Scope', onInput: renderCommit });
    const ticketIn = textInput('ENG-142', { placeholder: 'issue or ticket key', 'aria-label': 'Ticket ID', onInput: renderCommit });
    const descIn = textInput('add local session backup export', { placeholder: 'imperative summary line', 'aria-label': 'Commit summary', onInput: renderCommit });
    const breakingBox = checkbox('Breaking API change (!)', false, renderCommit);
    const commitOut = copyField('Conventional commit message');
    const branchOut = copyField('Suggested Git branch');
    const cmdOut = copyField('Full shell commands');

    function renderCommit() {
      const scope = scopeIn.value.trim() ? `(${scopeIn.value.trim()})` : '';
      const bang = breakingBox.checked ? '!' : '';
      const msg = `${typeSel.value}${scope}${bang}: ${descIn.value.trim() || 'update implementation'}`;
      const prefix = typeSel.value === 'fix' ? 'fix' : 'feat';
      const ticket = ticketIn.value.trim() ? `${slugify(ticketIn.value)}-` : '';
      const branch = `${prefix}/${ticket}${slugify(descIn.value || 'update')}`.slice(0, 60);
      commitOut.set(msg);
      branchOut.set(branch);
      cmdOut.set(`git switch -c ${branch} && git commit -m "${msg.replace(/"/g, '\\"')}"`);
    }

    const commitPane = el('div', { class: 'stack' },
      el('div', { class: 'options' },
        el('h3', { class: 'options__title' }, 'Commit & branch details'),
        el('div', { class: 'grid-3' }, field('Change type', typeSel), field('Scope', scopeIn), field('Ticket key', ticketIn)),
        field('Short summary', descIn),
        breakingBox),
      commitOut.el,
      branchOut.el,
      cmdOut.el);

    // 2. .gitignore builder
    const selectedStacks = new Set(['Node', 'macOS', 'Windows', 'VSCode']);
    const ignoreOut = codeBlock('');
    const stackChecks = el('div', { class: 'checks' }, Object.keys(GITIGNORE).map((name) => (
      checkbox(name, selectedStacks.has(name), (on) => {
        if (on) selectedStacks.add(name);
        else selectedStacks.delete(name);
        renderIgnore();
      })
    )));

    function renderIgnore() {
      const blocks = [...selectedStacks].map((k) => `# ${k}\n${GITIGNORE[k]}`);
      ignoreOut.pre.textContent = blocks.join('\n\n');
    }

    const ignorePane = el('div', { class: 'stack' },
      el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Select templates'), stackChecks),
      el('div', { class: 'toolbar' }, button('Download .gitignore', () => ignoreOut.pre.textContent && downloadText(ignoreOut.pre.textContent + '\n', '.gitignore'), { variant: 'primary', icon: 'download' })),
      ignoreOut.el);
    ignorePane.hidden = true;

    // 3. Git recipes
    const recipesPane = table(
      ['Task', 'Command (click to copy)'],
      RECIPES.map(([task, cmd]) => [
        task,
        el('button', { class: 'btn btn--sm', type: 'button', onClick: () => copyWithToast(cmd) }, cmd),
      ]),
    );
    recipesPane.hidden = true;

    root.append(stack(tabSel, commitPane, ignorePane, recipesPane));
    renderCommit();
    renderIgnore();
  },
};
