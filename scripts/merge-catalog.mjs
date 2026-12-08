// Builds assets/js/app/catalog-extra.js from the per-tool data files in catalog-src/.
// Every tool added after the original 102 lives in its own file so several people can work at
// once without editing one large array. Run after adding or changing a tool:
//   node scripts/merge-catalog.mjs
//   node scripts/merge-catalog.mjs --check   (validate only, write nothing)
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { fileURLToPath } from 'node:url';
import { CATEGORIES, CORE_TOOLS } from '../assets/js/app/registry.js';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const SRC = join(ROOT, 'catalog-src');
const OUT = join(ROOT, 'assets', 'js', 'app', 'catalog-extra.js');
const checkOnly = process.argv.includes('--check');
const allowMissingModules = process.argv.includes('--allow-missing-modules');
const strictRelated = process.argv.includes('--strict-related');

const emoji = /\p{Emoji_Presentation}/u;
const emDash = /\u2014/;
const errors = [];
const warn = [];
const fail = (slug, message) => errors.push(`${slug}: ${message}`);

const categoryOrder = new Map(CATEGORIES.map((category, index) => [category.slug, index]));
const coreSlugs = new Set(CORE_TOOLS.map((tool) => tool.slug));
const coreNames = new Set(CORE_TOOLS.map((tool) => tool.name.toLowerCase()));

if (!existsSync(SRC)) {
  console.error('catalog-src/ does not exist.');
  process.exit(1);
}

const files = readdirSync(SRC).filter((name) => name.endsWith('.mjs')).sort();
const extras = [];
const seenSlugs = new Set();
const seenNames = new Set();

for (const file of files) {
  const slugFromFile = file.replace(/\.mjs$/, '');
  let data;
  try {
    const module = await import(pathToFileURL(join(SRC, file)).href + `?t=${Date.now()}`);
    data = module.default;
  } catch (error) {
    fail(slugFromFile, `cannot be imported: ${error.message}`);
    continue;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    fail(slugFromFile, 'must default-export an object');
    continue;
  }

  const slug = data.slug || slugFromFile;
  if (slug !== slugFromFile) fail(slugFromFile, `slug "${slug}" must match the file name`);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) fail(slug, 'slug must be lowercase kebab-case');
  if (coreSlugs.has(slug)) fail(slug, 'already exists in the original catalog');
  if (seenSlugs.has(slug)) fail(slug, 'duplicate slug');
  seenSlugs.add(slug);

  const name = typeof data.name === 'string' ? data.name.trim() : '';
  if (!name) fail(slug, 'name is required');
  if (name.toLowerCase() === slug) warn.push(`${slug}: name equals the slug`);
  if (coreNames.has(name.toLowerCase())) fail(slug, `name "${name}" duplicates an existing tool`);
  if (seenNames.has(name.toLowerCase())) fail(slug, `name "${name}" is used twice`);
  seenNames.add(name.toLowerCase());

  const description = typeof data.description === 'string' ? data.description.trim() : '';
  if (!description) fail(slug, 'description is required');
  if (description.length > 160) fail(slug, `description is ${description.length} characters, keep it under 160`);
  if (!description.endsWith('.')) warn.push(`${slug}: description does not end with a period`);

  if (!categoryOrder.has(data.category)) fail(slug, `unknown category "${data.category}"`);

  const keywords = typeof data.keywords === 'string' ? data.keywords.trim() : '';
  if (!keywords) fail(slug, 'keywords are required');

  const about = Array.isArray(data.about) ? data.about : [];
  if (about.length !== 2) fail(slug, 'about must be exactly two paragraphs');
  about.forEach((paragraph, index) => {
    if (typeof paragraph !== 'string' || paragraph.length < 40) fail(slug, `about[${index}] is too short`);
    if (emDash.test(paragraph)) fail(slug, `about[${index}] contains an em dash`);
  });

  for (const [field, value] of [['name', name], ['description', description], ['keywords', keywords], ...about.map((p, i) => [`about[${i}]`, p])]) {
    if (typeof value === 'string' && emoji.test(value)) fail(slug, `${field} contains an emoji`);
    if (typeof value === 'string' && emDash.test(value)) fail(slug, `${field} contains an em dash`);
  }

  if (data.accept != null) {
    if (!Array.isArray(data.accept) || !data.accept.length || data.accept.some((rule) => typeof rule !== 'string' || !rule)) {
      fail(slug, 'accept must be a non-empty array of MIME patterns or extensions');
    }
  }

  const moduleFile = join(ROOT, 'assets', 'js', 'tools', `${data.module || slug}.js`);
  if (!existsSync(moduleFile) && !allowMissingModules) fail(slug, `missing tool module assets/js/tools/${data.module || slug}.js`);

  if (data.related != null) {
    if (!Array.isArray(data.related)) fail(slug, 'related must be an array');
    else {
      for (const related of data.related) {
        if (related === slug) fail(slug, 'related contains the tool itself');
        else if (!coreSlugs.has(related) && !files.includes(`${related}.mjs`)) {
          if (strictRelated) fail(slug, `related slug "${related}" does not exist`);
          else warn.push(`${slug}: related slug "${related}" is not written yet and will be dropped`);
        }
      }
    }
  }

  extras.push({ ...data, slug, name, description, keywords, about });
}

