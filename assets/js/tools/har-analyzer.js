import { el } from '../lib/dom.js';
import { formatBytes } from '../lib/format.js';
import { createSampleHar, entryToCurl, parseHarText, redactHarObject } from '../lib/har.js';
import {
  button, checkbox, copyWithToast, downloadText, pickFiles, select, stats, textInput, toast,
} from '../ui.js';

export default {
  mount(root, ctx = {}) {
    let harData = parseHarText(ctx.text?.trim() || createSampleHar());
    let query = '';
    let statusFilter = 'all';
    let kindFilter = 'all';
    let selectedIdx = harData.entries[0]?.idx || null;
    let redactSecrets = true;

    const statusEl = el('div', { class: 'tool-status' }, 'Loaded sample HAR trace. Open any .har file locally; cookies and tokens stay on your device.');
    const metricsEl = el('div');
    const tbody = el('tbody');
    const inspectorEl = el('div', { class: 'har-inspector' });

    const searchIn = textInput('', {
      placeholder: 'Filter by URL, host, or status...',
      'aria-label': 'Filter HAR requests',
      onInput: (e) => { query = e.target.value.trim().toLowerCase(); renderTable(); },
    });

    function filteredEntries() {
      return harData.entries.filter((e) => {
        if (query && !e.url.toLowerCase().includes(query) && !String(e.status).includes(query) && !e.method.toLowerCase().includes(query)) return false;
        if (statusFilter === 'ok' && (e.status < 200 || e.status >= 400)) return false;
        if (statusFilter === 'err' && e.status > 0 && e.status < 400) return false;
        if (statusFilter === 'slow' && e.totalMs < 400) return false;
        if (kindFilter !== 'all' && e.kind !== kindFilter) return false;
        return true;
      });
    }

    function renderInspector() {
      const entry = harData.entries.find((e) => e.idx === selectedIdx) || harData.entries[0];
      if (!entry) {
        inspectorEl.replaceChildren(el('p', { class: 'muted', style: 'padding:16px;' }, 'Select a request row to inspect headers, timings, and cURL snippet.'));
        return;
      }

      let prettyBody = entry.resBody || '(no response body captured in HAR)';
      if (entry.mime.includes('json') && entry.resBody) {
        try { prettyBody = JSON.stringify(JSON.parse(entry.resBody), null, 2); } catch {}
      }
      const curl = entryToCurl(entry, { redactSecrets });
      const t = entry.timings;
      const headersText = [
        '--- REQUEST HEADERS ---',
        ...entry.reqHeaders.map((h) => `${h.name}: ${h.value}`),
        '',
        '--- RESPONSE HEADERS ---',
        ...entry.resHeaders.map((h) => `${h.name}: ${h.value}`),
      ].join('\n');

      inspectorEl.replaceChildren(
        el('div', { class: 'har-ins-head' },
          el('div', { class: 'stack', style: 'gap:2px;' },
            el('strong', null, `${entry.method} ${entry.url}`),
            el('span', { class: 'muted', style: 'font-size:12px;font-family:var(--font-mono);' },
              `Status ${entry.status} ${entry.statusText} · ${formatBytes(entry.size)} · ${Math.round(entry.totalMs)} ms`),
          ),
          el('div', { class: 'row', style: 'gap:6px;' },
            checkbox('Redact Cookie/Auth in cURL', redactSecrets, (v) => { redactSecrets = v; renderInspector(); }),
            button('Copy cURL', () => copyWithToast(curl), { variant: 'primary', size: 'sm', icon: 'copy' }),
          ),
        ),
        el('div', { class: 'har-ins-grid' },
          el('div', { class: 'stack', style: 'gap:6px;' },
            el('span', { class: 'gmath-h' }, 'Timing Breakdown (ms)'),
            el('pre', { class: 'output', style: 'max-height:11rem;' },
              `Blocked: ${t.blocked} ms\nDNS:     ${t.dns} ms\nSSL/TLS: ${t.ssl} ms\nSend:    ${t.send} ms\nTTFB:    ${t.wait} ms\nReceive: ${t.receive} ms\nTotal:   ${Math.round(entry.totalMs)} ms`),
            el('span', { class: 'gmath-h' }, 'cURL Command'),
            el('pre', { class: 'output', style: 'max-height:11rem;' }, curl),
          ),
          el('div', { class: 'stack', style: 'gap:6px;' },
            el('span', { class: 'gmath-h' }, 'Headers'),
            el('pre', { class: 'output', style: 'max-height:11rem;' }, headersText),
            el('span', { class: 'gmath-h' }, entry.postData ? 'Request Body & Response Preview' : 'Response Body Preview'),
            el('pre', { class: 'output', style: 'max-height:11rem;' }, entry.postData ? `REQUEST:\n${entry.postData}\n\nRESPONSE:\n${prettyBody.slice(0, 8000)}` : prettyBody.slice(0, 8000)),
          ),
        ),
      );
    }

    function renderTable() {
      const list = filteredEntries();
      const span = Math.max(1, harData.spanMs);
      if (!list.length) {
        tbody.replaceChildren(el('tr', null, el('td', { colSpan: 6, class: 'muted' }, 'No requests match the current filter.')));
        return;
      }

      tbody.replaceChildren(
        ...list.slice(0, 400).map((e) => {
          const leftPct = Math.max(0, Math.min(98, (e.startMs / span) * 100));
          const widthPct = Math.max(1.5, Math.min(100 - leftPct, (e.totalMs / span) * 100));
          const stClass = e.status >= 400 || e.status === 0 ? 'har-st--err' : e.status >= 300 ? 'har-st--warn' : 'har-st--ok';

          return el('tr', { class: e.idx === selectedIdx ? 'is-selected' : '' },
            el('td', null, el('span', { class: 'har-method' }, e.method)),
            el('td', null, el('span', { class: `har-st ${stClass}` }, String(e.status || 'ERR'))),
            el('td', null,
              el('button', {
                type: 'button',
                class: 'har-url-btn',
                onClick: () => { selectedIdx = e.idx; renderTable(); renderInspector(); },
              }, `${e.host}${e.path}`),
            ),
            el('td', { class: 'num' }, formatBytes(e.size)),
            el('td', { class: 'num' }, `${Math.round(e.totalMs)} ms`),
            el('td', { class: 'har-wf-cell' },
              el('div', { class: 'har-wf-track', title: `Start +${Math.round(e.startMs)}ms, Duration ${Math.round(e.totalMs)}ms` },
                el('div', { class: 'har-wf-bar', style: `left:${leftPct.toFixed(2)}%;width:${widthPct.toFixed(2)}%;` }),
              ),
            ),
          );
        }),
      );
    }

    function refreshAll() {
      const list = harData.entries;
      metricsEl.replaceChildren(stats([
        ['Requests', String(list.length)],
        ['Errors (4xx/5xx)', String(harData.failedCount)],
        ['Slow (>=500ms)', String(harData.slowCount)],
        ['Payload bytes', formatBytes(harData.totalBytes)],
        ['Waterfall span', `${Math.round(harData.spanMs)} ms`],
      ]));
      renderTable();
      renderInspector();
    }

    async function loadFile(file) {
      if (!file) return;
      try {
        harData = parseHarText(await file.text());
        selectedIdx = harData.entries[0]?.idx || null;
        refreshAll();
        statusEl.textContent = `Loaded ${harData.entries.length} requests from ${file.name}.`;
        statusEl.className = 'tool-status is-ok';
      } catch (err) {
        statusEl.textContent = err.message;
        statusEl.className = 'tool-status is-error';
        toast(err.message, 'error');
      }
    }

    const topBar = el('div', { class: 'studio__bar' },
      button('Open .har file', async () => {
        const [f] = await pickFiles({ accept: '.har,.json,application/json' });
        if (f) loadFile(f);
      }, { variant: 'primary', size: 'sm', icon: 'upload' }),
      button('Sample HAR', () => {
        harData = parseHarText(createSampleHar());
        selectedIdx = harData.entries[0]?.idx || null;
        refreshAll();
      }, { size: 'sm' }),
      select([['all', 'Status: All'], ['ok', '2xx / 3xx OK'], ['err', '4xx / 5xx Errors'], ['slow', 'Slow (>=400ms)']], statusFilter, (v) => { statusFilter = v; renderTable(); }, { 'aria-label': 'Filter by HTTP status' }),
      select([['all', 'Type: All'], ['xhr', 'XHR / API'], ['script', 'JavaScript'], ['style', 'CSS'], ['doc', 'HTML'], ['image', 'Images']], kindFilter, (v) => { kindFilter = v; renderTable(); }, { 'aria-label': 'Filter by resource type' }),
      button('Export CSV', () => {
        const rows = ['idx,method,status,kind,size_bytes,duration_ms,url', ...filteredEntries().map((e) => `${e.idx},${e.method},${e.status},${e.kind},${e.size},${Math.round(e.totalMs)},"${e.url.replace(/"/g, '""')}"`)];
        downloadText(rows.join('\n'), 'har-summary.csv', 'text/csv;charset=utf-8');
        toast('Exported CSV summary');
      }, { size: 'sm', icon: 'download' }),
      button('Download Redacted HAR', () => {
        const redacted = redactHarObject(harData.raw);
        downloadText(JSON.stringify(redacted, null, 2), 'redacted.har', 'application/json');
        toast('Exported sanitized HAR without Cookies/Auth headers');
      }, { size: 'sm', icon: 'shield' }),
    );

    const tableWrap = el('div', { class: 'table-wrap', style: 'max-height:360px;' },
      el('table', { class: 'table' },
        el('thead', null, el('tr', null, el('th', null, 'Method'), el('th', null, 'Status'), el('th', null, 'URL'), el('th', { class: 'num' }, 'Size'), el('th', { class: 'num' }, 'Time'), el('th', null, 'Waterfall'))),
        tbody,
      ),
    );

    const shell = el('div', { class: 'studio' },
      topBar,
      el('div', { class: 'stack', style: 'padding:14px;' },
        searchIn,
        tableWrap,
        inspectorEl,
      ),
    );
    root.replaceChildren(el('div', { class: 'stack' }, shell, metricsEl, statusEl));

    if (ctx.files?.[0]) loadFile(ctx.files[0]);
    else refreshAll();

    return () => {};
  },
};
