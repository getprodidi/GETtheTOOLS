// Wave 4 Developer tools: HTTP headers reference, Request builder / codegen, SQL IN & INSERT helpers,
// Regex escape/split/extract, IPv4 subnet split/range/formats, SSH OpenSSH ED25519 keygen, JSON escape/unescape,
// ASCII/Octal/CodePoints codecs, query/UTM builders, SemVer parser, focused Playgrounds, & Mock JSON/CSV.
import { el } from '../lib/dom.js';
import { toCSV } from '../lib/csv.js';
import { generateMockDataset } from '../lib/data-gen.js';
import { parseSemver, rowsToSql, satisfiesSemverRange } from '../lib/dev-helpers.js';
import { randomId } from '../lib/format.js';
import {
  buildRequestSnippets, decodeAsciiCodes, decodeCodePoints, decodeOctalBytes,
  encodeAsciiCodes, encodeCodePoints, encodeOctalBytes, ipRangeToCidrs,
  ipv4AllFormats, splitSubnetCidr, sqlInClause as buildSqlInClause,
} from '../lib/wave4.js';
import { button, checkbox, copyField, copyWithToast, downloadText, field, numberInput, select, stack, stats, table, textInput, textarea, textTool } from '../ui.js';

const HEADERS_DB = [
  ['Accept', 'Request', 'Media types acceptable for the response (e.g. application/json).'],
  ['Authorization', 'Request', 'Credentials for HTTP authentication (Bearer token, Basic).'],
  ['Cache-Control', 'Both', 'Caching directives (no-store, max-age=3600, immutable).'],
  ['Content-Security-Policy', 'Response', 'Restricts origins allowed for scripts, styles, and frames.'],
  ['Content-Type', 'Both', 'MIME media type of the body (application/json; charset=utf-8).'],
  ['ETag', 'Response', 'Opaque version hash for conditional GET (If-None-Match).'],
  ['Host', 'Request', 'Target domain name and optional port number.'],
  ['Location', 'Response', 'Redirect target URI for 3xx responses or created resource URL.'],
  ['Origin', 'Request', 'Scheme, host, and port initiating a CORS cross-site request.'],
  ['Strict-Transport-Security', 'Response', 'Enforces HTTPS connections for max-age seconds (HSTS).'],
  ['User-Agent', 'Request', 'Client application, OS, and browser token string.'],
  ['Vary', 'Response', 'Headers that determine cache key separation (e.g. Accept-Encoding).'],
  ['WWW-Authenticate', 'Response', 'Authentication scheme and realm required for 401 responses.'],
  ['X-Content-Type-Options', 'Response', 'Set to nosniff to block browser MIME-type sniffing.'],
  ['X-Frame-Options', 'Response', 'Controls framing permission (DENY or SAMEORIGIN).'],
];

export const httpHeadersReference = {
  mount(root, ctx) {
    const qIn = textInput(ctx.text || '', { placeholder: 'Filter header name or purpose (e.g. cache, cors, auth)', 'aria-label': 'Filter HTTP headers', onInput: paint });
    const tableSlot = el('div');
    function paint() {
      const q = qIn.value.trim().toLowerCase();
      const rows = HEADERS_DB.filter((r) => !q || r.some((c) => c.toLowerCase().includes(q)));
      tableSlot.replaceChildren(table(['Header', 'Direction', 'Description'], rows));
    }
    root.append(stack(field('Search HTTP headers', qIn), tableSlot));
    paint();
  },
};

