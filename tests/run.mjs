import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  CATEGORIES, MOST_USED, QUICK_ACTIONS, SITE, STATIC_PAGES, TOOLS,
  categoryBySlug, isKnownPath, matchesAccept, searchTools, toolBySlug, toolsForFiles, toolsIn,
} from '../assets/js/app/registry.js';
import * as i18n from '../assets/js/app/i18n.js';
import * as render from '../assets/js/app/render.js';
import * as barcode from '../assets/js/lib/barcode.js';
import * as base from '../assets/js/lib/base.js';
import * as codefmt from '../assets/js/lib/codefmt.js';
import * as color from '../assets/js/lib/color.js';
import * as cron from '../assets/js/lib/cron.js';
import * as cryptoLib from '../assets/js/lib/crypto.js';
import * as csv from '../assets/js/lib/csv.js';
import * as enc from '../assets/js/lib/encodings.js';
import * as filekinds from '../assets/js/lib/filekinds.js';
import * as exif from '../assets/js/lib/exif.js';
import * as fin from '../assets/js/lib/finance.js';
import * as fmt from '../assets/js/lib/format.js';
import * as ids from '../assets/js/lib/identifiers.js';
import * as json from '../assets/js/lib/json.js';
import * as latexLib from '../assets/js/lib/latex.js';
import * as openapiLib from '../assets/js/lib/openapi.js';
import * as resumeLib from '../assets/js/lib/resume.js';
import * as network from '../assets/js/lib/network.js';
import * as palette from '../assets/js/lib/palette.js';
import * as random from '../assets/js/lib/random.js';
import * as strength from '../assets/js/lib/strength.js';
import * as text from '../assets/js/lib/text.js';
import * as textExtra from '../assets/js/lib/text-extra.js';
import * as time from '../assets/js/lib/time.js';
import * as units from '../assets/js/lib/units.js';
import * as wav from '../assets/js/lib/wav.js';
import * as xml from '../assets/js/lib/xml.js';
import * as gif from '../assets/js/lib/gif.js';
import * as asn1 from '../assets/js/lib/asn1.js';
import * as calc from '../assets/js/lib/calc.js';
import * as devHelpers from '../assets/js/lib/dev-helpers.js';
import * as mediaDsp from '../assets/js/lib/media-dsp.js';
import * as dataGen from '../assets/js/lib/data-gen.js';
import * as office from '../assets/js/lib/office.js';
import * as qrDecode from '../assets/js/lib/qr-decode.js';
import * as wave3 from '../assets/js/lib/wave3.js';
import * as wave4 from '../assets/js/lib/wave4.js';
import * as studioCore from '../assets/js/lib/studio-core.js';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));

test('csv: detect, parse, serialize and convert', () => {
  assert.equal(csv.detectDelimiter('a;b;c\n1;2;3'), ';');
  assert.equal(csv.detectDelimiter('a\tb\tc\n1\t2\t3'), '\t');
  const parsed = csv.parseCSV('\ufeffname,note\r\n"Ada","hi, ""world"""\r\n\r\n');
  assert.deepEqual(parsed.headers, ['name', 'note']);
  assert.deepEqual(parsed.rows, [['Ada', 'hi, "world"']]);

  // Regression: omitting headers must not prepend an empty header line; null becomes empty string.
  assert.equal(csv.toCSV([['a', null], ['b,c', 'd']]), 'a,\r\n"b,c",d');
  assert.equal(csv.toCSV([['1', '2']], { headers: ['x', 'y'] }), 'x,y\r\n1,2');
  assert.equal(csv.toTSV([['1', '2']], { headers: ['a', 'b'] }), 'a\tb\r\n1\t2');
  assert.deepEqual(csv.transpose([['a', 'b'], ['1', '2']]), [['a', '1'], ['b', '2']]);
  assert.deepEqual(JSON.parse(csv.toJSON([['Ana', '34']], { headers: ['name', 'age'] })), [{ name: 'Ana', age: '34' }]);
  assert.match(csv.toMarkdown([['1', '2']], { headers: ['a', 'b'] }), /\| a \| b \|/);
  assert.match(csv.toHTML([['<a>']], { headers: ['h'] }), /&lt;a&gt;/);
  assert.deepEqual(csv.jsonToTable([{ a: 1 }, { a: 2, b: null }]), { headers: ['a', 'b'], rows: [['1', ''], ['2', '']] });
});

test('units: exact definitions, temperature and binary storage', () => {
  assert.ok(Math.abs(units.convert(1, 'length', 'in', 'mm') - 25.4) < 1e-12);
  assert.equal(units.convert(0, 'temperature', 'c', 'f'), 32);
  assert.equal(units.convert(212, 'temperature', 'f', 'c'), 100);
  assert.equal(units.convert(0, 'temperature', 'c', 'k'), 273.15);
  assert.equal(units.convert(1, 'data', 'kib', 'b'), 1024);
  assert.equal(units.convert(1, 'data', 'kb', 'b'), 1000);
  assert.ok(Number.isNaN(units.convert(1, 'length', 'nope', 'm')));
  assert.ok(units.groupById('length'));
  assert.ok(units.unitById('data', 'mib'));
});

test('json: strict parsing and accurate error locations', () => {
  assert.deepEqual(json.parseJson('\ufeff{"a":[1,true,null,"x\\n"]}'), { a: [1, true, null, 'x\n'] });
  assert.throws(() => json.parseJson('{"a": 1,}'), (err) => {
    assert.ok(err instanceof json.JsonError);
    assert.deepEqual(json.lineColumn(err.index, '{"a": 1,}'), { line: 1, column: 9 });
    return true;
  });
  assert.throws(() => json.parseJson('{\n  "a": 01\n}'), json.JsonError);
  assert.throws(() => json.parseJson('"unterminated'), json.JsonError);
});

test('random: bounds, shuffle, words', () => {
  for (let i = 0; i < 40; i += 1) {
    const n = random.randomInt(7);
    assert.ok(Number.isInteger(n) && n >= 0 && n < 7);
  }
  assert.throws(() => random.randomInt(0), RangeError);
  const str = random.randomString('ab', 25);
  assert.equal(str.length, 25);
  assert.match(str, /^[ab]+$/);
  const src = [1, 2, 3, 4, 5];
  assert.deepEqual(random.shuffle(src).sort((a, b) => a - b), src);
  assert.ok(random.WORDS.length >= 200);
  assert.equal(new Set(random.WORDS).size, random.WORDS.length);
});

test('text: case, slugify, sort, unique, replace, diff, lorem, hashtags', () => {
  assert.equal(text.convertCase('totalOrderAmount', 'snake'), 'total_order_amount');
  assert.equal(text.convertCase("don't stop 3.5 times", 'title'), "Don't Stop 3.5 Times");
  assert.equal(text.convertCase('hello. world 3.5', 'sentence'), 'Hello. World 3.5');
  assert.equal(text.slugify('Café déja vu, part 2!'), 'cafe-deja-vu-part-2');
  assert.deepEqual(text.sortLines('file10\nfile2\nfile9\n', { natural: true }).split('\n'), ['file2', 'file9', 'file10', '']);
  // Regression: uniqueLines applies both trim and ignoreCase together.
  assert.deepEqual(text.uniqueLines('  Alpha \nalpha\n\nBeta', { trim: true, ignoreCase: true, keepBlank: false }), {
    text: '  Alpha \nBeta',
    removed: 2,
  });
  // Regression: plain-text replace preserves literal $& and wholeWord.
  assert.deepEqual(text.replaceText('cat category CAT', 'cat', '$&', { ignoreCase: true, wholeWord: true }), {
    text: '$& category $&',
    count: 2,
  });
  const diff = text.diffLines('a\nb\nc', 'a\nB\nc\nd');
  assert.equal(diff[0].type, 'same');
  assert.ok(diff.some((r) => r.type === 'remove') && diff.some((r) => r.type === 'add'));
  assert.match(text.loremIpsum({ paragraphs: 2, html: true }), /^<p>Lorem ipsum/);
  assert.ok(text.buildHashtags('sourdough bread').includes('#sourdoughBread'));
});

test('encodings: Base64, URL and HTML entities', () => {
  const b64 = enc.encodeBase64('Hello ✓');
  assert.equal(b64, 'SGVsbG8g4pyT');
  assert.deepEqual(enc.decodeBase64(b64), { text: 'Hello ✓', binary: false });
  assert.equal(enc.encodeBase64('?>?>?>?', { urlSafe: true, pad: false }).includes('='), false);
  assert.deepEqual(enc.decodeBase64('//8=').binary, true);
  assert.throws(() => enc.base64ToBytes('abcde'));

  assert.equal(enc.encodeUrl('a b&c=ü'), 'a%20b%26c%3D%C3%BC');
  assert.equal(enc.decodeUrl('a%20b%26c%3D%C3%BC'), 'a b&c=ü');
  assert.throws(() => enc.decodeUrl('a%2'), /%20/);

  assert.equal(enc.escapeHtml('<a href="x">é</a>', { nonAscii: true }), '&lt;a href=&quot;x&quot;&gt;&#233;&lt;/a&gt;');
  assert.equal(enc.unescapeHtml('&copy; &#169; &nbsp;x &unknown; ?a=1&copy=2'), '© © \u00a0x &unknown; ?a=1&copy=2');
});

