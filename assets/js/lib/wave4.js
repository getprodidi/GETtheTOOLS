// Pure Wave 4 helpers: IPv4 CIDR splitting/range/formats, UPC-A barcode, ASCII/octal/codepoints,
// number words (EN/ID), business/working days, ISO weeks, savings goal, weighted average, DPI/viewport,
// SQL IN clauses, request codegen (cURL/fetch/Axios/HTTPie), and BigInt factorial/math helpers.

export function parseIpv4Int(ip) {
  const parts = String(ip ?? '').trim().split('.');
  if (parts.length !== 4) throw new Error('Enter a valid IPv4 address like 192.168.1.0.');
  let n = 0;
  for (const p of parts) {
    if (!/^\d+$/.test(p)) throw new Error(`Invalid octet "${p}".`);
    const v = Number(p);
    if (v < 0 || v > 255) throw new Error(`Octet ${v} out of 0-255 range.`);
    n = (n * 256) + v;
  }
  return n >>> 0;
}

export function intToIpv4(num) {
  const u = num >>> 0;
  return [(u >>> 24) & 255, (u >>> 16) & 255, (u >>> 8) & 255, u & 255].join('.');
}

export function splitSubnetCidr(cidrStr, targetPrefix) {
  const [ipPart, prefPart] = String(cidrStr ?? '').trim().split('/');
  const basePrefix = Number(prefPart);
  if (!Number.isInteger(basePrefix) || basePrefix < 0 || basePrefix > 32) {
    throw new Error('Enter CIDR like 10.0.0.0/22.');
  }
  const newPref = Number(targetPrefix);
  if (!Number.isInteger(newPref) || newPref < basePrefix || newPref > 32) {
    throw new Error(`New prefix /${newPref} must be between /${basePrefix} and /32.`);
  }
  const baseInt = parseIpv4Int(ipPart);
  const mask = basePrefix === 0 ? 0 : (0xffffffff << (32 - basePrefix)) >>> 0;
  const netStart = (baseInt & mask) >>> 0;
  const count = 2 ** (newPref - basePrefix);
  if (count > 256) throw new Error(`Splitting produces ${count} subnets; pick a prefix within 8 bits (<=256 subnets).`);

  const step = 2 ** (32 - newPref);
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const start = (netStart + i * step) >>> 0;
    const end = (start + step - 1) >>> 0;
    out.push({
      cidr: `${intToIpv4(start)}/${newPref}`,
      network: intToIpv4(start),
      broadcast: intToIpv4(end),
      firstHost: newPref >= 31 ? intToIpv4(start) : intToIpv4(start + 1),
      lastHost: newPref >= 31 ? intToIpv4(end) : intToIpv4(end - 1),
      hosts: newPref === 32 ? 1 : newPref === 31 ? 2 : Math.max(0, step - 2),
    });
  }
  return out;
}

export function ipRangeToCidrs(startIpStr, endIpStr) {
  let start = parseIpv4Int(startIpStr);
  const end = parseIpv4Int(endIpStr);
  if (start > end) throw new Error('Start IP must be less than or equal to End IP.');
  const blocks = [];
  while (start <= end) {
    let maxSize = 32;
    while (maxSize > 0) {
      const mask = (0xffffffff << (32 - (maxSize - 1))) >>> 0;
      const base = (start & mask) >>> 0;
      if (base !== start) break;
      const span = 2 ** (32 - (maxSize - 1));
      if (start + span - 1 > end) break;
      maxSize -= 1;
    }
    const blockSpan = 2 ** (32 - maxSize);
    blocks.push({ cidr: `${intToIpv4(start)}/${maxSize}`, start: intToIpv4(start), end: intToIpv4(start + blockSpan - 1), count: blockSpan });
    if (start + blockSpan > 0xffffffff) break;
    start += blockSpan;
  }
  return blocks;
}

