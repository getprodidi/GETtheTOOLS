// Pure-JS OpenAPI 3.x / Swagger 2.0 analyzer, local $ref resolver, sample builder, and code generator.
// Zero DOM dependencies so it runs in Node unit tests and browser workers/pages.

const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace'];

export const SAMPLE_OPENAPI_YAML = `openapi: 3.0.3
info:
  title: Storefront Orders API
  version: 1.4.0
  description: Local sample OpenAPI 3.0 specification for browsing endpoints, validating schemas, and generating client code.
servers:
  - url: https://api.example.com/v1
    description: Production API
paths:
  /orders:
    get:
      operationId: listOrders
      summary: List customer orders
      tags: [Orders]
      parameters:
        - name: status
          in: query
          required: false
          schema:
            type: string
            enum: [pending, paid, shipped, cancelled]
        - name: limit
          in: query
          schema:
            type: integer
            default: 20
      responses:
        '200':
          description: Paginated list of orders
          content:
            application/json:
              schema:
                type: array
                items:
                  $ref: '#/components/schemas/Order'
    post:
      operationId: createOrder
      summary: Create a new order
      tags: [Orders]
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/CreateOrderInput'
      responses:
        '201':
          description: Order created
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Order'
  /orders/{orderId}:
    get:
      operationId: getOrder
      summary: Fetch single order details
      tags: [Orders]
      parameters:
        - name: orderId
          in: path
          required: true
          schema:
            type: string
            example: ord_94812
      responses:
        '200':
          description: Order record
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Order'
        '404':
          description: Order not found
  /products:
    get:
      operationId: listProducts
      summary: Browse catalog products
      tags: [Catalog]
      responses:
        '200':
          description: Product array
          content:
            application/json:
              schema:
                type: array
                items:
                  $ref: '#/components/schemas/Product'
components:
  schemas:
    Order:
      type: object
      required: [id, customerEmail, status, totalCents]
      properties:
        id:
          type: string
          example: ord_94812
        customerEmail:
          type: string
          format: email
          example: buyer@example.com
        status:
          type: string
          enum: [pending, paid, shipped, cancelled]
        totalCents:
          type: integer
          example: 4900
        items:
          type: array
          items:
            $ref: '#/components/schemas/OrderItem'
    OrderItem:
      type: object
      required: [sku, quantity]
      properties:
        sku:
          type: string
          example: SKU-102
        quantity:
          type: integer
          example: 2
    CreateOrderInput:
      type: object
      required: [customerEmail, items]
      properties:
        customerEmail:
          type: string
          format: email
          example: buyer@example.com
        items:
          type: array
          items:
            $ref: '#/components/schemas/OrderItem'
        note:
          type: string
          example: Leave at reception
    Product:
      type: object
      required: [sku, title, priceCents]
      properties:
        sku:
          type: string
          example: SKU-102
        title:
          type: string
          example: Mechanical Keyboard
        priceCents:
          type: integer
          example: 12900
        inStock:
          type: boolean
          example: true
`;

/** Resolves an internal JSON Pointer `#/a/b/c` against the root spec object. */
export function resolvePointer(doc, pointer) {
  if (!doc || typeof pointer !== 'string' || !pointer.startsWith('#/')) return null;
  const parts = pointer
    .slice(2)
    .split('/')
    .map((p) => p.replace(/~1/g, '/').replace(/~0/g, '~'));
  let cur = doc;
  for (const part of parts) {
    if (cur && typeof cur === 'object' && part in cur) cur = cur[part];
    else return null;
  }
  return cur;
}

/** Recursively resolves local `$ref` nodes while safely breaking circular references. */
export function resolveSchema(doc, schema, seen = new Set(), depth = 0) {
  if (!schema || typeof schema !== 'object' || depth > 12) return schema;
  if (schema.$ref && typeof schema.$ref === 'string') {
    if (seen.has(schema.$ref)) return { type: 'object', description: `Circular ref: ${schema.$ref}` };
    const target = resolvePointer(doc, schema.$ref);
    if (!target) return { type: 'unknown', unresolvedRef: schema.$ref };
    const nextSeen = new Set(seen);
    nextSeen.add(schema.$ref);
    return resolveSchema(doc, target, nextSeen, depth + 1);
  }
  if (Array.isArray(schema.allOf)) {
    const merged = { type: 'object', properties: {}, required: [] };
    for (const part of schema.allOf) {
      const r = resolveSchema(doc, part, seen, depth + 1);
      if (r?.properties) Object.assign(merged.properties, r.properties);
      if (Array.isArray(r?.required)) merged.required.push(...r.required);
    }
    merged.required = [...new Set(merged.required)];
    return merged;
  }
  if (schema.type === 'array' && schema.items) {
    return { ...schema, items: resolveSchema(doc, schema.items, seen, depth + 1) };
  }
  if (schema.properties) {
    const props = {};
    for (const [k, v] of Object.entries(schema.properties)) {
      props[k] = resolveSchema(doc, v, seen, depth + 1);
    }
    return { ...schema, properties: props };
  }
  return schema;
}

