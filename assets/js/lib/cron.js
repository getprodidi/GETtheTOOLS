// Standard 5-field POSIX cron parser, humanizer, and bounded next-run generator. Pure JS, zero DOM access.

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const CRON_PRESETS = [
  ['* * * * *', 'Every minute'],
  ['*/15 * * * *', 'Every 15 minutes'],
  ['0 9 * * *', 'Daily at 09:00'],
  ['30 8 * * 1-5', 'Weekdays at 08:30'],
  ['0 0 * * 0', 'Weekly on Sunday'],
  ['0 0 1 * *', 'Monthly on day 1'],
];

const MACROS = {
  '@yearly': '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
  '@monthly': '0 0 1 * *',
  '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *',
  '@midnight': '0 0 * * *',
  '@hourly': '0 * * * *',
};

function resolveAtom(token, { min, max, names, wrapSeven }) {
  const upper = token.toUpperCase();
  if (names) {
    const idx = names.indexOf(upper);
    if (idx >= 0) return min + idx;
  }
  if (!/^\d+$/.test(token)) {
    throw new Error(`Invalid cron token "${token}".`);
  }
  let value = Number(token);
  if (wrapSeven && value === 7) value = 0;
  if (value < min || value > max) {
    throw new Error(`Value ${value} is outside ${min}..${max}.`);
  }
  return value;
}

function parseField(raw, spec) {
  const set = new Set();
  const isWildcard = raw === '*';
  for (const part of raw.split(',')) {
    if (!part) throw new Error(`Empty list item in ${spec.label} field "${raw}".`);
    const slashParts = part.split('/');
    if (slashParts.length > 2) throw new Error(`Invalid step syntax in ${spec.label} field "${part}".`);
    const [rangePart, stepPart] = slashParts;
    let step = 1;
    if (stepPart !== undefined) {
      if (!/^\d+$/.test(stepPart) || Number(stepPart) < 1) {
        throw new Error(`Step in ${spec.label} field must be a positive integer.`);
      }
      step = Number(stepPart);
    }

    let start;
    let end;
    if (rangePart === '*') {
      start = spec.min;
      end = spec.max;
    } else if (rangePart.includes('-')) {
      const dash = rangePart.split('-');
      if (dash.length !== 2 || !dash[0] || !dash[1]) {
        throw new Error(`Invalid range "${rangePart}" in ${spec.label} field.`);
      }
      start = resolveAtom(dash[0], spec);
      end = resolveAtom(dash[1], spec);
      if (spec.wrapSeven && end === 0 && start > 0 && dash[1] === '7') {
        // Handle 1-7 or MON-7 cleanly by including 0 (Sunday) alongside 1..6.
        for (let v = start; v <= 6; v += step) set.add(v);
        set.add(0);
        continue;
      }
      if (start > end) {
        throw new Error(`Range "${rangePart}" in ${spec.label} starts after it ends.`);
      }
    } else {
      start = resolveAtom(rangePart, spec);
      end = stepPart !== undefined ? spec.max : start;
    }

    for (let v = start; v <= end; v += step) {
      set.add(spec.wrapSeven && v === 7 ? 0 : v);
    }
  }
  return { raw, set, isWildcard };
}

const SPECS = [
  { key: 'minute', label: 'minute', min: 0, max: 59 },
  { key: 'hour', label: 'hour', min: 0, max: 23 },
  { key: 'dom', label: 'day of month', min: 1, max: 31 },
  { key: 'month', label: 'month', min: 1, max: 12, names: MONTHS },
  { key: 'dow', label: 'day of week', min: 0, max: 6, names: DAYS, wrapSeven: true },
];

export function parseCron(expression) {
  const trimmed = String(expression ?? '').trim();
  if (!trimmed) throw new Error('Enter a 5-field cron expression.');
  const expanded = MACROS[trimmed.toLowerCase()] || trimmed;
  const parts = expanded.split(/\s+/);
  if (parts.length !== 5) {
    throw new Error(`Expected 5 fields (minute hour day month weekday), found ${parts.length}.`);
  }
  const fields = parts.map((raw, index) => parseField(raw, SPECS[index]));
  return {
    expression: expanded,
    parts,
    minute: fields[0],
    hour: fields[1],
    dom: fields[2],
    month: fields[3],
    dow: fields[4],
  };
}

function formatList(set, formatter = (v) => String(v)) {
  const sorted = [...set].sort((a, b) => a - b);
  return sorted.map(formatter).join(', ');
}

