/**
 * Helpers for user-written free-text expense entries (Bangla, English, or Banglish).
 * Never introduces preset categories — always preserves the user's exact written script
 * for display while grouping case-insensitively and whitespace-tolerantly.
 */

export interface FreeTextExpense {
  id: string;
  place: string; // Stored exactly as written by the user (trimmed)
  amountBdt: number;
  date: string; // YYYY-MM-DD
}

export interface ExpensePlaceGroup {
  key: string;
  displayLabel: string;
  totalBdt: number;
  count: number;
  lastDate: string;
}

/**
 * Normalizes a free-text place string for grouping and search.
 * - NFC normalizes so composed/decomposed Bangla Unicode matches reliably
 * - Trims and collapses repeated whitespace
 * - Lowercases ASCII English/Banglish letters; leaves Bangla script untouched
 */
export function normalizeExpenseText(raw: string): string {
  return raw.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Preserves the user's written text/script while tidying leading/trailing spaces.
 */
export function cleanExpenseDisplay(raw: string): string {
  return raw.normalize('NFC').trim().replace(/\s+/g, ' ');
}

/**
 * Groups expenses by user-written place text (case-insensitive for EN/Banglish,
 * exact NFC-normalized script for Bangla). Keeps the user's most recent exact
 * written label for display and sorts groups by total descending.
 */
export function groupExpensesByPlace(items: FreeTextExpense[]): ExpensePlaceGroup[] {
  const map = new Map<string, ExpensePlaceGroup>();

  for (const item of items) {
    const clean = cleanExpenseDisplay(item.place);
    if (!clean) continue;
    const key = normalizeExpenseText(clean);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        key,
        displayLabel: clean,
        totalBdt: item.amountBdt,
        count: 1,
        lastDate: item.date,
      });
    } else {
      existing.totalBdt += item.amountBdt;
      existing.count += 1;
      if (item.date >= existing.lastDate) {
        existing.lastDate = item.date;
        existing.displayLabel = clean;
      }
    }
  }

  return Array.from(map.values()).sort(
    (a, b) => b.totalBdt - a.totalBdt || b.count - a.count || a.displayLabel.localeCompare(b.displayLabel),
  );
}

/**
 * Derives quick-pick chips strictly from the user's own previous entries.
 * Returns an empty array when the user has no entries — zero presets.
 */
export function getUserHistoryChips(items: FreeTextExpense[], max = 8): string[] {
  const map = new Map<string, { label: string; count: number; lastDate: string }>();

  for (const item of items) {
    const clean = cleanExpenseDisplay(item.place);
    if (!clean) continue;
    const key = normalizeExpenseText(clean);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, { label: clean, count: 1, lastDate: item.date });
    } else {
      existing.count += 1;
      if (item.date >= existing.lastDate) {
        existing.lastDate = item.date;
        existing.label = clean;
      }
    }
  }

  return Array.from(map.values())
    .sort((a, b) => b.count - a.count || b.lastDate.localeCompare(a.lastDate))
    .slice(0, max)
    .map((entry) => entry.label);
}

/**
 * Matches an expense entry against a free-text query in Bangla, English, or Banglish.
 */
export function matchesExpenseQuery(item: FreeTextExpense, query: string): boolean {
  const q = normalizeExpenseText(query);
  if (!q) return true;
  return normalizeExpenseText(item.place).includes(q) || item.date.includes(q);
}

/**
 * Shifts a YYYY-MM-DD date string by deltaDays safely in UTC without DST drift.
 */
export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

/**
 * Shifts a YYYY-MM month string by deltaMonths.
 */
export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const dt = new Date(Date.UTC(y, m - 1 + deltaMonths, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

/**
 * Formats a YYYY-MM month key in English or Bengali.
 */
export function formatMonthHeading(monthKey: string, isBn: boolean): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  return new Intl.DateTimeFormat(isBn ? 'bn-BD' : 'en-US', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(y, m - 1, 1));
}
