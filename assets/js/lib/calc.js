// Pure math helpers: safe recursive-descent scientific expression parser (no eval), fractions,
// number theory (prime factors, GCD/LCM, quadratic roots), Roman numerals and extra finance math.

const CONSTANTS = { pi: Math.PI, e: Math.E, tau: Math.PI * 2, phi: (1 + Math.sqrt(5)) / 2 };

function factorial(n) {
  if (!Number.isInteger(n) || n < 0) throw new Error('Factorial needs a non-negative integer.');
  if (n > 170) throw new Error('Factorial overflow above 170!');
  let r = 1;
  for (let i = 2; i <= n; i += 1) r *= i;
  return r;
}

const nCr = (n, k) => {
  if (!Number.isInteger(n) || !Number.isInteger(k) || k < 0 || k > n) throw new Error('nCr expects integers 0 <= r <= n.');
  const r = Math.min(k, n - k);
  let res = 1;
  for (let i = 1; i <= r; i += 1) res = (res * (n - r + i)) / i;
  return Math.round(res);
};

const nPr = (n, k) => {
  if (!Number.isInteger(n) || !Number.isInteger(k) || k < 0 || k > n) throw new Error('nPr expects integers 0 <= r <= n.');
  let res = 1;
  for (let i = 0; i < k; i += 1) res *= (n - i);
  return res;
};

function tokenizeExpr(src) {
  const tokens = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { i += 1; continue; }
    if (/\d|\./.test(ch)) {
      const m = /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i.exec(src.slice(i));
      if (!m) throw new Error(`Bad number near "${src.slice(i, i + 8)}".`);
      tokens.push({ t: 'num', v: Number(m[0]) });
      i += m[0].length;
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      const m = /^[a-zA-Z_][a-zA-Z0-9_]*/.exec(src.slice(i));
      tokens.push({ t: 'id', v: m[0] });
      i += m[0].length;
      continue;
    }
    if ('+-*/^%(),!'.includes(ch)) {
      tokens.push({ t: ch, v: ch });
      i += 1;
      continue;
    }
    throw new Error(`Unsupported character "${ch}".`);
  }
  return tokens;
}

/**
 * Evaluates a mathematical expression without eval/Function. Supports trig (deg or rad),
 * logarithms, roots, factorial (!), nCr(n, r), nPr(n, r), powers (^), and constants pi/e/ans.
 */
