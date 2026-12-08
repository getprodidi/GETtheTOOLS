// Pure-JS local-first project model for Kanban board, interactive Mind Map tree, and Gantt timeline.

export function createDefaultPlannerState() {
  return {
    title: 'Product Launch Workspace',
    columns: [
      { id: 'backlog', name: 'Backlog' },
      { id: 'progress', name: 'In Progress' },
      { id: 'review', name: 'Review' },
      { id: 'done', name: 'Done' },
    ],
    tasks: [
      { id: 't1', col: 'done', title: 'Audit performance and contrast', priority: 'high', owner: 'Design', startDay: 1, duration: 3, progress: 100 },
      { id: 't2', col: 'progress', title: 'Build offline graphing engine', priority: 'high', owner: 'Core', startDay: 3, duration: 5, progress: 65 },
      { id: 't3', col: 'progress', title: 'Ship OpenPGP encryption studio', priority: 'medium', owner: 'Security', startDay: 5, duration: 4, progress: 40 },
      { id: 't4', col: 'review', title: 'Verify mobile 44px touch targets', priority: 'medium', owner: 'QA', startDay: 8, duration: 2, progress: 85 },
      { id: 't5', col: 'backlog', title: 'Publish release notes & changelog', priority: 'low', owner: 'Docs', startDay: 10, duration: 3, progress: 0 },
    ],
    mindmap: {
      id: 'root',
      label: 'Release Roadmap',
      collapsed: false,
      children: [
        {
          id: 'm1',
          label: 'Engineering',
          collapsed: false,
          children: [
            { id: 'm1a', label: 'Pure-JS Parsers', collapsed: false, children: [] },
            { id: 'm1b', label: 'Zero External Requests', collapsed: false, children: [] },
          ],
        },
        {
          id: 'm2',
          label: 'Design & A11y',
          collapsed: false,
          children: [
            { id: 'm2a', label: 'Obsidian Chrome Tokens', collapsed: false, children: [] },
            { id: 'm2b', label: 'Reduced Motion & Focus', collapsed: false, children: [] },
          ],
        },
        {
          id: 'm3',
          label: 'Launch QA',
          collapsed: false,
          children: [
            { id: 'm3a', label: 'Playwright Click-Through', collapsed: false, children: [] },
          ],
        },
      ],
    },
  };
}

export function findMindNode(root, id) {
  if (!root) return null;
  if (root.id === id) return root;
  for (const child of root.children || []) {
    const hit = findMindNode(child, id);
    if (hit) return hit;
  }
  return null;
}

export function deleteMindNode(root, id) {
  if (!root || root.id === id) return false;
  const idx = (root.children || []).findIndex((c) => c.id === id);
  if (idx !== -1) {
    root.children.splice(idx, 1);
    return true;
  }
  return (root.children || []).some((c) => deleteMindNode(c, id));
}

export function layoutMindMap(root) {
  const NODE_W = 168;
  const NODE_H = 38;
  const GAP_X = 64;
  const GAP_Y = 18;
  const nodes = [];
  const edges = [];
  let cursorY = 36;

  function visit(node, depth, parent = null) {
    const visibleChildren = node.collapsed ? [] : (node.children || []);
    const x = 36 + depth * (NODE_W + GAP_X);
    let y;
    if (!visibleChildren.length) {
      y = cursorY;
      cursorY += NODE_H + GAP_Y;
    } else {
      const childYs = visibleChildren.map((ch) => visit(ch, depth + 1, { id: node.id, x, depth }));
      y = (childYs[0] + childYs[childYs.length - 1]) / 2;
    }
    const item = { id: node.id, label: node.label, x, y, w: NODE_W, h: NODE_H, depth, collapsed: Boolean(node.collapsed), childCount: (node.children || []).length };
    nodes.push(item);
    if (parent) {
      edges.push({ fromId: parent.id, toId: node.id });
    }
    return y;
  }

  visit(root, 0, null);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const resolvedEdges = edges.map((e) => ({ from: byId.get(e.fromId), to: byId.get(e.toId) })).filter((e) => e.from && e.to);
  const width = Math.max(680, ...nodes.map((n) => n.x + n.w + 48));
  const height = Math.max(360, cursorY + 32);
  return { nodes, edges: resolvedEdges, width, height };
}

