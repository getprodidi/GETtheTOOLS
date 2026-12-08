// Base64, URL encoding and HTML entities. Pure functions, usable in Node.

const STANDARD = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const encoder = new TextEncoder();

export function bytesToBase64(bytes, { urlSafe = false, pad = true } = {}) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    out += STANDARD[(n >> 18) & 63] + STANDARD[(n >> 12) & 63];
    out += i + 1 < bytes.length ? STANDARD[(n >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? STANDARD[n & 63] : '=';
  }
  if (urlSafe) out = out.replace(/\+/g, '-').replace(/\//g, '_');
  return pad ? out : out.replace(/=+$/, '');
}

/** Accepts standard and URL-safe Base64, with or without padding, and ignores whitespace. */
export function base64ToBytes(text) {
  const clean = String(text).replace(/\s+/g, '');
  if (clean && !/^[A-Za-z0-9+/_-]*={0,2}$/.test(clean)) throw new Error('The text contains characters that are not Base64.');
  const body = clean.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  if (body.length % 4 === 1) throw new Error('This is not valid Base64: the length is wrong.');
  const out = new Uint8Array((body.length * 3) >> 2);
  let buffer = 0;
  let bits = 0;
  let index = 0;
  for (const char of body) {
    buffer = (buffer << 6) | STANDARD.indexOf(char);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[index++] = (buffer >> bits) & 255;
    }
  }
  return out;
}

export const encodeBase64 = (text, options) => bytesToBase64(encoder.encode(text), options);

/** Decodes UTF-8 text. { binary: true } means the bytes were not valid UTF-8 and were read as Latin-1. */
export function decodeBase64(text) {
  const bytes = base64ToBytes(text);
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), binary: false };
  } catch {
    return { text: new TextDecoder('latin1').decode(bytes), binary: true };
  }
}

export function encodeUrl(text, { component = true } = {}) {
  return component ? encodeURIComponent(text) : encodeURI(text);
}

export function decodeUrl(text, { component = true } = {}) {
  try {
    return component ? decodeURIComponent(text) : decodeURI(text);
  } catch {
    const malformed = /%(?![0-9a-f]{2})/i.test(String(text));
    throw new Error(malformed
      ? 'This is not valid URL encoding. Each "%" must be followed by two hexadecimal digits, as in "%20".'
      : 'These percent codes do not add up to valid text. They may be binary data rather than URL-encoded text.');
  }
}

export function escapeHtml(text, { nonAscii = false } = {}) {
  let out = String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  if (nonAscii) out = out.replace(/[^\x00-\x7f]/gu, (c) => `&#${c.codePointAt(0)};`);
  return out;
}

