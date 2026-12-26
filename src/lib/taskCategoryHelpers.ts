/**
 * Helpers for user-written free-text task categories (Bangla, English, or Banglish).
 * Never injects preset defaults — preserves the user's exact written script while
 * deriving filter/suggestion chips strictly from the user's own previous tasks.
 */

export function cleanTaskCategory(raw: string): string {
  return raw.normalize('NFC').trim().replace(/\s+/g, ' ');
}

export function normalizeTaskCategoryKey(raw: string): string {
  return cleanTaskCategory(raw).toLowerCase();
}

export function getUserTaskCategoryChips(
  tasks: ReadonlyArray<{ category?: string | null }>,
  max = 10,
): string[] {
  const counts = new Map<string, { label: string; count: number }>();

  for (const task of tasks) {
    const clean = cleanTaskCategory(task.category ?? '');
    if (!clean) continue;
    const key = clean.toLowerCase();
    const existing = counts.get(key);
    if (!existing) {
      counts.set(key, { label: clean, count: 1 });
    } else {
      existing.count += 1;
      existing.label = clean;
    }
  }

  return Array.from(counts.values())
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, max)
    .map((entry) => entry.label);
}
