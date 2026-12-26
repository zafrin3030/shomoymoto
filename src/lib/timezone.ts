import type { Language } from '../types/models';

export const DEFAULT_TIMEZONE = 'Asia/Dhaka';

export const SUPPORTED_TIMEZONES: { value: string; label: string }[] = [
  { value: 'Asia/Dhaka', label: 'Asia/Dhaka (UTC+06:00)' },
  { value: 'Asia/Kolkata', label: 'Asia/Kolkata (UTC+05:30)' },
  { value: 'Asia/Singapore', label: 'Asia/Singapore (UTC+08:00)' },
  { value: 'Asia/Dubai', label: 'Asia/Dubai (UTC+04:00)' },
  { value: 'Asia/Tokyo', label: 'Asia/Tokyo (UTC+09:00)' },
  { value: 'Europe/London', label: 'Europe/London (UTC+00:00)' },
  { value: 'Europe/Berlin', label: 'Europe/Berlin (UTC+01:00)' },
  { value: 'America/New_York', label: 'America/New_York (UTC-05:00)' },
  { value: 'America/Los_Angeles', label: 'America/Los_Angeles (UTC-08:00)' },
  { value: 'UTC', label: 'UTC (UTC+00:00)' },
];

export function resolveLocaleTag(language: Language): string {
  return language === 'bn' ? 'bn-BD' : 'en-US';
}

export function formatDateTimeInZone(
  date: Date,
  timezone: string = DEFAULT_TIMEZONE,
  language: Language = 'en',
  options?: Intl.DateTimeFormatOptions,
): string {
  try {
    return new Intl.DateTimeFormat(resolveLocaleTag(language), {
      timeZone: timezone,
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      ...options,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: DEFAULT_TIMEZONE,
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  }
}

export function formatDateInZone(
  date: Date,
  timezone: string = DEFAULT_TIMEZONE,
  language: Language = 'en',
): string {
  return formatDateTimeInZone(date, timezone, language, {
    hour: undefined,
    minute: undefined,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatTimeInZone(
  date: Date,
  timezone: string = DEFAULT_TIMEZONE,
  language: Language = 'en',
): string {
  return formatDateTimeInZone(date, timezone, language, {
    year: undefined,
    month: undefined,
    day: undefined,
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Returns YYYY-MM-DD key representing the calendar date of `date` in `timezone`.
 */
export function getDateKeyInZone(date: Date, timezone: string = DEFAULT_TIMEZONE): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value ?? '1970';
    const m = parts.find((p) => p.type === 'month')?.value ?? '01';
    const d = parts.find((p) => p.type === 'day')?.value ?? '01';
    return `${y}-${m}-${d}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

/**
 * Formats a JS Date into YYYY-MM-DDTHH:mm string as seen inside `timezone`
 * so HTML datetime-local inputs reflect the user's selected timezone accurately.
 */
export function toDateTimeLocalValue(date: Date, timezone: string = DEFAULT_TIMEZONE): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
    return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
  } catch {
    return date.toISOString().slice(0, 16);
  }
}

/**
 * Parses a datetime-local string (`YYYY-MM-DDTHH:mm`) interpreted inside `timezone`
 * into an accurate UTC Date object (DST-safe via Intl offset calculation).
 */
export function fromDateTimeLocalInZone(value: string, timezone: string = DEFAULT_TIMEZONE): Date {
  const [datePart, timePart = '00:00'] = value.split('T');
  const [y, m, d] = datePart.split('-').map(Number);
  const [hh, mm] = timePart.split(':').map(Number);
  if (!y || !m || !d) return new Date(value);

  const utcGuess = Date.UTC(y, m - 1, d, hh || 0, mm || 0, 0);
  const offset = getTimezoneOffsetMs(new Date(utcGuess), timezone);
  return new Date(utcGuess - offset);
}

function getTimezoneOffsetMs(date: Date, timezone: string): number {
  try {
    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const parts = dtf.formatToParts(date);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    const hour = get('hour') === 24 ? 0 : get('hour');
    const asUTC = Date.UTC(
      get('year'),
      get('month') - 1,
      get('day'),
      hour,
      get('minute'),
      get('second'),
    );
    return asUTC - date.getTime();
  } catch {
    return 0;
  }
}

export function getTimeOfDayGreetingKey(date: Date, timezone: string): 'morning' | 'afternoon' | 'evening' {
  try {
    const hourStr = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      hour: '2-digit',
      hourCycle: 'h23',
    }).format(date);
    const hour = Number(hourStr);
    if (hour < 12) return 'morning';
    if (hour < 18) return 'afternoon';
    return 'evening';
  } catch {
    return 'morning';
  }
}

export function formatRelativeCountdown(dueAt: Date, now: Date, language: Language): string {
  const diffMs = dueAt.getTime() - now.getTime();
  const absMin = Math.round(Math.abs(diffMs) / 60000);
  const hours = Math.floor(absMin / 60);
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;

  if (language === 'bn') {
    if (diffMs < 0) {
      if (days > 0) return `${days} দিন আগে শেষ`;
      if (hours > 0) return `${hours} ঘণ্টা আগে শেষ`;
      return `${Math.max(1, absMin)} মি. আগে শেষ`;
    }
    if (days > 0) return `${days} দিন ${remHours} ঘ. বাকি`;
    if (hours > 0) return `${hours} ঘণ্টা বাকি`;
    return `${Math.max(1, absMin)} মিনিট বাকি`;
  }

  if (diffMs < 0) {
    if (days > 0) return `${days}d overdue`;
    if (hours > 0) return `${hours}h overdue`;
    return `${Math.max(1, absMin)}m overdue`;
  }
  if (days > 0) return `in ${days}d ${remHours}h`;
  if (hours > 0) return `in ${hours}h`;
  return `in ${Math.max(1, absMin)}m`;
}
