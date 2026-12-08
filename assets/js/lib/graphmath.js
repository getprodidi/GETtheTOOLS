// Pure-JS safe math parser, curve evaluator, numerical calculus, and matrix linear algebra.
// Avoids eval/Function so strict Content-Security-Policy remains intact.

const CONSTANTS = {
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
  phi: (1 + Math.sqrt(5)) / 2,
};

const FUNCTIONS = {
  sin: (x) => Math.sin(x),
  cos: (x) => Math.cos(x),
  tan: (x) => Math.tan(x),
  asin: (x) => Math.asin(x),
  acos: (x) => Math.acos(x),
  atan: (x) => Math.atan(x),
  sinh: (x) => Math.sinh(x),
  cosh: (x) => Math.cosh(x),
  tanh: (x) => Math.tanh(x),
  sec: (x) => 1 / Math.cos(x),
  csc: (x) => 1 / Math.sin(x),
  cot: (x) => 1 / Math.tan(x),
  sqrt: (x) => Math.sqrt(x),
  cbrt: (x) => Math.cbrt(x),
  abs: (x) => Math.abs(x),
  floor: (x) => Math.floor(x),
  ceil: (x) => Math.ceil(x),
  round: (x) => Math.round(x),
  sign: (x) => Math.sign(x),
  exp: (x) => Math.exp(x),
  ln: (x) => Math.log(x),
  log: (x, base) => (base === undefined ? Math.log10(x) : Math.log(x) / Math.log(base)),
  log2: (x) => Math.log2(x),
  min: (...args) => Math.min(...args),
  max: (...args) => Math.max(...args),
  pow: (a, b) => Math.pow(a, b),
  mod: (a, b) => ((a % b) + b) % b,
  fact: (n) => {
    const k = Math.round(n);
    if (k < 0 || k > 170) return NaN;
    let acc = 1;
    for (let i = 2; i <= k; i++) acc *= i;
    return acc;
  },
};

function tokenize(expr) {
  const tokens = [];
  const src = String(expr || '').trim();
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (/[0-9.]/.test(ch)) {
      let j = i;
      let dots = 0;
      while (j < src.length && (/[0-9]/.test(src[j]) || (src[j] === '.' && dots === 0))) {
        if (src[j] === '.') dots++;
        j++;
      }
      if (j < src.length && (src[j] === 'e' || src[j] === 'E')) {
        let k = j + 1;
        if (src[k] === '+' || src[k] === '-') k++;
        if (/[0-9]/.test(src[k] || '')) {
          while (k < src.length && /[0-9]/.test(src[k])) k++;
          j = k;
        }
      }
      const val = Number(src.slice(i, j));
      if (!Number.isFinite(val)) throw new Error(`Invalid number at position ${i + 1}`);
      tokens.push({ type: 'num', value: val });
      i = j;
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let j = i;
      while (j < src.length && /[a-zA-Z0-9_]/.test(src[j])) j++;
      tokens.push({ type: 'id', value: src.slice(i, j).toLowerCase() });
      i = j;
      continue;
    }
    if ('+-*/^%(),!|'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    if (ch === 'π') {
      tokens.push({ type: 'id', value: 'pi' });
      i++;
      continue;
    }
    throw new Error(`Unexpected character "${ch}" at position ${i + 1}`);
  }
  // Insert implicit multiplication tokens (e.g. 2x, 3(x+1), x sin(x), )( ).
  const out = [];
  for (let k = 0; k < tokens.length; k++) {
    const prev = out[out.length - 1];
    const cur = tokens[k];
    if (prev) {
      const prevCanMul = prev.type === 'num'
        || (prev.type === 'op' && (prev.value === ')' || prev.value === '!'))
        || (prev.type === 'id' && !(prev.value in FUNCTIONS));
      const curCanMul = cur.type === 'num'
        || cur.type === 'id'
        || (cur.type === 'op' && cur.value === '(');
      if (prevCanMul && curCanMul) {
        out.push({ type: 'op', value: '*' });
      }
    }
    out.push(cur);
  }
  return out;
}