test('color: parsing, formatting, contrast and harmonies', () => {
  assert.deepEqual(color.parseColor('#f00a'), { r: 255, g: 0, b: 0, a: 0xaa / 255 });
  assert.deepEqual(color.parseColor('rgb(194 65 12 / 50%)'), { r: 194, g: 65, b: 12, a: 0.5 });
  assert.deepEqual(color.parseColor('hsl(210, 100%, 50%)'), { r: 0, g: 127, b: 255, a: 1 });
  assert.equal(color.formatHex(color.parseColor('tomato')), '#ff6347');
  assert.equal(color.parseColor('not-a-color'), null);
  assert.ok(color.contrastRatio(color.parseColor('#000'), color.parseColor('#fff')) > 20.9);
  const h = color.harmonies(color.parseColor('#c2410c'));
  assert.equal(h.analogous.length, 5);
  assert.equal(color.shades(color.parseColor('#c2410c')).length, 5);
});

test('time: instants, difference, durations and all 40 zones', () => {
  assert.equal(time.readInstant('1700000000').source, 'seconds');
  assert.equal(time.readInstant('1700000000123').source, 'milliseconds');
  assert.throws(() => time.readInstant('not a date'));

  const fwd = time.dateDifference(new Date(2024, 0, 15), new Date(2026, 2, 20));
  assert.deepEqual({ y: fwd.years, m: fwd.months, d: fwd.days, neg: fwd.negative }, { y: 2, m: 2, d: 5, neg: false });
  const rev = time.dateDifference(new Date(2026, 2, 20), new Date(2024, 0, 15));
  assert.deepEqual({ y: rev.years, m: rev.months, d: rev.days, neg: rev.negative }, { y: 2, m: 2, d: 5, neg: true });

  assert.equal(time.humanDuration(86400), '1 day');
  assert.equal(time.hms(3723), '1:02:03');
  assert.equal(time.hms(-5), '−00:05');
  assert.equal(time.clockLabel(3723), '1h 2m 3s');
  const zones = time.zoneTimes(new Date('2026-06-15T12:00:00Z'));
  assert.equal(zones.length, 40);
  assert.ok(zones.every((z) => !z.error && /^\d{2}:\d{2}$/.test(z.time)));
});

test('base: integer, fraction and BigInt conversions', () => {
  assert.equal(base.convertNumber('255.5', 10, 16), 'ff.8');
  assert.equal(base.convertNumber('10.0', 10, 16), 'a');
  assert.equal(base.convertNumber('123456789012345678901234567890', 10, 16), '18ee90ff6c373e0ee4e3f0ad2');
  assert.equal(base.convertNumber('-0.0', 10, 2), '0');
  assert.equal(base.groupDigits('11111010', 4), '1111 1010');
  assert.throws(() => base.convertNumber('9', 8, 10));
});

test('finance: percentage, discount, tax, tip, loan, compound and invoice', () => {
  assert.equal(fin.percentOf(15, 200), 30);
  assert.equal(fin.whatPercent(45, 180), 25);
  assert.equal(fin.percentChange(120, 150), 25);
  assert.deepEqual(fin.discount({ price: 80, percent: 25, tax: 10 }), { saved: 20, finalPrice: 60, taxAmount: 6, withTax: 66 });
  assert.deepEqual(fin.tax({ amount: 111, rate: 11, mode: 'remove' }), { net: 100, tax: 11, gross: 111 });
  assert.equal(fin.splitEvenly(100, 3).reduce((a, b) => a + b, 0), 100);

  // Regression: loan schedule reports per-year months & principal accurately across >2 years.
  const l = fin.loan({ amount: 30000, apr: 6, years: 3, months: 6 });
  assert.equal(l.schedule.length, 4);
  assert.deepEqual(l.schedule.map((r) => r.months), [12, 12, 12, 6]);
  const sumPrincipal = fin.round2(l.schedule.reduce((s, r) => s + r.principal, 0));
  assert.ok(Math.abs(sumPrincipal - 30000) < 0.05);

  const c = fin.compound({ principal: 1000, rate: 10, years: 1.5, deposits: 0, compoundPerYear: 12 });
  assert.equal(c.growth.at(-1).year, 1.5);
  assert.deepEqual(fin.invoiceTotals([{ quantity: 2, price: 25 }], { discount: 10, shipping: 5, taxRate: 10 }), {
    subtotal: 50, discount: 5, shipping: 5, tax: 5, total: 55,
  });
});

test('strength, identifiers, wav, palette and format helpers', () => {
  assert.equal(strength.estimateStrength('password').score, 0);
  assert.ok(strength.estimateStrength('correct horse battery staple').score >= 3);
  assert.match(ids.uuidV4(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.match(ids.uuidV7(), /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);

  const hdr = Buffer.from(JSON.stringify({ alg: 'HS256' })).toString('base64url');
  const pld = Buffer.from(JSON.stringify({ sub: '1', exp: 1000 })).toString('base64url');
  const decoded = ids.decodeJwt(`${hdr}.${pld}.sig`);
  assert.equal(decoded.header.alg, 'HS256');
  assert.equal(ids.isExpired(decoded.payload), true);
  assert.match(ids.pem(new Uint8Array([1, 2, 3]), 'TEST'), /-----BEGIN TEST-----/);

  const samples = wav.tone({ frequency: 440, seconds: 0.05, sampleRate: 44100 });
  const buf = wav.encodeWav([samples], 44100);
  assert.equal(buf.byteLength, 44 + samples.length * 2);
  assert.equal(String.fromCharCode(...new Uint8Array(buf.slice(0, 4))), 'RIFF');

  const pal = palette.extractPalette(new Uint8ClampedArray([
    255, 0, 0, 255, 255, 0, 0, 255, 0, 0, 255, 255, 0, 0, 255, 0,
  ]), 3);
  assert.equal(pal.length, 2);
  assert.equal(palette.hexOf(pal[0]), '#ff0000');

  assert.equal(fmt.formatBytes(1536), '1.5 KB');
  assert.equal(fmt.fileStem('dir/photo.png'), 'photo');
  assert.equal(fmt.fileExt('dir/photo.PNG'), 'png');
});

test('catalog, search, module syntax and built HTML pages integrity', () => {
  const slugs = new Set();
  const catSlugs = new Set(CATEGORIES.map((c) => c.slug));
  const emojiPattern = /\p{Emoji_Presentation}/u;

  for (const cat of CATEGORIES) {
    assert.ok(toolsIn(cat.slug).length > 0, `Category "${cat.slug}" should have at least one tool`);
    assert.ok(existsSync(join(ROOT, cat.slug, 'index.html')), `Missing category page ${cat.slug}/index.html`);
  }

  for (const t of TOOLS) {
    assert.ok(!slugs.has(t.slug), `Duplicate slug: ${t.slug}`);
    slugs.add(t.slug);
    assert.ok(catSlugs.has(t.category), `Unknown category "${t.category}" on ${t.slug}`);
    assert.ok(t.name && t.description && t.keywords, `Missing metadata on ${t.slug}`);
    assert.ok(Array.isArray(t.about) && t.about.length === 2 && t.about.every((p) => p.length > 20), `About must be two paragraphs on ${t.slug}`);
    assert.ok(!emojiPattern.test(`${t.name} ${t.description} ${t.about.join(' ')}`), `Emoji found in ${t.slug}`);

    const modFile = join(ROOT, 'assets', 'js', 'tools', `${t.module}.js`);
    assert.ok(existsSync(modFile), `Missing tool module for ${t.slug}: ${modFile}`);
    execFileSync(process.execPath, ['--check', modFile]);

    const htmlFile = join(ROOT, 'tools', t.slug, 'index.html');
    assert.ok(existsSync(htmlFile), `Missing built page for ${t.slug}: ${htmlFile}`);
    const html = readFileSync(htmlFile, 'utf8');
    assert.match(html, new RegExp(`data-tool="${t.slug}"`));
  }

  for (const t of TOOLS) {
    const related = t.related || [];
    assert.equal(new Set(related).size, related.length, `Duplicate related slug on ${t.slug}`);
    for (const rel of related) {
      assert.notEqual(rel, t.slug, `Self-reference in related on ${t.slug}`);
      assert.ok(toolBySlug(rel), `Broken related slug "${rel}" on ${t.slug}`);
    }
  }

  for (const quick of QUICK_ACTIONS) {
    assert.ok(toolBySlug(quick), `Broken QUICK_ACTIONS slug: ${quick}`);
  }
  for (const pop of MOST_USED) {
    assert.ok(toolBySlug(pop), `Broken MOST_USED slug: ${pop}`);
  }
  assert.ok(existsSync(join(ROOT, 'index.html')));
  assert.ok(existsSync(join(ROOT, '404.html')));
  for (const p of STATIC_PAGES) {
    assert.ok(existsSync(join(ROOT, p.path, 'index.html')), `Missing static page ${p.path}`);
  }

  assert.ok(categoryBySlug('design'));
  assert.equal(isKnownPath('/tools/qr-code-generator/'), true);
  assert.equal(isKnownPath('/does-not-exist/'), false);
  assert.ok(searchTools('pdf').some((t) => t.slug === 'pdf-merge'));
  assert.equal(matchesAccept({ name: 'a.png', type: 'image/png' }, ['image/*']), true);
  assert.ok(toolsForFiles([{ name: 'doc.pdf', type: 'application/pdf' }]).some((m) => m.tool.slug === 'pdf-split'));
});

test('file kinds: the accept patterns behind the browse filter', () => {
  const kind = (id) => filekinds.FILE_KINDS.find((item) => item.id === id);
  assert.equal(filekinds.FILE_KINDS.length, 7);
  assert.ok(filekinds.acceptsKind(['image/*'], kind('images')));
  assert.ok(!filekinds.acceptsKind(['.pdf', 'application/pdf'], kind('images')));
  assert.ok(filekinds.acceptsKind(['.pdf', 'application/pdf'], kind('pdf')));
  assert.ok(filekinds.acceptsKind(['.json', 'application/json', 'text/*'], kind('data')));
  assert.ok(filekinds.acceptsKind(['text/*'], kind('text')));
  assert.ok(!filekinds.acceptsKind([], kind('text')));
  assert.ok(filekinds.acceptsKind(['*/*'], kind('audio')));

  const counts = filekinds.kindCounts(TOOLS);
  assert.equal(counts.all, TOOLS.length);
  for (const item of filekinds.FILE_KINDS) assert.ok(counts[item.id] > 0, `no tool opens ${item.id}`);
  assert.ok(counts.images >= 10 && counts.pdf >= 10, 'images and PDF keep their file tools');
  assert.ok(counts.images < TOOLS.length, 'not every tool opens images');

  assert.deepEqual(filekinds.toolKinds(toolBySlug('photo-editor')), ['images']);
  assert.ok(filekinds.toolKinds(toolBySlug('zip-maker')).includes('archives'));
  assert.ok(!filekinds.toolKinds(toolBySlug('word-counter')).includes('pdf'));
});

test('static HTML pages: every anchor href, stylesheet/icon link and script src resolves cleanly', () => {
  const pages = [
    { file: 'index.html', route: '/' },
    { file: '404.html', route: '/deep/nested/404/' },
    ...STATIC_PAGES.map((p) => ({ file: join(p.path, 'index.html'), route: `/${p.path}` })),
    ...CATEGORIES.map((c) => ({ file: join(c.slug, 'index.html'), route: `/${c.slug}/` })),
    ...TOOLS.map((t) => ({ file: join('tools', t.slug, 'index.html'), route: `/tools/${t.slug}/` })),
  ];

  const allowedExternal = new Set([SITE.donateUrl, SITE.linkedinUrl, SITE.githubUrl]);

  for (const { file, route } of pages) {
    const html = readFileSync(join(ROOT, file), 'utf8');
    const base = `http://local${route}`;

    for (const match of html.matchAll(/<a\b[^>]*\shref="([^"]*)"/g)) {
      const target = match[1];
      if (target.startsWith('#') || allowedExternal.has(target)) continue;
      const resolved = new URL(target, base);
      assert.equal(resolved.origin, 'http://local', `External link "${target}" in ${file}`);
      assert.ok(isKnownPath(resolved.pathname), `Broken anchor "${target}" -> "${resolved.pathname}" in ${file}`);
    }
    for (const match of html.matchAll(/<link\b[^>]*\shref="([^"]*)"/g)) {
      const target = match[1];
      if (target.startsWith(`${SITE.origin}/`)) {
        const canonicalPath = new URL(target).pathname;
        assert.ok(isKnownPath(canonicalPath), `Invalid canonical "${target}" in ${file}`);
        continue;
      }
      const resolved = new URL(target, base);
      assert.ok(existsSync(join(ROOT, resolved.pathname.slice(1))), `Missing link asset "${target}" -> "${resolved.pathname}" in ${file}`);
    }
    for (const match of html.matchAll(/<script\b[^>]*\ssrc="([^"]*)"/g)) {
      const target = match[1];
      const resolved = new URL(target, base);
      assert.ok(existsSync(join(ROOT, resolved.pathname.slice(1))), `Missing script asset "${target}" -> "${resolved.pathname}" in ${file}`);
    }
  }
});

