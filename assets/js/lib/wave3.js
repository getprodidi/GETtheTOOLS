// Pure DSP, statistics, mortgage math, URL/Git/UA/text/Markdown/CSV helpers for Wave 3 tools.
import { resampleLinear } from './media-dsp.js';

/** WSOLA overlap-add time-scaler: changes duration by `1 / rate` without changing pitch. */
export function wsolaTimeScale(channel, rate = 1.0, sampleRate = 44100) {
  const src = channel instanceof Float32Array ? channel : new Float32Array(channel);
  const r = Math.max(0.25, Math.min(4.0, Number(rate) || 1));
  if (Math.abs(r - 1) < 1e-4 || src.length < 256) return new Float32Array(src);

  let winLen = Math.round(sampleRate * 0.04);
  if (winLen % 2) winLen += 1;
  winLen = Math.max(256, Math.min(4096, winLen));
  const half = winLen / 2;
  const search = Math.max(16, Math.round(half / 2));

  const hann = new Float32Array(winLen);
  for (let i = 0; i < winLen; i += 1) hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (winLen - 1)));

  const outLen = Math.max(winLen, Math.round(src.length / r));
  const out = new Float32Array(outLen);
  const norm = new Float32Array(outLen);

  // Place first frame verbatim, then step across output frames aligning with natural continuation.
  for (let i = 0; i < Math.min(winLen, outLen, src.length); i += 1) {
    out[i] += src[i] * hann[i];
    norm[i] += hann[i];
  }

  let outPos = half;
  let naturalRef = half;
  while (outPos + winLen <= outLen) {
    const targetIn = Math.min(Math.max(0, Math.round(outPos * r)), Math.max(0, src.length - winLen));
    const minOff = Math.max(0, targetIn - search);
    const maxOff = Math.min(Math.max(0, src.length - winLen), targetIn + search);

    let bestOff = targetIn;
    let bestScore = -Infinity;
    const natClamped = Math.min(Math.max(0, naturalRef), Math.max(0, src.length - half));
    for (let cand = minOff; cand <= maxOff; cand += 2) {
      let num = 0;
      let den = 0;
      for (let k = 0; k < half; k += 2) {
        const a = src[cand + k];
        const b = src[natClamped + k];
        num += a * b;
        den += a * a + b * b;
      }
      const score = den > 1e-9 ? num / den : 0;
      if (score > bestScore) {
        bestScore = score;
        bestOff = cand;
      }
    }

    for (let i = 0; i < winLen; i += 1) {
      out[outPos + i] += src[bestOff + i] * hann[i];
      norm[outPos + i] += hann[i];
    }
    naturalRef = bestOff + half;
    outPos += half;
  }

  for (let i = 0; i < outLen; i += 1) {
    if (norm[i] > 1e-6) out[i] /= norm[i];
  }
  return out;
}

/** Shifts audio pitch by `semitones` while preserving the original duration. */
export function pitchShiftWsola(channel, semitones = 0, sampleRate = 44100) {
  const src = channel instanceof Float32Array ? channel : new Float32Array(channel);
  const st = Math.max(-12, Math.min(12, Number(semitones) || 0));
  if (Math.abs(st) < 0.01) return new Float32Array(src);
  const factor = 2 ** (st / 12);
  // First stretch duration by `factor` (rate = 1 / factor) without pitch change, then resample by `factor`.
  const stretched = wsolaTimeScale(src, 1 / factor, sampleRate);
  const resampled = resampleLinear(stretched, factor);
  if (resampled.length === src.length) return resampled;
  const matched = new Float32Array(src.length);
  matched.set(resampled.subarray(0, Math.min(resampled.length, src.length)));
  return matched;
}

