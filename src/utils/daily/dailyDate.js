// src/utils/daily/dailyDate.js
// Helpers calendaires locaux (YYYY-MM-DD) avec arithmétique UTC sans dérive DST.

const MS_PER_DAY = 86400000;
const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function formatLocalDateKey(date = new Date()) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new RangeError('Invalid Date passed to formatLocalDateKey');
  }
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseLocalDateKey(dateKey) {
  if (typeof dateKey !== 'string') return null;
  const match = DATE_KEY_RE.exec(dateKey);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

function toUtcDayIndex(dateKey) {
  const parsed = parseLocalDateKey(dateKey);
  if (!parsed) {
    throw new RangeError(`Invalid calendar dateKey: ${String(dateKey)}`);
  }
  return Math.trunc(Date.UTC(parsed.year, parsed.month - 1, parsed.day) / MS_PER_DAY);
}

export function shiftDateKey(dateKey, deltaDays) {
  if (!Number.isFinite(deltaDays)) {
    throw new RangeError(`Invalid deltaDays: ${String(deltaDays)}`);
  }
  const baseDay = toUtcDayIndex(dateKey);
  const shifted = new Date((baseDay + Math.trunc(deltaDays)) * MS_PER_DAY);
  const year = String(shifted.getUTCFullYear()).padStart(4, '0');
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function diffDateKeys(a, b) {
  return toUtcDayIndex(a) - toUtcDayIndex(b);
}