test('cron: parsing, POSIX OR rule, descriptions and leap-year next runs', () => {
  assert.match(cron.describeCron('30 8 * * 1-5'), /08:30.*Mon, Tue, Wed, Thu, Fri/);
  const runs = cron.nextCronRuns('0 9 15 * *', { count: 3, from: new Date('2026-01-01T00:00:00Z'), utc: true });
  assert.equal(runs.length, 3);
  assert.deepEqual(runs.map((d) => d.toISOString()), [
    '2026-01-15T09:00:00.000Z',
    '2026-02-15T09:00:00.000Z',
    '2026-03-15T09:00:00.000Z',
  ]);
  const leap = cron.nextCronRuns('0 12 29 2 *', { count: 1, from: new Date('2026-01-01T00:00:00Z'), utc: true });
  assert.equal(leap[0].toISOString(), '2028-02-29T12:00:00.000Z');
  assert.throws(() => cron.parseCron('61 * * * *'));
  assert.throws(() => cron.parseCron('* * *'));
});

test('network: IPv4 CIDR /0 /24 /31 /32 and Unix chmod conversions', () => {
  const c24 = network.parseCidr('192.168.1.42/24');
  assert.equal(c24.network, '192.168.1.0');
  assert.equal(c24.broadcast, '192.168.1.255');
  assert.equal(c24.mask, '255.255.255.0');
  assert.equal(c24.usableHosts, 254);

  const c31 = network.parseCidr('10.0.0.4/31');
  assert.equal(c31.usableHosts, 2);
  assert.equal(c31.firstUsable, '10.0.0.4');
  assert.equal(c31.lastUsable, '10.0.0.5');

  const c0 = network.parseCidr('0.0.0.0/0');
  assert.equal(c0.mask, '0.0.0.0');
  assert.equal(c0.totalHosts, 4294967296);

  const m755 = network.chmodFromOctal('755');
  assert.equal(m755.symbolic, 'rwxr-xr-x');
  assert.deepEqual(network.chmodFromSymbolic('drwxr-xr-x').octal3, '755');
  assert.equal(network.chmodFromOctal('4755').symbolic, 'rwsr-xr-x');
  assert.throws(() => network.chmodFromOctal('888'));
});

test('xml and jsonDiff: roundtrip attributes, entities, CDATA and structural diffs', () => {
  const srcXml = '<catalog shop="main"><item id="1">Tea &amp; Coffee</item><item id="2"><![CDATA[Raw <tag>]]></item></catalog>';
  const asJson = JSON.parse(xml.xmlToJson(srcXml));
  assert.equal(asJson.catalog['@attributes'].shop, 'main');
  assert.equal(asJson.catalog.item[0]['#text'], 'Tea & Coffee');
  assert.equal(asJson.catalog.item[1]['#text'], 'Raw <tag>');
  const backXml = xml.jsonToXml(asJson);
  assert.match(backXml, /<catalog shop="main">/);
  assert.match(backXml, /Tea &amp; Coffee/);
  assert.throws(() => xml.xmlToJson('<a><b></a></b>'));

  const diff = xml.jsonDiff({ a: 1, b: [1, 2], c: 'old' }, { a: 1, b: [1, 3, 4], d: true });
  assert.equal(diff.summary.added, 2);
  assert.equal(diff.summary.removed, 1);
  assert.equal(diff.summary.changed, 1);
});

test('barcode: Code 128B and EAN-13 module encoding and check digits', () => {
  const c128 = barcode.encodeCode128B('ABC-123');
  assert.match(c128.bits, /^[01]+$/);
  // Start (11) + 7 chars (77) + check (11) + stop (13) = 112 modules
  assert.equal(c128.bits.length, 112);
  assert.throws(() => barcode.encodeCode128B(''));
  assert.throws(() => barcode.encodeCode128B('Café'));

  assert.equal(barcode.ean13CheckDigit('590123412345'), '7');
  const ean = barcode.encodeEan13('590123412345');
  assert.equal(ean.text, '5901234123457');
  assert.equal(ean.bits.length, 95);
  assert.throws(() => barcode.encodeEan13('5901234123459'));
});

test('crypto: AES-GCM roundtrip, HMAC RFC 4231 and RFC 6238 TOTP', async () => {
  const cipher = await cryptoLib.encryptTextAesGcm('Secret message', 'correct horse');
  assert.ok(cipher.startsWith('AT1:'));
  assert.equal(await cryptoLib.decryptTextAesGcm(cipher, 'correct horse'), 'Secret message');
  await assert.rejects(() => cryptoLib.decryptTextAesGcm(cipher, 'wrong pass'));

  const hmac = await cryptoLib.computeHmac('Hi There', 'secret', 'SHA-256');
  assert.equal(hmac.hex.length, 64);

  // RFC 6238 ASCII secret "12345678901234567890" -> Base32 GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ at T=59s gives 94287082 (8 digits)
  const rfcSecret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  const totp = await cryptoLib.generateTotp(rfcSecret, { digits: 8, period: 30, algorithm: 'SHA-1', timestamp: 59000 });
  assert.equal(totp.code, '94287082');

  const parsedUri = cryptoLib.parseOtpAuthUri('otpauth://totp/Example:alice@example.com?secret=JBSWY3DPEHPK3PXP&issuer=Example&digits=6');
  assert.equal(parsedUri.secret, 'JBSWY3DPEHPK3PXP');
});