function makeRequestCodegen({ target = 'curl', allowLiveFetch = false } = {}) {
  return {
    mount(root) {
      let method = 'POST';
      let url = 'https://api.example.com/v1/items';
      let headerStr = 'Content-Type: application/json\nAccept: application/json';
      let body = '{\n  "name": "GETtheTOOLS Widget",\n  "offline": true\n}';

      const mSel = select(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'].map((m) => [m, m]), method, (v) => { method = v; render(); });
      const uIn = textInput(url, { 'aria-label': 'Endpoint URL', onInput: () => { url = uIn.value; render(); } });
      const hIn = textarea({ value: headerStr, rows: 3, mono: true, 'aria-label': 'Headers (Key: Value)', onInput: () => { headerStr = hIn.value; render(); } });
      const bIn = textarea({ value: body, rows: 4, mono: true, 'aria-label': 'Request body', onInput: () => { body = bIn.value; render(); } });
      const outBox = textarea({ value: '', rows: 8, readOnly: true, mono: true, 'aria-label': 'Generated snippet / response' });
      const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });

      function parseHeaders() {
        return headerStr.split(/\r?\n/).map((l) => {
          const i = l.indexOf(':');
          return i > 0 ? [l.slice(0, i).trim(), l.slice(i + 1).trim()] : null;
        }).filter(Boolean);
      }

      function render() {
        const snips = buildRequestSnippets({ method, url, headers: parseHeaders(), body });
        outBox.value = snips[target] || snips.curl;
        status.textContent = `Generated ${target.toUpperCase()} code locally.`;
        status.className = 'tool-status is-ok';
      }

      async function sendOptIn() {
        if (!allowLiveFetch) return;
        const headers = Object.fromEntries(parseHeaders());
        const opts = { method, headers };
        if (!['GET', 'HEAD'].includes(method) && body) opts.body = body;
        status.textContent = 'Sending browser fetch()...';
        try {
          const res = await fetch(url, opts);
          const text = await res.text();
          outBox.value = `HTTP ${res.status} ${res.statusText}\n\n${text}`;
          status.textContent = `Received HTTP ${res.status}.`;
          status.className = res.ok ? 'tool-status is-ok' : 'tool-status is-error';
        } catch (err) {
          status.textContent = `Request blocked by network/CORS: ${err.message}`;
          status.className = 'tool-status is-error';
        }
      }

      const actions = [button(`Copy ${target}`, () => copyWithToast(outBox.value, 'Snippet copied'), { variant: 'primary', size: 'sm' })];
      if (allowLiveFetch) actions.push(button('Send live fetch()', sendOptIn, { size: 'sm' }));

      root.append(stack(
        el('div', { class: 'options' },
          el('div', { class: 'grid-2' }, field('HTTP method', mSel), field('Target URL', uIn)),
          field('Headers (one Key: Value per line)', hIn),
          field('Request payload', bIn),
          el('div', { class: 'toolbar' }, ...actions)),
        outBox,
        status,
      ));
      render();
    },
  };
}

export const curlGenerator = makeRequestCodegen({ target: 'curl' });
export const fetchGenerator = makeRequestCodegen({ target: 'fetch' });
export const axiosGenerator = makeRequestCodegen({ target: 'axios' });
export const httpieGenerator = makeRequestCodegen({ target: 'httpie' });
export const httpClient = makeRequestCodegen({ target: 'curl', allowLiveFetch: true });

export const sqlInClause = {
  mount(root, ctx) {
    let quote = 'auto'; let dedupe = true;
    const qSel = select([['auto', 'Auto (numbers unquoted, strings quoted)'], ['single', 'Always single-quoted'], ['none', 'Never quoted (numbers)']], quote, (v) => { quote = v; tool.run(); });
    const dCheck = checkbox('Remove duplicate values', dedupe, (v) => { dedupe = v; tool.run(); });
    const tool = textTool({
      placeholder: 'Enter one ID or value per line',
      outputLabel: 'SQL IN (...) clause',
      filename: 'in-clause.sql',
      sample: '1001\n1002\n1005\n1002\nactive',
      options: () => el('div', { class: 'options' }, field('Quoting mode', qSel), dCheck),
      transform: (raw) => buildSqlInClause(raw, { quote, dedupe }),
    });
    root.append(tool.el);
    tool.set(ctx.text || '1001\n1002\n1005\n1002\nactive');
  },
};

