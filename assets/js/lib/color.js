// Reading, converting and measuring colors. Pure functions, usable in Node.

const NAMES = {
  black: '#000000', silver: '#c0c0c0', gray: '#808080', grey: '#808080', white: '#ffffff', maroon: '#800000',
  red: '#ff0000', purple: '#800080', fuchsia: '#ff00ff', green: '#008000', lime: '#00ff00', olive: '#808000',
  yellow: '#ffff00', navy: '#000080', blue: '#0000ff', teal: '#008080', aqua: '#00ffff', cyan: '#00ffff',
  magenta: '#ff00ff', orange: '#ffa500', gold: '#ffd700', pink: '#ffc0cb', indigo: '#4b0082', violet: '#ee82ee',
  brown: '#a52a2a', beige: '#f5f5dc', ivory: '#fffff0', khaki: '#f0e68c', lavender: '#e6e6fa', crimson: '#dc143c',
  coral: '#ff7f50', salmon: '#fa8072', tomato: '#ff6347', turquoise: '#40e0d0', skyblue: '#87ceeb', steelblue: '#4682b4',
  royalblue: '#4169e1', dodgerblue: '#1e90ff', slateblue: '#6a5acd', mediumpurple: '#9370db', orchid: '#da70d6',
  hotpink: '#ff69b4', deeppink: '#ff1493', lightblue: '#add8e6', lightgray: '#d3d3d3', lightgrey: '#d3d3d3',
  darkgray: '#a9a9a9', darkgrey: '#a9a9a9', dimgray: '#696969', dimgrey: '#696969', slategray: '#708090',
  slategrey: '#708090', darkslategray: '#2f4f4f', darkslategrey: '#2f4f4f', limegreen: '#32cd32', forestgreen: '#228b22',
  seagreen: '#2e8b57', darkgreen: '#006400', olivegreen: '#6b8e23', palegreen: '#98fb98', springgreen: '#00ff7f',
  mediumseagreen: '#3cb371', darkseagreen: '#8fbc8f', chocolate: '#d2691e', firebrick: '#b22222', darkred: '#8b0000',
  darkorange: '#ff8c00', darkviolet: '#9400d3', blueviolet: '#8a2be2', darkblue: '#00008b', darkcyan: '#008b8b',
  darkmagenta: '#8b008b', midnightblue: '#191970', cornflowerblue: '#6495ed', lightseagreen: '#20b2aa',
  mediumspringgreen: '#00fa9a', darkkhaki: '#bdb76b', darkgoldenrod: '#b8860b', goldenrod: '#daa520',
  lightsalmon: '#ffa07a', lightcoral: '#f08080', indianred: '#cd5c5c', rosybrown: '#bc8f8f', saddlebrown: '#8b4513',
  sandybrown: '#f4a460', tan: '#d2b48c', burlywood: '#deb887', wheat: '#f5deb3', peachpuff: '#ffdab9',
  navajowhite: '#ffdead', lemonchiffon: '#fffacd', lightyellow: '#ffffe0', honeydew: '#f0fff0', mintcream: '#f5fffa',
  azure: '#f0ffff', aliceblue: '#f0f8ff', ghostwhite: '#f8f8ff', snow: '#fffafa', seashell: '#fff5ee',
  oldlace: '#fdf5e6', linen: '#faf0e6', antiquewhite: '#faebd7', papayawhip: '#ffefd5', blanchedalmond: '#ffebcd',
  mistyrose: '#ffe4e1', lavenderblush: '#fff0f5', gainsboro: '#dcdcdc', whitesmoke: '#f5f5f5', orangered: '#ff4500',
  chartreuse: '#7fff00', aquamarine: '#7fffd4', mediumaquamarine: '#66cdaa', cadetblue: '#5f9ea0', cornsilk: '#fff8dc',
  paleturquoise: '#afeeee', palevioletred: '#db7093', mediumorchid: '#ba55d3', deepskyblue: '#00bfff',
  lightskyblue: '#87cefa', darkolivegreen: '#556b2f', yellowgreen: '#9acd32', powderblue: '#b0e0e6',
  lightsteelblue: '#b0c4de', thistle: '#d8bfd8', lightpink: '#ffb6c1', darksalmon: '#e9967a', mediumvioletred: '#c71585',
  palegoldenrod: '#eee8aa', darkturquoise: '#00ced1', mediumslateblue: '#7b68ee', mediumturquoise: '#48d1cc',
  lightcyan: '#e0ffff', rebeccapurple: '#663399',
};