export function ipv4AllFormats(ipStr) {
  const raw = String(ipStr ?? '').trim();
  let n;
  if (/^\d+$/.test(raw) && !raw.includes('.')) {
    n = Number(raw);
    if (!Number.isInteger(n) || n < 0 || n > 0xffffffff) throw new Error('Integer IP must be 0..4294967295.');
  } else if (/^0x[0-9a-f]{1,8}$/i.test(raw)) {
    n = parseInt(raw, 16);
  } else {
    n = parseIpv4Int(raw);
  }
  const u = n >>> 0;
  const octets = [(u >>> 24) & 255, (u >>> 16) & 255, (u >>> 8) & 255, u & 255];
  return {
    dotted: octets.join('.'),
    integer: String(u),
    hex: `0x${u.toString(16).toUpperCase().padStart(8, '0')}`,
    binary: octets.map((o) => o.toString(2).padStart(8, '0')).join('.'),
    ipv6Mapped: `::ffff:${((octets[0] << 8) | octets[1]).toString(16)}:${((octets[2] << 8) | octets[3]).toString(16)}`,
  };
}

export function encodeAsciiCodes(text, sep = ' ') {
  const bytes = new TextEncoder().encode(String(text ?? ''));
  return Array.from(bytes, (b) => String(b)).join(sep);
}

export function decodeAsciiCodes(codeStr) {
  const tokens = String(codeStr ?? '').trim().split(/[\s,;]+/).filter(Boolean);
  if (!tokens.length) return '';
  const bytes = Uint8Array.from(tokens.map((t) => {
    const n = Number(t);
    if (!Number.isInteger(n) || n < 0 || n > 255) throw new Error(`Invalid byte decimal "${t}".`);
    return n;
  }));
  return new TextDecoder().decode(bytes);
}

export function encodeOctalBytes(text, sep = ' ') {
  const bytes = new TextEncoder().encode(String(text ?? ''));
  return Array.from(bytes, (b) => b.toString(8).padStart(3, '0')).join(sep);
}

export function decodeOctalBytes(octStr) {
  const tokens = String(octStr ?? '').trim().split(/[\s,;]+/).filter(Boolean);
  if (!tokens.length) return '';
  const bytes = Uint8Array.from(tokens.map((t) => {
    if (!/^[0-7]+$/.test(t)) throw new Error(`Invalid octal byte "${t}".`);
    const n = parseInt(t, 8);
    if (n < 0 || n > 255) throw new Error(`Octal "${t}" exceeds 255.`);
    return n;
  }));
  return new TextDecoder().decode(bytes);
}

export function encodeCodePoints(text) {
  return [...String(text ?? '')].map((ch) => `U+${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`).join(' ');
}

export function decodeCodePoints(str) {
  const tokens = String(str ?? '').trim().split(/[\s,;]+/).filter(Boolean);
  if (!tokens.length) return '';
  return tokens.map((tok) => {
    const clean = tok.replace(/^u\+/i, '');
    if (!/^[0-9a-f]+$/i.test(clean)) throw new Error(`Invalid code point "${tok}".`);
    const cp = parseInt(clean, 16);
    if (cp < 0 || cp > 0x10ffff) throw new Error(`Code point out of range: ${tok}`);
    return String.fromCodePoint(cp);
  }).join('');
}

const UPC_L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const UPC_R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];

export function encodeUpcA(rawDigits) {
  const digits = String(rawDigits ?? '').replace(/\s+/g, '');
  if (!/^\d{11,12}$/.test(digits)) throw new Error('Enter 11 digits (check digit auto-computed) or 12 digits for UPC-A.');
  const base11 = digits.slice(0, 11);
  let odd = 0;
  let even = 0;
  for (let i = 0; i < 11; i += 1) {
    const d = Number(base11[i]);
    if (i % 2 === 0) odd += d;
    else even += d;
  }
  const check = (10 - ((odd * 3 + even) % 10)) % 10;
  if (digits.length === 12 && Number(digits[11]) !== check) {
    throw new Error(`Invalid UPC-A check digit: expected ${check}, got ${digits[11]}.`);
  }
  const full = `${base11}${check}`;
  let bits = '101';
  for (let i = 0; i < 6; i += 1) bits += UPC_L[Number(full[i])];
  bits += '01010';
  for (let i = 6; i < 12; i += 1) bits += UPC_R[Number(full[i])];
  bits += '101';
  return { digits: full, checkDigit: check, bits };
}

