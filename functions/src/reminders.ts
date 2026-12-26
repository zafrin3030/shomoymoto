/**
 * Pure server-side reminder schedule generator mirroring /src/lib/reminders.ts.
 * Enforces Shomoymoto SRS §4.18 boundaries:
 * - >48h before deadline: first reminder 48h prior, then every 6h until deadline date
 * - On deadline date (user timezone): every 3h, NEVER at or after deadline timestamp
 * - Created <48h before deadline: prompt reminder within 5m
 * - Stopped automatically when task is completed, cancelled, or deleted
 * - Deterministic idempotency keys prevent duplicate deliveries
 */

export interface ReminderSlot {
  idempotencyKey: string;
  triggerAt: Date;
  cadence: 'first_48h' | 'every_6h' | 'deadline_day_3h' | 'prompt_catchup';
}

const HOUR_MS = 60 * 60 * 1000;

export function getDateKeyInZone(date: Date, timezone = 'Asia/Dhaka'): string {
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

export function isInsideQuietHours(
  date: Date,
  timezone: string,
  enabled?: boolean,
  startHHMM = '23:00',
  endHHMM = '07:00',
): boolean {
  if (!enabled) return false;
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date);
    const hh = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
    const mm = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    const cur = hh * 60 + mm;
    const [sh, sm] = startHHMM.split(':').map(Number);
    const [eh, em] = endHHMM.split(':').map(Number);
    const start = sh * 60 + sm;
    const end = eh * 60 + em;
    if (start <= end) return cur >= start && cur < end;
    return cur >= start || cur < end;
  } catch {
    return false;
  }
}

export function computeReminderSchedule(params: {
  itemId: string;
  createdAt: Date;
  dueAt: Date;
  timezone?: string;
  status?: 'pending' | 'in_progress' | 'completed';
  isDeleted?: boolean;
  maxSlots?: number;
}): ReminderSlot[] {
  const {
    itemId,
    createdAt,
    dueAt,
    timezone = 'Asia/Dhaka',
    status = 'pending',
    isDeleted = false,
    maxSlots = 24,
  } = params;

  if (status === 'completed' || isDeleted) return [];
  const dueMs = dueAt.getTime();
  const createdMs = createdAt.getTime();
  if (dueMs <= createdMs) return [];

  const deadlineDateKey = getDateKeyInZone(dueAt, timezone);
  const first48hMs = dueMs - 48 * HOUR_MS;
  const slots: ReminderSlot[] = [];

  let cursorMs: number;
  if (createdMs > first48hMs) {
    const promptMs = Math.min(createdMs + 5 * 60 * 1000, dueMs - 60 * 1000);
    if (promptMs > createdMs && promptMs < dueMs) {
      slots.push({
        idempotencyKey: `${itemId}:prompt:${Math.floor(promptMs / 60000)}`,
        triggerAt: new Date(promptMs),
        cadence: 'prompt_catchup',
      });
    }
    cursorMs = createdMs;
  } else {
    slots.push({
      idempotencyKey: `${itemId}:48h:${first48hMs}`,
      triggerAt: new Date(first48hMs),
      cadence: 'first_48h',
    });
    cursorMs = first48hMs;
  }

  let safety = 0;
  while (cursorMs < dueMs && slots.length < maxSlots && safety < 100) {
    safety += 1;
    const isDeadlineDay = getDateKeyInZone(new Date(cursorMs), timezone) === deadlineDateKey;
    const stepMs = isDeadlineDay ? 3 * HOUR_MS : 6 * HOUR_MS;
    const nextMs = cursorMs + stepMs;
    if (nextMs >= dueMs) break;

    const nextDate = new Date(nextMs);
    const nextIsDeadlineDay = getDateKeyInZone(nextDate, timezone) === deadlineDateKey;
    const cadence = nextIsDeadlineDay ? 'deadline_day_3h' : 'every_6h';
    const key = `${itemId}:${cadence}:${Math.floor(nextMs / HOUR_MS)}`;

    if (!slots.some((s) => s.idempotencyKey === key)) {
      slots.push({ idempotencyKey: key, triggerAt: nextDate, cadence });
    }
    cursorMs = nextMs;
  }
  return slots;
}
