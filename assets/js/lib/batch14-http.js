// cURL parsing and request code generation for the cURL converter and the Axios generator.
// Pure functions: no DOM, no network, usable in Node.
import { bytesToBase64 } from './encodings.js';

const BOOLEAN_FLAGS = new Set([
  '-s', '--silent', '-S', '--show-error', '-v', '--verbose', '-i', '--include', '--compressed',
  '-L', '--location', '-k', '--insecure', '-f', '--fail', '--no-progress-meter', '-#', '--progress-bar',
  '--http1.1', '--http2', '--globoff', '-N', '--no-buffer', '--raw',
]);

const VALUE_FLAGS = new Set([
  '-X', '--request', '-H', '--header', '-d', '--data', '--data-raw', '--data-ascii', '--data-binary',
  '--data-urlencode', '--json', '-F', '--form', '--form-string', '-u', '--user', '-b', '--cookie',
  '-A', '--user-agent', '-e', '--referer', '--url', '-m', '--max-time', '--connect-timeout', '-o',
  '--output', '-x', '--proxy', '--cert', '--key', '-c', '--cookie-jar', '--retry', '-T', '--upload-file',
]);

/** Splits a shell command the way a POSIX shell would, without running anything. */
export function shellWords(input) {
  const source = String(input ?? '');
  const words = [];
  let current = '';
  let started = false;

  const push = () => {
    if (started) words.push(current);
    current = '';
    started = false;
  };

  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (char === '\\') {
      const next = source[i + 1];
      if (next === '\n') { i += 1; continue; }
      if (next === '\r' && source[i + 2] === '\n') { i += 2; continue; }
      current += next ?? '';
      started = true;
      i += 1;
    } else if (char === "'") {
      let end = i + 1;
      while (end < source.length && source[end] !== "'") end += 1;
      current += source.slice(i + 1, end);
      started = true;
      i = end;
    } else if (char === '"') {
      let end = i + 1;
      while (end < source.length && source[end] !== '"') {
        if (source[end] === '\\' && '"\\$`\n'.includes(source[end + 1] ?? '')) {
          if (source[end + 1] !== '\n') current += source[end + 1];
          end += 2;
        } else {
          current += source[end];
          end += 1;
        }
      }
      started = true;
      i = end;
    } else if (/\s/.test(char)) {
      push();
    } else {
      current += char;
      started = true;
    }
  }
  push();
  return words;
}

const header = (name, value) => ({ name, value: String(value).trim() });

function addHeader(list, name, value) {
  const exists = list.some((item) => item.name.toLowerCase() === name.toLowerCase());
  if (!exists) list.push(header(name, value));
}

function parseHeaderArgument(value) {
  const text = String(value);
  const colon = text.indexOf(':');
  if (colon > 0) return header(text.slice(0, colon).trim(), text.slice(colon + 1).trim());
  const semicolon = text.indexOf(';');
  if (semicolon > 0) return header(text.slice(0, semicolon).trim(), '');
  return header(text, '');
}

function decodeBasic(user) {
  const value = String(user);
  const colon = value.indexOf(':');
  const name = colon < 0 ? value : value.slice(0, colon);
  const password = colon < 0 ? '' : value.slice(colon + 1);
  const bytes = new TextEncoder().encode(`${name}:${password}`);
  return { name, password, encoded: bytesToBase64(bytes) };
}

/**
 * Reads a cURL command into { method, url, headers, body, bodyType, formFields, warnings }.
 * Throws a readable Error when the command cannot be used.
 */