const EN_ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const EN_SCALES = ['', 'thousand', 'million', 'billion', 'trillion'];

function enBelow1000(n) {
  const parts = [];
  if (n >= 100) { parts.push(`${EN_ONES[Math.floor(n / 100)]} hundred`); n %= 100; }
  if (n >= 20) {
    const u = n % 10;
    parts.push(u ? `${EN_TENS[Math.floor(n / 10)]}-${EN_ONES[u]}` : EN_TENS[Math.floor(n / 10)]);
  } else if (n > 0) parts.push(EN_ONES[n]);
  return parts.join(' ');
}

export function numberToEnglishWords(raw) {
  const s = String(raw ?? '').trim().replace(/,/g, '');
  if (!/^-?\d+(?:\.\d+)?$/.test(s)) throw new Error('Enter a valid number like 4205 or -12.75.');
  const neg = s.startsWith('-');
  const [intPart, decPart] = (neg ? s.slice(1) : s).split('.');
  let n = BigInt(intPart);
  if (n > 999999999999999n) throw new Error('Number too large (max 999 trillion).');
  let words;
  if (n === 0n) words = 'zero';
  else {
    const groups = [];
    while (n > 0n) { groups.push(Number(n % 1000n)); n /= 1000n; }
    const out = [];
    for (let i = groups.length - 1; i >= 0; i -= 1) {
      if (groups[i]) out.push(EN_SCALES[i] ? `${enBelow1000(groups[i])} ${EN_SCALES[i]}` : enBelow1000(groups[i]));
    }
    words = out.join(' ');
  }
  if (decPart) {
    words += ` point ${[...decPart].map((d) => EN_ONES[Number(d)]).join(' ')}`;
  }
  return neg ? `minus ${words}` : words;
}