/** Generates a deterministic sample JSON value from a resolved JSON Schema. */
export function buildSampleFromSchema(doc, schema, depth = 0) {
  if (!schema || depth > 6) return null;
  const s = resolveSchema(doc, schema);
  if (!s) return null;
  if (s.example !== undefined) return s.example;
  if (s.default !== undefined) return s.default;
  if (Array.isArray(s.enum) && s.enum.length) return s.enum[0];
  if (Array.isArray(s.oneOf) && s.oneOf.length) return buildSampleFromSchema(doc, s.oneOf[0], depth + 1);
  if (Array.isArray(s.anyOf) && s.anyOf.length) return buildSampleFromSchema(doc, s.anyOf[0], depth + 1);

  const type = Array.isArray(s.type) ? s.type[0] : (s.type || (s.properties ? 'object' : 'string'));
  if (type === 'object') {
    const out = {};
    for (const [k, prop] of Object.entries(s.properties || {})) {
      out[k] = buildSampleFromSchema(doc, prop, depth + 1);
    }
    return out;
  }
  if (type === 'array') {
    return [buildSampleFromSchema(doc, s.items || { type: 'string' }, depth + 1)];
  }
  if (type === 'integer') return 42;
  if (type === 'number') return 12.5;
  if (type === 'boolean') return true;
  if (s.format === 'email') return 'user@example.com';
  if (s.format === 'date-time') return '2026-01-15T09:30:00Z';
  if (s.format === 'date') return '2026-01-15';
  if (s.format === 'uuid') return '550e8400-e29b-41d4-a716-446655440000';
  if (s.format === 'uri' || s.format === 'url') return 'https://example.com';
  return 'string';
}