/** Full descriptive statistics, quartiles, skewness, IQR outliers and histogram bins. */
export function computeStatistics(values, binCount = 10) {
  const nums = (Array.isArray(values) ? values : [])
    .map(Number)
    .filter((n) => Number.isFinite(n));
  const count = nums.length;
  if (!count) throw new Error('Provide at least one finite number.');
  const sorted = [...nums].sort((a, b) => a - b);
  const sum = sorted.reduce((a, b) => a + b, 0);
  const mean = sum / count;

  const quantile = (p) => {
    const idx = (count - 1) * p;
    const lo = Math.floor(idx);
    const hi = Math.ceil(idx);
    if (lo === hi) return sorted[lo];
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
  };
  const q1 = quantile(0.25);
  const median = quantile(0.5);
  const q3 = quantile(0.75);
  const iqr = q3 - q1;

  const freq = new Map();
  let maxFreq = 0;
  for (const n of sorted) {
    const c = (freq.get(n) || 0) + 1;
    freq.set(n, c);
    if (c > maxFreq) maxFreq = c;
  }
  const modes = maxFreq > 1 ? [...freq.entries()].filter(([, c]) => c === maxFreq).map(([v]) => v) : [];

  let sqDiff = 0;
  let cuDiff = 0;
  for (const n of sorted) {
    const d = n - mean;
    sqDiff += d * d;
    cuDiff += d * d * d;
  }
  const variancePop = sqDiff / count;
  const varianceSample = count > 1 ? sqDiff / (count - 1) : 0;
  const stdPop = Math.sqrt(variancePop);
  const stdSample = Math.sqrt(varianceSample);
  const skewness = stdPop > 0 ? (cuDiff / count) / (stdPop ** 3) : 0;

  const lowFence = q1 - 1.5 * iqr;
  const highFence = q3 + 1.5 * iqr;
  const outliers = sorted.filter((n) => n < lowFence || n > highFence);

  const min = sorted[0];
  const max = sorted[count - 1];
  const range = max - min;
  const binsN = Math.max(1, Math.min(24, binCount));
  const histogram = [];
  if (range === 0) {
    histogram.push({ start: min, end: max, count });
  } else {
    const width = range / binsN;
    for (let b = 0; b < binsN; b += 1) histogram.push({ start: min + b * width, end: min + (b + 1) * width, count: 0 });
    for (const n of sorted) {
      const idx = Math.min(binsN - 1, Math.floor((n - min) / width));
      histogram[idx].count += 1;
    }
  }

  return {
    count, sum, mean, median, modes, min, max, range,
    variancePop, varianceSample, stdPop, stdSample,
    q1, q3, iqr, skewness, lowFence, highFence, outliers, histogram,
  };
}

/** Computes mortgage PITI breakdown, baseline schedule and extra-payment savings. */
export function mortgagePlan({
  homePrice = 350000,
  downPaymentPct = 20,
  apr = 6.25,
  years = 30,
  propertyTaxYear = 3600,
  insuranceYear = 1400,
  hoaMonthly = 0,
  extraMonthly = 0,
} = {}) {
  const price = Math.max(1, Number(homePrice) || 1);
  const downPct = Math.max(0, Math.min(99, Number(downPaymentPct) || 0));
  const downAmount = price * (downPct / 100);
  const principal = price - downAmount;
  const nMonths = Math.max(1, Math.round((Number(years) || 30) * 12));
  const r = Math.max(0, Number(apr) || 0) / 100 / 12;

  const monthlyPI = r === 0
    ? principal / nMonths
    : (principal * r * ((1 + r) ** nMonths)) / (((1 + r) ** nMonths) - 1);

  const simulate = (extra) => {
    let bal = principal;
    let totalInterest = 0;
    let m = 0;
    const yearly = [];
    let yrInt = 0;
    let yrPrin = 0;
    while (bal > 0.005 && m < nMonths + 600) {
      m += 1;
      const intPaid = bal * r;
      const prinPaid = Math.min(bal, monthlyPI - intPaid + extra);
      bal = Math.max(0, bal - prinPaid);
      totalInterest += intPaid;
      yrInt += intPaid;
      yrPrin += prinPaid;
      if (m % 12 === 0 || bal <= 0.005) {
        yearly.push({ year: Math.ceil(m / 12), principalPaid: yrPrin, interestPaid: yrInt, remainingBalance: bal });
        yrInt = 0;
        yrPrin = 0;
      }
    }
    return { months: m, totalInterest, totalPaid: principal + totalInterest, yearly };
  };

  const base = simulate(0);
  const accel = simulate(Math.max(0, Number(extraMonthly) || 0));
  const taxMonth = Math.max(0, Number(propertyTaxYear) || 0) / 12;
  const insMonth = Math.max(0, Number(insuranceYear) || 0) / 12;
  const hoa = Math.max(0, Number(hoaMonthly) || 0);
  const monthlyTotal = monthlyPI + taxMonth + insMonth + hoa;

  return {
    principal,
    downAmount,
    monthlyPI,
    taxMonth,
    insMonth,
    hoaMonthly: hoa,
    monthlyTotal,
    baseMonths: base.months,
    baseInterest: base.totalInterest,
    baseTotalPaid: base.totalPaid,
    accelMonths: accel.months,
    accelInterest: accel.totalInterest,
    monthsSaved: Math.max(0, base.months - accel.months),
    interestSaved: Math.max(0, base.totalInterest - accel.totalInterest),
    schedule: accel.yearly,
  };
}

