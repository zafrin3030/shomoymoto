import { DEFAULT_TIMEZONE, getDateKeyInZone } from './timezone';

export interface ScheduledReminderSlot {
  idempotencyKey: string;
  triggerAt: Date;
  cadence: 'first_48h' | 'every_6h' | 'deadline_day_3h' | 'prompt_catchup';
}

const HOUR_MS = 60 * 60 * 1000;

/**
 * Deterministic reminder schedule generator matching Shomoymoto SRS §4.18:
 * - Deadline > 48h away: first reminder 48h before, then every 6h until deadline date.
 * - On deadline date (in user's timezone): every 3h, NEVER after the actual deadline timestamp.
 * - Created < 48h before deadline: schedule next applicable reminder promptly.
 * - Stopped automatically when task is completed, cancelled, or deleted.
 * - Uses deterministic idempotency keys to prevent duplicate notifications.
 *
 * Active baseline on Firebase Spark (free) plan: evaluated deterministically on app open
 * without requiring paid Cloud Functions. (Optional archived server mirror in /functions/src/reminders.ts.)
 */
export function computeReminderSchedule(params: {
  itemId: string;
  createdAt: Date;
  dueAt: Date;
  timezone?: string;
  status?: 'pending' | 'in_progress' | 'completed';
  isDeleted?: boolean;
  maxSlots?: number;
}): ScheduledReminderSlot[] {
  const {
    itemId,
    createdAt,
    dueAt,
    timezone = DEFAULT_TIMEZONE,
    status = 'pending',
    isDeleted = false,
    maxSlots = 16,
  } = params;

  if (status === 'completed' || isDeleted) return [];
  const dueMs = dueAt.getTime();
  const createdMs = createdAt.getTime();
  if (dueMs <= createdMs) return [];

  const deadlineDateKey = getDateKeyInZone(dueAt, timezone);
  const first48hMs = dueMs - 48 * HOUR_MS;
  const slots: ScheduledReminderSlot[] = [];

  // Late-created task (< 48h before deadline): schedule prompt first reminder (5 min or at deadline - 1 min if ultra-tight)
  let cursorMs: number;
  if (createdMs > first48hMs) {
    const promptMs = Math.min(createdMs + 5 * 60 * 1000, dueMs - 60 * 1000);
    if (promptMs > createdMs && promptMs < dueMs) {
      const promptDate = new Date(promptMs);
      const bucket = Math.floor(promptMs / (60 * 1000));
      slots.push({
        idempotencyKey: `${itemId}:prompt:${bucket}`,
        triggerAt: promptDate,
        cadence: 'prompt_catchup',
      });
    }
    cursorMs = createdMs;
  } else {
    const firstDate = new Date(first48hMs);
    slots.push({
      idempotencyKey: `${itemId}:48h:${first48hMs}`,
      triggerAt: firstDate,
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

    // Never schedule at or after the actual deadline timestamp
    if (nextMs >= dueMs) break;

    const nextDate = new Date(nextMs);
    const nextIsDeadlineDay = getDateKeyInZone(nextDate, timezone) === deadlineDateKey;
    const cadence = nextIsDeadlineDay ? 'deadline_day_3h' : 'every_6h';
    const key = `${itemId}:${cadence}:${Math.floor(nextMs / HOUR_MS)}`;

    if (!slots.some((s) => s.idempotencyKey === key)) {
      slots.push({
        idempotencyKey: key,
        triggerAt: nextDate,
        cadence,
      });
    }

    cursorMs = nextMs;
  }

  return slots;
}
