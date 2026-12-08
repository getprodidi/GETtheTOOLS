// Code 128B and EAN-13 barcode encoders returning binary bar patterns ("1"=bar, "0"=space). Pure JS.

const CODE128_PATTERNS = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];

function weightsToBits(weights) {
  let out = '';
  for (let i = 0; i < weights.length; i += 1) {
    out += (i % 2 === 0 ? '1' : '0').repeat(Number(weights[i]));
  }
  return out;
}

export function encodeCode128B(input) {
  const text = String(input ?? '');
  if (!text) throw new Error('Enter text to encode in Code 128.');
  const values = [104]; // Start Code B
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code < 32 || code > 126) {
      throw new Error(`Character "${text[i]}" is outside printable ASCII supported by Code 128B.`);
    }
    values.push(code - 32);
  }
  let checksum = values[0];
  for (let i = 1; i < values.length; i += 1) checksum += values[i] * i;
  values.push(checksum % 103);
  values.push(106); // Stop
  return { bits: values.map((v) => weightsToBits(CODE128_PATTERNS[v])).join(''), text };
}

const EAN_PARITY = [
  'LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG',
  'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL',
];
const EAN_L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const EAN_G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
const EAN_R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];

export function ean13CheckDigit(digits12) {
  const s = String(digits12 ?? '').trim();
  if (!/^\d{12}$/.test(s)) throw new Error('Enter 12 digits to compute an EAN-13 check digit.');
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    sum += Number(s[i]) * (i % 2 === 0 ? 1 : 3);
  }
  return String((10 - (sum % 10)) % 10);
}

export function encodeEan13(input) {
  const digits = String(input ?? '').replace(/\s+/g, '');
  if (!/^\d{12,13}$/.test(digits)) {
    throw new Error('EAN-13 requires 12 digits (check digit added automatically) or 13 digits.');
  }
  const base12 = digits.slice(0, 12);
  const expected = ean13CheckDigit(base12);
  if (digits.length === 13 && digits[12] !== expected) {
    throw new Error(`Invalid EAN-13 check digit "${digits[12]}". Expected "${expected}".`);
  }
  const full = base12 + expected;
  const pattern = EAN_PARITY[Number(full[0])];
  let bits = '101';
  for (let i = 1; i <= 6; i += 1) {
    const d = Number(full[i]);
    bits += pattern[i - 1] === 'L' ? EAN_L[d] : EAN_G[d];
  }
  bits += '01010';
  for (let i = 7; i <= 12; i += 1) {
    bits += EAN_R[Number(full[i])];
  }
  bits += '101';
  return { bits, text: full, checkDigit: expected };
}