export function compileMathExpression(rawExpr) {
  let clean = String(rawExpr || '').trim();
  if (!clean) throw new Error('Expression is empty');
  // Strip optional leading "y =" or "f(x) =" or "r =".
  clean = clean.replace(/^(?:[a-z]\s*\(\s*[a-z]\s*\)|[yr])\s*=\s*/i, '');
  const tokens = tokenize(clean);
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseAddSub() {
    let node = parseMulDiv();
    while (peek()?.type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const right = parseMulDiv();
      node = { type: 'bin', op, left: node, right };
    }
    return node;
  }

  function parseMulDiv() {
    let node = parseUnary();
    while (peek()?.type === 'op' && (peek().value === '*' || peek().value === '/' || peek().value === '%')) {
      const op = consume().value;
      const right = parseUnary();
      node = { type: 'bin', op, left: node, right };
    }
    return node;
  }

  function parseUnary() {
    if (peek()?.type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      return { type: 'unary', op, arg: parseUnary() };
    }
    return parsePow();
  }

  function parsePow() {
    const base = parsePostfix();
    if (peek()?.type === 'op' && peek().value === '^') {
      consume();
      const exp = parseUnary();
      return { type: 'bin', op: '^', left: base, right: exp };
    }
    return base;
  }

  function parsePostfix() {
    let node = parsePrimary();
    while (peek()?.type === 'op' && peek().value === '!') {
      consume();
      node = { type: 'call', name: 'fact', args: [node] };
    }
    return node;
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) throw new Error('Unexpected end of expression');
    if (tok.type === 'num') {
      consume();
      return { type: 'num', value: tok.value };
    }
    if (tok.type === 'op' && tok.value === '(') {
      consume();
      const inner = parseAddSub();
      if (!(peek()?.type === 'op' && peek().value === ')')) {
        throw new Error('Missing closing parenthesis ")"');
      }
      consume();
      return inner;
    }
    if (tok.type === 'op' && tok.value === '|') {
      consume();
      const inner = parseAddSub();
      if (!(peek()?.type === 'op' && peek().value === '|')) {
        throw new Error('Missing closing absolute bar "|"');
      }
      consume();
      return { type: 'call', name: 'abs', args: [inner] };
    }
    if (tok.type === 'id') {
      consume();
      if (tok.value in FUNCTIONS && peek()?.type === 'op' && peek().value === '(') {
        consume();
        const args = [];
        if (!(peek()?.type === 'op' && peek().value === ')')) {
          args.push(parseAddSub());
          while (peek()?.type === 'op' && peek().value === ',') {
            consume();
            args.push(parseAddSub());
          }
        }
        if (!(peek()?.type === 'op' && peek().value === ')')) {
          throw new Error(`Missing ")" after ${tok.value}(`);
        }
        consume();
        return { type: 'call', name: tok.value, args };
      }
      if (tok.value in CONSTANTS) return { type: 'num', value: CONSTANTS[tok.value] };
      return { type: 'var', name: tok.value };
    }
    throw new Error(`Unexpected token "${tok.value}"`);
  }

  const ast = parseAddSub();
  if (pos < tokens.length) throw new Error(`Unexpected token "${tokens[pos].value}"`);

  const vars = new Set();
  (function collectVars(node) {
    if (!node) return;
    if (node.type === 'var') vars.add(node.name);
    else if (node.type === 'unary') collectVars(node.arg);
    else if (node.type === 'bin') { collectVars(node.left); collectVars(node.right); }
    else if (node.type === 'call') node.args.forEach(collectVars);
  }(ast));

  function evalNode(node, scope) {
    switch (node.type) {
      case 'num': return node.value;
      case 'var': return node.name in scope ? scope[node.name] : NaN;
      case 'unary': {
        const v = evalNode(node.arg, scope);
        return node.op === '-' ? -v : v;
      }
      case 'bin': {
        const l = evalNode(node.left, scope);
        const r = evalNode(node.right, scope);
        if (node.op === '+') return l + r;
        if (node.op === '-') return l - r;
        if (node.op === '*') return l * r;
        if (node.op === '/') return l / r;
        if (node.op === '%') return l % r;
        if (node.op === '^') return Math.pow(l, r);
        return NaN;
      }
      case 'call': {
        const fn = FUNCTIONS[node.name];
        if (!fn) return NaN;
        return fn(...node.args.map((a) => evalNode(a, scope)));
      }
      default: return NaN;
    }
  }

  return {
    vars: [...vars],
    evaluate: (scope = {}) => evalNode(ast, scope),
  };
}

export function numericDerivative(fn, x, h = 1e-5) {
  const f1 = fn(x + h);
  const f2 = fn(x - h);
  if (!Number.isFinite(f1) || !Number.isFinite(f2)) return NaN;
  return (f1 - f2) / (2 * h);
}

export function simpsonIntegral(fn, a, b, steps = 200) {
  if (!Number.isFinite(a) || !Number.isFinite(b) || a === b) return 0;
  const n = steps % 2 === 0 ? steps : steps + 1;
  const h = (b - a) / n;
  let sum = fn(a) + fn(b);
  if (!Number.isFinite(sum)) return NaN;
  for (let i = 1; i < n; i++) {
    const val = fn(a + i * h);
    if (!Number.isFinite(val)) return NaN;
    sum += (i % 2 === 0 ? 2 : 4) * val;
  }
  return (sum * h) / 3;
}

export function findRoots(fn, xMin, xMax, samples = 400) {
  const roots = [];
  const step = (xMax - xMin) / samples;
  let prevX = xMin;
  let prevY = fn(prevX);

  for (let i = 1; i <= samples; i++) {
    const curX = xMin + i * step;
    const curY = fn(curX);
    if (Number.isFinite(prevY) && Number.isFinite(curY)) {
      if (Math.abs(curY) < 1e-10) {
        roots.push(curX);
      } else if ((prevY < 0 && curY > 0) || (prevY > 0 && curY < 0)) {
        let lo = prevX;
        let hi = curX;
        let fLo = prevY;
        for (let iter = 0; iter < 40; iter++) {
          const mid = (lo + hi) / 2;
          const fMid = fn(mid);
          if (!Number.isFinite(fMid)) break;
          if ((fLo < 0 && fMid < 0) || (fLo > 0 && fMid > 0)) {
            lo = mid;
            fLo = fMid;
          } else {
            hi = mid;
          }
        }
        const candidate = (lo + hi) / 2;
        if (Math.abs(fn(candidate)) < 1e-3 && !roots.some((r) => Math.abs(r - candidate) < step * 0.5)) {
          roots.push(candidate);
        }
      }
    }
    prevX = curX;
    prevY = curY;
  }
  return roots;
}