export function parseCurl(command) {
  const text = String(command ?? '').trim();
  if (!text) throw new Error('Paste a cURL command first.');
  const words = shellWords(text);
  if (!/^curl(\.exe)?$/i.test(words[0] ?? '')) {
    throw new Error('The command should start with "curl". Paste the whole command, including the word curl.');
  }

  const state = {
    method: '',
    url: '',
    headers: [],
    data: [],
    forms: [],
    warnings: [],
    hasBody: false,
    head: false,
    get: false,
    basic: null,
  };

  const next = (index, flag) => {
    const value = words[index + 1];
    if (value === undefined) throw new Error(`The ${flag} option needs a value after it.`);
    return value;
  };

  for (let i = 1; i < words.length; i += 1) {
    const word = words[i];

    if (word === '--') break;
    if (!word.startsWith('-')) {
      if (!state.url) state.url = word;
      else state.warnings.push(`The extra word "${word}" was ignored. A request has one URL.`);
      continue;
    }

    let flag = word;
    let inline = null;
    if (word.startsWith('--') && word.includes('=')) {
      flag = word.slice(0, word.indexOf('='));
      inline = word.slice(word.indexOf('=') + 1);
    }
    const take = () => {
      if (inline !== null) return inline;
      i += 1;
      return next(i - 1, flag);
    };

    // A short cluster such as -sSL means three switches.
    if (!word.startsWith('--') && word.length > 2 && !VALUE_FLAGS.has(word.slice(0, 2))) {
      const letters = word.slice(1).split('');
      if (letters.every((letter) => BOOLEAN_FLAGS.has(`-${letter}`))) {
        for (const letter of letters) {
          if (letter === 'I') state.head = true;
          if (letter === 'G') state.get = true;
          if (letter === 'L') state.warnings.push('Redirects are followed by curl, but the generated code does not follow them.');
        }
        continue;
      }
    }

    switch (flag) {
      case '-X':
      case '--request':
        state.method = take().toUpperCase();
        break;
      case '-H':
      case '--header': {
        const parsed = parseHeaderArgument(take());
        if (parsed.name) state.headers.push(parsed);
        break;
      }
      case '-d':
      case '--data':
      case '--data-ascii':
      case '--data-raw':
      case '--data-binary': {
        const value = take();
        if (value.startsWith('@')) {
          state.warnings.push(`The body from the file "${value.slice(1)}" cannot be read here. Paste its contents instead.`);
        } else {
          state.data.push(value);
          state.hasBody = true;
        }
        break;
      }
      case '--data-urlencode': {
        const value = take();
        if (value.startsWith('@')) {
          state.warnings.push('A body read from a file with --data-urlencode cannot be reproduced here.');
          break;
        }
        const equals = value.indexOf('=');
        if (equals < 0) state.data.push(encodeURIComponent(value));
        else state.data.push(`${value.slice(0, equals)}=${encodeURIComponent(value.slice(equals + 1))}`);
        state.hasBody = true;
        break;
      }
      case '--json': {
        state.data.push(take());
        state.hasBody = true;
        addHeader(state.headers, 'Content-Type', 'application/json');
        addHeader(state.headers, 'Accept', 'application/json');
        break;
      }
      case '-F':
      case '--form':
      case '--form-string': {
        const value = take();
        const equals = value.indexOf('=');
        const name = equals < 0 ? value : value.slice(0, equals);
        const fieldValue = equals < 0 ? '' : value.slice(equals + 1);
        if (fieldValue.startsWith('@') || fieldValue.startsWith('<')) {
          state.forms.push({ name, value: '', file: fieldValue.slice(1) });
          state.warnings.push(`The file "${fieldValue.slice(1)}" in the form field "${name}" is not included. Add the file input in your own code.`);
        } else {
          state.forms.push({ name, value: fieldValue, file: null });
        }
        state.hasBody = true;
        break;
      }
      case '-u':
      case '--user':
        state.basic = decodeBasic(take());
        break;
      case '-b':
      case '--cookie':
        addHeader(state.headers, 'Cookie', take());
        break;
      case '-A':
      case '--user-agent':
        addHeader(state.headers, 'User-Agent', take());
        break;
      case '-e':
      case '--referer':
        addHeader(state.headers, 'Referer', take());
        break;
      case '-I':
      case '--head':
        state.head = true;
        break;
      case '-G':
      case '--get':
        state.get = true;
        break;
      case '--url':
        state.url = take();
        break;
      case '-o':
      case '--output':
        take();
        state.warnings.push(`The -o option writes the response to a file. The generated code prints it instead.`);
        break;
      case '-x':
      case '--proxy':
        take();
        state.warnings.push('A proxy set with -x is not represented in the generated code.');
        break;
      case '--cert':
      case '--key':
        take();
        state.warnings.push(`The ${flag} option (a client certificate) is not represented in the generated code.`);
        break;
      case '-c':
      case '--cookie-jar':
        take();
        state.warnings.push('A cookie jar is not represented in the generated code.');
        break;
      case '-T':
      case '--upload-file':
        take();
        state.warnings.push('Uploading a file with -T is not represented in the generated code.');
        break;
      case '-m':
      case '--max-time':
      case '--connect-timeout':
      case '--retry':
        take();
        break;
      default:
        if (BOOLEAN_FLAGS.has(flag)) {
          if (flag === '--location' || flag === '-L') state.warnings.push('Redirects are followed by curl, but the generated code does not follow them.');
          if (flag === '-k' || flag === '--insecure') state.warnings.push('The -k option turns off certificate checks. The generated code keeps them on.');
          if (flag === '--compressed') state.warnings.push('The generated HTTP clients ask for and decode compression themselves.');
        } else {
          state.warnings.push(`The option ${flag} was not recognised and is not represented in the generated code.`);
        }
    }
  }

  if (!state.url) throw new Error('No URL was found in the command.');
  if (!/^https?:\/\//i.test(state.url)) {
    throw new Error('The URL should start with http:// or https://.');
  }

  const method = state.method
    || (state.head ? 'HEAD' : state.get ? 'GET' : state.hasBody ? 'POST' : 'GET');

  let url = state.url;
  const body = state.data.length ? state.data.join('&') : '';
  if (state.get && body) {
    url += `${url.includes('?') ? '&' : '?'}${body}`;
  }
  if (state.basic) addHeader(state.headers, 'Authorization', `Basic ${state.basic.encoded}`);

  const contentType = state.headers.find((item) => item.name.toLowerCase() === 'content-type')?.value ?? '';
  let bodyType = 'none';
  if (state.forms.length) bodyType = 'multipart';
  else if (body) bodyType = /json/i.test(contentType) || looksLikeJson(body) ? 'json' : 'text';

  return {
    method,
    url,
    headers: state.headers,
    body: state.get && body ? '' : body,
    bodyType,
    formFields: state.forms,
    warnings: [...new Set(state.warnings)],
    basicAuth: state.basic,
  };
}