const DEFAULT_TRACKERS = new Set([
  'fbclid', 'gclid', 'gbraid', 'wbraid', 'dclid', 'yclid', 'mc_cid', 'mc_eid',
  '_hsenc', '_hsmi', 'hsctatracking', 'igshid', 'igsh', 'si', 'ref', 'ref_src',
  'ref_url', 'spm', 'mkt_tok', 'vero_id', '_openstat', 'oly_enc_id', 'oly_anon_id',
  'wickedid', 'twclid', 's_cid', 'msclkid', 'ttclid', 'scid',
]);

export function cleanTrackingUrl(rawUrl, extraParams = []) {
  const raw = String(rawUrl ?? '').trim();
  const extraSet = new Set(extraParams.map((p) => p.trim().toLowerCase()).filter(Boolean));
  const url = new URL(raw);
  const removed = [];
  const kept = [];
  for (const [k, v] of [...url.searchParams.entries()]) {
    const lk = k.toLowerCase();
    if (lk.startsWith('utm_') || DEFAULT_TRACKERS.has(lk) || extraSet.has(lk)) {
      removed.push([k, v]);
    } else {
      kept.push([k, v]);
    }
  }
  url.search = '';
  for (const [k, v] of kept) url.searchParams.append(k, v);
  return { original: raw, cleaned: url.toString(), removed, kept };
}

export function parseUserAgentString(uaRaw) {
  const ua = String(uaRaw ?? '').trim();
  let browser = 'Unknown';
  let browserVersion = '';
  if (/EdgA?\/([\d.]+)/.test(ua)) { browser = 'Microsoft Edge'; browserVersion = RegExp.$1; }
  else if (/OPR\/([\d.]+)/.test(ua)) { browser = 'Opera'; browserVersion = RegExp.$1; }
  else if (/SamsungBrowser\/([\d.]+)/.test(ua)) { browser = 'Samsung Internet'; browserVersion = RegExp.$1; }
  else if (/Firefox\/([\d.]+)/.test(ua)) { browser = 'Mozilla Firefox'; browserVersion = RegExp.$1; }
  else if (/CriOS\/([\d.]+)/.test(ua)) { browser = 'Chrome (iOS)'; browserVersion = RegExp.$1; }
  else if (/Chrome\/([\d.]+)/.test(ua) && !/Chromium/.test(ua)) { browser = 'Google Chrome'; browserVersion = RegExp.$1; }
  else if (/Chromium\/([\d.]+)/.test(ua)) { browser = 'Chromium'; browserVersion = RegExp.$1; }
  else if (/Version\/([\d.]+).*Safari/.test(ua)) { browser = 'Safari'; browserVersion = RegExp.$1; }
  else if (/curl\/([\d.]+)/i.test(ua)) { browser = 'cURL'; browserVersion = RegExp.$1; }

  let engine = 'Unknown';
  if (/Gecko\/\d+/.test(ua) && /Firefox/.test(ua)) engine = 'Gecko';
  else if (/AppleWebKit\/([\d.]+)/.test(ua)) engine = /Chrome|Chromium|Edg|OPR/.test(ua) ? 'Blink' : 'WebKit';
  else if (/Trident/.test(ua)) engine = 'Trident';

  let os = 'Unknown';
  if (/Windows NT 10\.0/.test(ua)) os = 'Windows 10/11';
  else if (/Windows NT ([\d.]+)/.test(ua)) os = `Windows NT ${RegExp.$1}`;
  else if (/Android ([\d.]+)/.test(ua)) os = `Android ${RegExp.$1}`;
  else if (/iPhone OS ([\d_]+)|CPU OS ([\d_]+)/.test(ua)) os = `iOS ${(RegExp.$1 || RegExp.$2).replace(/_/g, '.')}`;
  else if (/Mac OS X ([\d_]+)/.test(ua)) os = `macOS ${RegExp.$1.replace(/_/g, '.')}`;
  else if (/CrOS/.test(ua)) os = 'ChromeOS';
  else if (/Linux/.test(ua)) os = 'Linux';

  let device = 'Desktop';
  if (/bot|crawler|spider|slurp|curl|wget/i.test(ua)) device = 'Bot / CLI';
  else if (/iPad|Tablet|Nexus 7|Nexus 10|SM-T/i.test(ua)) device = 'Tablet';
  else if (/Mobile|Android.*Mobile|iPhone|iPod/i.test(ua)) device = 'Mobile';

  return { ua, browser, browserVersion, engine, os, device };
}