/** Extracts normalized spec summary, endpoints, schemas, and validation issues. */
export function analyzeOpenApi(doc) {
  const issues = [];
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    return {
      valid: false,
      version: '',
      title: '',
      apiVersion: '',
      description: '',
      baseUrl: 'https://api.example.com',
      tags: [],
      endpoints: [],
      schemas: {},
      issues: [{ level: 'error', message: 'Document root must be a YAML or JSON object.' }],
    };
  }

  const isOas3 = typeof doc.openapi === 'string';
  const isSwagger2 = typeof doc.swagger === 'string';
  if (!isOas3 && !isSwagger2) {
    issues.push({ level: 'error', message: 'Missing top-level "openapi" (3.x) or "swagger" (2.0) version field.' });
  }
  if (!doc.info?.title) issues.push({ level: 'warning', message: 'Missing info.title.' });
  if (!doc.paths || typeof doc.paths !== 'object') {
    issues.push({ level: 'error', message: 'Missing or invalid "paths" object.' });
  }

  // Resolve base URL
  let baseUrl = 'https://api.example.com';
  if (isOas3 && Array.isArray(doc.servers) && doc.servers[0]?.url) {
    baseUrl = String(doc.servers[0].url).replace(/\/$/, '');
  } else if (isSwagger2 && doc.host) {
    const scheme = (Array.isArray(doc.schemes) && doc.schemes[0]) || 'https';
    baseUrl = `${scheme}://${doc.host}${doc.basePath || ''}`.replace(/\/$/, '');
  }

  // Scan broken local $refs
  const scanRefs = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(scanRefs);
      return;
    }
    if (typeof node.$ref === 'string' && node.$ref.startsWith('#/')) {
      if (!resolvePointer(doc, node.$ref)) {
        issues.push({ level: 'error', message: `Broken $ref pointer: ${node.$ref}` });
      }
    }
    for (const v of Object.values(node)) scanRefs(v);
  };
  scanRefs(doc);

  const endpoints = [];
  const seenOpIds = new Set();
  const tagSet = new Set();

  for (const [pathKey, pathItem] of Object.entries(doc.paths || {})) {
    if (!pathItem || typeof pathItem !== 'object') continue;
    const sharedParams = Array.isArray(pathItem.parameters) ? pathItem.parameters : [];
    for (const method of HTTP_METHODS) {
      const op = pathItem[method];
      if (!op || typeof op !== 'object') continue;
      if (op.operationId) {
        if (seenOpIds.has(op.operationId)) {
          issues.push({ level: 'warning', message: `Duplicate operationId "${op.operationId}".` });
        }
        seenOpIds.add(op.operationId);
      }
      const tags = Array.isArray(op.tags) && op.tags.length ? op.tags : ['General'];
      tags.forEach((t) => tagSet.add(t));

      const rawParams = [...sharedParams, ...(Array.isArray(op.parameters) ? op.parameters : [])]
        .map((p) => (p?.$ref ? resolvePointer(doc, p.$ref) || p : p));

      let reqSchema = null;
      let reqMediaType = 'application/json';
      if (op.requestBody) {
        const rb = op.requestBody.$ref ? resolvePointer(doc, op.requestBody.$ref) || op.requestBody : op.requestBody;
        const content = rb.content || {};
        const ct = content['application/json'] ? 'application/json' : Object.keys(content)[0];
        if (ct) {
          reqMediaType = ct;
          reqSchema = content[ct]?.schema || null;
        }
      } else {
        const bodyParam = rawParams.find((p) => p?.in === 'body');
        if (bodyParam?.schema) reqSchema = bodyParam.schema;
      }

      const params = rawParams.filter((p) => p && p.in !== 'body').map((p) => ({
        name: p.name || '',
        in: p.in || 'query',
        required: Boolean(p.required || p.in === 'path'),
        description: p.description || '',
        schema: resolveSchema(doc, p.schema || p),
      }));

      const responses = Object.entries(op.responses || {}).map(([code, rawResp]) => {
        const resp = rawResp?.$ref ? resolvePointer(doc, rawResp.$ref) || rawResp : rawResp;
        const ct = resp?.content?.['application/json']
          ? 'application/json'
          : Object.keys(resp?.content || {})[0] || '';
        const schema = ct ? resp.content[ct]?.schema : resp?.schema || null;
        return {
          code,
          description: resp?.description || '',
          mediaType: ct || (schema ? 'application/json' : ''),
          schema: schema ? resolveSchema(doc, schema) : null,
          sample: schema ? buildSampleFromSchema(doc, schema) : null,
        };
      });

      endpoints.push({
        id: `${method}:${pathKey}`,
        method: method.toUpperCase(),
        path: pathKey,
        operationId: op.operationId || '',
        summary: op.summary || '',
        description: op.description || '',
        deprecated: Boolean(op.deprecated),
        tags,
        params,
        requestBody: reqSchema ? {
          mediaType: reqMediaType,
          schema: resolveSchema(doc, reqSchema),
          sample: buildSampleFromSchema(doc, reqSchema),
        } : null,
        responses,
      });
    }
  }

  const schemas = (isOas3 ? doc.components?.schemas : doc.definitions) || {};
  return {
    valid: !issues.some((i) => i.level === 'error'),
    version: doc.openapi || doc.swagger || '',
    title: doc.info?.title || 'Untitled API',
    apiVersion: doc.info?.version || '',
    description: doc.info?.description || '',
    baseUrl,
    tags: [...tagSet],
    endpoints,
    schemas,
    issues,
  };
}

function buildResolvedUrl(baseUrl, ep) {
  let p = ep.path;
  const queryParts = [];
  for (const param of ep.params) {
    const val = param.schema?.example ?? param.schema?.default ?? (param.schema?.enum?.[0]) ?? (param.schema?.type === 'integer' ? '1' : `sample_${param.name}`);
    if (param.in === 'path') {
      p = p.replace(`{${param.name}}`, encodeURIComponent(String(val)));
    } else if (param.in === 'query') {
      queryParts.push(`${encodeURIComponent(param.name)}=${encodeURIComponent(String(val))}`);
    }
  }
  const qs = queryParts.length ? `?${queryParts.join('&')}` : '';
  return `${baseUrl}${p}${qs}`;
}

export function generateCurlSnippet(baseUrl, ep) {
  const url = buildResolvedUrl(baseUrl, ep);
  const lines = [`curl -X ${ep.method} "${url}"`];
  lines.push('  -H "Accept: application/json"');
  for (const h of ep.params.filter((p) => p.in === 'header')) {
    lines.push(`  -H "${h.name}: ${h.schema?.example || 'value'}"`);
  }
  if (ep.requestBody) {
    lines.push(`  -H "Content-Type: ${ep.requestBody.mediaType}"`);
    const bodyStr = JSON.stringify(ep.requestBody.sample, null, 2);
    lines.push(`  -d '${bodyStr.replace(/'/g, "'\\''")}'`);
  }
  return lines.join(' \\\n');
}