const ID_ONES = ['nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
function idIntWords(n) {
  if (n < 12) return ID_ONES[n];
  if (n < 20) return `${ID_ONES[n - 10]} belas`;
  if (n < 100) return `${ID_ONES[Math.floor(n / 10)]} puluh${n % 10 ? ` ${ID_ONES[n % 10]}` : ''}`;
  if (n < 200) return `seratus${n % 100 ? ` ${idIntWords(n % 100)}` : ''}`;
  if (n < 1000) return `${ID_ONES[Math.floor(n / 100)]} ratus${n % 100 ? ` ${idIntWords(n % 100)}` : ''}`;
  if (n < 2000) return `seribu${n % 1000 ? ` ${idIntWords(n % 1000)}` : ''}`;
  if (n < 1e6) return `${idIntWords(Math.floor(n / 1000))} ribu${n % 1000 ? ` ${idIntWords(n % 1000)}` : ''}`;
  if (n < 1e9) return `${idIntWords(Math.floor(n / 1e6))} juta${n % 1e6 ? ` ${idIntWords(n % 1e6)}` : ''}`;
  if (n < 1e12) return `${idIntWords(Math.floor(n / 1e9))} miliar${n % 1e9 ? ` ${idIntWords(n % 1e9)}` : ''}`;
  return `${idIntWords(Math.floor(n / 1e12))} triliun${n % 1e12 ? ` ${idIntWords(n % 1e12)}` : ''}`;
}

export function numberToIndonesianWords(raw) {
  const s = String(raw ?? '').trim().replace(/,/g, '');
  if (!/^-?\d+(?:\.\d+)?$/.test(s)) throw new Error('Masukkan angka yang valid.');
  const neg = s.startsWith('-');
  const [intPart, decPart] = (neg ? s.slice(1) : s).split('.');
  const val = Number(intPart);
  if (!Number.isSafeInteger(val) || val > 999999999999999) throw new Error('Angka terlalu besar.');
  let words = idIntWords(val);
  if (decPart) words += ` koma ${[...decPart].map((d) => ID_ONES[Number(d)]).join(' ')}`;
  return neg ? `minus ${words}` : words;
}

export function weightedAverageCalc(rows) {
  const clean = rows.map((r) => ({ v: Number(r.value), w: Number(r.weight) })).filter((r) => Number.isFinite(r.v) && Number.isFinite(r.w) && r.w >= 0);
  if (!clean.length) throw new Error('Enter at least one valid value/weight pair.');
  const totalWeight = clean.reduce((a, b) => a + b.w, 0);
  if (totalWeight <= 0) throw new Error('Total weight must be greater than zero.');
  const weightedSum = clean.reduce((a, b) => a + b.v * b.w, 0);
  const simpleAvg = clean.reduce((a, b) => a + b.v, 0) / clean.length;
  return { count: clean.length, totalWeight, weightedSum, weightedAvg: weightedSum / totalWeight, simpleAvg };
}

export function savingsGoalMonths({ goal = 25000, initial = 2500, monthly = 500, annualRatePct = 6 } = {}) {
  const target = Math.max(1, Number(goal) || 1);
  let bal = Math.max(0, Number(initial) || 0);
  const contrib = Math.max(0, Number(monthly) || 0);
  const r = Math.max(0, Number(annualRatePct) || 0) / 100 / 12;
  if (bal >= target) return { months: 0, years: 0, finalBalance: bal, contributed: bal, interestEarned: 0 };
  if (contrib <= 0 && (bal <= 0 || r <= 0)) throw new Error('Monthly contribution or positive return rate on initial deposit is required.');
  let months = 0;
  let totalContributed = bal;
  while (bal < target && months < 1200) {
    bal = bal * (1 + r) + contrib;
    totalContributed += contrib;
    months += 1;
  }
  return {
    months,
    years: Number((months / 12).toFixed(2)),
    finalBalance: bal,
    contributed: totalContributed,
    interestEarned: Math.max(0, bal - totalContributed),
  };
}

export function workingDaysBetween(startIso, endIso, holidaysCsv = '') {
  const s = new Date(`${startIso}T00:00:00Z`);
  const e = new Date(`${endIso}T00:00:00Z`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) throw new Error('Pick valid start and end dates.');
  const holidaySet = new Set(String(holidaysCsv).split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean));
  const sign = s <= e ? 1 : -1;
  let cur = new Date(Math.min(s.getTime(), e.getTime()));
  const endT = Math.max(s.getTime(), e.getTime());
  let calendarDays = 0;
  let workingDays = 0;
  let weekendDays = 0;
  let skippedHolidays = 0;
  while (cur.getTime() <= endT) {
    calendarDays += 1;
    const dow = cur.getUTCDay();
    const iso = cur.toISOString().slice(0, 10);
    if (dow === 0 || dow === 6) weekendDays += 1;
    else if (holidaySet.has(iso)) skippedHolidays += 1;
    else workingDays += 1;
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return { calendarDays, workingDays: workingDays * sign, weekendDays, skippedHolidays };
}

export function addDaysToIso(startIso, deltaDays, businessOnly = false) {
  const cur = new Date(`${startIso}T00:00:00Z`);
  if (Number.isNaN(cur.getTime())) throw new Error('Pick a valid start date.');
  const step = deltaDays >= 0 ? 1 : -1;
  let rem = Math.abs(Math.round(Number(deltaDays) || 0));
  if (!businessOnly) {
    cur.setUTCDate(cur.getUTCDate() + (deltaDays >= 0 ? rem : -rem));
  } else {
    while (rem > 0) {
      cur.setUTCDate(cur.getUTCDate() + step);
      const d = cur.getUTCDay();
      if (d !== 0 && d !== 6) rem -= 1;
    }
  }
  return { iso: cur.toISOString().slice(0, 10), weekday: cur.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }) };
}