export const sqlInsertGenerator = {
  mount(root, ctx) {
    let dialect = 'postgres'; let tableName = 'events';
    const dSel = select([['postgres', 'PostgreSQL'], ['mysql', 'MySQL'], ['sqlite', 'SQLite'], ['mssql', 'SQL Server']], dialect, (v) => { dialect = v; tool.run(); });
    const tIn = textInput(tableName, { 'aria-label': 'Table name', onInput: () => { tableName = tIn.value || 'events'; tool.run(); } });
    const tool = textTool({
      placeholder: 'Paste JSON array of objects to generate INSERT statements',
      outputLabel: 'Batch INSERT SQL',
      filename: 'inserts.sql',
      sample: '[{"id":1,"event":"signup","plan":"pro"},{"id":2,"event":"export","plan":"free"}]',
      options: () => el('div', { class: 'options' }, el('div', { class: 'grid-2' }, field('Table name', tIn), field('Dialect', dSel))),
      transform(raw) {
        const arr = JSON.parse(raw || '[]');
        if (!Array.isArray(arr) || !arr.length) return '';
        const headers = [...new Set(arr.flatMap((o) => Object.keys(o)))];
        const rows = arr.map((o) => headers.map((h) => o[h]));
        return rowsToSql({ table: tableName, headers, rows, dialect, includeCreate: false });
      },
    });
    root.append(tool.el);
    tool.set(ctx.text || '[{"id":1,"event":"signup","plan":"pro"},{"id":2,"event":"export","plan":"free"}]');
  },
};

export const regexEscape = {
  mount(root, ctx) {
    const tool = textTool({
      placeholder: 'Enter literal string with special characters like . * + ? ^ $ ( ) [ ] { } | \\',
      outputLabel: 'Escaped regex pattern',
      filename: 'escaped-regex.txt',
      sample: 'https://getthetools.local/items?id=42&tag=v1.0[beta]',
      transform: (raw) => raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
    });
    root.append(tool.el);
    tool.set(ctx.text || 'https://getthetools.local/items?id=42&tag=v1.0[beta]');
  },
};

export const regexSplitter = {
  mount(root, ctx) {
    let pattern = '[,;|\\s]+'; let flags = 'g';
    const patIn = textInput(pattern, { 'aria-label': 'Delimiter RegExp', onInput: () => { pattern = patIn.value; tool.run(); } });
    const flgIn = textInput(flags, { 'aria-label': 'Flags', onInput: () => { flags = flgIn.value; tool.run(); } });
    const tool = textTool({
      placeholder: 'Text to split',
      outputLabel: 'Split tokens (one per line)',
      filename: 'split.txt',
      sample: 'alpha, beta; gamma | delta   epsilon',
      options: () => el('div', { class: 'options' }, el('div', { class: 'grid-2' }, field('Split pattern', patIn), field('Flags', flgIn))),
      transform: (raw) => (!raw || !pattern ? '' : raw.split(new RegExp(pattern, flags)).join('\n')),
    });
    root.append(tool.el);
    tool.set(ctx.text || 'alpha, beta; gamma | delta   epsilon');
  },
};

export const regexMatchExtractor = {
  mount(root, ctx) {
    let pattern = '\\b[A-Z]{2,}-\\d+\\b'; let groupIdx = 0;
    const patIn = textInput(pattern, { 'aria-label': 'Extract RegExp', onInput: () => { pattern = patIn.value; tool.run(); } });
    const grpIn = numberInput(0, { min: 0, max: 9, step: 1, onInput: () => { groupIdx = Number(grpIn.value) || 0; tool.run(); } });
    const tool = textTool({
      placeholder: 'Source text containing patterns to extract',
      outputLabel: 'Extracted matches (one per line)',
      filename: 'matches.txt',
      sample: 'Fixed ENG-104 and OPS-89; see SEC-12 for follow-up.',
      options: () => el('div', { class: 'options' }, el('div', { class: 'grid-2' }, field('RegExp pattern', patIn), field('Capture group (0 = full match)', grpIn))),
      transform(raw) {
        if (!raw || !pattern) return '';
        const rx = new RegExp(pattern, 'g');
        return [...raw.matchAll(rx)].map((m) => m[groupIdx] ?? m[0]).join('\n');
      },
    });
    root.append(tool.el);
    tool.set(ctx.text || 'Fixed ENG-104 and OPS-89; see SEC-12 for follow-up.');
  },
};