export function generateFetchSnippet(baseUrl, ep) {
  const url = buildResolvedUrl(baseUrl, ep);
  const headers = { Accept: 'application/json' };
  for (const h of ep.params.filter((p) => p.in === 'header')) {
    headers[h.name] = String(h.schema?.example || 'value');
  }
  if (ep.requestBody) headers['Content-Type'] = ep.requestBody.mediaType;
  const opts = [`  method: '${ep.method}',`, `  headers: ${JSON.stringify(headers, null, 4).replace(/\n/g, '\n  ')},`];
  if (ep.requestBody) {
    opts.push(`  body: JSON.stringify(${JSON.stringify(ep.requestBody.sample, null, 2).replace(/\n/g, '\n  ')}),`);
  }
  return `const res = await fetch('${url}', {\n${opts.join('\n')}\n});\nif (!res.ok) throw new Error(\`HTTP \${res.status}\`);\nconst data = await res.json();\nconsole.log(data);`;
}

export function generatePythonSnippet(baseUrl, ep) {
  const url = buildResolvedUrl(baseUrl, ep);
  const lines = ['import requests', ''];
  if (ep.requestBody) {
    lines.push(`payload = ${JSON.stringify(ep.requestBody.sample, null, 2).replace(/\btrue\b/g, 'True').replace(/\bfalse\b/g, 'False').replace(/\bnull\b/g, 'None')}`);
    lines.push(`res = requests.${ep.method.toLowerCase()}("${url}", json=payload, timeout=30)`);
  } else {
    lines.push(`res = requests.${ep.method.toLowerCase()}("${url}", timeout=30)`);
  }
  lines.push('res.raise_for_status()', 'print(res.json())');
  return lines.join('\n');
}

function schemaToTsType(doc, schema, depth = 0) {
  if (!schema || depth > 6) return 'unknown';
  if (schema.$ref && typeof schema.$ref === 'string') {
    const name = schema.$ref.split('/').pop();
    if (name && /^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) return name;
  }
  if (Array.isArray(schema.enum) && schema.enum.length) {
    return schema.enum.map((v) => JSON.stringify(v)).join(' | ');
  }
  if (Array.isArray(schema.oneOf) && schema.oneOf.length) {
    return schema.oneOf.map((s) => schemaToTsType(doc, s, depth + 1)).join(' | ');
  }
  if (Array.isArray(schema.anyOf) && schema.anyOf.length) {
    return schema.anyOf.map((s) => schemaToTsType(doc, s, depth + 1)).join(' | ');
  }
  const type = Array.isArray(schema.type) ? schema.type[0] : (schema.type || (schema.properties ? 'object' : 'unknown'));
  if (type === 'string') return 'string';
  if (type === 'integer' || type === 'number') return 'number';
  if (type === 'boolean') return 'boolean';
  if (type === 'array') {
    const inner = schemaToTsType(doc, schema.items, depth + 1);
    return inner.includes('|') ? `(${inner})[]` : `${inner}[]`;
  }
  if (type === 'object') {
    if (!schema.properties) return 'Record<string, unknown>';
    const reqSet = new Set(schema.required || []);
    const fields = Object.entries(schema.properties).map(([k, v]) => {
      const safeKey = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) ? k : JSON.stringify(k);
      return `${safeKey}${reqSet.has(k) ? '' : '?'}: ${schemaToTsType(doc, v, depth + 1)};`;
    });
    return `{ ${fields.join(' ')} }`;
  }
  return 'unknown';
}

/** Generates TypeScript interfaces for every component schema in the specification. */
export function generateTypeScriptTypes(doc, schemas) {
  const entries = Object.entries(schemas || {});
  if (!entries.length) return '// No component schemas defined in this OpenAPI document.\n';
  return entries.map(([name, raw]) => {
    const safeName = name.replace(/[^A-Za-z0-9_]/g, '_') || 'Schema';
    if (raw?.properties || raw?.allOf) {
      const resolved = raw.allOf ? resolveSchema(doc, raw) : raw;
      const reqSet = new Set(resolved.required || []);
      const props = Object.entries(resolved.properties || {}).map(([k, v]) => {
        const safeKey = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) ? k : JSON.stringify(k);
        return `  ${safeKey}${reqSet.has(k) ? '' : '?'}: ${schemaToTsType(doc, v)};`;
      });
      return `export interface ${safeName} {\n${props.join('\n')}\n}`;
    }
    return `export type ${safeName} = ${schemaToTsType(doc, raw)};`;
  }).join('\n\n') + '\n';
}
