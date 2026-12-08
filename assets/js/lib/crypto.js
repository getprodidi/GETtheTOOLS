// WebCrypto helpers: AES-256-GCM with PBKDF2, HMAC signatures, and RFC 6238 TOTP. Works in Node and browsers.
import { base64ToBytes, bytesToBase64 } from './encodings.js';

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const SALT_BYTES = 16;
const IV_BYTES = 12;
const PBKDF2_ITERATIONS = 210000;
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function subtle() {
  const api = globalThis.crypto?.subtle;
  if (!api) throw new Error('Web Crypto API is unavailable in this environment.');
  return api;
}

async function deriveAesKey(passphrase, salt, usages) {
  const api = subtle();
  const baseKey = await api.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return api.deriveKey(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    usages,
  );
}

export async function encryptTextAesGcm(plaintext, passphrase) {
  if (!passphrase) throw new Error('Enter a passphrase to encrypt with.');
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const key = await deriveAesKey(passphrase, salt, ['encrypt']);
  const cipherBuf = await subtle().encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(String(plaintext ?? '')));
  const cipher = new Uint8Array(cipherBuf);
  const packed = new Uint8Array(SALT_BYTES + IV_BYTES + cipher.length);
  packed.set(salt, 0);
  packed.set(iv, SALT_BYTES);
  packed.set(cipher, SALT_BYTES + IV_BYTES);
  return `AT1:${bytesToBase64(packed)}`;
}

export async function decryptTextAesGcm(payload, passphrase) {
  const raw = String(payload ?? '').trim();
  if (!raw) throw new Error('Paste encrypted text starting with AT1: to decrypt.');
  if (!passphrase) throw new Error('Enter the passphrase to decrypt.');
  if (!raw.startsWith('AT1:')) throw new Error('Unrecognized encrypted format. Expected a payload starting with AT1:.');
  const packed = base64ToBytes(raw.slice(4));
  if (packed.length <= SALT_BYTES + IV_BYTES) throw new Error('The encrypted payload is truncated.');
  const salt = packed.slice(0, SALT_BYTES);
  const iv = packed.slice(SALT_BYTES, SALT_BYTES + IV_BYTES);
  const cipher = packed.slice(SALT_BYTES + IV_BYTES);
  const key = await deriveAesKey(passphrase, salt, ['decrypt']);
  try {
    const plainBuf = await subtle().decrypt({ name: 'AES-GCM', iv }, key, cipher);
    return decoder.decode(plainBuf);
  } catch {
    throw new Error('Decryption failed. Check that the passphrase is exact and the payload was not modified.');
  }
}

export async function computeHmac(message, secret, algorithm = 'SHA-256') {
  if (!secret) throw new Error('Enter a secret key for HMAC.');
  if (!['SHA-256', 'SHA-384', 'SHA-512'].includes(algorithm)) {
    throw new Error(`Unsupported HMAC digest "${algorithm}".`);
  }
  const api = subtle();
  const key = await api.importKey(
    'raw',
    encoder.encode(String(secret)),
    { name: 'HMAC', hash: { name: algorithm } },
    false,
    ['sign'],
  );
  const sig = new Uint8Array(await api.sign('HMAC', key, encoder.encode(String(message ?? ''))));
  const hex = [...sig].map((b) => b.toString(16).padStart(2, '0')).join('');
  return { hex, base64: bytesToBase64(sig), bytes: sig };
}

export function base32Decode(input) {
  const clean = String(input ?? '').toUpperCase().replace(/[\s=-]+/g, '');
  if (!clean) throw new Error('Enter a Base32 secret key.');
  let buffer = 0;
  let bits = 0;
  const out = [];
  for (const ch of clean) {
    const idx = BASE32.indexOf(ch);
    if (idx < 0) throw new Error(`Invalid Base32 character "${ch}".`);
    buffer = (buffer << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((buffer >> bits) & 255);
    }
  }
  return new Uint8Array(out);
}

export function base32Encode(bytes) {
  let out = '';
  let buffer = 0;
  let bits = 0;
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += BASE32[(buffer >> bits) & 31];
    }
  }
  if (bits > 0) out += BASE32[(buffer << (5 - bits)) & 31];
  return out;
}

export async function generateTotp(secret, { digits = 6, period = 30, algorithm = 'SHA-1', timestamp = Date.now() } = {}) {
  const algoMap = { 'SHA-1': 'SHA-1', SHA1: 'SHA-1', 'SHA-256': 'SHA-256', SHA256: 'SHA-256', 'SHA-512': 'SHA-512', SHA512: 'SHA-512' };
  const hashName = algoMap[String(algorithm).toUpperCase()] || 'SHA-1';
  const sec = base32Decode(secret);
  const stepSeconds = Math.max(5, Math.round(Number(period) || 30));
  const digitCount = Math.min(8, Math.max(6, Math.round(Number(digits) || 6)));
  const epochSec = Math.floor(timestamp / 1000);
  const counter = Math.floor(epochSec / stepSeconds);
  const counterBytes = new Uint8Array(8);
  const view = new DataView(counterBytes.buffer);
  view.setUint32(0, Math.floor(counter / 0x100000000), false);
  view.setUint32(4, counter >>> 0, false);

  const api = subtle();
  const key = await api.importKey('raw', sec, { name: 'HMAC', hash: { name: hashName } }, false, ['sign']);
  const hmac = new Uint8Array(await api.sign('HMAC', key, counterBytes));
  const offset = hmac[hmac.length - 1] & 0x0f;
  const bin = ((hmac[offset] & 0x7f) << 24)
    | ((hmac[offset + 1] & 0xff) << 16)
    | ((hmac[offset + 2] & 0xff) << 8)
    | (hmac[offset + 3] & 0xff);
  const code = String(bin % (10 ** digitCount)).padStart(digitCount, '0');
  const remaining = stepSeconds - (epochSec % stepSeconds);
  return { code, remaining, period: stepSeconds, counter };
}

export function parseOtpAuthUri(uri) {
  let url;
  try {
    url = new URL(String(uri ?? '').trim());
  } catch {
    throw new Error('Could not parse otpauth:// URI.');
  }
  if (url.protocol !== 'otpauth:' || url.hostname.toLowerCase() !== 'totp') {
    throw new Error('Only otpauth://totp/ URIs are supported.');
  }
  const secret = url.searchParams.get('secret') || '';
  if (!secret) throw new Error('The otpauth:// URI does not contain a secret parameter.');
  return {
    label: decodeURIComponent(url.pathname.replace(/^\/+/, '')),
    issuer: url.searchParams.get('issuer') || '',
    secret,
    digits: Number(url.searchParams.get('digits')) || 6,
    period: Number(url.searchParams.get('period')) || 30,
    algorithm: (url.searchParams.get('algorithm') || 'SHA-1').toUpperCase(),
  };
}
