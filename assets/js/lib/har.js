// Pure-JS HAR 1.2 log parser, timing waterfall normalizer, privacy redactor, and cURL builder.

export function createSampleHar() {
  const t0 = new Date('2026-12-08T09:00:00.000Z').toISOString();
  return JSON.stringify({
    log: {
      version: '1.2',
      creator: { name: 'GETtheTOOLS Sample Trace', version: '1.0' },
      entries: [
        {
          startedDateTime: t0,
          time: 142,
          request: {
            method: 'GET',
            url: 'https://app.example.org/',
            headers: [{ name: 'Accept', value: 'text/html' }, { name: 'User-Agent', value: 'Browser/1.0' }],
            queryString: [],
          },
          response: {
            status: 200,
            statusText: 'OK',
            headers: [{ name: 'Content-Type', value: 'text/html; charset=utf-8' }],
            content: { size: 18420, mimeType: 'text/html', text: '<!doctype html><html>...</html>' },
          },
          timings: { blocked: 6, dns: 18, ssl: 32, send: 2, wait: 64, receive: 20 },
        },
        {
          startedDateTime: new Date('2026-12-08T09:00:00.155Z').toISOString(),
          time: 94,
          request: {
            method: 'GET',
            url: 'https://app.example.org/assets/app.js',
            headers: [{ name: 'Accept', value: '*/*' }],
            queryString: [],
          },
          response: {
            status: 200,
            statusText: 'OK',
            headers: [{ name: 'Content-Type', value: 'application/javascript' }, { name: 'Cache-Control', value: 'public, max-age=31536000' }],
            content: { size: 94210, mimeType: 'application/javascript' },
          },
          timings: { blocked: 2, dns: 0, ssl: 0, send: 1, wait: 48, receive: 43 },
        },
        {
          startedDateTime: new Date('2026-12-08T09:00:00.270Z').toISOString(),
          time: 615,
          request: {
            method: 'POST',
            url: 'https://api.example.org/v1/orders?include=items',
            headers: [
              { name: 'Content-Type', value: 'application/json' },
              { name: 'Authorization', value: 'Bearer sample-secret-token' },
              { name: 'Cookie', value: 'sid=local_session_example' },
            ],
            queryString: [{ name: 'include', value: 'items' }],
            postData: { mimeType: 'application/json', text: '{"sku":"PRO-ANNUAL","qty":1}' },
          },
          response: {
            status: 201,
            statusText: 'Created',
            headers: [{ name: 'Content-Type', value: 'application/json' }],
            content: { size: 312, mimeType: 'application/json', text: '{"id":"ord_901","status":"confirmed","total":4900}' },
          },
          timings: { blocked: 12, dns: 22, ssl: 45, send: 4, wait: 512, receive: 20 },
        },
        {
          startedDateTime: new Date('2026-12-08T09:00:00.910Z').toISOString(),
          time: 185,
          request: {
            method: 'GET',
            url: 'https://api.example.org/v1/metrics/quota',
            headers: [{ name: 'Accept', value: 'application/json' }],
            queryString: [],
          },
          response: {
            status: 429,
            statusText: 'Too Many Requests',
            headers: [{ name: 'Content-Type', value: 'application/json' }, { name: 'Retry-After', value: '30' }],
            content: { size: 96, mimeType: 'application/json', text: '{"error":"rate_limited","retry_after":30}' },
          },
          timings: { blocked: 3, dns: 0, ssl: 0, send: 2, wait: 175, receive: 5 },
        },
      ],
    },
  }, null, 2);
}

export function inferHarKind(mime, url) {
  const m = String(mime || '').toLowerCase();
  const u = String(url || '').toLowerCase();
  if (m.includes('json') || u.includes('/api/') || u.includes('/v1/')) return 'xhr';
  if (m.includes('javascript') || /\.m?js(\?|$)/.test(u)) return 'script';
  if (m.includes('css') || /\.css(\?|$)/.test(u)) return 'style';
  if (m.startsWith('image/') || /\.(png|jpe?g|webp|svg|gif|ico)(\?|$)/.test(u)) return 'image';
  if (m.includes('html')) return 'doc';
  return 'other';
}

