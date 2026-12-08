import { el } from '../lib/dom.js';
import { copyWithToast, segmented, stack, table, textInput } from '../ui.js';

const STATUSES = [
  [100, 'Continue', '1xx', 'Client may continue sending the request body.'],
  [101, 'Switching Protocols', '1xx', 'Server agrees to upgrade protocol (such as HTTP to WebSocket).'],
  [200, 'OK', '2xx', 'Request succeeded cleanly.'],
  [201, 'Created', '2xx', 'New resource created; Location header typically identifies it.'],
  [202, 'Accepted', '2xx', 'Request received for asynchronous processing.'],
  [204, 'No Content', '2xx', 'Succeeded with no response body (common on DELETE or PUT).'],
  [206, 'Partial Content', '2xx', 'Returned requested byte range (Range header).'],
  [301, 'Moved Permanently', '3xx', 'Resource moved permanently to URL in Location header; cacheable.'],
  [302, 'Found', '3xx', 'Temporary redirect; browsers often rewrite POST to GET.'],
  [304, 'Not Modified', '3xx', 'Cached copy matches server version (ETag / If-Modified-Since).'],
  [307, 'Temporary Redirect', '3xx', 'Temporary redirect keeping original HTTP method and body.'],
  [308, 'Permanent Redirect', '3xx', 'Permanent redirect keeping original HTTP method and body.'],
  [400, 'Bad Request', '4xx', 'Malformed syntax, invalid JSON, or failed request validation.'],
  [401, 'Unauthorized', '4xx', 'Missing or invalid authentication credentials (see WWW-Authenticate).'],
  [403, 'Forbidden', '4xx', 'Authenticated or anonymous caller lacks permission for this resource.'],
  [404, 'Not Found', '4xx', 'No resource exists at this path (or intentionally hidden).'],
  [405, 'Method Not Allowed', '4xx', 'HTTP method is unsupported for this route (check Allow header).'],
  [408, 'Request Timeout', '4xx', 'Client took too long to finish sending the request.'],
  [409, 'Conflict', '4xx', 'State conflict such as duplicate record or stale ETag write.'],
  [410, 'Gone', '4xx', 'Resource existed permanently in the past and was intentionally removed.'],
  [413, 'Content Too Large', '4xx', 'Payload exceeds server upload size limit.'],
  [415, 'Unsupported Media Type', '4xx', 'Request Content-Type format is rejected by server.'],
  [422, 'Unprocessable Content', '4xx', 'Syntax parsed cleanly, but semantic field validation failed.'],
  [429, 'Too Many Requests', '4xx', 'Rate limit hit; honor Retry-After header before retrying.'],
  [500, 'Internal Server Error', '5xx', 'Unhandled exception on the server side.'],
  [502, 'Bad Gateway', '5xx', 'Upstream proxy or gateway received an invalid response.'],
  [503, 'Service Unavailable', '5xx', 'Server overloaded or in maintenance; check Retry-After.'],
  [504, 'Gateway Timeout', '5xx', 'Upstream server did not respond in time.'],
];

export default {
  mount(root, ctx) {
    let family = 'all';
    const queryIn = textInput(ctx.text || '', {
      placeholder: 'Search code or text, e.g. 429, redirect, auth, cache', 'aria-label': 'Filter HTTP status codes', onInput: paint,
    });
    const famSel = segmented('http-fam', [
      ['all', 'All'], ['1xx', '1xx'], ['2xx', '2xx'], ['3xx', '3xx'], ['4xx', '4xx'], ['5xx', '5xx'],
    ], family, (v) => { family = v; paint(); }, { label: 'Status group' });

    const listSlot = el('div');

    function paint() {
      const q = queryIn.value.trim().toLowerCase();
      const rows = STATUSES.filter(([code, title, fam, desc]) => {
        if (family !== 'all' && fam !== family) return false;
        if (!q) return true;
        return `${code} ${title} ${desc}`.toLowerCase().includes(q);
      });
      if (!rows.length) {
        listSlot.replaceChildren(el('p', { class: 'muted' }, 'No HTTP status codes match that search.'));
        return;
      }
      listSlot.replaceChildren(table(
        ['Code', 'Reason phrase', 'Class', 'Meaning & usage'],
        rows.map(([code, title, fam, desc]) => [
          el('button', { class: 'btn btn--sm', type: 'button', onClick: () => copyWithToast(`${code} ${title}`) }, String(code)),
          title,
          fam,
          desc,
        ]),
      ));
    }

    root.append(stack(queryIn, famSel, listSlot));
    paint();
  },
};