export function parseGitHubUrl(raw) {
  const input = String(raw ?? '').trim();
  const u = new URL(input.startsWith('http') ? input : `https://${input}`);
  if (!/^(?:www\.)?github\.com$/i.test(u.hostname)) throw new Error('Enter a github.com URL.');
  const parts = u.pathname.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
  if (parts.length < 2) throw new Error('URL must contain both owner and repository.');
  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/i, '');
  const sub = parts[2] || 'repo';
  let ref = 'HEAD';
  let path = '';
  let number = '';
  if ((sub === 'blob' || sub === 'tree' || sub === 'raw') && parts.length >= 4) {
    ref = parts[3];
    path = parts.slice(4).join('/');
  } else if ((sub === 'pull' || sub === 'issues' || sub === 'commit') && parts[3]) {
    number = parts[3];
  }
  const refOrMain = ref === 'HEAD' ? 'main' : ref;
  const rawUrl = path
    ? `https://raw.githubusercontent.com/${owner}/${repo}/${refOrMain}/${path}`
    : `https://raw.githubusercontent.com/${owner}/${repo}/${refOrMain}/README.md`;
  return {
    owner,
    repo,
    kind: sub,
    ref: refOrMain,
    path,
    number,
    httpsClone: `https://github.com/${owner}/${repo}.git`,
    sshClone: `git@github.com:${owner}/${repo}.git`,
    rawUrl,
    jsdelivrUrl: path ? `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${refOrMain}/${path}` : '',
    zipUrl: `https://github.com/${owner}/${repo}/archive/refs/heads/${refOrMain}.zip`,
    tarUrl: `https://github.com/${owner}/${repo}/archive/refs/heads/${refOrMain}.tar.gz`,
  };
}

export function formatConventionalCommit({
  type = 'feat',
  scope = '',
  breaking = false,
  description = '',
  body = '',
  breakingDesc = '',
  issues = '',
} = {}) {
  const cleanScope = String(scope).trim().replace(/\s+/g, '-');
  const bang = breaking ? '!' : '';
  const sc = cleanScope ? `(${cleanScope})` : '';
  const header = `${type}${sc}${bang}: ${String(description).trim()}`;
  const blocks = [header];
  if (String(body).trim()) blocks.push(String(body).trim());
  const footers = [];
  if (breaking && String(breakingDesc).trim()) footers.push(`BREAKING CHANGE: ${String(breakingDesc).trim()}`);
  const iss = String(issues).trim();
  if (iss) footers.push(/^(Refs|Closes|Fixes)\b/i.test(iss) ? iss : `Closes ${iss}`);
  if (footers.length) blocks.push(footers.join('\n'));
  return blocks.join('\n\n');
}

export function buildGitBranchName({ type = 'feat', ticket = '', summary = '' } = {}) {
  const cleanSummary = String(summary).trim().toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
  const cleanTicket = String(ticket).trim().replace(/[^a-zA-Z0-9_-]+/g, '');
  const parts = [cleanTicket, cleanSummary].filter(Boolean).join('-');
  return `${type}/${parts || 'update'}`;
}

export function inspectWhitespaceChars(text) {
  const s = String(text ?? '');
  const counts = { spaces: 0, tabs: 0, nbsp: 0, zeroWidth: 0, cr: 0, lf: 0, bidi: 0, softHyphen: 0 };
  const invisible = [];
  let visual = '';
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    const code = ch.charCodeAt(0);
    if (ch === ' ') { counts.spaces += 1; visual += '·'; }
    else if (ch === '\t') { counts.tabs += 1; visual += '→   '; }
    else if (ch === '\r') { counts.cr += 1; visual += '↵'; }
    else if (ch === '\n') { counts.lf += 1; visual += '¶\n'; }
    else if (code === 0x00a0) { counts.nbsp += 1; visual += '[NBSP]'; invisible.push({ index: i, code: 'U+00A0', name: 'Non-Breaking Space' }); }
    else if (code === 0x00ad) { counts.softHyphen += 1; visual += '[SHY]'; invisible.push({ index: i, code: 'U+00AD', name: 'Soft Hyphen' }); }
    else if (code === 0x200b) { counts.zeroWidth += 1; visual += '[ZWSP]'; invisible.push({ index: i, code: 'U+200B', name: 'Zero-Width Space' }); }
    else if (code === 0x200c) { counts.zeroWidth += 1; visual += '[ZWNJ]'; invisible.push({ index: i, code: 'U+200C', name: 'Zero-Width Non-Joiner' }); }
    else if (code === 0x200d) { counts.zeroWidth += 1; visual += '[ZWJ]'; invisible.push({ index: i, code: 'U+200D', name: 'Zero-Width Joiner' }); }
    else if (code === 0xfeff) { counts.zeroWidth += 1; visual += '[BOM]'; invisible.push({ index: i, code: 'U+FEFF', name: 'Byte Order Mark' }); }
    else if ((code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069)) {
      counts.bidi += 1;
      const hex = `U+${code.toString(16).toUpperCase().padStart(4, '0')}`;
      visual += `[${hex}]`;
      invisible.push({ index: i, code: hex, name: 'Bidi Control Character' });
    } else {
      visual += ch;
    }
  }
  return { visual, counts, invisible };
}

