// The file kinds a tool can open, derived from its accept patterns. The browse filter and the
// home drop zone then agree on what "works with" means. Pure data and logic, no DOM, so the
// tests can check it in Node.

/**
 * Each kind carries representative files. A tool matches the kind when any sample matches one
 * of its accept rules, which is the same rule set the drop zone uses.
 */
export const FILE_KINDS = [
  { id: 'images', icon: 'image', samples: [['photo.png', 'image/png'], ['vector.svg', 'image/svg+xml'], ['photo.webp', 'image/webp']] },
  { id: 'pdf', icon: 'fileText', samples: [['document.pdf', 'application/pdf']] },
  { id: 'data', icon: 'table', samples: [['table.csv', 'text/csv'], ['data.json', 'application/json'], ['feed.xml', 'text/xml'], ['config.yaml', 'text/yaml']] },
  { id: 'text', icon: 'type', samples: [['notes.txt', 'text/plain'], ['page.md', 'text/markdown']] },
  { id: 'audio', icon: 'mic', samples: [['clip.mp3', 'audio/mpeg'], ['clip.wav', 'audio/wav']] },
  { id: 'video', icon: 'film', samples: [['clip.mp4', 'video/mp4']] },
  { id: 'archives', icon: 'folder', samples: [['bundle.zip', 'application/zip']] },
];

/** Same matching rules as the catalog: '* / *', a leading dot for extensions, a trailing star for MIME families. */
function matchesRule(file, rule) {
  const name = String(file.name || '').toLowerCase();
  const type = String(file.type || '').toLowerCase();
  if (rule === '*/*') return true;
  if (rule.startsWith('.')) return name.endsWith(rule);
  if (rule.endsWith('*')) return type.startsWith(rule.slice(0, -1));
  return type === rule;
}

/** True when the accept list lets the tool open at least one representative file of the kind. */
export function acceptsKind(accept, kind) {
  if (!Array.isArray(accept) || !accept.length) return false;
  if (accept.includes('*/*')) return true;
  return kind.samples.some(([name, type]) => accept.some((rule) => matchesRule({ name, type }, rule)));
}

/** Tool ids per kind, plus the total, for the filter chips. */
export function kindCounts(tools) {
  const counts = { all: tools.length };
  for (const kind of FILE_KINDS) counts[kind.id] = tools.filter((tool) => acceptsKind(tool.accept, kind)).length;
  return counts;
}

/** Every kind this tool can open, for the data attribute on a tool card. */
export function toolKinds(tool) {
  return FILE_KINDS.filter((kind) => acceptsKind(tool?.accept, kind)).map((kind) => kind.id);
}
