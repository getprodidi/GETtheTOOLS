// IPv4 CIDR subnet math and Unix chmod conversions. Pure JS, zero DOM access.

export function parseIpv4(input) {
  const parts = String(input ?? '').trim().split('.');
  if (parts.length !== 4) throw new Error('Enter an IPv4 address with four octets, for example 192.168.1.10.');
  let out = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) throw new Error(`Invalid IPv4 octet "${part}".`);
    const n = Number(part);
    if (n < 0 || n > 255) throw new Error(`IPv4 octet ${n} is outside 0..255.`);
    out = ((out << 8) | n) >>> 0;
  }
  return out;
}

export function formatIpv4(int) {
  const n = int >>> 0;
  return `${(n >>> 24) & 255}.${(n >>> 16) & 255}.${(n >>> 8) & 255}.${n & 255}`;
}

export function ipv4Binary(int) {
  const n = int >>> 0;
  return [24, 16, 8, 0]
    .map((shift) => ((n >>> shift) & 255).toString(2).padStart(8, '0'))
    .join('.');
}

function classifyIpv4(int) {
  const first = (int >>> 24) & 255;
  const second = (int >>> 16) & 255;
  const ipClass = first < 128 ? 'Class A'
    : first < 192 ? 'Class B'
      : first < 224 ? 'Class C'
        : first < 240 ? 'Class D (Multicast)' : 'Class E (Reserved)';

  let scope = 'Public / Global';
  if (first === 10 || (first === 172 && second >= 16 && second <= 31) || (first === 192 && second === 168)) {
    scope = 'Private (RFC 1918)';
  } else if (first === 100 && second >= 64 && second <= 127) {
    scope = 'Shared CGNAT (RFC 6598)';
  } else if (first === 127) {
    scope = 'Loopback';
  } else if (first === 169 && second === 254) {
    scope = 'Link-local';
  } else if (first >= 224 && first <= 239) {
    scope = 'Multicast';
  } else if (first === 0 || first >= 240) {
    scope = 'Reserved';
  }
  return { ipClass, scope };
}

export function parseCidr(input) {
  const trimmed = String(input ?? '').trim();
  if (!trimmed) throw new Error('Enter an IPv4 CIDR block, for example 192.168.1.10/24.');
  const slash = trimmed.indexOf('/');
  const ipPart = slash >= 0 ? trimmed.slice(0, slash) : trimmed;
  const prefixRaw = slash >= 0 ? trimmed.slice(slash + 1) : '32';
  if (!/^\d{1,2}$/.test(prefixRaw)) throw new Error('Prefix length must be a number from 0 to 32.');
  const prefix = Number(prefixRaw);
  if (prefix < 0 || prefix > 32) throw new Error('Prefix length must be between /0 and /32.');

  const ip = parseIpv4(ipPart);
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const wildcard = (~mask) >>> 0;
  const network = (ip & mask) >>> 0;
  const broadcast = (network | wildcard) >>> 0;
  const totalHosts = 2 ** (32 - prefix);

  let usableHosts;
  let firstUsable;
  let lastUsable;
  if (prefix === 32) {
    usableHosts = 1;
    firstUsable = network;
    lastUsable = network;
  } else if (prefix === 31) {
    usableHosts = 2;
    firstUsable = network;
    lastUsable = broadcast;
  } else {
    usableHosts = Math.max(0, totalHosts - 2);
    firstUsable = (network + 1) >>> 0;
    lastUsable = (broadcast - 1) >>> 0;
  }

  const { ipClass, scope } = classifyIpv4(network);
  return {
    cidr: `${formatIpv4(network)}/${prefix}`,
    inputIp: formatIpv4(ip),
    prefix,
    mask: formatIpv4(mask),
    maskBinary: ipv4Binary(mask),
    wildcard: formatIpv4(wildcard),
    network: formatIpv4(network),
    broadcast: formatIpv4(broadcast),
    firstUsable: formatIpv4(firstUsable),
    lastUsable: formatIpv4(lastUsable),
    totalHosts,
    usableHosts,
    ipBinary: ipv4Binary(ip),
    ipClass,
    scope,
  };
}

const triadBits = (digit) => ({ r: Boolean(digit & 4), w: Boolean(digit & 2), x: Boolean(digit & 1) });
const bitsToDigit = ({ r, w, x }) => (r ? 4 : 0) + (w ? 2 : 0) + (x ? 1 : 0);

function triadString(bits, specialBit, lowerChar, upperChar) {
  const c1 = bits.r ? 'r' : '-';
  const c2 = bits.w ? 'w' : '-';
  const c3 = specialBit ? (bits.x ? lowerChar : upperChar) : (bits.x ? 'x' : '-');
  return `${c1}${c2}${c3}`;
}

export function chmodFromBits({ owner, group, other, special = {} }) {
  const s = (special.suid ? 4 : 0) + (special.sgid ? 2 : 0) + (special.sticky ? 1 : 0);
  const u = bitsToDigit(owner);
  const g = bitsToDigit(group);
  const o = bitsToDigit(other);
  const octal3 = `${u}${g}${o}`;
  const octal4 = `${s}${u}${g}${o}`;
  const symbolic = triadString(owner, special.suid, 's', 'S')
    + triadString(group, special.sgid, 's', 'S')
    + triadString(other, special.sticky, 't', 'T');
  return {
    octal3,
    octal4,
    symbolic,
    owner: { ...owner },
    group: { ...group },
    other: { ...other },
    special: { suid: Boolean(special.suid), sgid: Boolean(special.sgid), sticky: Boolean(special.sticky) },
  };
}

export function chmodFromOctal(input) {
  const trimmed = String(input ?? '').trim();
  if (!/^[0-7]{3,4}$/.test(trimmed)) {
    throw new Error('Enter a 3- or 4-digit octal mode using digits 0 through 7, for example 755 or 0644.');
  }
  const padded = trimmed.length === 3 ? `0${trimmed}` : trimmed;
  const [s, u, g, o] = [...padded].map(Number);
  return chmodFromBits({
    owner: triadBits(u),
    group: triadBits(g),
    other: triadBits(o),
    special: { suid: Boolean(s & 4), sgid: Boolean(s & 2), sticky: Boolean(s & 1) },
  });
}

export function chmodFromSymbolic(input) {
  const raw = String(input ?? '').trim();
  const s = raw.length === 10 && '-dlcbps'.includes(raw[0]) ? raw.slice(1) : raw;
  if (s.length !== 9) {
    throw new Error('Enter a 9-character symbolic mode such as rwxr-xr-x (optionally prefixed with - or d).');
  }
  const checkTriad = (offset, spLower, spUpper) => {
    const r = s[offset];
    const w = s[offset + 1];
    const x = s[offset + 2];
    if (!'r-'.includes(r) || !'w-'.includes(w) || !`x-${spLower}${spUpper}`.includes(x)) {
      throw new Error(`Invalid symbolic permissions near "${s.slice(offset, offset + 3)}".`);
    }
    return {
      bits: { r: r === 'r', w: w === 'w', x: x === 'x' || x === spLower },
      sp: x === spLower || x === spUpper,
    };
  };
  const owner = checkTriad(0, 's', 'S');
  const group = checkTriad(3, 's', 'S');
  const other = checkTriad(6, 't', 'T');
  return chmodFromBits({
    owner: owner.bits,
    group: group.bits,
    other: other.bits,
    special: { suid: owner.sp, sgid: group.sp, sticky: other.sp },
  });
}
