// Checks one tool's data file and module without a browser:
//   node scripts/check-tool.mjs image-border
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { CATEGORIES } from '../assets/js/app/registry.js';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const slug = process.argv[2];
if (!slug) {
  console.error('Usage: node scripts/check-tool.mjs <slug>');
  process.exit(1);
}

const problems = [];
const dataFile = join(ROOT, 'catalog-src', `${slug}.mjs`);
const moduleFile = join(ROOT, 'assets', 'js', 'tools', `${slug}.js`);

if (!existsSync(dataFile)) problems.push(`missing ${dataFile}`);
if (!existsSync(moduleFile)) problems.push(`missing ${moduleFile}`);

let data = null;
if (existsSync(dataFile)) {
  try {
    data = (await import(pathToFileURL(dataFile).href + `?t=${Date.now()}`)).default;
  } catch (error) {
    problems.push(`catalog-src/${slug}.mjs cannot be imported: ${error.message}`);
  }
}

if (data) {
  if (data.slug !== slug) problems.push(`slug "${data.slug}" must equal the file name`);
  if (!data.name) problems.push('name is missing');
  if (!CATEGORIES.some((category) => category.slug === data.category)) problems.push(`unknown category "${data.category}"`);
  if (!data.description) problems.push('description is missing');
  if (!data.keywords) problems.push('keywords are missing');
  if (!Array.isArray(data.about) || data.about.length !== 2) problems.push('about must have two paragraphs');
  else data.about.forEach((paragraph, index) => {
    if (typeof paragraph !== 'string' || paragraph.length < 40) problems.push(`about[${index}] is too short`);
  });
  const text = JSON.stringify(data);
  if (/\u2014/.test(text)) problems.push('contains an em dash');
  if (/\p{Emoji_Presentation}/u.test(text)) problems.push('contains an emoji');
}

if (existsSync(moduleFile)) {
  try {
    execFileSync(process.execPath, ['--check', moduleFile], { stdio: 'pipe' });
  } catch (error) {
    problems.push(`assets/js/tools/${slug}.js does not parse: ${String(error.stderr || error.message).split('\n')[0]}`);
  }
}

if (problems.length) {
  console.error(`${slug}: ${problems.length} problem${problems.length === 1 ? '' : 's'}`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
console.log(`${slug}: ok`);