function escXml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function renderMindMapSvg(root, selectedId = 'root', { dark = true } = {}) {
  const { nodes, edges, width, height } = layoutMindMap(root);
  const bg = dark ? '#0b0b0e' : '#f6f6f8';
  const card = dark ? '#14141a' : '#ffffff';
  const selBg = dark ? '#eceef2' : '#111115';
  const selInk = dark ? '#070709' : '#ffffff';
  const border = dark ? '#565666' : '#858594';
  const ink = dark ? '#f4f4f6' : '#0b0b0e';
  const edgeCol = dark ? '#6e6e80' : '#7b7b89';

  const edgeSvg = edges.map(({ from, to }) => {
    const x1 = from.x + from.w;
    const y1 = from.y + from.h / 2;
    const x2 = to.x;
    const y2 = to.y + to.h / 2;
    const mx = (x1 + x2) / 2;
    return `<path d="M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}" fill="none" stroke="${edgeCol}" stroke-width="1.6"/>`;
  }).join('');

  const nodeSvg = nodes.map((n) => {
    const isSel = n.id === selectedId;
    const fill = isSel ? selBg : card;
    const txt = isSel ? selInk : ink;
    const label = n.label.length > 22 ? `${n.label.slice(0, 20)}..` : n.label;
    const badge = n.childCount > 0 ? (n.collapsed ? `+${n.childCount}` : '') : '';
    return `<g class="mm-node" data-node-id="${escXml(n.id)}" style="cursor:pointer">
      <rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="9" fill="${fill}" stroke="${isSel ? selBg : border}" stroke-width="${n.depth === 0 ? '2' : '1.2'}"/>
      <text x="${n.x + 12}" y="${n.y + 23}" font-family="system-ui,sans-serif" font-size="12.5" font-weight="${n.depth === 0 || isSel ? '700' : '500'}" fill="${txt}">${escXml(label)}</text>
      ${badge ? `<text x="${n.x + n.w - 10}" y="${n.y + 23}" text-anchor="end" font-family="ui-monospace,monospace" font-size="10.5" fill="${txt}">${badge}</text>` : ''}
    </g>`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="${bg}"/>${edgeSvg}${nodeSvg}</svg>`;
}

export function renderGanttSvg(tasks, { dark = true } = {}) {
  const maxDay = Math.max(14, ...tasks.map((t) => (Number(t.startDay) || 1) + (Number(t.duration) || 1)));
  const LABEL_W = 210;
  const DAY_W = 36;
  const ROW_H = 38;
  const HEAD_H = 40;
  const width = LABEL_W + maxDay * DAY_W + 32;
  const height = HEAD_H + Math.max(1, tasks.length) * ROW_H + 24;
  const bg = dark ? '#0b0b0e' : '#f6f6f8';
  const surface = dark ? '#131318' : '#ffffff';
  const line = dark ? '#262630' : '#dfdfe6';
  const ink = dark ? '#f4f4f6' : '#0b0b0e';
  const muted = dark ? '#9a9aa8' : '#5c5c66';
  const barTrack = dark ? '#23232d' : '#e5e5ec';
  const barFill = dark ? '#eceef2' : '#111115';
  const barInk = dark ? '#070709' : '#ffffff';

  const colsSvg = Array.from({ length: maxDay }, (_, i) => {
    const x = LABEL_W + i * DAY_W;
    return `<line x1="${x}" y1="${HEAD_H}" x2="${x}" y2="${height - 12}" stroke="${line}" stroke-width="1"/>
      <text x="${x + DAY_W / 2}" y="25" text-anchor="middle" font-family="ui-monospace,monospace" font-size="10.5" fill="${muted}">D${i + 1}</text>`;
  }).join('');

  const rowsSvg = tasks.map((t, i) => {
    const y = HEAD_H + i * ROW_H;
    const start = Math.max(1, Number(t.startDay) || 1);
    const dur = Math.max(1, Number(t.duration) || 1);
    const pct = Math.max(0, Math.min(100, Number(t.progress) || 0));
    const bx = LABEL_W + (start - 1) * DAY_W + 2;
    const bw = Math.max(20, dur * DAY_W - 4);
    const pw = Math.round((bw * pct) / 100);
    const lbl = t.title.length > 26 ? `${t.title.slice(0, 24)}..` : t.title;
    return `<g>
      <rect x="0" y="${y}" width="${width}" height="${ROW_H}" fill="${i % 2 === 0 ? surface : bg}"/>
      <line x1="0" y1="${y + ROW_H}" x2="${width}" y2="${y + ROW_H}" stroke="${line}" stroke-width="1"/>
      <text x="12" y="${y + 23}" font-family="system-ui,sans-serif" font-size="12" font-weight="500" fill="${ink}">${escXml(lbl)}</text>
      <rect x="${bx}" y="${y + 8}" width="${bw}" height="22" rx="5" fill="${barTrack}" stroke="${line}" stroke-width="1"/>
      ${pw > 0 ? `<rect x="${bx}" y="${y + 8}" width="${pw}" height="22" rx="5" fill="${barFill}"/>` : ''}
      <text x="${bx + bw / 2}" y="${y + 22.5}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="10" font-weight="700" fill="${pct >= 55 ? barInk : ink}">${pct}%</text>
    </g>`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="${bg}"/>${rowsSvg}${colsSvg}<line x1="${LABEL_W}" y1="0" x2="${LABEL_W}" y2="${height}" stroke="${line}" stroke-width="1.2"/><text x="12" y="25" font-family="ui-monospace,monospace" font-size="11" font-weight="700" fill="${muted}">TASK</text></svg>`;
}

export function exportPlannerMarkdown(state) {
  const lines = [`# ${state.title || 'Project Plan'}`, '', '## Kanban Tasks'];
  for (const col of state.columns) {
    lines.push('', `### ${col.name}`);
    const list = state.tasks.filter((t) => t.col === col.id);
    if (!list.length) lines.push('- (none)');
    for (const t of list) {
      const done = col.id === 'done' ? 'x' : ' ';
      lines.push(`- [${done}] ${t.title} (Priority: ${t.priority}, Day ${t.startDay}..${t.startDay + t.duration - 1}, ${t.progress}%)`);
    }
  }
  lines.push('', '## Mind Map');
  (function walk(node, depth) {
    lines.push(`${'  '.repeat(depth)}- ${node.label}`);
    for (const ch of node.children || []) walk(ch, depth + 1);
  }(state.mindmap, 0));
  return lines.join('\n');
}