test('exif and file signature: inspect, lossless strip and magic byte detection', () => {
  // Minimal valid JPEG with APP1 EXIF ("Make" = "TestCam") + SOS + scan + EOI
  const tiff = Buffer.concat([
    Buffer.from('49492a0008000000', 'hex'), // II * 0x0008
    Buffer.from('0100', 'hex'), // 1 IFD entry
    Buffer.from('0f01', 'hex'), // tag 0x010f (Make)
    Buffer.from('0200', 'hex'), // ASCII
    Buffer.from('08000000', 'hex'), // count 8
    Buffer.from('1a000000', 'hex'), // offset 26
    Buffer.from('00000000', 'hex'), // next IFD
    Buffer.from('TestCam\0', 'ascii'),
  ]);
  const app1Len = 2 + 6 + tiff.length;
  const app1Header = Buffer.from([0xff, 0xe1, (app1Len >> 8) & 255, app1Len & 255, ...Buffer.from('Exif\0\0', 'ascii')]);
  const soi = Buffer.from([0xff, 0xd8]);
  const scan = Buffer.from([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0xaa, 0xbb, 0xff, 0xd9]);
  const jpegBytes = new Uint8Array(Buffer.concat([soi, app1Header, tiff, scan]));

  const inspected = exif.inspectImageMetadata(jpegBytes);
  assert.equal(inspected.format, 'JPEG');
  assert.ok(inspected.fields.some((f) => f.key === 'Camera make' && f.value === 'TestCam'));

  const stripped = exif.stripImageMetadata(jpegBytes);
  assert.equal(stripped.stripped, 1);
  assert.equal(exif.inspectImageMetadata(stripped.bytes).fields.length, 0);

  const sig = exif.detectFileSignature(new Uint8Array(Buffer.from('%PDF-1.7\n')), 'fake.png');
  assert.equal(sig.mime, 'application/pdf');
  assert.equal(sig.extensionMismatch, true);
});

test('codefmt and textExtra: SQL, Markdown table, Morse, extractors and ICO builder', () => {
  const formatted = codefmt.formatSql('select id, name from users where active = true;');
  assert.match(formatted, /SELECT id,\n  name\nFROM users/);
  assert.equal(codefmt.minifySql('SELECT  a,  b  FROM  t -- comment\nWHERE x=1'), 'SELECT a,b FROM t WHERE x=1');

  const md = codefmt.buildMarkdownTable(['Col A', 'Num'], [['hi|there', '42']], ['left', 'right']);
  assert.match(md, /hi\\|there/);
  assert.match(md, /---:/);

  const morse = textExtra.encodeMorse('Hello 2026');
  assert.equal(textExtra.decodeMorse(morse), 'HELLO 2026');
  assert.match(textExtra.toNatoPhonetic('SOS'), /Sierra Oscar Sierra/);
  assert.deepEqual(textExtra.extractPatterns('a@b.com x a@b.com c@d.org', 'emails', { unique: true, sort: true }), ['a@b.com', 'c@d.org']);

  const ico = textExtra.buildIcoFromPngs([{ size: 16, bytes: new Uint8Array([137, 80, 78, 71]) }]);
  assert.equal(ico[2], 1);
  assert.equal(ico[4], 1);
  assert.equal(ico[6], 16);
});