function looksLikeJson(text) {
  const trimmed = String(text).trim();
  if (!/^[[{]/.test(trimmed)) return false;
  try {
    JSON.parse(trimmed);
    return true;
  } catch {
    return false;
  }
}

export function parseJsonBody(body) {
  const trimmed = String(body ?? '').trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    return null;
  }
}

/** Header lines as { name, value }, skipping blanks and comments. `errors` lists the bad lines. */
export function parseHeaderLines(text) {
  const headers = [];
  const errors = [];
  String(text ?? '').split(/\r?\n/).forEach((line, index) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const colon = trimmed.indexOf(':');
    if (colon < 1) {
      errors.push(index + 1);
      return;
    }
    const name = trimmed.slice(0, colon).trim();
    const value = trimmed.slice(colon + 1).trim();
    if (!/^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/.test(name)) {
      errors.push(index + 1);
      return;
    }
    headers.push({ name, value });
  });
  return { headers, errors };
}

export function isValidHttpUrl(value) {
  try {
    const url = new URL(String(value));
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/* Escaping helpers. */

export const jsString = (value) => `'${String(value)
  .replace(/\\/g, '\\\\')
  .replace(/'/g, "\\'")
  .replace(/\r/g, '\\r')
  .replace(/\n/g, '\\n')}'`;

export const pyString = (value) => `"${String(value)
  .replace(/\\/g, '\\\\')
  .replace(/"/g, '\\"')
  .replace(/\r/g, '\\r')
  .replace(/\n/g, '\\n')}"`;

export function goString(value) {
  const text = String(value);
  if (!text.includes('`') && !text.includes('\r')) return `\`${text}\``;
  return `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\r/g, '\\r')}"`;
}

export const phpString = (value) => `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

export function pyValue(value) {
  if (value === null) return 'None';
  if (value === true) return 'True';
  if (value === false) return 'False';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'None';
  if (typeof value === 'string') return pyString(value);
  if (Array.isArray(value)) {
    if (!value.length) return '[]';
    return `[${value.map(pyValue).join(', ')}]`;
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value);
    if (!entries.length) return '{}';
    return `{\n${entries.map(([key, item]) => `    ${pyString(key)}: ${pyValue(item)},`).join('\n')}\n}`;
  }
  return 'None';
}

// Indents every line after the first, so a literal can follow a label on one line.
function indentAfterFirst(text, prefix) {
  return String(text).split('\n').join(`\n${prefix}`);
}

function headerEntries(headers, { skipMultipart = false } = {}) {
  return headers.filter((item) => item.name && !(skipMultipart && /^content-type$/i.test(item.name) && /multipart/i.test(item.value)));
}

function jsHeaderObject(headers, indent, { skipMultipart = false } = {}) {
  const list = headerEntries(headers, { skipMultipart });
  if (!list.length) return null;
  return `{\n${list.map((item) => `${indent}  ${jsString(item.name)}: ${jsString(item.value)},`).join('\n')}\n${indent}}`;
}

/* fetch */

export function emitFetch(request, { awaitResponse = true } = {}) {
  const headers = jsHeaderObject(request.headers, '  ', { skipMultipart: request.bodyType === 'multipart' });
  const options = [`  method: ${jsString(request.method)},`];
  if (headers) options.push(`  headers: ${headers},`);
  if (request.bodyType === 'json') {
    const parsed = parseJsonBody(request.body);
    if (parsed !== null) options.push(`  body: JSON.stringify(${indentAfterFirst(JSON.stringify(parsed, null, 2), '  ')}),`);
    else options.push(`  body: ${jsString(request.body)},`);
  } else if (request.bodyType === 'text') {
    options.push(`  body: ${jsString(request.body)},`);
  }

  const lines = [];
  if (request.bodyType === 'multipart') {
    lines.push('const form = new FormData();');
    for (const field of request.formFields) {
      if (field.file) lines.push(`// Add the file for "${field.name}" here, for example form.append(${jsString(field.name)}, fileInput.files[0]);`);
      else lines.push(`form.append(${jsString(field.name)}, ${jsString(field.value)});`);
    }
    lines.push('');
  }
  const call = `fetch(${jsString(request.url)}, {\n${options.join('\n')}\n})`;
  lines.push(awaitResponse ? `const response = await ${call};` : `${call}\n  .then((response) => response.text())\n  .then((text) => {\n    console.log(text);\n  })\n  .catch((error) => {\n    console.error(error);\n  });`);
  if (awaitResponse) {
    lines.push('');
    lines.push('if (!response.ok) {');
    lines.push('  throw new Error(`Request failed with status ${response.status}`);');
    lines.push('}');
    lines.push('');
    lines.push('const data = await response.json();');
    lines.push('console.log(data);');
  }
  return lines.join('\n');
}