export function parseHarText(rawText) {
  const data = JSON.parse(String(rawText || ''));
  const rawEntries = data?.log?.entries;
  if (!Array.isArray(rawEntries)) throw new Error('Invalid HAR file: missing log.entries array');

  const times = rawEntries.map((e) => Date.parse(e.startedDateTime || '')).filter(Number.isFinite);
  const tMin = times.length ? Math.min(...times) : 0;

  let maxEnd = 1;
  const entries = rawEntries.map((e, idx) => {
    const startAbs = Date.parse(e.startedDateTime || '');
    const startOffset = Number.isFinite(startAbs) ? Math.max(0, startAbs - tMin) : idx * 20;
    const t = e.timings || {};
    const dns = Math.max(0, Number(t.dns) || 0);
    const ssl = Math.max(0, Number(t.ssl) || 0);
    const wait = Math.max(0, Number(t.wait) || 0);
    const receive = Math.max(0, Number(t.receive) || 0);
    const blocked = Math.max(0, Number(t.blocked) || 0);
    const send = Math.max(0, Number(t.send) || 0);
    const totalMs = Math.max(0, Number(e.time) || (blocked + dns + ssl + send + wait + receive));
    maxEnd = Math.max(maxEnd, startOffset + totalMs);

    const urlStr = e.request?.url || '';
    let host = '';
    let path = urlStr;
    try {
      const u = new URL(urlStr);
      host = u.host;
      path = `${u.pathname}${u.search}`;
    } catch {}

    const status = Number(e.response?.status) || 0;
    const size = Math.max(0, Number(e.response?.content?.size ?? e.response?.bodySize) || 0);
    const mime = e.response?.content?.mimeType || '';
    return {
      idx: idx + 1,
      method: e.request?.method || 'GET',
      url: urlStr,
      host,
      path,
      status,
      statusText: e.response?.statusText || '',
      mime,
      kind: inferHarKind(mime, urlStr),
      size,
      startMs: startOffset,
      totalMs,
      timings: { blocked, dns, ssl, send, wait, receive },
      reqHeaders: e.request?.headers || [],
      resHeaders: e.response?.headers || [],
      postData: e.request?.postData?.text || '',
      resBody: e.response?.content?.text || '',
    };
  });

  const failedCount = entries.filter((e) => e.status >= 400 || e.status === 0).length;
  const slowCount = entries.filter((e) => e.totalMs >= 500).length;
  const totalBytes = entries.reduce((sum, e) => sum + e.size, 0);

  return { entries, spanMs: maxEnd, failedCount, slowCount, totalBytes, raw: data };
}

const SENSITIVE_HEADER_RE = /^(authorization|cookie|set-cookie|x-api-key|x-auth-token|proxy-authorization)$/i;

export function entryToCurl(entry, { redactSecrets = true } = {}) {
  const esc = (s) => `'${String(s).replace(/'/g, "'\\''")}'`;
  const parts = [`curl -X ${entry.method || 'GET'} ${esc(entry.url || '')}`];
  for (const h of entry.reqHeaders || []) {
    if (!h?.name || h.name.startsWith(':')) continue;
    const val = redactSecrets && SENSITIVE_HEADER_RE.test(h.name) ? '[REDACTED]' : (h.value || '');
    parts.push(`  -H ${esc(`${h.name}: ${val}`)}`);
  }
  if (entry.postData) {
    parts.push(`  --data-raw ${esc(entry.postData)}`);
  }
  return parts.join(' \\\n');
}

export function redactHarObject(rawHar) {
  const clone = JSON.parse(JSON.stringify(rawHar));
  for (const e of clone?.log?.entries || []) {
    for (const h of e.request?.headers || []) {
      if (SENSITIVE_HEADER_RE.test(h.name || '')) h.value = '[REDACTED]';
    }
    for (const h of e.response?.headers || []) {
      if (SENSITIVE_HEADER_RE.test(h.name || '')) h.value = '[REDACTED]';
    }
    if (e.request?.cookies) e.request.cookies = [];
    if (e.response?.cookies) e.response.cookies = [];
  }
  return clone;
}