// Related lists are topped up from the same category, then from the rest of the catalog, always
// against the final set so every link points at a real page.
const allSlugs = [...CORE_TOOLS.map((tool) => tool.slug), ...extras.map((tool) => tool.slug)];
const bySlug = new Map([...CORE_TOOLS, ...extras].map((tool) => [tool.slug, tool]));
for (const data of extras) {
  const wanted = (Array.isArray(data.related) ? data.related : []).filter((slug) => slug !== data.slug && allSlugs.includes(slug));
  const same = [...CORE_TOOLS, ...extras]
    .filter((tool) => tool.slug !== data.slug && tool.category === data.category && !wanted.includes(tool.slug))
    .map((tool) => tool.slug);
  const rest = allSlugs.filter((slug) => slug !== data.slug && !wanted.includes(slug) && !same.includes(slug));
  const related = [...new Set([...wanted, ...same, ...rest])].slice(0, Math.max(3, wanted.length));
  data.related = related;
}

extras.sort((a, b) => (categoryOrder.get(a.category) - categoryOrder.get(b.category))
  || a.name.localeCompare(b.name));

const counts = {};
for (const tool of extras) counts[tool.category] = (counts[tool.category] || 0) + 1;

if (errors.length) {
  console.error(`${errors.length} problem${errors.length === 1 ? '' : 's'} in catalog-src/:`);
  for (const message of errors) console.error(`  - ${message}`);
  process.exit(1);
}

const body = extras.map((tool) => {
  const lines = [`  {`, `    slug: ${JSON.stringify(tool.slug)},`, `    name: ${JSON.stringify(tool.name)},`,
    `    category: ${JSON.stringify(tool.category)},`, `    module: ${JSON.stringify(tool.module || tool.slug)},`,
    `    description: ${JSON.stringify(tool.description)},`, `    keywords: ${JSON.stringify(tool.keywords)},`];
  if (tool.accept) lines.push(`    accept: ${JSON.stringify(tool.accept)},`);
  if (tool.text) lines.push(`    text: true,`);
  if (tool.export) lines.push(`    export: ${JSON.stringify(tool.export)},`);
  lines.push('    about: [', ...tool.about.map((paragraph) => `      ${JSON.stringify(paragraph)},`), '    ],');
  lines.push(`    related: ${JSON.stringify(tool.related)},`, '  },');
  return lines.join('\n');
}).join('\n');

const file = `// Generated by scripts/merge-catalog.mjs from catalog-src/*.mjs. Do not edit this file by hand.
// ${extras.length} tools added on top of the original catalog.
export const EXTRA_TOOLS = [
${body}
];
`;

if (!checkOnly) writeFileSync(OUT, file);
console.log(`${extras.length} tools in catalog-src/${checkOnly ? ' (checked only)' : ' merged into assets/js/app/catalog-extra.js'}.`);
console.log(Object.entries(counts).map(([category, count]) => `${category} ${count}`).join(', '));
for (const message of warn) console.warn(`warning: ${message}`);
console.log(`catalog total would be ${CORE_TOOLS.length + extras.length}.`);
