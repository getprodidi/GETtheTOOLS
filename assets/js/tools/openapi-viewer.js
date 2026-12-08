import { el } from '../lib/dom.js';
import {
  SAMPLE_OPENAPI_YAML,
  analyzeOpenApi,
  generateCurlSnippet,
  generateFetchSnippet,
  generatePythonSnippet,
  generateTypeScriptTypes,
} from '../lib/openapi.js';
import { importVendor } from '../lib/vendor.js';
import {
  button, copyWithToast, downloadText, pickFiles, select, stack, textInput, toast,
} from '../ui.js';

let yamlPromise = null;
function getYaml() {
  yamlPromise ??= importVendor('js-yaml.mjs');
  return yamlPromise;
}

function parseSpecText(text, yamlLib) {
  const trimmed = text.trim();
  if (!trimmed) return { doc: null, error: 'Paste or upload an OpenAPI YAML or JSON file.' };
  if (trimmed.startsWith('{')) {
    try {
      return { doc: JSON.parse(trimmed), error: '' };
    } catch (err) {
      return { doc: null, error: `JSON parse error: ${err.message}` };
    }
  }
  try {
    const loaded = yamlLib.load(trimmed);
    return { doc: loaded, error: '' };
  } catch (err) {
    return { doc: null, error: `YAML parse error: ${err.message}` };
  }
}