export function isoWeekInfo(dateIso) {
  const d = new Date(`${dateIso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) throw new Error('Pick a valid date.');
  const utcDay = d.getUTCDay() || 7;
  const thursday = new Date(d.getTime());
  thursday.setUTCDate(d.getUTCDate() + 4 - utcDay);
  const isoYear = thursday.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const isoWeek = Math.ceil(((thursday - yearStart) / 86400000 + 1) / 7);
  const origStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const dayOfYear = Math.floor((d - origStart) / 86400000) + 1;
  const mon = new Date(d.getTime());
  mon.setUTCDate(d.getUTCDate() + 1 - utcDay);
  const sun = new Date(mon.getTime());
  sun.setUTCDate(mon.getUTCDate() + 6);
  return {
    isoYear,
    isoWeek,
    dayOfYear,
    weekString: `${isoYear}-W${String(isoWeek).padStart(2, '0')}-${utcDay}`,
    weekStart: mon.toISOString().slice(0, 10),
    weekEnd: sun.toISOString().slice(0, 10),
  };
}

export function sqlInClause(rawLines, { quote = 'auto', dedupe = true } = {}) {
  let items = String(rawLines ?? '').split(/\r?\n|,/).map((s) => s.trim()).filter(Boolean);
  if (dedupe) items = [...new Set(items)];
  if (!items.length) return '';
  const fmt = items.map((v) => {
    const isNum = /^-?\d+(?:\.\d+)?$/.test(v);
    if (quote === 'none' || (quote === 'auto' && isNum)) return v;
    return `'${v.replace(/'/g, "''")}'`;
  });
  return `IN (${fmt.join(', ')})`;
}

export function buildRequestSnippets({ method = 'POST', url = 'https://api.example.com/v1/items', headers = [], body = '' } = {}) {
  const m = String(method).toUpperCase();
  const safeUrl = String(url).trim() || 'https://api.example.com/';
  const cleanHdrs = headers.filter(([k]) => k && k.trim());
  const hasBody = !['GET', 'HEAD'].includes(m) && String(body).trim().length > 0;

  const curlParts = [`curl -X ${m} "${safeUrl}"`];
  for (const [k, v] of cleanHdrs) curlParts.push(`  -H "${k}: ${v}"`);
  if (hasBody) curlParts.push(`  -d '${body.replace(/'/g, "'\\''")}'`);

  const hdrObj = Object.fromEntries(cleanHdrs);
  const fetchOpts = { method: m };
  if (cleanHdrs.length) fetchOpts.headers = hdrObj;
  if (hasBody) fetchOpts.body = body;
  const fetchCode = `const response = await fetch(${JSON.stringify(safeUrl)}, ${JSON.stringify(fetchOpts, null, 2)});\nconst data = await response.json();`;

  const axCfg = { method: m.toLowerCase(), url: safeUrl };
  if (cleanHdrs.length) axCfg.headers = hdrObj;
  if (hasBody) {
    try { axCfg.data = JSON.parse(body); }
    catch { axCfg.data = body; }
  }
  const axiosCode = `import axios from "axios";\n\nconst { data } = await axios(${JSON.stringify(axCfg, null, 2)});`;

  const httpieParts = [`http ${m} "${safeUrl}"`];
  for (const [k, v] of cleanHdrs) httpieParts.push(`  "${k}:${v}"`);
  if (hasBody) httpieParts.push(`  --raw '${body.replace(/'/g, "'\\''")}'`);

  return {
    curl: curlParts.join(' \\\n'),
    fetch: fetchCode,
    axios: axiosCode,
    httpie: httpieParts.join(' \\\n'),
  };
}

export function factorialBigInt(n) {
  const val = Number(n);
  if (!Number.isInteger(val) || val < 0 || val > 500) throw new Error('Enter an integer from 0 to 500.');
  let acc = 1n;
  for (let i = 2n; i <= BigInt(val); i += 1n) acc *= i;
  const str = acc.toString();
  return { n: val, exact: str, digits: str.length };
}
