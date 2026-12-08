// Numbers between bases 2 and 36. Pure functions, usable in Node.

export const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';
export const BASES = [['2', 'Binary'], ['8', 'Octal'], ['10', 'Decimal'], ['16', 'Hexadecimal']];

const valueOf = (char) => DIGITS.indexOf(char.toLowerCase());

/** "0" for 0; otherwise no leading zeros. */
export function convertInteger(text, fromBase, toBase) {
  const digits = text.toLowerCase().replace(/^0+/, '');
  if (!digits) return '0';
  let value = 0n;
  for (const char of digits) value = value * BigInt(fromBase) + BigInt(valueOf(char));
  return value.toString(toBase);
}

/**
 * Converts a number with an optional sign and fraction. Digits are case-insensitive.
 * The fraction is cut after `precision` target-base digits.
 */
export function convertNumber(text, fromBase, toBase, { precision = 24 } = {}) {
  const match = String(text).trim().toLowerCase().replace(/_/g, '').match(/^([+-]?)([0-9a-z]*)(?:\.([0-9a-z]*))?$/);
  if (!match || (!match[2] && !match[3])) throw new Error(`"${text.trim()}" is not a number in base ${fromBase}.`);
  if (![...match[2], ...(match[3] ?? '')].every((char) => valueOf(char) >= 0 && valueOf(char) < fromBase)) {
    throw new Error(`The digits must be lower than the base: base ${fromBase} uses 0 to ${DIGITS[fromBase - 1]}.`);
  }
  const integer = convertInteger(match[2], fromBase, toBase);
  const negative = match[1] === '-' && (integer !== '0' || [...(match[3] ?? '')].some((char) => char !== '0'));
  if (!match[3]) return negative ? `-${integer}` : integer;

  // The fraction as a rational number, over fromBase to the power of its length.
  let numerator = 0n;
  let denominator = 1n;
  for (const char of match[3]) {
    numerator = numerator * BigInt(fromBase) + BigInt(valueOf(char));
    denominator *= BigInt(fromBase);
  }
  let fraction = '';
  while (numerator && fraction.length < precision) {
    numerator *= BigInt(toBase);
    fraction += DIGITS[Number(numerator / denominator)];
    numerator %= denominator;
  }
  return `${negative ? '-' : ''}${integer}${fraction ? `.${fraction}` : ''}`;
}

/** Digit groups for reading: "1111 1010", "ff00" stays "ff00", "1 234 567". */
export function groupDigits(text, size) {
  const sign = /^[+-]/.test(text) ? text[0] : '';
  const [integer, fraction] = text.replace(/^[+-]/, '').split('.');
  const grouped = [...integer].reduceRight(
    ({ out, count }, char) => (count === size ? { out: `${char} ${out}`, count: 1 } : { out: char + out, count: count + 1 }),
    { out: '', count: 0 },
  ).out;
  return `${sign}${grouped}${fraction === undefined ? '' : `.${fraction}`}`;
}