export function describeCron(expression) {
  const c = parseCron(expression);
  const [mRaw, hRaw, domRaw, monRaw, dowRaw] = c.parts;
  const parts = [];

  if (mRaw === '*' && hRaw === '*') {
    parts.push('Every minute');
  } else if (mRaw.startsWith('*/') && hRaw === '*') {
    parts.push(`Every ${mRaw.slice(2)} minutes`);
  } else if (!c.hour.isWildcard && c.minute.set.size === 1 && c.hour.set.size <= 4) {
    const mins = [...c.minute.set][0];
    const times = [...c.hour.set].sort((a, b) => a - b).map((h) => `${String(h).padStart(2, '0')}:${String(mins).padStart(2, '0')}`);
    parts.push(`At ${times.join(', ')}`);
  } else {
    const minDesc = c.minute.isWildcard ? 'every minute' : mRaw.startsWith('*/') ? `every ${mRaw.slice(2)} minutes` : `at minute ${formatList(c.minute.set)}`;
    const hrDesc = c.hour.isWildcard ? 'every hour' : hRaw.startsWith('*/') ? `every ${hRaw.slice(2)} hours` : `past hour ${formatList(c.hour.set)}`;
    parts.push(`${minDesc[0].toUpperCase()}${minDesc.slice(1)} ${hrDesc}`);
  }

  if (!c.dom.isWildcard && !c.dow.isWildcard) {
    parts.push(`on day ${formatList(c.dom.set)} of the month or on ${formatList(c.dow.set, (d) => DAY_NAMES[d])}`);
  } else {
    if (!c.dom.isWildcard) parts.push(`on day ${formatList(c.dom.set)} of the month`);
    if (!c.dow.isWildcard) parts.push(`on ${formatList(c.dow.set, (d) => DAY_NAMES[d])}`);
  }
  if (!c.month.isWildcard) {
    parts.push(`in ${formatList(c.month.set, (m) => MONTH_NAMES[m - 1])}`);
  }
  return `${parts.join(', ')}.`;
}

function matchesDay(parsed, month, day, weekday) {
  if (!parsed.month.set.has(month)) return false;
  const domOk = parsed.dom.set.has(day);
  const dowOk = parsed.dow.set.has(weekday);
  if (!parsed.dom.isWildcard && !parsed.dow.isWildcard) return domOk || dowOk;
  return domOk && dowOk;
}

/** Finds up to `count` upcoming run dates within a bounded 4-year search window. */
export function nextCronRuns(expression, { count = 10, from = new Date(), utc = false } = {}) {
  const parsed = parseCron(expression);
  const runs = [];
  const startMs = Math.floor(from.getTime() / 60000) * 60000 + 60000;
  const limitMs = startMs + 4 * 366 * 86400000;
  const cur = new Date(startMs);

  const getY = () => (utc ? cur.getUTCFullYear() : cur.getFullYear());
  const getM = () => (utc ? cur.getUTCMonth() + 1 : cur.getMonth() + 1);
  const getD = () => (utc ? cur.getUTCDate() : cur.getDate());
  const getDow = () => (utc ? cur.getUTCDay() : cur.getDay());
  const getH = () => (utc ? cur.getUTCHours() : cur.getHours());
  const getMin = () => (utc ? cur.getUTCMinutes() : cur.getMinutes());

  const resetTime = (h = 0, min = 0) => {
    if (utc) cur.setUTCHours(h, min, 0, 0);
    else cur.setHours(h, min, 0, 0);
  };
  const nextDay = () => {
    if (utc) {
      cur.setUTCDate(cur.getUTCDate() + 1);
      cur.setUTCHours(0, 0, 0, 0);
    } else {
      cur.setDate(cur.getDate() + 1);
      cur.setHours(0, 0, 0, 0);
    }
  };
  const nextMonth = () => {
    if (utc) {
      cur.setUTCMonth(cur.getUTCMonth() + 1, 1);
      cur.setUTCHours(0, 0, 0, 0);
    } else {
      cur.setMonth(cur.getMonth() + 1, 1);
      cur.setHours(0, 0, 0, 0);
    }
  };

  while (runs.length < count && cur.getTime() < limitMs) {
    const mon = getM();
    if (!parsed.month.set.has(mon)) {
      nextMonth();
      continue;
    }
    if (!matchesDay(parsed, mon, getD(), getDow())) {
      nextDay();
      continue;
    }
    const hr = getH();
    if (!parsed.hour.set.has(hr)) {
      const nextH = [...parsed.hour.set].sort((a, b) => a - b).find((h) => h > hr);
      if (nextH !== undefined) resetTime(nextH, 0);
      else nextDay();
      continue;
    }
    const min = getMin();
    if (!parsed.minute.set.has(min)) {
      const nextMin = [...parsed.minute.set].sort((a, b) => a - b).find((m) => m > min);
      if (nextMin !== undefined) resetTime(hr, nextMin);
      else {
        const y = getY();
        const prevD = getD();
        if (utc) cur.setUTCHours(hr + 1, 0, 0, 0);
        else cur.setHours(hr + 1, 0, 0, 0);
        if (getY() < y && getD() !== prevD) break;
      }
      continue;
    }
    runs.push(new Date(cur.getTime()));
    if (utc) cur.setUTCMinutes(cur.getUTCMinutes() + 1, 0, 0);
    else cur.setMinutes(cur.getMinutes() + 1, 0, 0);
  }
  return runs;
}