// Accepts "1, 2, 3", "1 2 3" and an alpha as "0.5" or "50%".
const RGB_FUNCTION = /^rgba?\(\s*([\d.]+)(?:\s*,\s*|\s+)([\d.]+)(?:\s*,\s*|\s+)([\d.]+)\s*(?:,\s*|\/\s*)([\d.]+)(%)?\s*\)$/;
const RGB_FUNCTION_SOLID = /^rgba?\(\s*([\d.]+)(?:\s*,\s*|\s+)([\d.]+)(?:\s*,\s*|\s+)([\d.]+)\s*\)$/;
const HSL_FUNCTION = /^hsla?\(\s*([\d.]+)(?:deg)?\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%\s*(?:,\s*([\d.]+)\s*)?\)$/;

// Six hex digits are RGB; eight are RGBA.
const fromHex = (hex) => {
  const value = Number.parseInt(hex, 16);
  const rgb = hex.length === 8 ? Math.floor(value / 256) : value;
  return { r: (rgb >> 16) & 255, g: (rgb >> 8) & 255, b: rgb & 255, a: hex.length === 8 ? (value & 255) / 255 : 1 };
};

/** Reads #hex, rgb(), hsl() and the usual color names. Returns { r, g, b, a } with 0–255 and 0–1, or null. */
export function parseColor(input) {
  const text = String(input ?? '').trim().toLowerCase();
  if (!text) return null;
  if (text === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  let match = text.match(/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/);
  if (match) return fromHex(match[1].length <= 4 ? [...match[1]].map((char) => char + char).join('') : match[1]);
  if ((match = text.match(RGB_FUNCTION_SOLID) || text.match(RGB_FUNCTION))) {
    return { r: +match[1], g: +match[2], b: +match[3], a: match[4] === undefined ? 1 : +match[4] / (match[5] ? 100 : 1) };
  }
  if ((match = text.match(HSL_FUNCTION))) {
    return { ...hslToRgb(+match[1], +match[2], +match[3]), a: match[4] === undefined ? 1 : +match[4] };
  }
  return NAMES[text] ? fromHex(NAMES[text].slice(1)) : null;
}

const round = (value) => Math.round(value);

export function rgbToHsl({ r, g, b }) {
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l: l * 100 };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === red) h = (green - blue) / d + (green < blue ? 6 : 0);
  else if (max === green) h = (blue - red) / d + 2;
  else h = (red - green) / d + 4;
  return { h: (h / 6) * 360, s: s * 100, l: l * 100 };
}

export function hslToRgb(h, s, l) {
  const hue = ((h % 360) + 360) % 360 / 360;
  const sat = Math.min(1, Math.max(0, s / 100));
  const light = Math.min(1, Math.max(0, l / 100));
  if (sat === 0) return { r: round(light * 255), g: round(light * 255), b: round(light * 255) };
  const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat;
  const p = 2 * light - q;
  const channel = (t) => {
    let x = t;
    if (x < 0) x += 1;
    if (x > 1) x -= 1;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  return { r: round(channel(hue + 1 / 3) * 255), g: round(channel(hue) * 255), b: round(channel(hue - 1 / 3) * 255) };
}

export function rgbToHsv({ r, g, b }) {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, v: max * 100 };
  let h;
  if (max === r / 255) h = ((g - b) / 255 / d) % 6;
  else if (max === g / 255) h = (b - r) / 255 / d + 2;
  else h = (r - g) / 255 / d + 4;
  return { h: (h * 60 + 360) % 360, s: (d / max) * 100, v: max * 100 };
}

