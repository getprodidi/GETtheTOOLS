// A strict JSON parser that reports exactly where and why text is not valid JSON.
// Pure functions, usable in the browser and in Node.

export class JsonError extends SyntaxError {
  constructor(message, index) {
    super(message);
    this.name = 'JsonError';
    this.index = index;
  }
}

const VALUE = 'an object, array, string, number, true, false or null';
const NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const ESCAPES = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };

/** The line and column (both from 1) of a character index in a text. */
export function lineColumn(index, text) {
  const before = text.slice(0, index);
  return { line: before.split('\n').length, column: index - before.lastIndexOf('\n') };
}

export function parseJson(text) {
  const input = String(text);
  const length = input.length;
  let i = input.charCodeAt(0) === 0xfeff ? 1 : 0; // skip a byte-order mark

  // What stands at the current position, for error messages.
  const found = () => {
    if (i >= length) return 'the end of the input';
    const char = input[i];
    if (char === '\n') return 'a line break';
    return `"${char}"`;
  };
  const fail = (message, at = i) => { throw new JsonError(message, at); };
  const skipSpace = () => {
    while (i < length) {
      const code = input.charCodeAt(i);
      if (code === 32 || code === 9 || code === 10 || code === 13) i += 1;
      else break;
    }
  };

  function string() {
    i += 1; // opening quote
    let out = '';
    let start = i;
    while (i < length) {
      const code = input.charCodeAt(i);
      if (code === 34) {
        out += input.slice(start, i);
        i += 1;
        return out;
      }
      if (code === 92) {
        out += input.slice(start, i);
        const next = input[i + 1];
        if (next === 'u') {
          const hex = input.slice(i + 2, i + 6);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) fail('Invalid \\u escape: expected four hex digits');
          out += String.fromCharCode(parseInt(hex, 16));
          i += 6;
        } else if (next in ESCAPES) {
          out += ESCAPES[next];
          i += 2;
        } else fail(`Invalid escape sequence \\${next ?? ''}`);
        start = i;
        continue;
      }
      if (code < 32) fail('A string contains a line break or control character. Escape it, for example as \\n');
      i += 1;
    }
    fail('A string is missing its closing double quote', length);
  }

  function number() {
    NUMBER.lastIndex = i;
    const match = NUMBER.exec(input);
    if (!match) fail('Invalid number. JSON allows no leading plus, leading zeros or hexadecimal');
    i += match[0].length;
    return Number(match[0]);
  }

  function value(depth) {
    skipSpace();
    if (i >= length) fail(`Unexpected end of input: expected ${VALUE}`, length);
    const char = input[i];
    if (char === '{') return object(depth + 1);
    if (char === '[') return array(depth + 1);
    if (char === '"') return string();
    if (input.startsWith('true', i)) { i += 4; return true; }
    if (input.startsWith('false', i)) { i += 5; return false; }
    if (input.startsWith('null', i)) { i += 4; return null; }
    if (char === '-' || (char >= '0' && char <= '9')) return number();
    fail(`Expected ${VALUE}, found ${found()}`);
  }

  function object(depth) {
    i += 1; // opening brace
    const result = {};
    skipSpace();
    if (input[i] === '}') { i += 1; return result; }
    for (;;) {
      skipSpace();
      if (i >= length) fail('Unexpected end of input: expected a property name or "}"', length);
      if (input[i] === '}') fail('A comma must be followed by a property name. Remove the trailing comma.');
      if (input[i] !== '"') fail(`Expected a property name in double quotes, found ${found()}`);
      const key = string();
      skipSpace();
      if (input[i] !== ':') fail(`Expected ":" after the property name "${key}", found ${found()}`);
      i += 1;
      result[key] = value(depth);
      skipSpace();
      if (input[i] === ',') { i += 1; continue; }
      if (input[i] === '}') { i += 1; return result; }
      fail(i >= length ? 'Unexpected end of input: expected "," or "}"' : `Expected "," or "}" after a property value, found ${found()}`);
    }
  }

  function array(depth) {
    i += 1; // opening bracket
    const result = [];
    skipSpace();
    if (input[i] === ']') { i += 1; return result; }
    for (;;) {
      skipSpace();
      if (input[i] === ']') fail('A comma must be followed by a value. Remove the trailing comma.');
      result.push(value(depth));
      skipSpace();
      if (input[i] === ',') { i += 1; continue; }
      if (input[i] === ']') { i += 1; return result; }
      fail(i >= length ? 'Unexpected end of input: expected "," or "]"' : `Expected "," or "]" after an array element, found ${found()}`);
    }
  }

  let result;
  try {
    result = value(0);
  } catch (err) {
    if (err instanceof RangeError) fail('The JSON is nested too deeply to parse');
    throw err;
  }
  skipSpace();
  if (i < length) fail(`Unexpected text after the end of the JSON value, found ${found()}`);
  return result;
}
