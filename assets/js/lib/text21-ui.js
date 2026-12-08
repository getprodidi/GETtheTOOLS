// Screen pieces shared by the text tools in this batch: the character counter, the style screen and
// the extractor screen. Only DOM building lives here; the logic is in text21.js.

import { el } from './dom.js';
import { applyAlphabet, characterCount, limitProblem, TEXT_LIMIT } from './text21.js';
import {
  button, checkbox, field, notice, openTextButton, resultActions, segmented, stack, stats, textarea, textTool,
} from '../ui.js';

/** A live "n of 700 characters" line that turns red past the cap. */
export function limitCounter() {
  const node = el('p', { class: 'tool-status' });
  const update = (value) => {
    const count = characterCount(value);
    if (count > TEXT_LIMIT) {
      node.textContent = `${count.toLocaleString('en-US')} characters, over the ${TEXT_LIMIT} character limit.`;
      node.className = 'tool-status is-error';
    } else if (count === 0) {
      node.textContent = `Up to ${TEXT_LIMIT} characters.`;
      node.className = 'tool-status';
    } else {
      node.textContent = `${count.toLocaleString('en-US')} of ${TEXT_LIMIT} characters.`;
      node.className = 'tool-status';
    }
  };
  update('');
  return { el: node, update };
}

/** One input, one output and a style picker, used by the three Unicode style tools. */
export function styleScreen(root, ctx, { styles, placeholder, sample, filename }) {
  let style = styles[0][0];
  const counter = limitCounter();
  let tool;
  const refresh = () => counter.update(tool?.input.value ?? '');
  tool = textTool({
    placeholder,
    outputLabel: 'Styled text',
    filename,
    sample,
    monoOutput: false,
    openAccept: '.txt,.md,text/*',
    transform: (text) => {
      const problem = limitProblem(text);
      if (problem) throw new Error(problem);
      return applyAlphabet(text, style);
    },
    options: () => stack(
      counter.el,
      el('div', { class: 'options' }, segmented('style', styles, style, (value) => {
        style = value;
        tool.run();
      }, { label: 'Style' })),
    ),
    afterRun: refresh,
  });
  root.append(tool.el);
  refresh();
  if (ctx.text) tool.set(ctx.text);
  else if (ctx.files.length) ctx.files[0].text().then((text) => tool.set(text));
}

/**
 * The shared extractor screen: text in, a counted list out, and Copy for every value.
 * `find(text, { sort })` returns { items: [{ value, count }], total }.
 */
export function extractScreen(root, ctx, {
  placeholder, sample, filename, valueLabel, emptyMessage, introduction, find, extraControls = null, note = '',
}) {
  let sort = false;
  let items = [];
  let total = 0;

  const input = textarea({
    value: ctx.text || '',
    rows: 8,
    placeholder,
    onInput: update,
    'aria-label': 'Source text',
  });
  const counter = limitCounter();
  const results = el('div');
  const actions = resultActions({ getText: () => items.map((item) => item.value).join('\n'), filename: () => filename });
  const sortBox = checkbox('Sort A to Z', false, (on) => {
    sort = on;
    update();
  });

  function update() {
    const text = input.value;
    counter.update(text);
    if (limitProblem(text)) {
      items = [];
      total = 0;
      results.replaceChildren(notice(`Results are cleared while the text is over ${TEXT_LIMIT} characters.`, 'error'));
      actions.sync();
      return;
    }
    if (!text.trim()) {
      items = [];
      total = 0;
      results.replaceChildren(notice(introduction, 'info'));
      actions.sync();
      return;
    }
    const found = find(text, { sort });
    items = found.items;
    total = found.total;
    paint();
    actions.sync();
  }

  function paint() {
    if (!items.length) {
      results.replaceChildren(
        stats([['Matches', '0'], ['Different values', '0']]),
        notice(emptyMessage, 'info'),
      );
      return;
    }
    const rows = items.map((item) => el('tr', null,
      el('td', null, el('span', { class: 'copy-field__value' }, item.value)),
      el('td', { class: 'num' }, item.count.toLocaleString('en-US'))));
    results.replaceChildren(
      stats([
        ['Matches', total.toLocaleString('en-US')],
        ['Different values', items.length.toLocaleString('en-US')],
      ]),
      el('div', { class: 'table-wrap' }, el('table', { class: 'table' },
        el('thead', null, el('tr', null,
          el('th', null, valueLabel),
          el('th', { class: 'num' }, 'Count'))),
        el('tbody', null, rows))),
    );
  }

  const controls = [sortBox, ...(extraControls ? [].concat(extraControls(update)) : [])];

  root.append(stack(
    field('Text', input),
    counter.el,
    el('div', { class: 'options' }, el('div', { class: 'checks' }, ...controls)),
    note && notice(note, 'info'),
    el('div', { class: 'toolbar' }, actions.el,
      openTextButton((text) => {
        input.value = text;
        update();
      }, { accept: '.txt,.csv,.tsv,.log,.md,text/*' }),
      button('Load example', () => {
        input.value = sample;
        update();
      }),
      button('Clear', () => {
        input.value = '';
        update();
        input.focus();
      })),
    results,
  ));

  update();
  if (!ctx.text && ctx.files.length) {
    ctx.files[0].text().then((text) => {
      input.value = text;
      update();
    });
  }
}
