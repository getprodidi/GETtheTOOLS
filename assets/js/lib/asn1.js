// Pure JS ASN.1 DER parser and PEM X.509 certificate / CSR / SPKI inspector.
// Runs locally without DOM or network access; usable directly in Node unit tests.
import { base64ToBytes, bytesToBase64 } from './encodings.js';

const OIDS = {
  '2.5.4.3': 'CN',
  '2.5.4.6': 'C',
  '2.5.4.7': 'L',
  '2.5.4.8': 'ST',
  '2.5.4.10': 'O',
  '2.5.4.11': 'OU',
  '2.5.4.5': 'serialNumber',
  '1.2.840.113549.1.9.1': 'emailAddress',
  '1.2.840.113549.1.1.1': 'RSA',
  '1.2.840.113549.1.1.5': 'SHA-1 with RSA',
  '1.2.840.113549.1.1.11': 'SHA-256 with RSA',
  '1.2.840.113549.1.1.12': 'SHA-384 with RSA',
  '1.2.840.113549.1.1.13': 'SHA-512 with RSA',
  '1.2.840.113549.1.1.10': 'RSA-PSS',
  '1.2.840.10045.2.1': 'ECDSA',
  '1.2.840.10045.3.1.7': 'P-256',
  '1.3.132.0.34': 'P-384',
  '1.3.132.0.35': 'P-521',
  '1.2.840.10045.4.3.2': 'ECDSA with SHA-256',
  '1.2.840.10045.4.3.3': 'ECDSA with SHA-384',
  '1.3.101.112': 'Ed25519',
  '2.5.29.17': 'SubjectAltName',
  '2.5.29.19': 'BasicConstraints',
  '2.5.29.15': 'KeyUsage',
  '2.5.29.37': 'ExtKeyUsage',
};

const toHex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

function decodeOid(bytes) {
  if (!bytes.length) return '';
  const parts = [Math.floor(bytes[0] / 40), bytes[0] % 40];
  let acc = 0;
  for (let i = 1; i < bytes.length; i += 1) {
    acc = (acc << 7) | (bytes[i] & 0x7f);
    if ((bytes[i] & 0x80) === 0) {
      parts.push(acc);
      acc = 0;
    }
  }
  return parts.join('.');
}

