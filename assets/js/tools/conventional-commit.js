import { el } from '../lib/dom.js';
import { buildGitBranchName, formatConventionalCommit } from '../lib/wave3.js';
import { button, checkbox, copyField, copyWithToast, field, select, stack, textarea, textInput } from '../ui.js';

const TYPES = [
  ['feat', 'feat: New feature'],
  ['fix', 'fix: Bug fix'],
  ['docs', 'docs: Documentation'],
  ['style', 'style: Formatting / whitespace'],
  ['refactor', 'refactor: Code restructure'],
  ['perf', 'perf: Performance optimization'],
  ['test', 'test: Add or update tests'],
  ['build', 'build: Build / dependencies'],
  ['ci', 'ci: CI workflow change'],
  ['chore', 'chore: Maintenance'],
];

export default {
  mount(root, ctx) {
    const state = {
      type: 'feat',
      scope: 'auth',
      breaking: false,
      description: ctx.text?.trim() || 'support hardware security keys during sign-in',
      body: 'Adds WebAuthn credential assertion checks with fallback codes.',
      breakingDesc: 'Older session tokens without keyId claim must re-authenticate.',
      issues: 'Closes #148',
      ticket: 'ENG-148',
    };

    const typeSel = select(TYPES, state.type, (v) => { state.type = v; update(); });
    const scopeIn = textInput(state.scope, { placeholder: 'e.g. api, ui, pdf', onInput: () => { state.scope = scopeIn.value; update(); } });
    const descIn = textInput(state.description, { placeholder: 'Short imperative summary (< 72 chars)', onInput: () => { state.description = descIn.value; update(); } });
    const ticketIn = textInput(state.ticket, { placeholder: 'Optional ticket ID (e.g. ENG-42)', onInput: () => { state.ticket = ticketIn.value; update(); } });
    const breakCheck = checkbox('Breaking change (!)', state.breaking, (v) => { state.breaking = v; breakField.hidden = !v; update(); });
    const bodyIn = textarea({ value: state.body, rows: 3, placeholder: 'Optional motivation and context', onInput: () => { state.body = bodyIn.value; update(); }, 'aria-label': 'Commit body' });
    const breakIn = textInput(state.breakingDesc, { placeholder: 'Describe migration impact', onInput: () => { state.breakingDesc = breakIn.value; update(); } });
    const breakField = field('BREAKING CHANGE footer description', breakIn);
    breakField.hidden = !state.breaking;
    const issuesIn = textInput(state.issues, { placeholder: 'Closes #42, Refs #18', onInput: () => { state.issues = issuesIn.value; update(); } });

    const msgField = copyField('Formatted commit message', { multiline: true });
    const cmdField = copyField('git commit command');
    const branchField = copyField('Suggested Git branch name');
    const headerLen = el('p', { class: 'tool-status' });

    function update() {
      const msg = formatConventionalCommit(state);
      const firstLine = msg.split('\n')[0];
      msgField.set(msg);
      const escaped = msg.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
      cmdField.set(`git commit -m "${firstLine.replace(/"/g, '\\"')}"`);
      if (state.body || state.issues || (state.breaking && state.breakingDesc)) {
        cmdField.set(`git commit -m "${firstLine.replace(/"/g, '\\"')}" -m "${escaped.split('\\n\\n').slice(1).join('\\n\\n')}"`);
      }
      branchField.set(buildGitBranchName({ type: state.type, ticket: state.ticket, summary: state.description }));
      headerLen.textContent = `Subject length: ${firstLine.length} / 72 characters`;
      headerLen.className = firstLine.length > 72 ? 'tool-status is-error' : 'tool-status is-ok';
    }

    root.append(stack(
      el('div', { class: 'options' },
        el('div', { class: 'grid-2' }, field('Commit type', typeSel), field('Scope (optional)', scopeIn)),
        field('Subject description', descIn),
        el('div', { class: 'grid-2' }, field('Ticket / Issue ID (branch)', ticketIn), field('Issue references', issuesIn)),
        breakCheck,
        breakField,
        field('Commit body (optional)', bodyIn)),
      headerLen,
      msgField.el,
      cmdField.el,
      branchField.el,
      el('div', { class: 'toolbar' }, button('Copy message', () => copyWithToast(formatConventionalCommit(state), 'Commit message copied'), { variant: 'primary', size: 'sm' })),
    ));

    update();
  },
};