/* Axios */

export function emitAxios(request, { style = 'config', awaitResponse = true } = {}) {
  const multipart = request.bodyType === 'multipart';
  const headers = jsHeaderObject(request.headers, style === 'config' ? '  ' : '  ', { skipMultipart: multipart });
  const method = request.method.toLowerCase();
  const jsonBody = request.bodyType === 'json' ? parseJsonBody(request.body) : null;
  const configData = request.bodyType === 'json' && jsonBody !== null
    ? indentAfterFirst(JSON.stringify(jsonBody, null, 2), '  ')
    : request.bodyType === 'json' || request.bodyType === 'text'
      ? jsString(request.body)
      : null;
  const shorthandData = request.bodyType === 'json' && jsonBody !== null
    ? indentAfterFirst(JSON.stringify(jsonBody, null, 2), '    ')
    : configData;

  const setup = [];
  if (multipart) {
    setup.push('const form = new FormData();');
    for (const field of request.formFields) {
      if (field.file) setup.push(`// Add the file for "${field.name}" here, for example form.append(${jsString(field.name)}, fileInput.files[0]);`);
      else setup.push(`form.append(${jsString(field.name)}, ${jsString(field.value)});`);
    }
  }

  const configObject = () => {
    const lines = [`  method: ${jsString(request.method)},`, `  url: ${jsString(request.url)},`];
    if (headers) lines.push(`  headers: ${headers},`);
    if (multipart) lines.push('  data: form,');
    else if (configData) lines.push(`  data: ${configData},`);
    return `{\n${lines.join('\n')}\n}`;
  };

  let call;
  if (style === 'config') {
    call = `axios(${configObject()})`;
  } else {
    const args = [jsString(request.url)];
    const hasData = multipart || configData !== null;
    if (['post', 'put', 'patch'].includes(method)) {
      if (hasData) args.push(multipart ? 'form' : shorthandData);
      if (headers) args.push(`{ headers: ${headers} }`);
    } else if (headers) {
      args.push(`{ headers: ${headers} }`);
    }
    call = `axios.${method}(${args.join(', ')})`;
  }

  const body = [
    "import axios from 'axios';",
    '',
    ...(setup.length ? [...setup, ''] : []),
    awaitResponse ? `const response = await ${call};` : `${call}\n  .then((response) => {\n    console.log(response.status, response.data);\n  })\n  .catch((error) => {\n    console.error(error);\n  });`,
    ...(awaitResponse ? ['', 'console.log(response.status, response.data);'] : []),
  ];
  return body.join('\n');
}

