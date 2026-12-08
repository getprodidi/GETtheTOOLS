import { el } from '../lib/dom.js';
import { analyseWords, limitProblem, TEXT_LIMIT } from '../lib/text21.js';
import { limitCounter } from '../lib/text21-ui.js';
import {
  button, checkbox, field, notice, openTextButton, resultActions, select, stack, stats, textarea,
} from '../ui.js';

const SAMPLE = 'The the draft is is ready for review. We we should check the the numbers before the the meeting.\n'
  + 'The report covers the budget, the timeline and the the risks. The team reads the draft twice.';

export default {
  mount(root, ctx) {
    const state = { ignoreCase: true, minLength: 3 };
    let report = '';

    const input = textarea({
      value: ctx.text || '',
      rows: 8,
      placeholder: 'Paste text to look for doubled and overused words',
      onInput: update,
      'aria-label': 'Source text',
    });
    const counter = limitCounter();
    const results = el('div');
    const actions = resultActions({ getText: () => report, filename: 'duplicate-words.txt' });

    const ignoreBox = checkbox('Ignore case', true, (on) => {
      state.ignoreCase = on;
      update();
    });
    const minSelect = select([['2', '2 letters'], ['3', '3 letters'], ['4', '4 letters'], ['5', '5 letters']], '3', (value) => {
      state.minLength = Number(value);
      update();
    });

    function update() {
      const text = input.value;
      counter.update(text);
      if (limitProblem(text)) {
        report = '';
        results.replaceChildren(notice(`Results are cleared while the text is over ${TEXT_LIMIT} characters.`, 'error'));
        actions.sync();
        return;
      }
      if (!text.trim()) {
        report = '';
        results.replaceChildren(notice('Paste text to look for doubled and overused words.', 'info'));
        actions.sync();
        return;
      }
      const analysis = analyseWords(text, state);
      report = buildReport(analysis);
      results.replaceChildren(
        stats([
          ['Words', analysis.words.toLocaleString('en-US')],
          ['Different words', analysis.distinct.toLocaleString('en-US')],
          ['Doubled pairs', analysis.doubles.length.toLocaleString('en-US')],
        ]),
        doubledPanel(analysis),
        usedPanel(analysis),
      );
      actions.sync();
    }

    function buildReport(analysis) {
      const lines = [`Doubled words (${analysis.doubles.length})`];
      if (analysis.doubles.length) {
        analysis.doubles.forEach((item, index) => {
          lines.push(`${index + 1}. "${item.phrase}" at word ${item.position}: ${item.context}`);
        });
      } else {
        lines.push('No word is repeated twice in a row.');
      }
      lines.push('', `Most used words (${state.minLength} letters or more)`);
      if (analysis.repeated.length) {
        analysis.repeated.forEach((item) => lines.push(`${item.word}: ${item.count}`));
      } else {
        lines.push('No word appears more than once.');
      }
      return lines.join('\n');
    }

    function doubledPanel(analysis) {
      const body = analysis.doubles.length
        ? el('div', { class: 'table-wrap' }, el('table', { class: 'table' },
          el('thead', null, el('tr', null,
            el('th', null, 'Phrase'),
            el('th', { class: 'num' }, 'At word'),
            el('th', null, 'Context'))),
          el('tbody', null, analysis.doubles.map((item) => el('tr', null,
            el('td', null, el('span', { class: 'copy-field__value' }, item.phrase)),
            el('td', { class: 'num' }, String(item.position)),
            el('td', null, item.context))))))
        : notice('No word is repeated twice in a row.', 'ok');
      return el('section', { class: 'panel' },
        el('h2', { class: 'panel__title' }, `Doubled words (${analysis.doubles.length})`),
        body);
    }

    function usedPanel(analysis) {
      const body = analysis.repeated.length
        ? el('div', { class: 'table-wrap' }, el('table', { class: 'table' },
          el('thead', null, el('tr', null,
            el('th', null, 'Word'),
            el('th', { class: 'num' }, 'Count'),
            el('th', { class: 'num' }, 'Share'))),
          el('tbody', null, analysis.repeated.map((item) => el('tr', null,
            el('td', null, item.word),
            el('td', { class: 'num' }, String(item.count)),
            el('td', { class: 'num' }, `${((item.count / analysis.words) * 100).toFixed(1)}%`))))))
        : notice('No word appears more than once.', 'info');
      return el('section', { class: 'panel' },
        el('h2', { class: 'panel__title' }, `Most used words (${state.minLength} letters or more)`),
        body);
    }

    root.append(stack(
      field('Text', input),
      counter.el,
      el('div', { class: 'options' },
        el('div', { class: 'checks' }, ignoreBox),
        field('Count words of at least', minSelect)),
      el('div', { class: 'toolbar' }, actions.el,
        openTextButton((text) => {
          input.value = text;
          update();
        }, { accept: '.txt,.md,.log,text/*' }),
        button('Load example', () => {
          input.value = SAMPLE;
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
  },
};
