// Dates, timestamps, durations. Pure functions, usable in Node. Times are in the device's time zone unless marked UTC.

const DAY = 86400000;
const pad = (value) => String(value).padStart(2, '0');

/** "2026-12-05 14:03:07" */
export function formatDateTime(date, { utc = false, seconds = true } = {}) {
  const part = (name) => date[`${utc ? 'getUTC' : 'get'}${name}`]();
  return `${part('FullYear')}-${pad(part('Month') + 1)}-${pad(part('Date'))} `
    + `${pad(part('Hours'))}:${pad(part('Minutes'))}${seconds ? `:${pad(part('Seconds'))}` : ''}`;
}

export const formatDate = (date) => formatDateTime(date, { seconds: false }).slice(0, 10);

// Day numbers from calendar dates, so the difference is right even across daylight-saving changes.
const dayNumber = (date, utc = false) => Math.floor(Date.UTC(
  utc ? date.getUTCFullYear() : date.getFullYear(),
  utc ? date.getUTCMonth() : date.getMonth(),
  utc ? date.getUTCDate() : date.getDate(),
) / DAY);

/** "2026-12-05" or "2026-12-05T14:03" in the local time zone; an invalid date gives null. */
export function parseDateInput(text) {
  const match = String(text ?? '').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (!match) return null;
  const date = new Date(+match[1], +match[2] - 1, +match[3], +(match[4] ?? 0), +(match[5] ?? 0), +(match[6] ?? 0));
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Reads a Unix timestamp in seconds or milliseconds, or a date string such as an ISO date. */
export function readInstant(text) {
  const trimmed = String(text ?? '').trim();
  if (!trimmed) return null;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    const number = Number(trimmed);
    // Timestamps in milliseconds are around 1.7 trillion today; those in seconds around 1.7 billion.
    const milliseconds = Math.abs(number) >= 1e11 ? number : number * 1000;
    const date = new Date(milliseconds);
    if (Number.isNaN(date.getTime()) || Math.abs(milliseconds) > 8.64e15) throw new Error('That number is too large or too small to be a timestamp.');
    return { date, source: milliseconds === number ? 'milliseconds' : 'seconds' };
  }
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) throw new Error('This is neither a Unix timestamp nor a date this browser understands.');
  return { date, source: 'date string' };
}

/** Seconds between two dates, and calendar years, months and days from the first to the second. */
export function dateDifference(from, to) {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate());
  const seconds = (end - start) / 1000;
  const negative = end < start;
  const earlier = negative ? end : start;
  const later = negative ? start : end;
  let years = later.getFullYear() - earlier.getFullYear();
  let months = later.getMonth() - earlier.getMonth();
  let days = later.getDate() - earlier.getDate();
  if (days < 0) {
    months -= 1;
    days += new Date(later.getFullYear(), later.getMonth(), 0).getDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return {
    negative,
    seconds,
    years, months, days,
    totalDays: Math.round(seconds / 86400),
    weeks: seconds / (7 * 86400),
    hours: seconds / 3600,
    minutes: seconds / 60,
  };
}

export function nextOccurrence(anniversary, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let date = new Date(today.getFullYear(), anniversary.getMonth(), anniversary.getDate());
  if (date < today) date = new Date(today.getFullYear() + 1, anniversary.getMonth(), anniversary.getDate());
  return { date, days: Math.round((date - today) / DAY) };
}

const STEPS = [[60, 'minute'], [60, 'hour'], [24, 'day'], [7, 'week'], [4.345, 'month'], [12, 'year']];

/** "in 3 days", "2 hours ago". Rounds to the nearest unit. */
export function relativeTime(date, now = new Date()) {
  const future = date > now;
  const seconds = Math.abs(date - now) / 1000;
  if (seconds < 45) return future ? 'in less than a minute' : 'less than a minute ago';
  let value = seconds;
  let unit = 'second';
  for (const [factor, next] of STEPS) {
    if (value < factor) break;
    value /= factor;
    unit = next;
  }
  let rounded = Math.round(value);
  if (rounded === 60 && (unit === 'second' || unit === 'minute')) {
    rounded = 1;
    unit = unit === 'second' ? 'minute' : 'hour';
  } else if (rounded === 24 && unit === 'hour') {
    rounded = 1;
    unit = 'day';
  }
  const label = `${rounded} ${unit}${rounded === 1 ? '' : 's'}`;
  return future ? `in ${label}` : `${label} ago`;
}

/** "3 centuries", for durations from seconds to the age of the universe. `digits` decimals for large units. */
export function humanDuration(seconds) {
  if (!Number.isFinite(seconds)) return 'forever';
  if (seconds < 0.5) return 'instantly';
  if (seconds < 60) return `${Math.round(seconds)} seconds`;
  // Each step divides by its factor and names the unit that follows: minutes become hours, hours become days.
  const steps = [
    [60, 'hour', 'hours'], [24, 'day', 'days'], [365.25, 'year', 'years'],
    [100, 'century', 'centuries'], [1000, 'millennium', 'millennia'],
  ];
  let value = seconds / 60;
  let single = 'minute';
  let plural = 'minutes';
  for (const [factor, one, many] of steps) {
    if (value < factor) break;
    value /= factor;
    single = one;
    plural = many;
  }
  if (single === 'millennium' && value >= 1e6) return `${Math.round(value).toExponential(2).replace('e+', ' × 10^')} millennia`;
  const number = single === 'minute' || single === 'hour' ? Math.round(value) : Number(value.toPrecision(3));
  return `${number.toLocaleString('en-US')} ${number === 1 ? single : plural}`;
}