export const cidrSplitter = {
  mount(root) {
    const cidrIn = textInput('10.0.0.0/22', { 'aria-label': 'Base IPv4 CIDR', onInput: calc });
    const prefIn = numberInput(24, { min: 1, max: 32, step: 1, onInput: calc });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const tableSlot = el('div');

    function calc() {
      try {
        const subs = splitSubnetCidr(cidrIn.value, Number(prefIn.value));
        tableSlot.replaceChildren(table(['Subnet CIDR', 'Network', 'Usable range', 'Broadcast', 'Hosts'], subs.map((s) => [s.cidr, s.network, `${s.firstHost} - ${s.lastHost}`, s.broadcast, String(s.hosts)])));
        status.textContent = `Split into ${subs.length} equal /${prefIn.value} subnets.`;
        status.className = 'tool-status is-ok';
      } catch (err) {
        tableSlot.replaceChildren();
        status.textContent = err.message;
        status.className = 'tool-status is-error';
      }
    }
    root.append(stack(el('div', { class: 'options' }, el('div', { class: 'grid-2' }, field('Parent CIDR block', cidrIn), field('Target prefix length (/)', prefIn))), status, tableSlot));
    calc();
  },
};

export const ipRangeToCidr = {
  mount(root) {
    const sIn = textInput('192.168.1.10', { 'aria-label': 'Start IP', onInput: calc });
    const eIn = textInput('192.168.1.135', { 'aria-label': 'End IP', onInput: calc });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const tableSlot = el('div');

    function calc() {
      try {
        const blocks = ipRangeToCidrs(sIn.value, eIn.value);
        tableSlot.replaceChildren(table(['CIDR Block', 'Range Start', 'Range End', 'Addresses'], blocks.map((b) => [b.cidr, b.start, b.end, String(b.count)])));
        status.textContent = `Covered exact range using ${blocks.length} CIDR block(s).`;
        status.className = 'tool-status is-ok';
      } catch (err) {
        tableSlot.replaceChildren();
        status.textContent = err.message;
        status.className = 'tool-status is-error';
      }
    }
    root.append(stack(el('div', { class: 'options' }, el('div', { class: 'grid-2' }, field('Start IPv4 address', sIn), field('End IPv4 address', eIn))), status, tableSlot));
    calc();
  },
};

export const ipConverter = {
  mount(root, ctx) {
    const inField = textInput(ctx.text?.trim() || '192.168.1.1', { 'aria-label': 'IPv4 dotted, int, or 0x hex', onInput: calc });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    const fDot = copyField('Dotted decimal');
    const fInt = copyField('32-bit unsigned integer');
    const fHex = copyField('Hexadecimal');
    const fBin = copyField('32-bit binary octets');
    const fV6 = copyField('IPv4-mapped IPv6');

    function calc() {
      try {
        const r = ipv4AllFormats(inField.value);
        fDot.set(r.dotted); fInt.set(r.integer); fHex.set(r.hex); fBin.set(r.binary); fV6.set(r.ipv6Mapped);
        status.textContent = 'Converted IPv4 representations locally.'; status.className = 'tool-status is-ok';
      } catch (err) {
        status.textContent = err.message; status.className = 'tool-status is-error';
      }
    }
    root.append(stack(field('IPv4 (dotted, uint32 integer, or 0xHex)', inField), status, fDot.el, fInt.el, fHex.el, fBin.el, fV6.el));
    calc();
  },
};