// Matrix linear algebra utilities.

export function parseMatrixText(text) {
  const rows = String(text || '')
    .trim()
    .split(/\r?\n|;/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.split(/[\s,]+/).filter(Boolean).map((tok) => {
      const n = Number(tok);
      if (!Number.isFinite(n)) throw new Error(`Invalid matrix entry "${tok}"`);
      return n;
    }));
  if (!rows.length) throw new Error('Matrix is empty');
  const cols = rows[0].length;
  if (!cols || rows.some((r) => r.length !== cols)) {
    throw new Error('Every matrix row must have the same number of columns');
  }
  return rows;
}

export function formatMatrix(mat, digits = 4) {
  const clean = (n) => {
    const v = Math.abs(n) < 1e-10 ? 0 : n;
    return Number(v.toFixed(digits)).toString();
  };
  const strs = mat.map((row) => row.map(clean));
  const widths = strs[0].map((_, c) => Math.max(...strs.map((r) => r[c].length)));
  return strs.map((row) => `[ ${row.map((s, c) => s.padStart(widths[c])).join('  ')} ]`).join('\n');
}

export function matrixTranspose(A) {
  return A[0].map((_, c) => A.map((r) => r[c]));
}

export function matrixAdd(A, B, sign = 1) {
  if (A.length !== B.length || A[0].length !== B[0].length) {
    throw new Error('Matrices must have matching dimensions');
  }
  return A.map((row, i) => row.map((v, j) => v + sign * B[i][j]));
}

export function matrixMultiply(A, B) {
  if (A[0].length !== B.length) {
    throw new Error(`Cannot multiply ${A.length}x${A[0].length} by ${B.length}x${B[0].length}`);
  }
  return A.map((row) => B[0].map((_, j) => row.reduce((acc, v, k) => acc + v * B[k][j], 0)));
}

export function matrixRref(A) {
  const M = A.map((r) => [...r]);
  const rows = M.length;
  const cols = M[0].length;
  let lead = 0;
  let rank = 0;
  for (let r = 0; r < rows && lead < cols; r++) {
    let i = r;
    while (i < rows && Math.abs(M[i][lead]) < 1e-12) i++;
    if (i === rows) {
      lead++;
      r--;
      continue;
    }
    [M[i], M[r]] = [M[r], M[i]];
    const lv = M[r][lead];
    for (let j = 0; j < cols; j++) M[r][j] /= lv;
    for (let k = 0; k < rows; k++) {
      if (k !== r && Math.abs(M[k][lead]) > 1e-12) {
        const f = M[k][lead];
        for (let j = 0; j < cols; j++) M[k][j] -= f * M[r][j];
      }
    }
    lead++;
    rank++;
  }
  return { rref: M, rank };
}

export function matrixDeterminant(A) {
  const n = A.length;
  if (n !== A[0].length) throw new Error('Determinant requires a square matrix');
  const M = A.map((r) => [...r]);
  let det = 1;
  for (let i = 0; i < n; i++) {
    let pivot = i;
    for (let r = i + 1; r < n; r++) {
      if (Math.abs(M[r][i]) > Math.abs(M[pivot][i])) pivot = r;
    }
    if (Math.abs(M[pivot][i]) < 1e-12) return 0;
    if (pivot !== i) {
      [M[i], M[pivot]] = [M[pivot], M[i]];
      det = -det;
    }
    det *= M[i][i];
    for (let r = i + 1; r < n; r++) {
      const f = M[r][i] / M[i][i];
      for (let c = i; c < n; c++) M[r][c] -= f * M[i][c];
    }
  }
  return det;
}

export function matrixInverse(A) {
  const n = A.length;
  if (n !== A[0].length) throw new Error('Inverse requires a square matrix');
  const aug = A.map((row, i) => [
    ...row,
    ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
  ]);
  const { rref } = matrixRref(aug);
  for (let i = 0; i < n; i++) {
    if (Math.abs(rref[i][i] - 1) > 1e-8) {
      throw new Error('Matrix is singular (determinant is 0) and has no inverse');
    }
  }
  return rref.map((row) => row.slice(n));
}

export function matrixEigen2x2(A) {
  if (A.length !== 2 || A[0].length !== 2) return null;
  const tr = A[0][0] + A[1][1];
  const det = A[0][0] * A[1][1] - A[0][1] * A[1][0];
  const disc = tr * tr - 4 * det;
  if (disc >= 0) {
    const s = Math.sqrt(disc);
    return { real: true, values: [(tr + s) / 2, (tr - s) / 2] };
  }
  const im = Math.sqrt(-disc) / 2;
  return { real: false, re: tr / 2, im };
}