test('i18n, manifest and no-em-dash hygiene audit', () => {
  assert.equal(i18n.t('en', 'navHome'), 'Home');
  assert.equal(i18n.t('id', 'navHome'), 'Beranda');
  for (const cat of CATEGORIES) {
    assert.ok(i18n.catName('id', cat.slug, ''), `Missing Indonesian category name for ${cat.slug}`);
  }

  const manifest = JSON.parse(readFileSync(join(ROOT, 'manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.name, 'GETtheTOOLS');
  assert.ok(manifest.icons.every((ic) => existsSync(join(ROOT, ic.src.replace(/^\//, '')))));
  assert.ok(existsSync(join(ROOT, 'sw.js')));

  const homeSidebar = render.sidebarHTML({ root: '', active: 'home', lang: 'en' });
  assert.match(homeSidebar, /id="app-sidebar"/);
  assert.match(homeSidebar, /data-action="collapse-sidebar"/);
  assert.match(homeSidebar, /GET<\/span><span class="brand__mid">the<\/span><span class="brand__mark">TOOLS/);
  const toolSidebar = render.sidebarHTML({ root: '../../', active: 'browse', activeCategory: 'pdf', activeTool: 'pdf-split', lang: 'id' });
  assert.match(toolSidebar, /data-cat="pdf"[^>]*aria-current|aria-expanded="true"/);
  assert.match(toolSidebar, /data-tool-link="pdf-split"[^>]*aria-current="page"/);

  const scanDirs = [join(ROOT, 'assets', 'js'), join(ROOT, 'scripts')];
  const files = [];
  const walk = (dir) => {
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, ent.name);
      if (ent.isDirectory()) walk(p);
      else if (/\.(js|mjs)$/.test(ent.name)) files.push(p);
    }
  };
  scanDirs.forEach(walk);
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    assert.ok(!src.includes('\u2014'), `Em dash found in ${f}`);
    const norm = f.replace(/\\/g, '/');
    if (!norm.includes('/assets/js/vendor/')) {
      assert.ok(!/\beval\s*\(|new\s+Function\s*\(/.test(src), `Unsafe dynamic code eval/Function found in ${f}`);
    }
  }
  for (const asset of ['robots.txt', 'sitemap.xml', 'favicon.ico', 'apple-touch-icon.png', 'assets/og-card.png', 'assets/icons/icon-192.png', 'assets/icons/icon-512.png', 'assets/icons/icon-maskable-512.png', 'assets/vendor/katex/katex.min.js', 'assets/vendor/katex/katex.min.css']) {
    assert.ok(existsSync(join(ROOT, asset)), `Missing required SEO/PWA asset: ${asset}`);
  }
});

test('gif: encode and decode animated GIF89a roundtrip', () => {
  const f1 = new Uint8ClampedArray(4 * 4 * 4);
  const f2 = new Uint8ClampedArray(4 * 4 * 4);
  for (let i = 0; i < 16; i += 1) {
    f1.set([255, 0, 0, 255], i * 4);
    f2.set([0, 0, 255, 255], i * 4);
  }
  const encoded = gif.encodeAnimatedGif([{ rgba: f1, delayMs: 120 }, { rgba: f2, delayMs: 180 }], { width: 4, height: 4 });
  assert.equal(String.fromCharCode(...encoded.subarray(0, 6)), 'GIF89a');
  const decoded = gif.parseGifFrames(encoded);
  assert.equal(decoded.width, 4);
  assert.equal(decoded.height, 4);
  assert.equal(decoded.frames.length, 2);
  assert.equal(decoded.frames[0].rgba[0], 255);
  assert.equal(decoded.frames[1].rgba[2], 255);
});

test('asn1: parse PEM public key / DER tree offline', async () => {
  const { publicKey } = await import('node:crypto').then((c) => c.generateKeyPairSync('ec', { namedCurve: 'prime256v1' }));
  const pemText = publicKey.export({ format: 'pem', type: 'spki' });
  const blocks = asn1.parsePemBlocks(pemText);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].label, 'PUBLIC KEY');
  const info = asn1.inspectDerCertificate(blocks[0].bytes, blocks[0].label);
  assert.match(info.keyAlgorithm, /ECDSA.*P-256/);
});

test('calc: expression parser, fractions, primes, quadratic, roman and finance', () => {
  assert.equal(calc.evaluateExpression('2 + 3 * (4^2 - 6) + sin(30) * 2', { deg: true }), 33);
  assert.equal(calc.evaluateExpression('5! / nCr(5, 2)'), 12);
  assert.throws(() => calc.evaluateExpression('1 / 0'));

  const frac = calc.fractionArithmetic(1, 3, '+', 1, 6);
  assert.equal(frac.num, 1);
  assert.equal(frac.den, 2);

  assert.equal(calc.isPrime(97), true);
  assert.deepEqual(calc.primeFactors(360), [2, 2, 2, 3, 3, 5]);
  assert.equal(calc.gcd(48, 18), 6);
  assert.equal(calc.lcm(12, 18), 36);
  assert.deepEqual(calc.solveQuadratic(1, -5, 6).roots, [3, 2]);
  assert.equal(calc.toRoman(2026).roman, 'MMXXVI');
  assert.equal(calc.fromRoman('MCMXCIV'), 1994);
  assert.ok(calc.sipFutureValue({ monthly: 100, annualRatePct: 12, years: 1 }).futureValue > 1200);
});

test('devHelpers: flatten, ts, sql, ini, semver, ipv6, html/xml format, cipher and csp', () => {
  const flat = devHelpers.flattenJson({ a: { b: [1, 2] }, c: true });
  assert.deepEqual(flat, { 'a.b.0': 1, 'a.b.1': 2, c: true });
  assert.deepEqual(devHelpers.unflattenJson(flat), { a: { b: [1, 2] }, c: true });

  const ts = devHelpers.jsonToTypeScript({ id: 1, tags: ['a'] }, 'User');
  assert.match(ts, /export interface User/);
  assert.match(ts, /tags: string\[\]/);

  const sql = devHelpers.rowsToSql({ table: 'users', headers: ['id', 'name'], rows: [[1, "O'Hara"]] });
  assert.match(sql, /'O''Hara'/);

  const ini = devHelpers.parseIniEnv('PORT=8080\n[db]\nhost = localhost');
  assert.equal(ini.PORT, 8080);
  assert.equal(ini.db.host, 'localhost');

  assert.equal(devHelpers.bumpSemver('1.2.3', 'minor'), '1.3.0');
  assert.equal(devHelpers.satisfiesSemverRange('1.4.2', '^1.2.0'), true);
  assert.equal(devHelpers.satisfiesSemverRange('2.0.0', '^1.2.0'), false);

  const v6 = devHelpers.ipv6Summary('2001:0db8:0000:0000:0000:0000:0000:0001/64');
  assert.equal(v6.compressed, '2001:db8::1');
  assert.equal(v6.network, '2001:db8::');

  assert.match(devHelpers.formatXmlString('<a><b>1</b></a>'), /  <b>1<\/b>/);
  assert.match(devHelpers.formatHtmlString('<div><p>hi</p></div>'), /  <p>\n    hi\n  <\/p>/);
  assert.equal(devHelpers.caesarCipher('Hello', 13), 'Uryyb');
  assert.equal(devHelpers.fromUnicodeEscapes(devHelpers.toUnicodeEscapes('Halo 🌟')), 'Halo 🌟');
  assert.equal(devHelpers.hexToUtf8(devHelpers.utf8ToHex('GETtheTOOLS')), 'GETtheTOOLS');
  assert.equal(devHelpers.binaryToUtf8(devHelpers.utf8ToBinary('OK')), 'OK');
  assert.ok(devHelpers.auditCsp(devHelpers.parseCsp("script-src 'unsafe-inline' *")).length >= 2);
});

test('mediaDsp and dataGen: fft, audio processing, mock data, htmlToMarkdown, redactor and threads', () => {
  const N = 64;
  const re = new Float32Array(N);
  const im = new Float32Array(N);
  for (let i = 0; i < N; i += 1) re[i] = Math.sin((2 * Math.PI * 5 * i) / N);
  mediaDsp.fftInPlace(re, im);
  const mag5 = Math.hypot(re[5], im[5]);
  assert.ok(mag5 > 25);

  const mono = mediaDsp.processAudioChannels([new Float32Array([0.1, 0.2]), new Float32Array([0.3, 0.4])], 44100, { channelMode: 'mono', normalizeDb: 0 });
  assert.equal(mono.length, 1);
  assert.ok(Math.abs(mono[0][1] - 1) < 1e-5);
  assert.ok(mediaDsp.synthDtmfSequence('12*#')[0].length > 1000);

  const mock = dataGen.generateMockDataset([{ name: 'id', type: 'id' }, { name: 'email', type: 'email' }], 3, 99);
  assert.equal(mock.length, 3);
  assert.match(mock[0].email, /@example\.com$/);
  assert.match(dataGen.htmlToMarkdown('<h1>Hi</h1><p><strong>A</strong></p>'), /# Hi[\s\S]*\*\*A\*\*/);
  assert.equal(dataGen.redactPiiText('Contact me@x.com now').text, 'Contact [EMAIL] now');
  assert.equal(dataGen.repeatedPhrases('red blue green red blue green')[0].count, 2);
  assert.equal(dataGen.splitSocialThread('word '.repeat(70), 120).length >= 3, true);
  assert.equal(dataGen.fancyToPlainAscii(dataGen.transformExtraFancy('Hello', 'sansItalic')), 'Hello');
});

test('office: parseDocxXml, parsePptxSlideXml and pdfPageTextToHtml', () => {
  const docx = '<w:document><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Summary</w:t></w:r></w:p><w:p><w:pPr><w:numPr/></w:pPr><w:r><w:t>Item &amp; detail</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>A</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>B</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>';
  const blocks = office.parseDocxXml(docx);
  assert.equal(blocks.length, 3);
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[0].level, 1);
  assert.equal(blocks[1].type, 'bullet');
  assert.equal(blocks[1].text, 'Item & detail');
  assert.deepEqual(blocks[2].rows, [['A', 'B']]);

  const slide = '<p:sld><p:cSld><p:spTree><p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>Slide Heading</a:t></a:r></a:p></p:txBody></p:sp><p:sp><p:nvSpPr><p:nvPr/></p:nvSpPr><p:txBody><a:p><a:pPr lvl="1"/><a:r><a:t>Sub point</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>';
  const sl = office.parsePptxSlideXml(slide);
  assert.equal(sl.title, 'Slide Heading');
  assert.equal(sl.paragraphs[0].text, 'Sub point');
  assert.equal(sl.paragraphs[0].level, 1);

  const html = office.pdfPageTextToHtml([{
    pageNum: 1,
    items: [
      { str: 'Report Title', x: 50, y: 720, height: 22 },
      { str: 'Body copy <safe>', x: 50, y: 680, height: 12 },
    ],
  }], 'Test & Title');
  assert.match(html.bodyHtml, /<h2>Report Title<\/h2>/);
  assert.match(html.bodyHtml, /&lt;safe&gt;/);
  assert.match(html.fullHtml, /Test &amp; Title/);
});

test('qrDecode: roundtrip pure-JS ISO 18004 matrix & image decoder with RS correction', () => {
  const vendorCode = readFileSync(join(ROOT, 'assets', 'vendor', 'qrcode.js'), 'utf8');
  const mod = { exports: {} };
  new Function('module', 'exports', vendorCode)(mod, mod.exports);
  const qrcode = mod.exports;

  for (const payload of ['1234567890', 'HELLO WORLD 42', 'https://getthetools.local/offline?v=3&n=ok']) {
    const qr = qrcode(0, 'M');
    qr.addData(payload);
    qr.make();
    const n = qr.getModuleCount();
    const mat = Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => (qr.isDark(r, c) ? 1 : 0)));
    const decoded = qrDecode.decodeQrMatrix(mat);
    assert.equal(decoded.text, payload);

    // Paint onto RGBA buffer with quiet zone & scaling to test full optical finder + sampler path.
    const cell = 6;
    const quiet = 4;
    const sizePx = (n + quiet * 2) * cell;
    const rgba = new Uint8ClampedArray(sizePx * sizePx * 4);
    rgba.fill(255);
    for (let y = 0; y < sizePx; y += 1) {
      for (let x = 0; x < sizePx; x += 1) {
        const mr = Math.floor(y / cell) - quiet;
        const mc = Math.floor(x / cell) - quiet;
        const dark = mr >= 0 && mr < n && mc >= 0 && mc < n && qr.isDark(mr, mc);
        if (dark) {
          const idx = (y * sizePx + x) * 4;
          rgba[idx] = rgba[idx + 1] = rgba[idx + 2] = 0;
        }
      }
    }
    const imgDecoded = qrDecode.decodeQrImageData(rgba, sizePx, sizePx);
    assert.ok(imgDecoded, `Failed to locate QR in image for: ${payload}`);
    assert.equal(imgDecoded.text, payload);
  }
});

test('wave3: wsola, stats, mortgage, urlCleaner, ua, github, commit, whitespace, quotes and markdownToc', () => {
  const sr = 8000;
  const src = Float32Array.from({ length: sr }, (_, i) => Math.sin((2 * Math.PI * 220 * i) / sr));
  const fast = wave3.wsolaTimeScale(src, 1.5, sr);
  assert.ok(fast.length < src.length * 0.72 && fast.length > src.length * 0.6);
  const shifted = wave3.pitchShiftWsola(src, 4, sr);
  assert.equal(shifted.length, src.length);

  const st = wave3.computeStatistics([10, 12, 12, 13, 14, 15, 50]);
  assert.equal(st.count, 7);
  assert.equal(st.median, 13);
  assert.deepEqual(st.modes, [12]);
  assert.deepEqual(st.outliers, [50]);

  const mort = wave3.mortgagePlan({ homePrice: 300000, downPaymentPct: 20, apr: 6, years: 30, extraMonthly: 250 });
  assert.ok(mort.interestSaved > 20000 && mort.monthsSaved > 40);

  const urlClean = wave3.cleanTrackingUrl('https://site.org/p?utm_source=x&fbclid=1&id=9');
  assert.equal(urlClean.cleaned, 'https://site.org/p?id=9');
  assert.equal(urlClean.removed.length, 2);

  const ua = wave3.parseUserAgentString('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36');
  assert.equal(ua.browser, 'Google Chrome');
  assert.equal(ua.os, 'Windows 10/11');

  const gh = wave3.parseGitHubUrl('https://github.com/nodejs/node/blob/main/package.json');
  assert.equal(gh.owner, 'nodejs');
  assert.equal(gh.rawUrl, 'https://raw.githubusercontent.com/nodejs/node/main/package.json');

  const msg = wave3.formatConventionalCommit({ type: 'feat', scope: 'ui', breaking: true, description: 'new sheet' });
  assert.match(msg, /^feat\(ui\)!: new sheet/);
  assert.equal(wave3.buildGitBranchName({ type: 'fix', ticket: 'ENG-9', summary: 'Fix Header Glitch' }), 'fix/ENG-9-fix-header-glitch');

  const ws = wave3.inspectWhitespaceChars('a\u00A0b\u200B');
  assert.equal(ws.counts.nbsp, 1);
  assert.equal(ws.counts.zeroWidth, 1);
  assert.equal(wave3.stripInvisibleChars('a\u00A0b\u200B'), 'a b');

  assert.equal(wave3.convertSmartQuotes('\u201CHi\u201D \u2014 x\u2026', { mode: 'straighten', dashes: true, ellipsis: true }), '"Hi" -- x...');
  assert.equal(wave3.toggleLineNumbers('a\nb', { start: 1 }), '1. a\n2. b');

  const toc = wave3.buildMarkdownTocAndLinks('# Title\n### Skipped\n[Doc](/doc)\n![Alt](/img.png)');
  assert.match(toc.toc, /- \[Title\]\(#title\)/);
  assert.equal(toc.links.length, 1);
  assert.equal(toc.images.length, 1);
  assert.equal(toc.warnings.length, 1);
});

test('wave4: ipv4 split/range/formats, upcA, ascii/octal/codepoints, words, business days, iso week, savings, weighted avg, sqlIn, snippets, factorial', () => {
  const subs = wave4.splitSubnetCidr('10.0.0.0/24', 26);
  assert.equal(subs.length, 4);
  assert.equal(subs[1].cidr, '10.0.0.64/26');
  assert.equal(subs[1].hosts, 62);

  const cidrs = wave4.ipRangeToCidrs('192.168.1.0', '192.168.1.255');
  assert.deepEqual(cidrs.map((c) => c.cidr), ['192.168.1.0/24']);

  const fmts = wave4.ipv4AllFormats('192.168.1.1');
  assert.equal(fmts.integer, '3232235777');
  assert.equal(fmts.hex, '0xC0A80101');
  assert.equal(wave4.ipv4AllFormats(fmts.integer).dotted, '192.168.1.1');

  assert.equal(wave4.decodeAsciiCodes(wave4.encodeAsciiCodes('AB!')), 'AB!');
  assert.equal(wave4.decodeOctalBytes(wave4.encodeOctalBytes('Hi')), 'Hi');
  assert.equal(wave4.decodeCodePoints(wave4.encodeCodePoints('A🌟')), 'A🌟');

  const upc = wave4.encodeUpcA('03600029145');
  assert.equal(upc.digits, '036000291452');
  assert.equal(upc.bits.length, 95);

  assert.equal(wave4.numberToEnglishWords('1205'), 'one thousand two hundred five');
  assert.equal(wave4.numberToIndonesianWords('2500'), 'dua ribu lima ratus');
  assert.equal(wave4.weightedAverageCalc([{ value: 80, weight: 2 }, { value: 95, weight: 3 }]).weightedAvg, 89);
  assert.ok(wave4.savingsGoalMonths({ goal: 10000, initial: 1000, monthly: 500, annualRatePct: 6 }).months < 20);

  const wd = wave4.workingDaysBetween('2026-12-07', '2026-12-11', '2026-12-09');
  assert.equal(wd.workingDays, 4);
  assert.equal(wave4.addDaysToIso('2026-12-11', 1, true).iso, '2026-12-14');
  assert.equal(wave4.isoWeekInfo('2026-01-01').isoWeek, 1);

  assert.equal(wave4.sqlInClause('101\n102\nabc\n101'), "IN (101, 102, 'abc')");
  const snips = wave4.buildRequestSnippets({ method: 'POST', url: 'https://a.test/x', headers: [['Accept', 'application/json']], body: '{"ok":true}' });
  assert.match(snips.curl, /curl -X POST/);
  assert.match(snips.fetch, /await fetch/);
  assert.match(snips.axios, /axios\(/);
  assert.match(snips.httpie, /http POST/);
  assert.equal(wave4.factorialBigInt(20).exact, '2432902008176640000');
});

test('studioCore: adjustments, filters, pixelation, aspect fitting and layer geometry', () => {
  assert.equal(studioCore.isDefaultAdjustments(studioCore.DEFAULT_ADJUSTMENTS), true);
  assert.equal(studioCore.PHOTO_FILTERS.length, 12);

  const px = new Uint8ClampedArray([
    100, 120, 140, 255, 200, 150, 80, 255,
    40, 80, 120, 255, 220, 220, 220, 255,
  ]);
  const copy = new Uint8ClampedArray(px);
  studioCore.processPhotoPixels(copy, 2, 2, { ...studioCore.DEFAULT_ADJUSTMENTS, brightness: 20 }, 'noir', 100);
  // Noir applies monochrome so R, G, B equalize on every non-transparent pixel.
  assert.equal(copy[0], copy[1]);
  assert.equal(copy[1], copy[2]);
  assert.ok(copy[4] === copy[5] && copy[5] === copy[6]);

  const pix = new Uint8ClampedArray(4 * 4 * 4);
  for (let i = 0; i < 16; i += 1) {
    pix.set(i % 2 === 0 ? [20, 20, 20, 255] : [220, 220, 220, 255], i * 4);
  }
  studioCore.pixelateRgbaRegion(pix, 4, 4, 0, 0, 4, 4, 4);
  assert.equal(pix[0], pix[4]);
  assert.equal(pix[0], 120);

  assert.deepEqual(studioCore.fitCanvasAspect(800, 400, '1:1'), { width: 800, height: 800 });
  assert.deepEqual(studioCore.fitCanvasAspect(400, 800, '16:9'), { width: 1422, height: 800 });

  const arrow = { id: 'a1', type: 'arrow', x1: 10, y1: 10, x2: 110, y2: 10, width: 6 };
  assert.equal(studioCore.hitTestLayer(arrow, 60, 12), true);
  assert.equal(studioCore.hitTestLayer(arrow, 60, 45), false);
  const movedArrow = studioCore.translateLayer(arrow, 15, 20);
  assert.deepEqual({ x1: movedArrow.x1, y1: movedArrow.y1, x2: movedArrow.x2, y2: movedArrow.y2 }, { x1: 25, y1: 30, x2: 125, y2: 30 });

  const step = { id: 's1', type: 'step', x: 100, y: 100, stepNum: 1, radius: 18 };
  assert.equal(studioCore.hitTestLayer(step, 108, 104), true);
  assert.equal(studioCore.hitTestLayer(step, 150, 100), false);
  assert.equal(studioCore.hitTestHandle(step, 118, 118, 8), 'se');
  const resizedStep = studioCore.resizeLayerByHandle(step, 'se', 130, 100);
  assert.equal(resizedStep.radius, 30);

  const box = { id: 'b1', type: 'rect', x: 50, y: 60, w: 120, h: 80 };
  assert.equal(studioCore.hitTestHandle(box, 170, 140, 8), 'se');
  const resizedBox = studioCore.resizeLayerByHandle(box, 'nw', 30, 40);
  assert.deepEqual({ x: resizedBox.x, y: resizedBox.y, w: resizedBox.w, h: resizedBox.h }, { x: 30, y: 40, w: 140, h: 100 });
});

test('latex: templates, BibTeX citations, outline, macros, diagnostics and compilation', () => {
  assert.equal(latexLib.LATEX_TEMPLATES.length, 7);
  assert.equal(latexLib.SYMBOL_GROUPS.length, 3);

  const bib = latexLib.parseBibEntries('@article{einstein1905, author={Einstein, Albert}, title={Electrodynamics}, year={1905}}');
  assert.equal(bib.get('einstein1905').fields.year, '1905');

  const sampleFiles = {
    'main.tex': `\\documentclass{article}
\\newcommand{\\R}{\\mathbb{R}}
\\title{Test Paper}
\\author{Tester}
\\begin{document}
\\maketitle
\\section{Intro}
See \\cite{einstein1905} and $x \\in \\R$.
\\begin{equation}
a^2 + b^2 = c^2 \\label{eq:pyth}
\\end{equation}
Ref Equation \\eqref{eq:pyth}.
\\bibliography{refs}
\\end{document}`,
    'refs.bib': '@article{einstein1905, author={Einstein}, title={Relativity}, year={1905}}',
  };
  const compiled = latexLib.compileLatexProject(sampleFiles, 'main.tex');
  assert.equal(compiled.meta.title, 'Test Paper');
  assert.equal(compiled.diagnostics.errors.length, 0);
  assert.equal(compiled.diagnostics.warnings.length, 0);
  assert.equal(compiled.outline[0].title, 'Intro');
  assert.equal(compiled.labels.get('eq:pyth'), '1');
  assert.equal(compiled.citeMap.get('einstein1905'), 1);
  assert.equal(compiled.bibList.length, 1);

  const broken = latexLib.compileLatexProject({ 'main.tex': '\\begin{document}\n\\begin{itemize}\nUnclosed $math' });
  assert.ok(broken.diagnostics.errors.length >= 2);

  // Resume / Beamer / tabularx / thebibliography extensions
  const cv = latexLib.compileLatexProject({
    'main.tex': `\\documentclass{resume}
\\name{Jane Doe}
\\begin{document}
\\begin{rSection}{Experience}
\\begin{rSubsection}{Acme}{2024}{Engineer}{Jakarta}
\\item Built local tools.
\\end{rSubsection}
\\end{rSection}
\\end{document}`,
  });
  assert.equal(cv.meta.title, 'Jane Doe');
  assert.equal(cv.outline[0].title, 'Experience');
  assert.equal(cv.diagnostics.errors.length, 0);

  const beamer = latexLib.compileLatexProject({
    'main.tex': `\\documentclass{beamer}
\\begin{document}
\\begin{frame}[fragile]
\\frametitle{Code Slide}
\\begin{latexcode}
$x = 1$
\\end{latexcode}
\\end{frame}
\\end{document}`,
  });
  assert.equal(beamer.pages.length, 1);
  assert.equal(beamer.diagnostics.errors.length, 0);

  const voltIdx = JSON.parse(readFileSync(join(ROOT, 'assets/vendor/latex-templates/index.json'), 'utf8'));
  assert.equal(voltIdx.count, 917);
  assert.equal(voltIdx.categories.length, 23);
  assert.equal(voltIdx.items.length, 917);
  for (const sample of voltIdx.items.slice(0, 10)) {
    assert.ok(existsSync(join(ROOT, `assets/vendor/latex-templates/packs/${sample.slug}.json`)));
  }
});

test('openapi & resume libs: spec analysis, ref resolution, codegen, ATS score and LaTeX export', async () => {
  const yamlMod = await import('../assets/vendor/js-yaml.mjs');
  const parsed = yamlMod.load(openapiLib.SAMPLE_OPENAPI_YAML);
  const res = openapiLib.analyzeOpenApi(parsed);
  assert.equal(res.valid, true);
  assert.equal(res.endpoints.length, 4);
  assert.ok('Order' in res.schemas);

  const postEp = res.endpoints.find((e) => e.method === 'POST' && e.path === '/orders');
  assert.ok(postEp);
  assert.match(openapiLib.generateCurlSnippet(res.baseUrl, postEp), /curl -X POST/);
  assert.match(openapiLib.generateFetchSnippet(res.baseUrl, postEp), /fetch\('/);
  assert.match(openapiLib.generatePythonSnippet(res.baseUrl, postEp), /requests\.post/);
  const ts = openapiLib.generateTypeScriptTypes(parsed, res.schemas);
  assert.match(ts, /export interface Order/);
  assert.match(ts, /export interface CreateOrderInput/);

  const brokenSpec = openapiLib.analyzeOpenApi({
    openapi: '3.0.3',
    info: { title: 'Broken' },
    paths: { '/x': { get: { responses: { '200': { description: 'ok', content: { 'application/json': { schema: { $ref: '#/components/schemas/Missing' } } } } } } } },
  });
  assert.equal(brokenSpec.valid, false);
  assert.ok(brokenSpec.issues.some((i) => i.message.includes('Missing')));

  const cv = resumeLib.createDefaultResume();
  const ats = resumeLib.analyzeAtsReadiness(cv);
  assert.equal(ats.score, 100);
  const tex = resumeLib.resumeToLatex(cv);
  assert.match(tex, /\\documentclass\[11pt\]\{article\}/);
  assert.match(tex, /\\section\*\{Experience\}/);
  const compiledCv = latexLib.compileLatexProject({ 'main.tex': tex });
  assert.equal(compiledCv.diagnostics.errors.length, 0);

  for (const rel of [
    'assets/vendor/mermaid/mermaid.min.js',
    'assets/vendor/sqljs/sql-wasm.js',
    'assets/vendor/sqljs/sql-wasm.wasm',
    'assets/vendor/xlsx/xlsx.full.min.js',
    'assets/vendor/tesseract/tesseract.min.js',
    'assets/vendor/tesseract/worker.min.js',
    'assets/vendor/tesseract/tesseract-core-lstm.wasm.js',
    'assets/vendor/tesseract/lang/eng.traineddata.gz',
    'assets/vendor/tesseract/lang/ind.traineddata.gz',
    'assets/vendor/openpgp/openpgp.min.mjs',
  ]) {
    assert.ok(existsSync(join(ROOT, rel)), `Missing vendor runtime: ${rel}`);
  }
});

test('wave 2 flagship libs: graphmath, erd, slides, mesh3d, epub, geo, and planner', async () => {
  const gm = await import('../assets/js/lib/graphmath.js');
  const expr = gm.compileMathExpression('2x^2 - 8');
  assert.equal(expr.evaluate({ x: 3 }), 10);
  const roots = gm.findRoots((x) => expr.evaluate({ x }), -5, 5);
  assert.equal(roots.length, 2);
  assert.ok(Math.abs(roots[0] + 2) < 1e-3 && Math.abs(roots[1] - 2) < 1e-3);
  assert.ok(Math.abs(gm.numericDerivative((x) => x * x, 3) - 6) < 1e-4);
  assert.ok(Math.abs(gm.simpsonIntegral((x) => x * x, 0, 3) - 9) < 1e-4);
  const A = gm.parseMatrixText('4 7\n2 6');
  assert.ok(Math.abs(gm.matrixDeterminant(A) - 10) < 1e-6);
  const invA = gm.matrixInverse(A);
  const prod = gm.matrixMultiply(A, invA);
  assert.ok(Math.abs(prod[0][0] - 1) < 1e-6 && Math.abs(prod[1][1] - 1) < 1e-6);

  const erd = await import('../assets/js/lib/erd.js');
  const sch = erd.parseSchema(erd.SAMPLE_DBML);
  assert.equal(sch.tables.length, 4);
  assert.equal(sch.refs.length, 5);
  const ddl = erd.emitSqlDdl(sch, 'postgres');
  assert.match(ddl, /CREATE TABLE "users"/);
  const sqlParsed = erd.parseSchema(ddl);
  assert.equal(sqlParsed.tables.length, 4);
  assert.match(erd.renderErdSvg(erd.layoutSchema(sch.tables), sch.refs), /<svg /);

  const sl = await import('../assets/js/lib/slides.js');
  const deck = sl.parseSlideDeck(sl.SAMPLE_DECK);
  assert.equal(deck.slides.length, 4);
  assert.ok(deck.slides[0].notes.includes('45 seconds'));
  assert.match(sl.buildStandaloneDeckHtml({ title: 'T', themeKey: 'obsidian', renderedSlides: ['<h1>Hi</h1>'] }), /<!DOCTYPE html>/);

  const m3 = await import('../assets/js/lib/mesh3d.js');
  const cube = m3.createSampleMesh('cube');
  assert.equal(cube.triangles, 12);
  assert.ok(Math.abs(cube.volume - 8000) < 1e-2);
  assert.ok(Math.abs(cube.surfaceArea - 2400) < 1e-2);
  const objMesh = m3.parseObjText('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n');
  assert.equal(objMesh.triangles, 1);

  const ep = await import('../assets/js/lib/epub.js');
  const book = ep.parseEpubBytes(ep.createSampleEpubBytes());
  assert.equal(book.chapters.length, 3);
  assert.match(book.metadata.title, /Local-First/);

  const geo = await import('../assets/js/lib/geo.js');
  const parsedGpx = geo.parseGeoSource(geo.SAMPLE_GPX);
  const info = geo.analyzeGeo(parsedGpx.fc);
  assert.ok(info.totalKm > 4 && info.elevGain > 1000);
  const kmlOut = geo.exportGeoFormat(parsedGpx.fc, 'kml');
  assert.match(kmlOut, /<kml /);
  const parsedKml = geo.parseGeoSource(kmlOut);
  assert.ok(parsedKml.fc.features.length >= 2);

  const pl = await import('../assets/js/lib/planner.js');
  const st = pl.createDefaultPlannerState();
  assert.ok(pl.findMindNode(st.mindmap, 'm1a'));
  assert.match(pl.renderMindMapSvg(st.mindmap, 'root'), /<svg /);
  assert.match(pl.renderGanttSvg(st.tasks), /<svg /);
  assert.match(pl.exportPlannerMarkdown(st), /## Kanban Tasks/);
});

test('wave 3 flagship libs: idphoto, certificate, subtitle, har, secret-sharing, vectorizer, and cssstudio', async () => {
  const idp = await import('../assets/js/lib/idphoto.js');
  assert.equal(idp.mmToPx(30, 300), 354);
  const crop = idp.computeIdCropRect(1000, 1000, 0.75);
  assert.equal(Math.round(crop.sw), 750);
  assert.equal(Math.round(crop.sh), 1000);
  const sheet = idp.computePrintSheetLayout({ photoWmm: 30, photoHmm: 40, sheetWmm: 102, sheetHmm: 152, gapMm: 4, marginMm: 6, dpi: 300 });
  assert.ok(sheet.cols >= 2 && sheet.rows >= 2 && sheet.slots.length >= 8);

  const cert = await import('../assets/js/lib/certificate.js');
  const sampleCohort = cert.parseRecipients(cert.SAMPLE_COHORT);
  assert.ok(sampleCohort.length >= 3);
  const headerParsed = cert.parseRecipients('name,role\nAlice,Speaker\nBob', 'EV-2026');
  assert.equal(headerParsed.length, 2);
  assert.equal(headerParsed[1].role, 'Participant');
  assert.equal(headerParsed[1].code, 'EV-2026-002');

  const sub = await import('../assets/js/lib/subtitle.js');
  const parsedSrt = sub.parseSubtitles(sub.SAMPLE_SRT);
  assert.ok(parsedSrt.cues.length >= 3);
  const shifted = sub.shiftCues(parsedSrt.cues, 500);
  assert.equal(shifted[0].startMs, parsedSrt.cues[0].startMs + 500);
  const vttOut = sub.serializeSubtitles(shifted, 'vtt');
  assert.match(vttOut, /^WEBVTT/);
  assert.equal(sub.parseSubtitles(vttOut).cues.length, shifted.length);
  const lrcOut = sub.serializeSubtitles(shifted, 'lrc');
  assert.equal(sub.parseSubtitles(lrcOut).cues.length, shifted.length);
  const cueMetrics = sub.inspectCueMetrics([
    { startMs: 0, endMs: 500, text: 'Way too fast caption text line here' },
    { startMs: 400, endMs: 1200, text: 'Overlap' },
  ]);
  assert.equal(cueMetrics[0].tooFast, true);
  assert.equal(cueMetrics[0].tooShort, true);
  assert.equal(cueMetrics[1].overlap, true);

  const har = await import('../assets/js/lib/har.js');
  const parsedHar = har.parseHarText(har.createSampleHar());
  assert.ok(parsedHar.entries.length >= 3);
  const sampleRaw = {
    log: {
      entries: [{
        request: {
          method: 'POST',
          url: 'https://api.example.test/auth',
          headers: [{ name: 'Authorization', value: 'Bearer super-secret-jwt' }],
          cookies: [{ name: 'sid', value: 'abc' }],
        },
        response: { status: 200, headers: [{ name: 'Set-Cookie', value: 'sid=abc' }] },
      }],
    },
  };
  const parsedAuthHar = har.parseHarText(JSON.stringify(sampleRaw));
  const redactedCurl = har.entryToCurl(parsedAuthHar.entries[0], { redactSecrets: true });
  assert.ok(redactedCurl.includes('[REDACTED]') && !redactedCurl.includes('super-secret-jwt'));
  const redactedHar = har.redactHarObject(sampleRaw);
  assert.equal(redactedHar.log.entries[0].request.headers[0].value, '[REDACTED]');
  assert.equal(redactedHar.log.entries[0].request.cookies.length, 0);

  const ss = await import('../assets/js/lib/secret-sharing.js');
  const shares = ss.splitSecretShamir('Local First 2026!', 3, 5);
  assert.equal(shares.length, 5);
  assert.equal(ss.combineSecretShamir([shares[0], shares[2], shares[4]]), 'Local First 2026!');
  assert.throws(() => ss.combineSecretShamir([shares[0], shares[1]]));
  const rgba = new Uint8ClampedArray(64 * 64 * 4).fill(200);
  const stegRgba = ss.embedBytesInRgba(rgba, 64, 64, 'Hidden PNG LSB 2026');
  assert.equal(ss.extractBytesFromRgba(stegRgba), 'Hidden PNG LSB 2026');

  const vec = await import('../assets/js/lib/vectorizer.js');
  const bmp = new Uint8ClampedArray(24 * 24 * 4).fill(255);
  for (let y = 7; y <= 16; y += 1) {
    for (let x = 7; x <= 16; x += 1) {
      const o = (y * 24 + x) * 4;
      bmp[o] = 16; bmp[o + 1] = 16; bmp[o + 2] = 20;
    }
  }
  const monoSvg = vec.traceImageToSvg(bmp, 24, 24, { mode: 'mono', minArea: 4 });
  assert.equal(monoSvg.layers, 1);
  assert.match(monoSvg.svg, /<path /);
  const colorSvg = vec.traceImageToSvg(bmp, 24, 24, { mode: 'color', colors: 3, minArea: 4 });
  assert.ok(colorSvg.layers >= 1);
  assert.match(colorSvg.svg, /<svg /);

  const cs = await import('../assets/js/lib/cssstudio.js');
  const bezPts = cs.sampleCubicBezier(0.16, 1, 0.3, 1, 20);
  assert.equal(bezPts.length, 21);
  assert.equal(cs.formatCubicBezier(0.16, 1, 0.3, 1), 'cubic-bezier(0.16, 1, 0.3, 1)');
  const kfCss = cs.generateKeyframesCss({
    name: 'popIn',
    stops: [
      { pct: 0, tx: 0, ty: 10, scale: 0.9, rotate: 0, opacity: 0, radius: 8 },
      { pct: 100, tx: 0, ty: 0, scale: 1, rotate: 0, opacity: 1, radius: 12 },
    ],
  });
  assert.match(kfCss, /@keyframes popIn/);
  const lay = cs.generateLayoutCss({ mode: 'grid', cols: 3, gap: 16 });
  assert.match(lay.css, /grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
  assert.match(lay.html, /<div class="layout-container">/);
});

test('invoice pro engine: multi-tax, inclusive pricing, per-line overrides, words, QR, CSV, backup, templates and PDF', async () => {
  const inv = await import('../assets/js/lib/invoice.js');
  const base = inv.createDefaultInvoice(new Date('2026-12-10T00:00:00Z'));
  assert.equal(inv.computeDueDate('2026-12-10', 'net-14'), '2026-12-24');
  assert.equal(inv.computeDueDate('2026-12-10', 'receipt'), '2026-12-10');
  assert.equal(inv.incrementInvoiceNumber('INV-2026-009'), 'INV-2026-010');

  // Default invoice calculation (3480 subtotal, 8.5% tax = 295.80, total = 3775.80)
  const calc1 = inv.calculateInvoice(base);
  assert.equal(calc1.subtotal, 3480);
  assert.equal(calc1.taxTotal, 295.8);
  assert.equal(calc1.total, 3775.8);

  // Discount % + shipping + amount paid + stacked taxes (CGST + SGST)
  const multi = inv.normalizeInvoice({
    ...base,
    taxes: [{ name: 'CGST', rate: 9 }, { name: 'SGST', rate: 9 }],
    discount: 10,
    discountType: 'percent',
    shipping: 50,
    amountPaid: 1000,
  });
  const calc2 = inv.calculateInvoice(multi);
  assert.equal(calc2.discountAmount, 348);
  assert.equal(calc2.taxBreakdown.length, 2);
  assert.equal(calc2.taxBreakdown[0].amount, 281.88);
  assert.equal(calc2.taxTotal, 563.76);
  assert.equal(calc2.total, 3745.76);
  assert.equal(calc2.balanceDue, 2745.76);

  // Tax-inclusive pricing extracts tax without inflating total
  const incl = inv.calculateInvoice({ ...base, pricesIncludeTax: true, taxes: [{ name: 'PPN', rate: 11 }] });
  assert.equal(incl.total, 3480);
  assert.equal(incl.taxTotal, 344.86);

  // Per-line unit/discount/tax override
  const perLine = inv.calculateInvoice({
    ...base,
    perLineMode: true,
    taxes: [{ name: 'Tax', rate: 10 }],
    items: [
      { description: 'A', quantity: 2, unit: 'hrs', price: 100, discount: 10, taxRate: '' },
      { description: 'B', quantity: 1, unit: 'pcs', price: 200, discount: 0, taxRate: 5 },
    ],
  });
  assert.equal(perLine.lines[0].amount, 180);
  assert.equal(perLine.subtotal, 380);
  assert.equal(perLine.taxTotal, 28); // 18 (10% of 180) + 10 (5% of 200)

  // Amount in words (English & Indonesian)
  assert.match(inv.amountToWords(2448.22, 'USD', 'en-US'), /Two thousand four hundred forty-eight US dollars and 22\/100 only/);
  assert.match(inv.amountToWords(1250000, 'IDR', 'id-ID'), /Satu juta dua ratus lima puluh ribu rupiah/);

  // Payment QR payloads
  assert.match(inv.buildPaymentQrPayload({ ...base, qrMode: 'upi', upiId: 'studio@okaxis' }, calc1), /^upi:\/\/pay\?pa=studio%40okaxis/);
  assert.equal(inv.buildPaymentQrPayload({ ...base, qrMode: 'paylink', payLink: 'https://paypal.me/demo' }, calc1), 'https://paypal.me/demo');

  // CSV & backup restore (bundle + legacy v1 single draft)
  const csv = inv.invoicesToCsv([base]);
  assert.match(csv, /^Number,Type,Date,Due,Client,Currency,Total,Paid,Balance,Status/);
  assert.match(csv, /INV-2026-001/);
  const legacyRes = inv.parseBackupPayload(JSON.stringify({ invoiceNumber: 'OLD-1', currency: 'Rp ', taxRate: 11, items: [{ description: 'Jasa', quantity: 1, price: 500000 }] }));
  assert.equal(legacyRes.kind, 'single');
  assert.equal(legacyRes.invoice.currency, 'IDR');
  assert.equal(legacyRes.invoice.taxes[0].rate, 11);

  // Paper HTML templates render cleanly without em dashes
  for (const tpl of ['classic', 'modern', 'minimal']) {
    const html = inv.renderInvoiceDocumentHtml({ ...multi, template: tpl, status: 'paid', showWords: true, signerName: 'Bagus Setiawan' }, calc2, { qrSvg: '<svg></svg>' });
    assert.match(html, /PAID/);
    assert.match(html, /Bagus Setiawan/);
    assert.match(html, /Balance due in words:/);
    assert.equal(html.includes('\u2014'), false);
  }

  // Contrast helper & PDF-safe money formatting
  assert.equal(inv.contrastInkForHex('#FFD84D'), '#111115');
  assert.equal(inv.contrastInkForHex('#1A2B6D'), '#ffffff');
  assert.match(inv.formatMoneyPdfSafe(1500, 'INR', 'en-IN'), /INR/);
});