function decodeDerTime(tag, text) {
  if (tag === 0x17) {
    const m = /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z$/.exec(text);
    if (!m) return text;
    const yr = Number(m[1]) >= 50 ? 1900 + Number(m[1]) : 2000 + Number(m[1]);
    return `${yr}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] || '00'}Z`;
  }
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z$/.exec(text);
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] || '00'}Z` : text;
}

/** Parses one DER TLV node and recursively parses constructed / BIT STRING containers. */
export function parseDerTree(bytes, offset = 0) {
  if (offset >= bytes.length) throw new Error('Unexpected end of ASN.1 DER input.');
  const tag = bytes[offset];
  let pos = offset + 1;
  let lenByte = bytes[pos++];
  let length = 0;
  if (lenByte & 0x80) {
    const count = lenByte & 0x7f;
    if (!count || pos + count > bytes.length) throw new Error('Unsupported or truncated DER length.');
    for (let i = 0; i < count; i += 1) length = (length << 8) | bytes[pos++];
  } else {
    length = lenByte;
  }
  if (pos + length > bytes.length) throw new Error('Truncated DER element value.');
  const raw = bytes.subarray(pos, pos + length);
  const constructed = Boolean(tag & 0x20);
  const tagClass = (tag >> 6) & 3;
  const tagNumber = tag & 0x1f;
  const children = [];

  if (constructed) {
    let inner = 0;
    while (inner < raw.length) {
      const child = parseDerTree(raw, inner);
      children.push(child);
      inner = child.end;
    }
  }

  let value = null;
  if (!constructed && tagClass === 0) {
    if (tagNumber === 0x06) value = decodeOid(raw);
    else if (tagNumber === 0x02) value = toHex(raw).replace(/^00/, '') || '00';
    else if (tagNumber === 0x05) value = null;
    else if (tagNumber === 0x01) value = raw[0] !== 0;
    else if ([0x0c, 0x13, 0x14, 0x16, 0x1e].includes(tagNumber)) value = new TextDecoder().decode(raw);
    else if (tagNumber === 0x17 || tagNumber === 0x18) value = decodeDerTime(tagNumber, new TextDecoder().decode(raw));
    else if (tagNumber === 0x03 && raw.length > 1 && raw[0] === 0) {
      // Unwrap nested DER sequence inside BIT STRING when valid (e.g. SubjectPublicKeyInfo)
      try {
        const sub = parseDerTree(raw.subarray(1), 0);
        if (sub.end === raw.length - 1) children.push(sub);
      } catch {
        // Non-DER bit string (signatures)
      }
      value = `${(raw.length - 1) * 8 - raw[0]} bits`;
    }
  }

  return { tag, tagClass, tagNumber, constructed, raw, value, children, start: offset, end: pos + length };
}

function readRdnName(nameNode) {
  if (!nameNode?.children?.length) return '';
  const pairs = [];
  for (const rdn of nameNode.children) {
    for (const attr of rdn.children || []) {
      const oid = attr.children?.[0]?.value;
      const val = attr.children?.[1]?.value;
      if (oid && val !== undefined) pairs.push(`${OIDS[oid] || oid}=${val}`);
    }
  }
  return pairs.join(', ');
}

function extractSans(extensionsSeq) {
  const sans = [];
  for (const ext of extensionsSeq?.children || []) {
    const oid = ext.children?.[0]?.value;
    if (oid !== '2.5.29.17') continue;
    const octets = ext.children.find((c) => c.tagNumber === 0x04);
    if (!octets) continue;
    try {
      const seq = parseDerTree(octets.raw, 0);
      for (const gn of seq.children || []) {
        if (gn.tagClass === 2 && gn.tagNumber === 2) sans.push(`DNS:${new TextDecoder().decode(gn.raw)}`);
        else if (gn.tagClass === 2 && gn.tagNumber === 7 && gn.raw.length === 4) sans.push(`IP:${[...gn.raw].join('.')}`);
        else if (gn.tagClass === 2 && gn.tagNumber === 1) sans.push(`Email:${new TextDecoder().decode(gn.raw)}`);
      }
    } catch {
      // Ignore malformed SAN extension
    }
  }
  return sans;
}

/** Extracts all `-----BEGIN ...-----` blocks from text. */
export function parsePemBlocks(text) {
  const blocks = [];
  const re = /-----BEGIN ([A-Z0-9 ]+)-----\s*([\s\S]*?)\s*-----END \1-----/g;
  for (const match of String(text ?? '').matchAll(re)) {
    const label = match[1].trim();
    const b64 = match[2].replace(/\s+/g, '');
    const bytes = base64ToBytes(b64);
    blocks.push({ label, bytes, base64Length: b64.length });
  }
  return blocks;
}

/** Builds structured certificate / CSR / SPKI summary from a DER byte array and optional PEM label. */
export function inspectDerCertificate(bytes, label = 'DER') {
  const root = parseDerTree(bytes, 0);
  const top = root.children || [];

  // X.509 Certificate: [tbsCertificate, signatureAlgorithm, signatureValue]
  if (label.includes('CERTIFICATE') && !label.includes('REQUEST') && top.length >= 2) {
    const tbs = top[0].children || [];
    let idx = 0;
    let version = 1;
    if (tbs[0]?.tagClass === 2 && tbs[0]?.tagNumber === 0) {
      version = Number(parseInt(tbs[0].children[0]?.value || '0', 16)) + 1;
      idx = 1;
    }
    const serial = tbs[idx]?.value || '';
    const sigAlgOid = tbs[idx + 1]?.children?.[0]?.value;
    const issuer = readRdnName(tbs[idx + 2]);
    const notBefore = tbs[idx + 3]?.children?.[0]?.value || '';
    const notAfter = tbs[idx + 3]?.children?.[1]?.value || '';
    const subject = readRdnName(tbs[idx + 4]);
    const spki = tbs[idx + 5];
    const pkOid = spki?.children?.[0]?.children?.[0]?.value;
    const pkParam = spki?.children?.[0]?.children?.[1]?.value;
    const keyAlg = [OIDS[pkOid] || pkOid, OIDS[pkParam] || pkParam].filter(Boolean).join(' / ');
    const extWrap = tbs.find((c) => c.tagClass === 2 && c.tagNumber === 3);
    const sans = extractSans(extWrap?.children?.[0]);

    return {
      kind: 'X.509 Certificate',
      version: `v${version}`,
      serial,
      signatureAlgorithm: OIDS[sigAlgOid] || sigAlgOid || 'Unknown',
      issuer,
      subject,
      notBefore,
      notAfter,
      keyAlgorithm: keyAlg || 'Unknown',
      sans,
      byteLength: bytes.length,
    };
  }

  // PKCS#10 Certificate Signing Request: [certificationRequestInfo, sigAlg, sig]
  if (label.includes('REQUEST') && top.length >= 2) {
    const info = top[0].children || [];
    const subject = readRdnName(info[1]);
    const pkOid = info[2]?.children?.[0]?.children?.[0]?.value;
    const pkParam = info[2]?.children?.[0]?.children?.[1]?.value;
    const sigAlgOid = top[1]?.children?.[0]?.value;
    return {
      kind: 'PKCS#10 CSR',
      subject,
      keyAlgorithm: [OIDS[pkOid] || pkOid, OIDS[pkParam] || pkParam].filter(Boolean).join(' / '),
      signatureAlgorithm: OIDS[sigAlgOid] || sigAlgOid || 'Unknown',
      byteLength: bytes.length,
    };
  }

  // Public Key (SPKI)
  if (label.includes('PUBLIC KEY') && top.length >= 2) {
    const algOid = top[0]?.children?.[0]?.value;
    const paramOid = top[0]?.children?.[1]?.value;
    return {
      kind: 'SubjectPublicKeyInfo (Public Key)',
      keyAlgorithm: [OIDS[algOid] || algOid, OIDS[paramOid] || paramOid].filter(Boolean).join(' / '),
      keyBits: top[1]?.value || '',
      byteLength: bytes.length,
    };
  }

  return {
    kind: label || 'ASN.1 DER',
    topChildren: top.length,
    byteLength: bytes.length,
    base64Preview: bytesToBase64(bytes).slice(0, 48),
  };
}
