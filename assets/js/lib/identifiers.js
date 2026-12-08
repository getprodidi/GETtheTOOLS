// Identifiers and tokens: UUIDs, short IDs, JWT decoding and PEM text. Usable in Node and the browser.
import { base64ToBytes, bytesToBase64 } from './encodings.js';
import { formatDateTime, relativeTime } from './time.js';

const hex = (bytes) => [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
const shape = (text) => `${text.slice(0, 8)}-${text.slice(8, 12)}-${text.slice(12, 16)}-${text.slice(16, 20)}-${text.slice(20)}`;

export function uuidV4() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return shape(hex(bytes));
}

/** Version 7: the first 48 bits are the Unix time in milliseconds, so IDs sort by when they were made. */
export function uuidV7(date = new Date()) {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const timestamp = BigInt(date.getTime()) & 0xffffffffffffn;
  for (let i = 0; i < 6; i += 1) bytes[i] = Number((timestamp >> BigInt(8 * (5 - i))) & 0xffn);
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return shape(hex(bytes));
}

export const SHORT_ALPHABETS = {
  all: '0123456789abcdefghijklmnopqrstuvwxyz',
  letters: 'abcdefghijklmnopqrstuvwxyz',
  lowercase: 'abcdefghijklmnopqrstuvwxyz',
  uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  digits: '0123456789',
  // Without 0, 1, l, o, i, which are easy to mix up when read aloud or in print.
  clear: '23456789abcdefghjkmnpqrstuvwxyz',
};

export function shortId(length = 8, alphabet = SHORT_ALPHABETS.all) {
  const bytes = crypto.getRandomValues(new Uint32Array(length));
  return [...bytes].map((value) => alphabet[value % alphabet.length]).join('');
}

/** Reads the header and payload of a JWT. The signature is returned as it is: nothing is verified. */
export function decodeJwt(token) {
  const parts = String(token).trim().split('.');
  if (parts.length < 2 || parts.length > 3 || !parts[0] || !parts[1]) {
    throw new Error('This is not a JWT. A token has two or three Base64 parts separated by dots.');
  }
  try {
    const decode = (part) => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(base64ToBytes(part)));
    return { header: decode(parts[0]), payload: decode(parts[1]), signature: parts[2] ?? '' };
  } catch {
    throw new Error('The parts of this token could not be decoded as Base64URL-encoded JSON.');
  }
}

const DATE_CLAIMS = { exp: 'Expires', iat: 'Issued', nbf: 'Not valid before', auth_time: 'Authenticated' };
const NAMED_CLAIMS = {
  iss: 'Issuer', sub: 'Subject', aud: 'Audience', jti: 'Token ID', scope: 'Scope', azp: 'Authorized party',
};

/** Rows for the payload table: each claim with a plain reading where one is known. */
export function describeClaims(payload, now = new Date()) {
  return Object.entries(payload ?? {}).map(([name, value]) => {
    let reading = '';
    if (name in DATE_CLAIMS && Number.isFinite(value)) {
      const date = new Date(value * 1000);
      reading = `${DATE_CLAIMS[name]}: ${formatDateTime(date)} (${relativeTime(date, now)})`;
    } else if (name in NAMED_CLAIMS) reading = NAMED_CLAIMS[name];
    return { name, value, reading };
  });
}

export const isExpired = (payload, now = new Date()) => Number.isFinite(payload?.exp) && payload.exp * 1000 < now.getTime();

/** PEM text for a key in DER encoding, as WebCrypto exports it. */
export function pem(bytes, label) {
  const body = bytesToBase64(bytes).match(/.{1,64}/g).join('\n');
  return `-----BEGIN ${label}-----\n${body}\n-----END ${label}-----\n`;
}