export default {
  mount(root, ctx) {
    let rawText = ctx.text?.trim() || SAMPLE_OPENAPI_YAML;
    let yamlLib = null;
    let parsedDoc = null;
    let analysis = null;
    let activeEndpointId = '';
    let activeSnippetTab = 'curl'; // curl | fetch | python | ts
    let showSource = false;

    const searchIn = textInput('', { placeholder: 'Filter paths, summaries, tags...', 'aria-label': 'Filter endpoints' });
    let methodFilter = 'ALL';
    const methodSel = select(
      [['ALL', 'All methods'], ['GET', 'GET'], ['POST', 'POST'], ['PUT', 'PUT'], ['PATCH', 'PATCH'], ['DELETE', 'DELETE']],
      'ALL',
      (val) => { methodFilter = val; renderEndpointList(); },
      { 'aria-label': 'Filter by HTTP method' },
    );

    const specEditor = el('textarea', {
      class: 'latex-textarea oas-source',
      spellcheck: 'false',
      'aria-label': 'OpenAPI YAML or JSON source',
    });
    specEditor.value = rawText;

    const sourceWrap = el('div', { class: 'oas-source-wrap', hidden: true },
      el('div', { class: 'oas-source-head' },
        el('strong', null, 'OpenAPI / Swagger Source (YAML or JSON)'),
        el('div', { class: 'row' },
          button('Load sample', () => {
            rawText = SAMPLE_OPENAPI_YAML;
            specEditor.value = rawText;
            parseAndRender();
            toast('Loaded sample OpenAPI 3.0 spec');
          }, { size: 'sm' }),
          button('Apply', () => {
            rawText = specEditor.value;
            parseAndRender();
          }, { size: 'sm', variant: 'primary' }))),
      specEditor);

    const summaryBar = el('div', { class: 'oas-summary' });
    const issueBanner = el('div', { class: 'mmd-error', hidden: true });
    const epList = el('ul', { class: 'oas-ep-list', 'aria-label': 'API endpoints' });
    const detailPane = el('section', { class: 'oas-detail', 'aria-label': 'Endpoint details' });
    const statusLeft = el('span', { class: 'studio__foot-status' }, 'Loading YAML parser...');
    const statusRight = el('span', null, 'Parsed locally in your browser · specs stay private');

    function renderEndpointList() {
      if (!analysis) return;
      const q = searchIn.value.trim().toLowerCase();
      const filtered = analysis.endpoints.filter((ep) => {
        if (methodFilter !== 'ALL' && ep.method !== methodFilter) return false;
        if (!q) return true;
        return `${ep.method} ${ep.path} ${ep.summary} ${ep.tags.join(' ')} ${ep.operationId}`.toLowerCase().includes(q);
      });

      if (!filtered.length) {
        epList.replaceChildren(el('li', { class: 'muted oas-empty' }, 'No endpoints match this filter.'));
        return;
      }

      if (!filtered.some((e) => e.id === activeEndpointId)) {
        activeEndpointId = filtered[0].id;
      }

      epList.replaceChildren(...filtered.map((ep) => {
        const active = ep.id === activeEndpointId;
        return el('li', null,
          el('button', {
            type: 'button',
            class: `oas-ep-btn${active ? ' is-active' : ''}`,
            onClick: () => {
              activeEndpointId = ep.id;
              renderEndpointList();
              renderDetail();
            },
          },
          el('span', { class: `oas-method is-${ep.method.toLowerCase()}` }, ep.method),
          el('span', { class: 'oas-ep-path' }, ep.path),
          ep.summary && el('span', { class: 'oas-ep-sum muted' }, ep.summary)));
      }));
    }

    function renderDetail() {
      if (!analysis || !analysis.endpoints.length) {
        detailPane.replaceChildren(el('p', { class: 'muted' }, 'No endpoints found in specification.'));
        return;
      }
      const ep = analysis.endpoints.find((e) => e.id === activeEndpointId) || analysis.endpoints[0];

      const getSnippet = () => {
        if (activeSnippetTab === 'curl') return generateCurlSnippet(analysis.baseUrl, ep);
        if (activeSnippetTab === 'fetch') return generateFetchSnippet(analysis.baseUrl, ep);
        if (activeSnippetTab === 'python') return generatePythonSnippet(analysis.baseUrl, ep);
        return generateTypeScriptTypes(parsedDoc, analysis.schemas);
      };

      const snippetPre = el('pre', { class: 'oas-code' }, getSnippet());
      const tabs = [
        ['curl', 'cURL'],
        ['fetch', 'JS fetch'],
        ['python', 'Python'],
        ['ts', `TS Types (${Object.keys(analysis.schemas).length})`],
      ];

      const tabBar = el('div', { class: 'oas-tabs', role: 'tablist' },
        ...tabs.map(([id, lbl]) => el('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': String(activeSnippetTab === id),
          class: `btn btn--sm${activeSnippetTab === id ? ' btn--primary' : ''}`,
          onClick: () => {
            activeSnippetTab = id;
            renderDetail();
          },
        }, lbl)),
        el('span', { class: 'toolbar__spacer' }),
        button('Copy snippet', () => copyWithToast(getSnippet()), { size: 'sm', icon: 'copy' }),
      );

      const paramSection = ep.params.length
        ? el('div', { class: 'oas-block' },
          el('h3', null, 'Parameters'),
          el('div', { class: 'oas-table-wrap' },
            el('table', { class: 'oas-table' },
              el('thead', null, el('tr', null, el('th', null, 'Name'), el('th', null, 'In'), el('th', null, 'Type'), el('th', null, 'Description'))),
              el('tbody', null, ...ep.params.map((p) => el('tr', null,
                el('td', null, el('code', null, p.name), p.required && el('span', { class: 'oas-req' }, ' *')),
                el('td', null, p.in),
                el('td', null, p.schema?.enum ? p.schema.enum.join(' | ') : (p.schema?.type || 'string')),
                el('td', null, p.description || '')))))))
        : null;

      const reqSection = ep.requestBody
        ? el('div', { class: 'oas-block' },
          el('div', { class: 'oas-block-head' },
            el('h3', null, `Request Body (${ep.requestBody.mediaType})`),
            button('Copy JSON', () => copyWithToast(JSON.stringify(ep.requestBody.sample, null, 2)), { size: 'sm', icon: 'copy' })),
          el('pre', { class: 'oas-code' }, JSON.stringify(ep.requestBody.sample, null, 2)))
        : null;

      const respSection = ep.responses.length
        ? el('div', { class: 'oas-block' },
          el('h3', null, 'Responses'),
          ...ep.responses.map((r) => el('div', { class: 'oas-resp-card' },
            el('div', { class: 'oas-resp-head' },
              el('span', { class: `oas-status is-${r.code[0] || '2'}xx` }, r.code),
              el('span', null, r.description || 'No description'),
              r.mediaType && el('span', { class: 'muted' }, r.mediaType)),
            r.sample !== null && el('pre', { class: 'oas-code' }, JSON.stringify(r.sample, null, 2)))))
        : null;

      detailPane.replaceChildren(
        el('div', { class: 'oas-detail-head' },
          el('div', { class: 'row' },
            el('span', { class: `oas-method is-${ep.method.toLowerCase()}` }, ep.method),
            el('code', { class: 'oas-detail-path' }, ep.path),
            ...ep.tags.map((tag) => el('span', { class: 'chip' }, tag))),
          ep.summary && el('h2', { class: 'oas-detail-title' }, ep.summary),
          ep.description && el('p', { class: 'muted' }, ep.description)),
        el('div', { class: 'oas-block' },
          el('h3', null, 'Generated Client Code & Types'),
          tabBar,
          snippetPre),
        paramSection,
        reqSection,
        respSection,
      );
    }

    async function parseAndRender() {
      if (!yamlLib) yamlLib = await getYaml();
      const { doc, error } = parseSpecText(rawText, yamlLib);
      if (error) {
        issueBanner.textContent = error;
        issueBanner.hidden = false;
        statusLeft.textContent = 'Parse error';
        return;
      }
      parsedDoc = doc;
      analysis = analyzeOpenApi(doc);
      if (analysis.issues.length) {
        issueBanner.textContent = analysis.issues.map((i) => `[${i.level}] ${i.message}`).join(' · ');
        issueBanner.hidden = false;
      } else {
        issueBanner.hidden = true;
      }

      summaryBar.replaceChildren(
        el('strong', null, analysis.title),
        analysis.apiVersion && el('span', { class: 'chip' }, `v${analysis.apiVersion}`),
        analysis.version && el('span', { class: 'chip' }, `OpenAPI ${analysis.version}`),
        el('span', { class: 'chip' }, `${analysis.endpoints.length} endpoints`),
        el('span', { class: 'chip' }, `${Object.keys(analysis.schemas).length} schemas`),
        el('span', { class: 'muted' }, analysis.baseUrl),
      );
      statusLeft.textContent = `${analysis.endpoints.length} endpoints · ${Object.keys(analysis.schemas).length} schemas · ${analysis.issues.length} issues`;
      renderEndpointList();
      renderDetail();
    }

    let parseTimer = null;
    specEditor.addEventListener('input', () => {
      rawText = specEditor.value;
      clearTimeout(parseTimer);
      parseTimer = setTimeout(parseAndRender, 260);
    });
    searchIn.addEventListener('input', renderEndpointList);

    const toggleSrcBtn = button('Edit Spec', () => {
      showSource = !showSource;
      sourceWrap.hidden = !showSource;
      toggleSrcBtn.classList.toggle('btn--primary', showSource);
    }, { size: 'sm', icon: 'code' });

    const topBar = el('div', { class: 'studio__bar' },
      button('Open YAML/JSON', async () => {
        const files = await pickFiles({ accept: '.yaml,.yml,.json,application/json,text/*' });
        if (!files.length) return;
        rawText = await files[0].text();
        specEditor.value = rawText;
        await parseAndRender();
        toast(`Loaded ${files[0].name}`);
      }, { size: 'sm', icon: 'upload' }),
      toggleSrcBtn,
      el('span', { class: 'toolbar__spacer' }),
      button('Export JSON', () => {
        if (!parsedDoc) return;
        downloadText(JSON.stringify(parsedDoc, null, 2), 'openapi.json', 'application/json');
      }, { size: 'sm', icon: 'download' }),
      button('Download TS Types', () => {
        if (!analysis) return;
        downloadText(generateTypeScriptTypes(parsedDoc, analysis.schemas), 'api-types.d.ts', 'text/typescript');
        toast('Exported api-types.d.ts');
      }, { size: 'sm', variant: 'primary', icon: 'download' }),
    );

    const explorerGrid = el('div', { class: 'oas-grid' },
      el('aside', { class: 'oas-sidebar', 'aria-label': 'Endpoints filter' },
        el('div', { class: 'oas-filter-row' }, searchIn, methodSel),
        epList),
      detailPane);

    const shell = el('div', { class: 'studio oas-studio' },
      topBar,
      summaryBar,
      issueBanner,
      sourceWrap,
      explorerGrid,
      el('div', { class: 'studio__foot' }, statusLeft, statusRight));

    root.append(stack(shell));

    if (ctx.files && ctx.files.length) {
      ctx.files[0].text().then((txt) => {
        rawText = txt;
        specEditor.value = txt;
        parseAndRender();
      });
    } else {
      parseAndRender();
    }

    return () => {
      clearTimeout(parseTimer);
    };
  },
};