export function stripInvisibleChars(text, { convertNbsp = true } = {}) {
  let out = String(text ?? '').replace(/[\u200B-\u200D\uFEFF\u00AD\u202A-\u202E\u2066-\u2069]/g, '');
  if (convertNbsp) out = out.replace(/\u00A0/g, ' ');
  return out;
}

export function convertSmartQuotes(text, { mode = 'straighten', dashes = true, ellipsis = true } = {}) {
  let out = String(text ?? '');
  if (mode === 'straighten') {
    out = out.replace(/[\u201C\u201D\u201E\u00AB\u00BB]/g, '"').replace(/[\u2018\u2019\u201A\u2039\u203A]/g, "'");
    if (dashes) out = out.replace(/\u2014/g, '--').replace(/\u2013/g, '-');
    if (ellipsis) out = out.replace(/\u2026/g, '...');
  } else {
    out = out
      .replace(/(^|[\s(\[{\u2014-])"/g, '$1\u201C')
      .replace(/"/g, '\u201D')
      .replace(/(^|[\s(\[{\u2014-])'/g, '$1\u2018')
      .replace(/'/g, '\u2019');
    if (dashes) out = out.replace(/--/g, '\u2014');
    if (ellipsis) out = out.replace(/\.\.\./g, '\u2026');
  }
  return out;
}

export function toggleLineNumbers(text, { remove = false, start = 1, separator = '. ', pad = false } = {}) {
  const lines = String(text ?? '').split(/\r?\n/);
  if (remove) {
    return lines.map((line) => line.replace(/^\s*\d+(?:[.):\-\s]+|\t)/, '')).join('\n');
  }
  const width = pad ? String(start + lines.length - 1).length : 0;
  return lines.map((line, i) => {
    const n = String(start + i).padStart(width, ' ');
    return `${n}${separator}${line}`;
  }).join('\n');
}

export function buildMarkdownTocAndLinks(md, { maxDepth = 4 } = {}) {
  const lines = String(md ?? '').split(/\r?\n/);
  const slugCount = new Map();
  const headings = [];
  const links = [];
  const images = [];
  let inFence = false;
  let lastLevel = 0;
  const warnings = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^\s*(?:```|~~~)/.test(line)) { inFence = !inFence; continue; }
    if (inFence) continue;

    const hm = /^(#{1,6})\s+(.+?)\s*#*$/.exec(line);
    if (hm) {
      const level = hm[1].length;
      const title = hm[2].replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[`*_~]/g, '').trim();
      let baseSlug = title.toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-');
      const seen = slugCount.get(baseSlug) || 0;
      slugCount.set(baseSlug, seen + 1);
      const slug = seen ? `${baseSlug}-${seen}` : baseSlug;
      if (lastLevel && level > lastLevel + 1) {
        warnings.push(`Line ${i + 1}: H${level} "${title}" skips a level after H${lastLevel}`);
      }
      lastLevel = level;
      if (level <= maxDepth) headings.push({ level, title, slug, line: i + 1 });
    }

    for (const m of line.matchAll(/(!)?\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g)) {
      if (m[1]) images.push({ alt: m[2], url: m[3], line: i + 1 });
      else links.push({ label: m[2], url: m[3], line: i + 1 });
    }
  }

  const minLevel = headings.length ? Math.min(...headings.map((h) => h.level)) : 1;
  const toc = headings.map((h) => `${'  '.repeat(h.level - minLevel)}- [${h.title}](#${h.slug})`).join('\n');
  return { toc, headings, links, images, warnings };
}