export function evaluateExpression(source, { deg = true, ans = 0 } = {}) {
  const s = String(source ?? '').trim();
  if (!s) throw new Error('Enter a math expression.');
  const tokens = tokenizeExpr(s);
  let pos = 0;
  const peek = () => tokens[pos];
  const take = () => tokens[pos++];

  const toRad = (v) => (deg ? (v * Math.PI) / 180 : v);
  const fromRad = (v) => (deg ? (v * 180) / Math.PI : v);

  const FN1 = {
    sin: (x) => Math.sin(toRad(x)),
    cos: (x) => Math.cos(toRad(x)),
    tan: (x) => Math.tan(toRad(x)),
    asin: (x) => fromRad(Math.asin(x)),
    acos: (x) => fromRad(Math.acos(x)),
    atan: (x) => fromRad(Math.atan(x)),
    sinh: Math.sinh,
    cosh: Math.cosh,
    tanh: Math.tanh,
    log: Math.log10,
    log10: Math.log10,
    ln: Math.log,
    log2: Math.log2,
    sqrt: Math.sqrt,
    cbrt: Math.cbrt,
    abs: Math.abs,
    round: Math.round,
    floor: Math.floor,
    ceil: Math.ceil,
    exp: Math.exp,
  };

  function parsePrimary() {
    const tok = peek();
    if (!tok) throw new Error('Unexpected end of expression.');
    if (tok.t === 'num') { take(); return tok.v; }
    if (tok.t === '(') {
      take();
      const v = parseAdd();
      if (peek()?.t !== ')') throw new Error('Missing closing parenthesis ")".');
      take();
      return v;
    }
    if (tok.t === 'id') {
      take();
      const key = tok.v.toLowerCase();
      if (peek()?.t === '(') {
        take();
        const args = [];
        if (peek()?.t !== ')') {
          args.push(parseAdd());
          while (peek()?.t === ',') { take(); args.push(parseAdd()); }
        }
        if (peek()?.t !== ')') throw new Error(`Missing closing ")" after ${tok.v}(...).`);
        take();
        if (key === 'ncr' && args.length === 2) return nCr(args[0], args[1]);
        if (key === 'npr' && args.length === 2) return nPr(args[0], args[1]);
        if (key === 'pow' && args.length === 2) return args[0] ** args[1];
        if (key === 'min' && args.length >= 1) return Math.min(...args);
        if (key === 'max' && args.length >= 1) return Math.max(...args);
        if (FN1[key] && args.length === 1) return FN1[key](args[0]);
        throw new Error(`Unknown function or wrong arguments for "${tok.v}".`);
      }
      if (key === 'ans') return ans;
      if (key in CONSTANTS) return CONSTANTS[key];
      throw new Error(`Unknown identifier "${tok.v}".`);
    }
    throw new Error(`Unexpected token "${tok.v}".`);
  }

  function parsePostfix() {
    let v = parsePrimary();
    while (peek()?.t === '!') { take(); v = factorial(v); }
    return v;
  }

  function parseUnary() {
    if (peek()?.t === '+') { take(); return parseUnary(); }
    if (peek()?.t === '-') { take(); return -parseUnary(); }
    return parsePostfix();
  }

  function parsePower() {
    const left = parseUnary();
    if (peek()?.t === '^') { take(); return left ** parsePower(); }
    return left;
  }

  function parseMul() {
    let v = parsePower();
    while (peek()?.t === '*' || peek()?.t === '/' || peek()?.t === '%') {
      const op = take().t;
      const right = parsePower();
      if ((op === '/' || op === '%') && right === 0) throw new Error('Division by zero.');
      v = op === '*' ? v * right : op === '/' ? v / right : v % right;
    }
    return v;
  }

  function parseAdd() {
    let v = parseMul();
    while (peek()?.t === '+' || peek()?.t === '-') {
      const op = take().t;
      const right = parseMul();
      v = op === '+' ? v + right : v - right;
    }
    return v;
  }

  const out = parseAdd();
  if (pos < tokens.length) throw new Error(`Unexpected "${tokens[pos].v}" in expression.`);
  if (!Number.isFinite(out)) throw new Error('Result is undefined or out of floating-point range.');
  return out;
}

/* ---------- Number theory & fractions ---------- */

export function gcd(a, b) {
  let x = Math.abs(Math.trunc(a));
  let y = Math.abs(Math.trunc(b));
  while (y !== 0) { const t = x % y; x = y; y = t; }
  return x;
}

export const lcm = (a, b) => {
  const x = Math.abs(Math.trunc(a));
  const y = Math.abs(Math.trunc(b));
  return x === 0 || y === 0 ? 0 : (x / gcd(x, y)) * y;
};

export function simplifyFraction(num, den) {
  if (!Number.isInteger(num) || !Number.isInteger(den) || den === 0) throw new Error('Fractions need integer numerator and non-zero denominator.');
  const sign = den < 0 ? -1 : 1;
  const g = gcd(num, den);
  return { num: (num * sign) / g, den: Math.abs(den) / g };
}

export function fractionArithmetic(aNum, aDen, op, bNum, bDen) {
  if (bNum === 0 && op === '/') throw new Error('Cannot divide by a zero fraction.');
  const raw = {
    '+': [aNum * bDen + bNum * aDen, aDen * bDen],
    '-': [aNum * bDen - bNum * aDen, aDen * bDen],
    '*': [aNum * bNum, aDen * bDen],
    '/': [aNum * bDen, aDen * bNum],
  }[op];
  if (!raw) throw new Error('Unsupported fraction operator.');
  const simplified = simplifyFraction(raw[0], raw[1]);
  const whole = Math.trunc(simplified.num / simplified.den);
  const rem = Math.abs(simplified.num % simplified.den);
  return {
    ...simplified,
    decimal: simplified.num / simplified.den,
    mixed: simplified.den === 1 ? String(simplified.num) : whole ? `${whole} ${rem}/${simplified.den}` : `${simplified.num}/${simplified.den}`,
  };
}