/** "1:02:03" for an hour or more, "02:03" below. Negative values get a leading minus. */
export const hms = (seconds) => {
  const total = Math.abs(Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return `${seconds < 0 ? '−' : ''}${hours ? `${hours}:${pad(minutes)}` : pad(minutes)}:${pad(total % 60)}`;
};

/** "1h 02m 03s" */
export const clockLabel = (seconds) => {
  const total = Math.abs(Math.round(seconds));
  const parts = [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60];
  const units = ['h', 'm', 's'];
  return parts.map((value, index) => `${value}${units[index]}`).join(' ');
};

// A sample of zones covering the world. The device's own zone is added at the top.
export const ZONES = [
  ['UTC', 'UTC'], ['Pacific/Honolulu', 'Honolulu'], ['America/Anchorage', 'Anchorage'], ['America/Los_Angeles', 'Los Angeles'],
  ['America/Vancouver', 'Vancouver'], ['America/Denver', 'Denver'], ['America/Chicago', 'Chicago'], ['America/Mexico_City', 'Mexico City'],
  ['America/New_York', 'New York'], ['America/Toronto', 'Toronto'], ['America/Bogota', 'Bogotá'], ['America/Sao_Paulo', 'São Paulo'],
  ['America/Argentina/Buenos_Aires', 'Buenos Aires'], ['Atlantic/Reykjavik', 'Reykjavik'], ['Europe/London', 'London'], ['Europe/Lisbon', 'Lisbon'],
  ['Europe/Paris', 'Paris'], ['Europe/Berlin', 'Berlin'], ['Europe/Madrid', 'Madrid'], ['Europe/Rome', 'Rome'], ['Africa/Lagos', 'Lagos'],
  ['Africa/Cairo', 'Cairo'], ['Africa/Johannesburg', 'Johannesburg'], ['Europe/Athens', 'Athens'], ['Europe/Moscow', 'Moscow'],
  ['Asia/Dubai', 'Dubai'], ['Asia/Karachi', 'Karachi'], ['Asia/Kolkata', 'Mumbai'], ['Asia/Almaty', 'Almaty'], ['Asia/Bangkok', 'Bangkok'],
  ['Asia/Jakarta', 'Jakarta'], ['Asia/Shanghai', 'Shanghai'], ['Asia/Singapore', 'Singapore'], ['Asia/Hong_Kong', 'Hong Kong'],
  ['Asia/Manila', 'Manila'], ['Asia/Tokyo', 'Tokyo'], ['Asia/Seoul', 'Seoul'], ['Australia/Perth', 'Perth'], ['Australia/Sydney', 'Sydney'],
  ['Pacific/Auckland', 'Auckland'],
];

const here = (() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
})();

export const localZone = here;
export const localZoneLabel = (ZONES.find(([zone]) => zone === here)?.[1]) ?? here.replaceAll('_', ' ');

/** The wall-clock time in each zone at the given moment. */
export function zoneTimes(date, zones = ZONES) {
  return zones.map(([zone, label]) => {
    let time;
    let weekday;
    let day;
    let month;
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short', day: '2-digit', month: 'short',
      }).formatToParts(date);
      const get = (type) => parts.find((part) => part.type === type)?.value ?? '';
      time = `${get('hour')}:${get('minute')}`;
      weekday = get('weekday');
      day = get('day');
      month = get('month');
    } catch {
      return { zone, label, error: true };
    }
    return { zone, label, time, weekday, day, month, offset: zoneOffset(date, zone) };
  });
}

// Minutes east of UTC at the given moment in the zone. The zone's wall clock, read as if it were UTC,
// differs from the true instant by exactly the offset.
function zoneOffset(date, zone) {
  const wall = date.toLocaleString('sv-SE', { timeZone: zone }).replace(' ', 'T');
  return Math.round((Date.parse(`${wall}Z`) - date.getTime()) / 60000);
}

export const offsetLabel = (minutes) => (minutes === 0 ? 'UTC' : `UTC${minutes > 0 ? '+' : '−'}${Math.floor(Math.abs(minutes) / 60)}${minutes % 60 ? `:${pad(Math.abs(minutes) % 60)}` : ''}`);

/** Weeks between two dates: how many of each weekday fall in the range [from, to). */
export function weekdaysBetween(from, to) {
  const counts = Array(7).fill(0);
  for (let day = dayNumber(from); day < dayNumber(to); day += 1) counts[new Date(day * DAY + 43200000).getUTCDay()] += 1;
  return counts;
}