/* Python requests */

export function emitPython(request) {
  const lines = ['import requests', '', `url = ${pyString(request.url)}`];
  const headers = headerEntries(request.headers, { skipMultipart: request.bodyType === 'multipart' });
  if (headers.length) {
    lines.push('headers = {');
    for (const item of headers) lines.push(`    ${pyString(item.name)}: ${pyString(item.value)},`);
    lines.push('}');
  }

  const args = ['url'];
  if (headers.length) args.push('headers=headers');

  if (request.bodyType === 'json') {
    const parsed = parseJsonBody(request.body);
    if (parsed !== null) {
      lines.push('', `payload = ${pyValue(parsed)}`);
      args.push('json=payload');
    } else {
      lines.push('', `payload = ${pyString(request.body)}`);
      args.push('data=payload');
    }
  } else if (request.bodyType === 'text') {
    lines.push('', `payload = ${pyString(request.body)}`);
    args.push('data=payload');
  } else if (request.bodyType === 'multipart') {
    lines.push('', 'files = {');
    for (const field of request.formFields) {
      if (field.file) lines.push(`    # ${pyString(field.name)}: open(${pyString(field.file)}, "rb"),`);
      else lines.push(`    ${pyString(field.name)}: (None, ${pyString(field.value)}),`);
    }
    lines.push('}');
    args.push('files=files');
  }

  args.push('timeout=30');
  lines.push('', `response = requests.${request.method.toLowerCase()}(${args.join(', ')})`, '', 'print(response.status_code)', 'print(response.text)');
  return lines.join('\n');
}

/* Go net/http */

