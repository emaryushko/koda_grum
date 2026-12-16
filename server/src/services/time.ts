// Pure date/time helpers used by the slot engine.
// All calculations run in local server time; slots are stored as timestamps.

export const MINUTES_PER_DAY = 24 * 60;

export type DateParts = { year: number; month: number; day: number };

// Parses `YYYY-MM-DD` into local date parts without timezone shifts.
export function parseDateParam(value: string): DateParts {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new Error(`Invalid date format: ${value}`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    throw new Error(`Invalid calendar date: ${value}`);
  }
  return { year, month, day };
}

// Local midnight of the given date.
export function startOfDay(parts: DateParts): Date {
  return new Date(parts.year, parts.month - 1, parts.day, 0, 0, 0, 0);
}

export function weekdayOf(date: Date): number {
  return date.getDay();
}

// Minutes from midnight for a local timestamp.
export function minutesOfDay(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

// Timestamp (ms) of `minutes` minutes past local midnight of the given day.
export function atMinutesOfDay(day: Date, minutes: number): number {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime() + minutes * 60_000;
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function formatDateParam(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}