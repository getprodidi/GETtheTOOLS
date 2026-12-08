import { el } from '../lib/dom.js';
import {
  createDefaultPlannerState, deleteMindNode, exportPlannerMarkdown, findMindNode,
  renderGanttSvg, renderMindMapSvg,
} from '../lib/planner.js';
import {
  button, copyWithToast, downloadText, numberInput, pickFiles, select, textInput, toast,
} from '../ui.js';

const STORAGE_KEY = 'getthetools:project-planner:v1';

export default {
  mount(root) {
    let data = (() => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.columns && parsed?.tasks && parsed?.mindmap) return parsed;
        }
      } catch {}
      return createDefaultPlannerState();
    })();

    let viewMode = 'kanban'; // 'kanban' | 'mindmap' | 'gantt'
    let selectedNodeId = 'root';
    let filterText = '';
    let dragTaskId = null;

    const persist = () => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch {} };
    const statusEl = el('div', { class: 'tool-status' }, 'Saved locally in your browser. Switch between Kanban, Mind Map, and Gantt views anytime.');

    // Kanban view.
    const kbBoard = el('div', { class: 'kb-board' });
    const newTaskTitle = textInput('', { placeholder: 'New task title...', 'aria-label': 'New task title' });
    let newTaskCol = 'backlog';
    let newTaskPrio = 'medium';
    const newTaskColSel = select(data.columns.map((c) => [c.id, c.name]), newTaskCol, (v) => { newTaskCol = v; }, { 'aria-label': 'Task column' });
    const newTaskPrioSel = select([['high', 'High'], ['medium', 'Medium'], ['low', 'Low']], newTaskPrio, (v) => { newTaskPrio = v; }, { 'aria-label': 'Task priority' });
    const filterIn = textInput('', { placeholder: 'Filter tasks...', 'aria-label': 'Filter Kanban tasks', onInput: (e) => { filterText = e.target.value.trim().toLowerCase(); renderKanban(); } });

    function addTask() {
      const title = newTaskTitle.value.trim();
      if (!title) return toast('Enter a task title first', 'error');
      const maxEnd = data.tasks.reduce((m, t) => Math.max(m, (t.startDay || 1) + (t.duration || 1)), 1);
      data.tasks.push({
        id: `t${Date.now().toString(36)}`,
        col: newTaskCol,
        title,
        priority: newTaskPrio,
        owner: 'Team',
        startDay: Math.min(20, maxEnd),
        duration: 3,
        progress: newTaskCol === 'done' ? 100 : 0,
      });
      newTaskTitle.value = '';
      persist();
      renderAll();
    }

    function renderKanban() {
      kbBoard.replaceChildren(
        ...data.columns.map((col, colIdx) => {
          const items = data.tasks.filter((t) => t.col === col.id && (!filterText || t.title.toLowerCase().includes(filterText) || (t.owner || '').toLowerCase().includes(filterText)));
          const colEl = el('section', {
            class: 'kb-col',
            'aria-label': `${col.name} column`,
            onDragover: (e) => { e.preventDefault(); colEl.classList.add('is-over'); },
            onDragleave: () => colEl.classList.remove('is-over'),
            onDrop: (e) => {
              e.preventDefault();
              colEl.classList.remove('is-over');
              const tid = dragTaskId || e.dataTransfer?.getData('text/plain');
              const task = data.tasks.find((t) => t.id === tid);
              if (task) {
                task.col = col.id;
                if (col.id === 'done') task.progress = 100;
                persist();
                renderAll();
              }
            },
          },
            el('div', { class: 'kb-col__head' },
              el('strong', null, col.name),
              el('span', { class: 'side-count' }, String(items.length)),
            ),
            el('div', { class: 'kb-col__list' },
              ...(items.length ? items.map((task) => {
                const moveLeft = colIdx > 0 ? button('<', () => { task.col = data.columns[colIdx - 1].id; persist(); renderAll(); }, { size: 'sm', 'aria-label': `Move ${task.title} left` }) : null;
                const moveRight = colIdx < data.columns.length - 1 ? button('>', () => { task.col = data.columns[colIdx + 1].id; if (task.col === 'done') task.progress = 100; persist(); renderAll(); }, { size: 'sm', 'aria-label': `Move ${task.title} right` }) : null;
                const delBtn = button('Delete', () => { data.tasks = data.tasks.filter((x) => x.id !== task.id); persist(); renderAll(); }, { size: 'sm' });
                return el('article', {
                  class: 'kb-card',
                  draggable: 'true',
                  onDragstart: (e) => { dragTaskId = task.id; e.dataTransfer?.setData('text/plain', task.id); },
                  onDragend: () => { dragTaskId = null; },
                },
                  el('div', { class: 'kb-card__top' },
                    el('span', { class: `kb-prio kb-prio--${task.priority}` }, task.priority),
                    el('span', { class: 'muted', style: 'font-size:11px;font-family:var(--font-mono);' }, `D${task.startDay} · ${task.duration}d`),
                  ),
                  el('div', { class: 'kb-card__title' }, task.title),
                  el('div', { class: 'kb-card__acts' }, moveLeft, moveRight, delBtn),
                );
              }) : [el('p', { class: 'muted', style: 'font-size:12px;padding:8px 4px;' }, 'Drop a task here or add one above.')]),
            ),
          );
          return colEl;
        }),
      );
    }

    const kanbanPane = el('div', { class: 'stack', style: 'padding:14px;' },
      el('div', { class: 'kb-add-bar' },
        newTaskTitle,
        newTaskColSel,
        newTaskPrioSel,
        button('Add task', addTask, { variant: 'primary', size: 'sm', icon: 'plus' }),
        filterIn,
      ),
      kbBoard,
    );

    // Mind map view.
    const mmStage = el('div', { class: 'erd-stage', 'aria-label': 'Interactive mind map canvas' });
    const mmLabelIn = textInput('', { placeholder: 'Node label...', 'aria-label': 'Selected node label' });

    function syncMindControls() {
      const node = findMindNode(data.mindmap, selectedNodeId) || data.mindmap;
      selectedNodeId = node.id;
      mmLabelIn.value = node.label;
    }

    function renderMindMap() {
      syncMindControls();
      const dark = document.documentElement.dataset.theme !== 'light';
      mmStage.innerHTML = renderMindMapSvg(data.mindmap, selectedNodeId, { dark });
    }

    mmStage.addEventListener('click', (e) => {
      const g = e.target.closest('.mm-node');
      if (!g) return;
      const id = g.getAttribute('data-node-id');
      if (id) { selectedNodeId = id; renderMindMap(); }
    });

    const mindPane = el('div', { class: 'stack', style: 'padding:14px;', hidden: true },
      el('div', { class: 'toolbar' },
        mmLabelIn,
        button('Rename', () => {
          const n = findMindNode(data.mindmap, selectedNodeId);
          if (n && mmLabelIn.value.trim()) { n.label = mmLabelIn.value.trim(); persist(); renderMindMap(); }
        }, { size: 'sm' }),
        button('Add child', () => {
          const n = findMindNode(data.mindmap, selectedNodeId);
          if (!n) return;
          const id = `n${Date.now().toString(36)}`;
          n.collapsed = false;
          n.children = n.children || [];
          n.children.push({ id, label: 'New branch', collapsed: false, children: [] });
          selectedNodeId = id;
          persist();
          renderMindMap();
        }, { variant: 'primary', size: 'sm', icon: 'plus' }),
        button('Collapse / expand', () => {
          const n = findMindNode(data.mindmap, selectedNodeId);
          if (n && n.children?.length) { n.collapsed = !n.collapsed; persist(); renderMindMap(); }
        }, { size: 'sm' }),
        button('Delete node', () => {
          if (selectedNodeId === 'root') return toast('Cannot delete root node', 'error');
          deleteMindNode(data.mindmap, selectedNodeId);
          selectedNodeId = 'root';
          persist();
          renderMindMap();
        }, { size: 'sm' }),
        button('Export SVG', () => {
          const dark = document.documentElement.dataset.theme !== 'light';
          downloadText(renderMindMapSvg(data.mindmap, selectedNodeId, { dark }), 'mindmap.svg', 'image/svg+xml;charset=utf-8');
          toast('Exported Mind Map SVG');
        }, { size: 'sm', icon: 'download' }),
      ),
      mmStage,
    );

    // Gantt view.
    const ganttStage = el('div', { class: 'erd-stage', 'aria-label': 'Gantt timeline chart' });
    const ganttTableWrap = el('div', { class: 'table-wrap' });

    function renderGantt() {
      const dark = document.documentElement.dataset.theme !== 'light';
      ganttStage.innerHTML = renderGanttSvg(data.tasks, { dark });
      const rows = data.tasks.map((t) => {
        const startIn = numberInput(t.startDay, { min: 1, max: 60, step: 1, 'aria-label': `Start day for ${t.title}`, onInput: (e) => { t.startDay = Math.max(1, Number(e.target.value) || 1); persist(); ganttStage.innerHTML = renderGanttSvg(data.tasks, { dark: document.documentElement.dataset.theme !== 'light' }); } });
        const durIn = numberInput(t.duration, { min: 1, max: 30, step: 1, 'aria-label': `Duration for ${t.title}`, onInput: (e) => { t.duration = Math.max(1, Number(e.target.value) || 1); persist(); ganttStage.innerHTML = renderGanttSvg(data.tasks, { dark: document.documentElement.dataset.theme !== 'light' }); } });
        const pctIn = numberInput(t.progress, { min: 0, max: 100, step: 5, 'aria-label': `Progress percent for ${t.title}`, onInput: (e) => { t.progress = Math.max(0, Math.min(100, Number(e.target.value) || 0)); persist(); ganttStage.innerHTML = renderGanttSvg(data.tasks, { dark: document.documentElement.dataset.theme !== 'light' }); } });
        startIn.style.width = '72px';
        durIn.style.width = '72px';
        pctIn.style.width = '76px';
        return el('tr', null, el('td', null, t.title), el('td', null, startIn), el('td', null, durIn), el('td', null, pctIn));
      });
      ganttTableWrap.replaceChildren(el('table', { class: 'table' },
        el('thead', null, el('tr', null, el('th', null, 'Task'), el('th', null, 'Start day'), el('th', null, 'Days'), el('th', null, 'Progress %'))),
        el('tbody', null, ...rows),
      ));
    }

    const ganttPane = el('div', { class: 'stack', style: 'padding:14px;', hidden: true },
      el('div', { class: 'toolbar' },
        button('Export Gantt SVG', () => {
          const dark = document.documentElement.dataset.theme !== 'light';
          downloadText(renderGanttSvg(data.tasks, { dark }), 'gantt-timeline.svg', 'image/svg+xml;charset=utf-8');
          toast('Exported Gantt SVG');
        }, { variant: 'primary', size: 'sm', icon: 'download' }),
      ),
      ganttStage,
      ganttTableWrap,
    );

    function renderAll() {
      renderKanban();
      renderMindMap();
      renderGantt();
    }

    const tabBtns = {
      kanban: button('Kanban board', () => switchView('kanban'), { variant: 'primary', size: 'sm' }),
      mindmap: button('Mind map', () => switchView('mindmap'), { size: 'sm' }),
      gantt: button('Gantt timeline', () => switchView('gantt'), { size: 'sm' }),
    };

    function switchView(next) {
      viewMode = next;
      kanbanPane.hidden = viewMode !== 'kanban';
      mindPane.hidden = viewMode !== 'mindmap';
      ganttPane.hidden = viewMode !== 'gantt';
      for (const [k, btn] of Object.entries(tabBtns)) btn.classList.toggle('btn--primary', k === viewMode);
      renderAll();
    }

    const topBar = el('div', { class: 'studio__bar' },
      tabBtns.kanban,
      tabBtns.mindmap,
      tabBtns.gantt,
      el('span', { class: 'studio__rail-sep', 'aria-hidden': 'true' }),
      button('Copy Markdown', () => copyWithToast(exportPlannerMarkdown(data)), { size: 'sm', icon: 'copy' }),
      button('Backup JSON', () => { downloadText(JSON.stringify(data, null, 2), 'project-plan.json', 'application/json'); toast('Exported JSON backup'); }, { size: 'sm', icon: 'download' }),
      button('Import JSON', async () => {
        const [f] = await pickFiles({ accept: '.json,application/json' });
        if (!f) return;
        try {
          const parsed = JSON.parse(await f.text());
          if (!parsed.columns || !parsed.tasks || !parsed.mindmap) throw new Error('Invalid planner backup file');
          data = parsed;
          persist();
          renderAll();
          toast('Imported workspace');
        } catch (err) {
          toast(err.message, 'error');
        }
      }, { size: 'sm', icon: 'upload' }),
      button('Reset sample', () => { data = createDefaultPlannerState(); selectedNodeId = 'root'; persist(); renderAll(); toast('Restored sample plan'); }, { size: 'sm' }),
    );

    const shell = el('div', { class: 'studio' }, topBar, kanbanPane, mindPane, ganttPane);
    root.replaceChildren(el('div', { class: 'stack' }, shell, statusEl));

    renderAll();
    const themeObs = new MutationObserver(() => {
      if (viewMode === 'mindmap') renderMindMap();
      if (viewMode === 'gantt') renderGantt();
    });
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => themeObs.disconnect();
  },
};