export function isPrime(n) {
  if (!Number.isInteger(n) || n < 2) return false;
  if (n % 2 === 0) return n === 2;
  if (n % 3 === 0) return n === 3;
  for (let i = 5; i * i <= n; i += 6) {
    if (n % i === 0 || n % (i + 2) === 0) return false;
  }
  return true;
}

export function primeFactors(n) {
  if (!Number.isInteger(n) || n < 2) return [];
  let v = n;
  const factors = [];
  for (let d = 2; d * d <= v; d += d === 2 ? 1 : 2) {
    while (v % d === 0) { factors.push(d); v /= d; }
  }
  if (v > 1) factors.push(v);
  return factors;
}

export function solveQuadratic(a, b, c) {
  if (a === 0) throw new Error('Coefficient "a" must be non-zero for a quadratic equation.');
  const disc = b * b - 4 * a * c;
  if (disc > 0) {
    const r = Math.sqrt(disc);
    return { kind: 'two-real', discriminant: disc, roots: [(-b + r) / (2 * a), (-b - r) / (2 * a)] };
  }
  if (disc === 0) return { kind: 'one-real', discriminant: 0, roots: [-b / (2 * a)] };
  const real = -b / (2 * a);
  const imag = Math.abs(Math.sqrt(-disc) / (2 * a));
  return { kind: 'complex', discriminant: disc, roots: [`${Number(real.toFixed(6))} + ${Number(imag.toFixed(6))}i`, `${Number(real.toFixed(6))} - ${Number(imag.toFixed(6))}i`] };
}

/* ---------- Roman numerals ---------- */

const ROMAN_PAIRS = [
  [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
  [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
  [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
];

export function toRoman(n) {
  if (!Number.isInteger(n) || n < 1 || n > 3999) throw new Error('Roman numerals support integers from 1 to 3,999.');
  let rem = n;
  let out = '';
  const steps = [];
  for (const [val, sym] of ROMAN_PAIRS) {
    const count = Math.floor(rem / val);
    if (count > 0) {
      out += sym.repeat(count);
      steps.push(`${sym.repeat(count)} = ${val * count}`);
      rem -= val * count;
    }
  }
  return { roman: out, steps };
}

export function fromRoman(str) {
  const s = String(str ?? '').trim().toUpperCase();
  if (!/^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/.test(s) || !s) {
    throw new Error('Enter a valid standard Roman numeral (I through MMMCMXCIX).');
  }
  const map = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  let total = 0;
  for (let i = 0; i < s.length; i += 1) {
    const cur = map[s[i]];
    const next = map[s[i + 1]] ?? 0;
    total += cur < next ? -cur : cur;
  }
  return total;
}

/* ---------- Extended investment & financial calculators ---------- */

export const simpleInterest = ({ principal, ratePct, years }) => {
  const interest = principal * (ratePct / 100) * years;
  return { principal, interest, total: principal + interest };
};

export function sipFutureValue({ monthly, annualRatePct, years }) {
  const months = Math.max(1, Math.round(years * 12));
  const r = annualRatePct / 100 / 12;
  const invested = monthly * months;
  const futureValue = r === 0 ? invested : monthly * (((1 + r) ** months - 1) / r) * (1 + r);
  return { invested, futureValue, gain: futureValue - invested, months };
};

export function inflationImpact({ amount, annualRatePct, years }) {
  const factor = (1 + annualRatePct / 100) ** years;
  return { futureCost: amount * factor, purchasingPowerToday: amount / factor };
}

export const roiMetrics = ({ invested, returned, years = 1 }) => {
  if (invested <= 0) throw new Error('Invested amount must be greater than zero.');
  const net = returned - invested;
  const totalPct = (net / invested) * 100;
  const annualizedPct = years > 0 && returned > 0 ? ((returned / invested) ** (1 / years) - 1) * 100 : NaN;
  return { net, totalPct, annualizedPct };
};