export function emitGo(request) {
  const multipart = request.bodyType === 'multipart';
  const bodyText = request.body;
  const imports = ['fmt', 'io', 'net/http'];
  let bodySetup = 'nil';
  const setup = [];

  if (multipart) {
    imports.push('bytes', 'mime/multipart');
    setup.push('\tvar body bytes.Buffer', '\tform := multipart.NewWriter(&body)');
    for (const field of request.formFields) {
      if (field.file) setup.push(`\t// Add the file for "${field.name}" here, for example form.CreateFormFile(${goString(field.name)}, ${goString(field.file)}).`);
      else setup.push(`\tif err := form.WriteField(${goString(field.name)}, ${goString(field.value)}); err != nil {\n\t\tfmt.Println(err)\n\t\treturn\n\t}`);
    }
    setup.push('\tform.Close()');
    bodySetup = '&body';
  } else if (bodyText) {
    imports.push('strings');
    bodySetup = `strings.NewReader(${goString(bodyText)})`;
  }

  const lines = ['package main', '', 'import ('];
  for (const item of imports.sort()) lines.push(`\t${item}`);
  lines.push(')', '', 'func main() {');
  if (setup.length) lines.push(...setup, '');
  lines.push(`\treq, err := http.NewRequest(${goString(request.method)}, ${goString(request.url)}, ${bodySetup})`);
  lines.push('\tif err != nil {', '\t\tfmt.Println(err)', '\t\treturn', '\t}');
  for (const item of headerEntries(request.headers, { skipMultipart: multipart })) {
    lines.push(`\treq.Header.Set(${goString(item.name)}, ${goString(item.value)})`);
  }
  if (multipart) lines.push('\treq.Header.Set("Content-Type", form.FormDataContentType())');
  lines.push('', '\tres, err := http.DefaultClient.Do(req)');
  lines.push('\tif err != nil {', '\t\tfmt.Println(err)', '\t\treturn', '\t}');
  lines.push('\tdefer res.Body.Close()', '', '\tout, err := io.ReadAll(res.Body)');
  lines.push('\tif err != nil {', '\t\tfmt.Println(err)', '\t\treturn', '\t}');
  lines.push('', '\tfmt.Println(res.Status)', '\tfmt.Println(string(out))', '}');
  return lines.join('\n');
}

/* PHP curl */

export function emitPhp(request) {
  const multipart = request.bodyType === 'multipart';
  const lines = ['<?php', `$ch = curl_init(${phpString(request.url)});`, 'curl_setopt_array($ch, ['];
  lines.push(`    CURLOPT_CUSTOMREQUEST => ${phpString(request.method)},`);
  lines.push('    CURLOPT_RETURNTRANSFER => true,');
  lines.push('    CURLOPT_FOLLOWLOCATION => false,');

  const headers = headerEntries(request.headers, { skipMultipart: multipart });
  if (headers.length) {
    lines.push('    CURLOPT_HTTPHEADER => [');
    for (const item of headers) lines.push(`        ${phpString(`${item.name}: ${item.value}`)},`);
    lines.push('    ],');
  }
  if (multipart) {
    lines.push('    CURLOPT_POSTFIELDS => [');
    for (const field of request.formFields) {
      if (field.file) lines.push(`        // ${phpString(field.name)} => new CURLFile(${phpString(field.file)}),`);
      else lines.push(`        ${phpString(field.name)} => ${phpString(field.value)},`);
    }
    lines.push('    ],');
  } else if (request.bodyType === 'json' || request.bodyType === 'text') {
    lines.push(`    CURLOPT_POSTFIELDS => ${phpString(request.body)},`);
  }
  lines.push(']);', '', '$response = curl_exec($ch);', 'if ($response === false) {', '    echo curl_error($ch);', '} else {', '    echo $response;', '}', 'curl_close($ch);');
  return lines.join('\n');
}

export const TARGETS = [
  ['fetch', 'JavaScript fetch', 'js'],
  ['axios', 'Axios', 'js'],
  ['python', 'Python requests', 'py'],
  ['go', 'Go net/http', 'go'],
  ['php', 'PHP cURL', 'php'],
];

/** One entry point for the cURL converter. */
export function generate(target, request, options = {}) {
  switch (target) {
    case 'fetch': return emitFetch(request, { awaitResponse: options.awaitResponse !== false });
    case 'axios': return emitAxios(request, { style: options.axiosStyle ?? 'config', awaitResponse: options.awaitResponse !== false });
    case 'python': return emitPython(request);
    case 'go': return emitGo(request);
    case 'php': return emitPhp(request);
    default: throw new Error(`Unknown target "${target}".`);
  }
}

export const languageFor = (target) => TARGETS.find(([value]) => value === target)?.[2] ?? 'txt';
export const filenameFor = (target) => ({ js: 'request.js', py: 'request.py', go: 'main.go', php: 'request.php' }[languageFor(target)] ?? 'request.txt');