const CODES = {
  Tab: 9, NewLine: 10, excl: 33, quot: 34, num: 35, dollar: 36, percnt: 37, amp: 38, apos: 39, lpar: 40, rpar: 41, ast: 42,
  plus: 43, comma: 44, period: 46, sol: 47, colon: 58, semi: 59, lt: 60, equals: 61, gt: 62, quest: 63, commat: 64,
  lsqb: 91, bsol: 92, rsqb: 93, Hat: 94, lowbar: 95, grave: 96, lbrace: 123, verbar: 124, rbrace: 125,
  nbsp: 160, iexcl: 161, cent: 162, pound: 163, curren: 164, yen: 165, brvbar: 166, sect: 167, uml: 168, copy: 169,
  ordf: 170, laquo: 171, not: 172, shy: 173, reg: 174, macr: 175, deg: 176, plusmn: 177, sup2: 178, sup3: 179,
  acute: 180, micro: 181, para: 182, middot: 183, cedil: 184, sup1: 185, ordm: 186, raquo: 187, frac14: 188, frac12: 189,
  frac34: 190, iquest: 191, Agrave: 192, Aacute: 193, Acirc: 194, Atilde: 195, Auml: 196, Aring: 197, AElig: 198,
  Ccedil: 199, Egrave: 200, Eacute: 201, Ecirc: 202, Euml: 203, Igrave: 204, Iacute: 205, Icirc: 206, Iuml: 207,
  ETH: 208, Ntilde: 209, Ograve: 210, Oacute: 211, Ocirc: 212, Otilde: 213, Ouml: 214, times: 215, Oslash: 216,
  Ugrave: 217, Uacute: 218, Ucirc: 219, Uuml: 220, Yacute: 221, THORN: 222, szlig: 223, agrave: 224, aacute: 225,
  acirc: 226, atilde: 227, auml: 228, aring: 229, aelig: 230, ccedil: 231, egrave: 232, eacute: 233, ecirc: 234,
  euml: 235, igrave: 236, iacute: 237, icirc: 238, iuml: 239, eth: 240, ntilde: 241, ograve: 242, oacute: 243,
  ocirc: 244, otilde: 245, ouml: 246, divide: 247, oslash: 248, ugrave: 249, uacute: 250, ucirc: 251, uuml: 252,
  yacute: 253, thorn: 254, yuml: 255, OElig: 338, oelig: 339, Scaron: 352, scaron: 353, Yuml: 376, fnof: 402,
  circ: 710, tilde: 732, Alpha: 913, Beta: 914, Gamma: 915, Delta: 916, Epsilon: 917, Zeta: 918, Eta: 919,
  Theta: 920, Iota: 921, Kappa: 922, Lambda: 923, Mu: 924, Nu: 925, Xi: 926, Omicron: 927, Pi: 928, Rho: 929,
  Sigma: 930, Tau: 931, Upsilon: 932, Phi: 933, Chi: 934, Psi: 935, Omega: 936, alpha: 945, beta: 946, gamma: 947,
  delta: 948, epsilon: 949, zeta: 950, eta: 951, theta: 952, iota: 953, kappa: 954, lambda: 955, mu: 956, nu: 957,
  xi: 958, omicron: 959, pi: 960, rho: 961, sigmaf: 962, sigma: 963, tau: 964, upsilon: 965, phi: 966, chi: 967,
  psi: 968, omega: 969, thetasym: 977, upsih: 978, piv: 982, ensp: 8194, emsp: 8195, thinsp: 8201, zwnj: 8204,
  zwj: 8205, lrm: 8206, rlm: 8207, ndash: 8211, mdash: 8212, lsquo: 8216, rsquo: 8217, sbquo: 8218, ldquo: 8220,
  rdquo: 8221, bdquo: 8222, dagger: 8224, Dagger: 8225, bull: 8226, hellip: 8230, permil: 8240, prime: 8242,
  Prime: 8243, lsaquo: 8249, rsaquo: 8250, oline: 8254, frasl: 8260, euro: 8364, image: 8465, weierp: 8472,
  real: 8476, trade: 8482, alefsym: 8501, larr: 8592, uarr: 8593, rarr: 8594, darr: 8595, harr: 8596,
  crarr: 8629, lArr: 8656, uArr: 8657, rArr: 8658, dArr: 8659, hArr: 8660, forall: 8704, part: 8706, exist: 8707,
  empty: 8709, nabla: 8711, isin: 8712, notin: 8713, ni: 8715, prod: 8719, sum: 8721, minus: 8722, lowast: 8727,
  radic: 8730, prop: 8733, infin: 8734, ang: 8736, and: 8743, or: 8744, cap: 8745, cup: 8746, int: 8747,
  there4: 8756, sim: 8764, cong: 8773, asymp: 8776, ne: 8800, equiv: 8801, le: 8804, ge: 8805, sub: 8834,
  sup: 8835, nsub: 8836, sube: 8838, supe: 8839, oplus: 8853, otimes: 8855, perp: 8869, sdot: 8901, loz: 9674,
  spades: 9824, clubs: 9827, hearts: 9829, diams: 9830,
};
const NAMES = Object.keys(CODES).sort((a, b) => b.length - a.length).join('|');
const LEGACY = 'amp|lt|gt|quot|nbsp|copy|reg';
const ENTITY = new RegExp(`&(${NAMES});|&#(x[0-9a-f]+|X[0-9A-F]+|\\d+);?|&(${LEGACY})(?![a-zA-Z0-9=])`, 'gi');

const codePoint = (code) => (code <= 0x10ffff ? String.fromCodePoint(code) : '\ufffd');

/** Named entities from HTML 4 and numeric references are decoded; an unknown name is left as it is. */
export function unescapeHtml(text) {
  return String(text).replace(ENTITY, (whole, named, number, legacy) => {
    const name = named ?? legacy;
    if (name) {
      const code = CODES[name] ?? CODES[name.toLowerCase()];
      return code === undefined ? whole : String.fromCharCode(code);
    }
    const hex = number[0] === 'x' || number[0] === 'X';
    return codePoint(Number.parseInt(number.slice(hex ? 1 : 0), hex ? 16 : 10) || 0xfffd);
  });
}