export function hsvToRgb(h, s, v) {
  const sat = s / 100;
  const value = v / 100;
  const i = Math.floor(((h % 360) + 360) % 360 / 60);
  const f = h / 60 - Math.floor(h / 60);
  const p = value * (1 - sat);
  const q = value * (1 - sat * f);
  const t = value * (1 - sat * (1 - f));
  const [r, g, b] = [[value, t, p], [q, value, p], [p, value, t], [p, q, value], [t, p, value], [value, p, q]][i % 6];
  return { r: round(r * 255), g: round(g * 255), b: round(b * 255) };
}

const hex2 = (value) => value.toString(16).padStart(2, '0');

export function formatHex({ r, g, b, a = 1 }) {
  return `#${hex2(round(r))}${hex2(round(g))}${hex2(round(b))}${a < 1 ? hex2(round(a * 255)) : ''}`;
}

export function formatRgb({ r, g, b, a = 1 }) {
  return a < 1 ? `rgba(${round(r)}, ${round(g)}, ${round(b)}, ${+a.toFixed(3)})` : `rgb(${round(r)}, ${round(g)}, ${round(b)})`;
}

export function formatHsl(color) {
  const { h, s, l } = rgbToHsl(color);
  const a = color.a ?? 1;
  return `${a < 1 ? 'hsla' : 'hsl'}(${round(h)}, ${round(s)}%, ${round(l)}%${a < 1 ? `, ${+a.toFixed(3)}` : ''})`;
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function luminance({ r, g, b }) {
  const linear = (value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

export function contrastRatio(a, b) {
  const first = luminance(a);
  const second = luminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

/** `amount` 0 gives the first color, 1 the second. */
export function mixColors(a, b, amount) {
  const t = Math.min(1, Math.max(0, amount));
  const blend = (x, y) => round(x + (y - x) * t);
  return { r: blend(a.r, b.r), g: blend(a.g, b.g), b: blend(a.b, b.b), a: (a.a ?? 1) + ((b.a ?? 1) - (a.a ?? 1)) * t };
}

const isDark = (color) => luminance(color) < 0.35;

/** The color of text that reads on the given background. */
export const inkFor = (color) => (isDark(color) ? '#ffffff' : '#1d1b17');

export function shades(color) {
  return [
    mixColors(color, { r: 0, g: 0, b: 0 }, 0.6), mixColors(color, { r: 0, g: 0, b: 0 }, 0.3),
    { r: round(color.r), g: round(color.g), b: round(color.b), a: 1 },
    mixColors(color, { r: 255, g: 255, b: 255 }, 0.3), mixColors(color, { r: 255, g: 255, b: 255 }, 0.6),
  ];
}

/**
 * A palette built from one color: analogous (neighbors on the color wheel), complementary,
 * triadic and monochromatic. Each is a list of five colors.
 */
export function harmonies(color) {
  const { h, s, v } = rgbToHsv(color);
  const at = (hue, sat = s, value = v) => hsvToRgb(hue, sat, value);
  const spread = (list) => list.map((hue, index) => at(hue, s, v * (0.72 + index * 0.14)));
  return {
    analogous: spread([h - 40, h - 20, h, h + 20, h + 40]),
    complementary: [at(h, s, v), at(h, s, v * 0.75), at(h, s, v * 0.5), at(h + 180, s, v), at(h + 180, s, v * 0.7)],
    triadic: [at(h, s, v), at(h, s, v * 0.7), at(h + 120, s, v), at(h + 240, s, v), at(h + 120, s, v * 0.6)],
    monochromatic: [0.35, 0.55, 0.75, 0.9, 1.08].map((factor) => at(h, s, Math.min(100, v * factor))),
  };
}

/** A random but pleasant starting color: any hue, medium-to-high saturation and brightness. */
export function randomColor(random = Math.random) {
  return hsvToRgb(random() * 360, 55 + random() * 40, 45 + random() * 45);
}