export const sshKeyGenerator = {
  mount(root) {
    const commentIn = textInput('user@getthetools-local', { 'aria-label': 'SSH key comment' });
    const pubOut = textarea({ value: '', rows: 4, readOnly: true, mono: true, 'aria-label': 'OpenSSH Public Key' });
    const privOut = textarea({ value: '', rows: 8, readOnly: true, mono: true, 'aria-label': 'PKCS#8 Private Key PEM' });
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' }, 'Generates Ed25519 keys in browser WebCrypto memory.');

    const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
    const u32 = (n) => Uint8Array.from([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
    const encStr = (s) => { const b = new TextEncoder().encode(s); const o = new Uint8Array(4 + b.length); o.set(u32(b.length)); o.set(b, 4); return o; };

    async function gen() {
      try {
        const kp = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
        const rawPub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
        const pkcs8 = await crypto.subtle.exportKey('pkcs8', kp.privateKey);
        const tPart = encStr('ssh-ed25519');
        const kPart = new Uint8Array(4 + rawPub.length); kPart.set(u32(rawPub.length)); kPart.set(rawPub, 4);
        const blob = new Uint8Array(tPart.length + kPart.length); blob.set(tPart); blob.set(kPart, tPart.length);
        pubOut.value = `ssh-ed25519 ${b64(blob)} ${commentIn.value.trim() || 'getthetools'}`;
        const pemBody = b64(pkcs8).match(/.{1,64}/g).join('\n');
        privOut.value = `-----BEGIN PRIVATE KEY-----\n${pemBody}\n-----END PRIVATE KEY-----`;
        status.textContent = 'Generated fresh Ed25519 key pair in local memory.'; status.className = 'tool-status is-ok';
      } catch (err) {
        status.textContent = `Ed25519 WebCrypto unavailable here: ${err.message}`; status.className = 'tool-status is-error';
      }
    }
    root.append(stack(
      field('Key comment', commentIn),
      el('div', { class: 'toolbar' },
        button('Generate SSH Ed25519 keys', gen, { variant: 'primary' }),
        button('Copy public key', () => pubOut.value && copyWithToast(pubOut.value, 'Public key copied'), { size: 'sm' }),
        button('Download private PEM', () => privOut.value && downloadText(`${privOut.value}\n`, 'id_ed25519.pem', 'application/x-pem-file'), { size: 'sm', icon: 'download' })),
      status,
      field('OpenSSH public key (.pub)', pubOut),
      field('PKCS#8 private key (PEM)', privOut),
    ));
    gen();
  },
};

export const jsonEscape = {
  mount(root, ctx) {
    const tool = textTool({ placeholder: 'Raw multiline text', outputLabel: 'Escaped JSON string literal', filename: 'escaped.json', sample: 'Line 1 "quoted"\n\tLine 2 \\path', transform: (raw) => JSON.stringify(raw) });
    root.append(tool.el); tool.set(ctx.text || 'Line 1 "quoted"\n\tLine 2 \\path');
  },
};
export const jsonUnescape = {
  mount(root, ctx) {
    const tool = textTool({ placeholder: '"Escaped JSON string"', outputLabel: 'Unescaped text', filename: 'unescaped.txt', sample: '"Line 1 \\"quoted\\"\\n\\tLine 2 \\\\path"', transform: (raw) => (raw.trim() ? String(JSON.parse(raw.trim().startsWith('"') ? raw.trim() : `"${raw.trim()}"`)) : '') });
    root.append(tool.el); tool.set(ctx.text || '"Line 1 \\"quoted\\"\\n\\tLine 2 \\\\path"');
  },
};

function makeCodecTool(name, encFn, decFn, sample) {
  return {
    mount(root, ctx) {
      let dir = 'enc';
      const dirSeg = el('div', { class: 'toolbar' }, button('Text -> Codes', () => { dir = 'enc'; tool.run(); }, { size: 'sm', variant: 'primary' }), button('Codes -> Text', () => { dir = 'dec'; tool.run(); }, { size: 'sm' }));
      const tool = textTool({ placeholder: `Enter text or ${name} values`, outputLabel: 'Output', filename: 'codes.txt', sample, options: () => dirSeg, transform: (raw) => (!raw ? '' : dir === 'enc' ? encFn(raw) : decFn(raw)) });
      root.append(tool.el); tool.set(ctx.text || sample);
    },
  };
}

export const asciiConverter = makeCodecTool('ASCII decimal', encodeAsciiCodes, decodeAsciiCodes, 'GETtheTOOLS 2026');
export const octalConverter = makeCodecTool('Octal byte', encodeOctalBytes, decodeOctalBytes, 'GETtheTOOLS');
export const codePointConverter = makeCodecTool('Unicode U+XXXX', encodeCodePoints, decodeCodePoints, 'GETtheTOOLS 🌟');

export const queryStringBuilder = {
  mount(root) {
    const baseIn = textInput('https://getthetools.local/browse/', { 'aria-label': 'Base URL', onInput: update });
    const paramsIn = textarea({ value: 'q=pdf\ncategory=pdf\ntype=pdf', rows: 5, mono: true, 'aria-label': 'Parameters (key=value per line)', onInput: update });
    const outField = copyField('Encoded URL');
    function update() {
      try {
        const u = new URL(baseIn.value.trim() || 'https://example.com/');
        for (const line of paramsIn.value.split(/\r?\n/)) {
          const idx = line.indexOf('=');
          if (idx > 0) u.searchParams.set(line.slice(0, idx).trim(), line.slice(idx + 1).trim());
        }
        outField.set(u.toString());
      } catch { outField.set(''); }
    }
    root.append(stack(field('Base URL', baseIn), field('Query params (key=value per line)', paramsIn), outField.el));
    update();
  },
};

export const semverParser = {
  mount(root) {
    const vIn = textInput('2.4.1-beta.2+build91', { 'aria-label': 'SemVer version', onInput: calc });
    const rIn = textInput('^2.1.0', { 'aria-label': 'Range expression', onInput: calc });
    const statSlot = el('div');
    const status = el('p', { class: 'tool-status', 'aria-live': 'polite' });
    function calc() {
      const p = parseSemver(vIn.value);
      if (!p) { statSlot.replaceChildren(); status.textContent = 'Invalid SemVer 2.0 string.'; status.className = 'tool-status is-error'; return; }
      const sat = satisfiesSemverRange(vIn.value, rIn.value);
      statSlot.replaceChildren(stats([
        ['Major / Minor / Patch', `${p.major} / ${p.minor} / ${p.patch}`],
        ['Pre-release', p.prerelease.length ? p.prerelease.join('.') : 'None'],
        ['Build metadata', p.build || 'None'],
        [`Satisfies ${rIn.value}`, sat ? 'Yes' : 'No'],
      ]));
      status.textContent = 'Valid SemVer parsed.'; status.className = 'tool-status is-ok';
    }
    root.append(stack(el('div', { class: 'options' }, el('div', { class: 'grid-2' }, field('Version string', vIn), field('Range test', rIn))), status, statSlot));
    calc();
  },
};

function makeSingleLangPlayground(langMode) {
  return {
    mount(root) {
      const channelId = randomId();
      const defaults = {
        html: '<main style="font:15px system-ui;padding:16px"><h2>Live HTML Sandbox</h2><p>Edit markup and run locally.</p></main>',
        css: '.card { padding: 16px; border: 2px solid #4f46e5; border-radius: 10px; font: 15px system-ui; }',
        js: 'console.log("Local sandbox OK:", [1, 2, 3].map(n => n * n));',
      };
      const codeIn = textarea({ value: defaults[langMode], rows: 8, mono: true, 'aria-label': `${langMode.toUpperCase()} code` });
      const frame = el('iframe', {
        sandbox: 'allow-scripts',
        title: 'Sandbox preview',
        style: langMode === 'js'
          ? { display: 'none' }
          : { width: '100%', minHeight: '180px', border: '1px solid var(--line-strong)', borderRadius: 'var(--r-s)', background: '#ffffff' },
      });
      const logOut = el('pre', { class: 'output' }, 'Ready.');

      let jsLogs = [];
      const onMessage = (event) => {
        if (langMode !== 'js' || event.source !== frame.contentWindow || event.data?.channel !== channelId) return;
        if (event.data.done) {
          if (!jsLogs.length) logOut.textContent = '(Executed with no console output)';
          return;
        }
        const prefix = event.data.level === 'log' ? '' : `[${event.data.level}] `;
        jsLogs.push(`${prefix}${event.data.text}`);
        logOut.textContent = jsLogs.join('\n');
      };
      if (langMode === 'js') window.addEventListener('message', onMessage);

      function run() {
        const src = codeIn.value;
        if (langMode === 'html') frame.srcdoc = src;
        else if (langMode === 'css') frame.srcdoc = `<style>${src.replace(/<\/style>/gi, '')}</style><div class="card"><h3>Styled Preview Card</h3><p>CSS rules applied live.</p></div>`;
        else {
          jsLogs = [];
          logOut.textContent = 'Running...';
          const safeSrc = src.replace(/<\/script>/gi, '<\\/script>');
          frame.srcdoc = `<!doctype html><html><body><script>
(function(){
  const id = ${JSON.stringify(channelId)};
  const fmt = (v) => { try { return typeof v === 'object' ? JSON.stringify(v) : String(v); } catch { return String(v); } };
  const send = (level, args) => parent.postMessage({ channel: id, level, text: args.map(fmt).join(' ') }, '*');
  ['log','warn','error','info'].forEach((k) => { console[k] = (...a) => send(k, a); });
  window.addEventListener('error', (e) => send('error', [e.message]));
  try {
    ${safeSrc}
  } catch (err) {
    send('error', [err && err.message ? err.message : String(err)]);
  }
  parent.postMessage({ channel: id, done: true }, '*');
})();
<\/script></body></html>`;
        }
      }
      root.append(stack(
        field(`${langMode.toUpperCase()} editor`, codeIn),
        el('div', { class: 'toolbar' }, button('Run code', run, { variant: 'primary' })),
        ...(langMode === 'js' ? [logOut, frame] : [frame]),
      ));
      run();
      return () => { if (langMode === 'js') window.removeEventListener('message', onMessage); };
    },
  };
}

export const htmlPlayground = makeSingleLangPlayground('html');
export const cssPlayground = makeSingleLangPlayground('css');
export const javascriptPlayground = makeSingleLangPlayground('js');

function makeMockFormatTool(fmt) {
  return {
    mount(root) {
      let rows = 8; let seed = 42;
      const rIn = numberInput(rows, { min: 1, max: 200, step: 1, onInput: () => { rows = Math.max(1, Math.min(200, Number(rIn.value) || 8)); gen(); } });
      const outBox = textarea({ value: '', rows: 10, readOnly: true, mono: true, 'aria-label': `Mock ${fmt.toUpperCase()} output` });
      const cols = [{ name: 'id', type: 'id' }, { name: 'fullName', type: 'name' }, { name: 'email', type: 'email' }, { name: 'role', type: 'city' }];
      function gen() {
        const data = generateMockDataset(cols, rows, seed);
        outBox.value = fmt === 'json'
          ? JSON.stringify(data, null, 2)
          : toCSV(data.map((r) => [r.id, r.fullName, r.email, r.role]), { headers: ['id', 'fullName', 'email', 'role'] });
      }
      root.append(stack(
        el('div', { class: 'options' }, field('Row count', rIn), el('div', { class: 'toolbar' }, button('Regenerate seed', () => { seed += 1; gen(); }, { variant: 'primary', size: 'sm' }), button(`Download .${fmt}`, () => downloadText(`${outBox.value}\n`, `mock-data.${fmt}`, 'text/plain;charset=utf-8'), { size: 'sm', icon: 'download' }))),
        outBox,
      ));
      gen();
    },
  };
}

export const mockJson = makeMockFormatTool('json');
export const mockCsv = makeMockFormatTool('csv');
