// JSON inspection for the two JSON tools added in this batch.
// Pure functions only, so Node can import this file without a DOM.

const DRAFT_URIS = {
  '2020-12': 'https://json-schema.org/draft/2020-12/schema',
  'draft-07': 'http://json-schema.org/draft-07/schema#',
};

const FORMATS = [
  ['date-time', /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/],
  ['date', /^\d{4}-\d{2}-\d{2}$/],
  ['email', /^[^\s@]+@[^\s@]+\.[^\s@]+$/],
  ['uuid', /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i],
  ['uri', /^https?:\/\/\S+$/],
];

const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

/** The JSON type of a value, with integers told apart from other numbers. */
export function jsonType(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'number') return Number.isInteger(value) ? 'integer' : 'number';
  return typeof value;
}

function formatOf(values) {
  for (const [name, pattern] of FORMATS) {
    if (values.every((value) => pattern.test(value))) return name;
  }
  return null;
}

function schemaForString(values, options) {
  const schema = { type: 'string' };
  const format = formatOf(values);
  if (format) {
    schema.format = format;
    return schema;
  }
  if (options.enums) {
    const distinct = [...new Set(values)];
    const short = distinct.every((value) => value.length <= 60);
    if (distinct.length >= 2 && distinct.length <= options.maxEnum && short) schema.enum = distinct;
  }
  return schema;
}

function schemaForObject(samples, options) {
  const keys = [];
  for (const sample of samples) {
    for (const key of Object.keys(sample)) if (!keys.includes(key)) keys.push(key);
  }
  if (!keys.length) return { type: 'object' };
  const properties = {};
  for (const key of keys) {
    const present = samples.filter((sample) => has(sample, key));
    properties[key] = inferSchemaNode(present.map((sample) => sample[key]), options);
  }
  const required = options.requireAll
    ? keys
    : keys.filter((key) => samples.every((sample) => has(sample, key)));
  const schema = { type: 'object', properties };
  if (required.length) schema.required = required;
  if (!options.allowExtra) schema.additionalProperties = false;
  return schema;
}

function inferSchemaNode(samples, options) {
  if (!samples.length) return {};
  const byType = new Map();
  for (const sample of samples) {
    const type = jsonType(sample);
    const bucket = byType.get(type);
    if (bucket) bucket.push(sample);
    else byType.set(type, [sample]);
  }
  // Integers are also numbers, so one number column covers both.
  if (byType.has('integer') && byType.has('number')) {
    byType.set('number', [...byType.get('number'), ...byType.get('integer')]);
    byType.delete('integer');
  }

  const variants = [];
  for (const [type, values] of byType) {
    if (type === 'null') variants.push({ type: 'null' });
    else if (type === 'boolean') variants.push({ type: 'boolean' });
    else if (type === 'integer') variants.push({ type: 'integer' });
    else if (type === 'number') variants.push({ type: 'number' });
    else if (type === 'string') variants.push(schemaForString(values.map((value) => String(value)), options));
    else if (type === 'object') variants.push(schemaForObject(values, options));
    else if (type === 'array') {
      const items = values.flat();
      const schema = { type: 'array' };
      if (items.length) schema.items = inferSchemaNode(items, options);
      variants.push(schema);
    }
  }

  if (variants.length === 1) return variants[0];
  // A list of plain types reads better than anyOf, but only when nothing else is said.
  if (variants.every((variant) => Object.keys(variant).length === 1)) return { type: variants.map((variant) => variant.type) };
  return { anyOf: variants };
}

/**
 * A JSON Schema inferred from one sample value. Numbers stay unconstrained on purpose: the sample
 * says what the type is, not what the smallest allowed value should be.
 */
export function inferSchema(value, { draft = '2020-12', requireAll = false, allowExtra = true, enums = false, maxEnum = 8 } = {}) {
  const options = { requireAll, allowExtra, enums, maxEnum };
  return { $schema: DRAFT_URIS[draft] ?? DRAFT_URIS['2020-12'], ...inferSchemaNode([value], options) };
}

/** Counts values, objects, arrays and the nesting depth. The root counts as depth 1. */
export function measureJson(value) {
  const result = { values: 0, objects: 0, arrays: 0, depth: 0 };
  const walk = (node, level) => {
    result.values += 1;
    result.depth = Math.max(result.depth, level);
    if (Array.isArray(node)) {
      result.arrays += 1;
      for (const child of node) walk(child, level + 1);
    } else if (node && typeof node === 'object') {
      result.objects += 1;
      for (const child of Object.values(node)) walk(child, level + 1);
    }
  };
  walk(value, 1);
  return result;
}

function parsePath(path) {
  const steps = [];
  let buffer = '';
  let i = 0;
  const pushKey = () => {
    if (!buffer) return;
    steps.push(buffer === '*' ? { wildcard: true } : { key: buffer });
    buffer = '';
  };
  let input = String(path).trim();
  if (input.startsWith('$')) input = input.slice(1);
  if (input.startsWith('.')) input = input.slice(1);
  while (i < input.length) {
    const char = input[i];
    if (char === '.') {
      pushKey();
      i += 1;
    } else if (char === '[') {
      pushKey();
      const end = input.indexOf(']', i);
      if (end < 0) throw new Error('A bracket is not closed.');
      const inner = input.slice(i + 1, end).trim();
      if (!inner) throw new Error('An empty bracket is not a step. Use [0] for the first item or [*] for all items.');
      if (inner === '*') steps.push({ wildcard: true });
      else if (/^\d+$/.test(inner)) steps.push({ index: Number(inner) });
      else if (/^"[^"]*"$/.test(inner) || /^'[^']*'$/.test(inner)) steps.push({ key: inner.slice(1, -1) });
      else steps.push({ key: inner });
      i = end + 1;
    } else {
      buffer += char;
      i += 1;
    }
  }
  pushKey();
  return steps;
}

/**
 * Reads one value from a parsed document. Steps are dots, [number], ["key"] and [*].
 * With a wildcard the result is always an array of matches.
 */
export function readPath(root, path) {
  const steps = parsePath(path);
  let current = [root];
  let wildcard = false;
  for (const step of steps) {
    const next = [];
    for (const node of current) {
      if (step.wildcard) {
        wildcard = true;
        if (Array.isArray(node)) next.push(...node);
        else if (node && typeof node === 'object') next.push(...Object.values(node));
        else throw new Error('A wildcard needs an array or an object at that step.');
      } else if (step.index !== undefined) {
        if (!Array.isArray(node)) throw new Error(`Index ${step.index} is used on a value that is not an array.`);
        if (step.index >= node.length) throw new Error(`Index ${step.index} is past the end of an array with ${node.length} items.`);
        next.push(node[step.index]);
      } else if (node && typeof node === 'object' && !Array.isArray(node)) {
        if (!has(node, step.key)) throw new Error(`The key "${step.key}" is not present at that step.`);
        next.push(node[step.key]);
      } else {
        throw new Error(`The key "${step.key}" is used on a value that is not an object.`);
      }
    }
    current = next;
  }
  return { value: wildcard ? current : current[0], count: current.length, wildcard };
}
