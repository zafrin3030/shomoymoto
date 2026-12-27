import { auth } from './firebase';
import { createTask, listAlarms, listExams, listTasks } from './firestoreApi';
import { getDhakaNowParts, type ParsedTaskDraft } from './taskParser';
import { formatReminderOffsetLabel } from './alarms';

const DHAKA_TZ = 'Asia/Dhaka';

export function formatDateToDhakaYmd(date: Date): string {
  return getDhakaNowParts(date).ymd;
}

export function buildDhakaDateTime(dateYmd: string, timeHHMM: string): Date {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(dateYmd) ? dateYmd : getDhakaNowParts().ymd;
  const safeTime = /^\d{2}:\d{2}$/.test(timeHHMM) ? timeHHMM : '09:00';
  // Asia/Dhaka is UTC+06:00 with no DST
  const parsed = new Date(`${safeDate}T${safeTime}:00+06:00`);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

function formatDhakaTimeLabel(date: Date, isBn: boolean): string {
  return date.toLocaleTimeString(isBn ? 'bn-BD' : 'en-US', {
    timeZone: DHAKA_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function formatDhakaDateTimeLabel(date: Date, isBn: boolean): string {
  return date.toLocaleString(isBn ? 'bn-BD' : 'en-US', {
    timeZone: DHAKA_TZ,
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export interface ShohopathiQueryReply {
  text: string;
  needsSignIn?: boolean;
  isEmpty?: boolean;
}

/**
 * Reads the signed-in user's REAL Firestore tasks & exams for today (Asia/Dhaka).
 * Never invents tasks, exams, or sample plans.
 */
export async function fetchRealTodayPlanReply(isBn: boolean): Promise<ShohopathiQueryReply> {
  if (!auth.currentUser) {
    return {
      needsSignIn: true,
      text: isBn
        ? 'আজকের আসল কাজ ও পরীক্ষা দেখতে অনুগ্রহ করে আগে লগইন করুন।'
        : 'Please sign in to view your real tasks and exams for today.',
    };
  }

  const todayYmd = getDhakaNowParts().ymd;
  const [tasksRes, exams] = await Promise.all([
    listTasks({ includeDeleted: false, pageSize: 100 }).catch(() => ({
      items: [],
      lastDoc: null,
      hasMore: false,
    })),
    listExams(100).catch(() => []),
  ]);

  const todayTasks = tasksRes.items
    .filter((t) => {
      if (t.status === 'completed') return false;
      const d = t.dueAt?.toDate?.();
      return d ? formatDateToDhakaYmd(d) === todayYmd : false;
    })
    .sort((a, b) => (a.dueAt?.toMillis?.() ?? 0) - (b.dueAt?.toMillis?.() ?? 0));

  const todayExams = exams
    .filter((ex) => {
      const d = ex.startAt?.toDate?.();
      return d ? formatDateToDhakaYmd(d) === todayYmd : false;
    })
    .sort((a, b) => (a.startAt?.toMillis?.() ?? 0) - (b.startAt?.toMillis?.() ?? 0));

  if (todayTasks.length === 0 && todayExams.length === 0) {
    return {
      isEmpty: true,
      text: isBn
        ? 'এখনো আজকের জন্য কোনো কাজ বা পরীক্ষা যোগ করা হয়নি। চাইলে এখানেই লিখুন (যেমন: "আজ বিকাল ৫টায় রিপোর্ট জমা"), আমি নিশ্চিত করে কাজটি যোগ করে দেব।'
        : 'No tasks have been added for today yet. You can type a task right here (for example: "Today 5pm submit report") and confirm to add it.',
    };
  }

  const lines: string[] = [];
  if (isBn) {
    lines.push(`আজকের আপনার কাজ ও পরীক্ষা (${todayYmd}):`);
    for (const ex of todayExams) {
      const dt = ex.startAt.toDate();
      const room = ex.room ? ` · ${ex.room}` : '';
      lines.push(`• পরীক্ষা: ${ex.title} (${formatDhakaTimeLabel(dt, true)}${room})`);
    }
    for (const t of todayTasks) {
      const dt = t.dueAt.toDate();
      lines.push(`• কাজ: ${t.title} (${formatDhakaTimeLabel(dt, true)})`);
    }
  } else {
    lines.push(`Your saved tasks & exams for today (${todayYmd}):`);
    for (const ex of todayExams) {
      const dt = ex.startAt.toDate();
      const room = ex.room ? ` · ${ex.room}` : '';
      lines.push(`• Exam: ${ex.title} (${formatDhakaTimeLabel(dt, false)}${room})`);
    }
    for (const t of todayTasks) {
      const dt = t.dueAt.toDate();
      lines.push(`• Task: ${t.title} (${formatDhakaTimeLabel(dt, false)})`);
    }
  }

  return { text: lines.join('\n') };
}

/**
 * Reads real Firestore upcoming tasks, exams, and alarms only.
 * Returns honest empty state if nothing exists.
 */
export async function fetchRealDeadlinesReply(isBn: boolean, schedule = false): Promise<ShohopathiQueryReply> {
  if (!auth.currentUser) {
    return {
      needsSignIn: true,
      text: isBn
        ? 'আপনার সূচি দেখতে অনুগ্রহ করে আগে লগইন করুন।'
        : 'Please sign in to view your schedule.',
    };
  }

  const nowMs = Date.now();
  const [tasksRes, exams, alarms] = await Promise.all([
    listTasks({ includeDeleted: false, pageSize: 100 }).catch(() => ({
      items: [],
      lastDoc: null,
      hasMore: false,
    })),
    listExams(100).catch(() => []),
    listAlarms(100).catch(() => []),
  ]);

  type Row = { sortMs: number; line: string };
  const rows: Row[] = [];

  for (const t of tasksRes.items) {
    if (t.status === 'completed') continue;
    const d = t.dueAt?.toDate?.();
    if (!d) continue;
    rows.push({
      sortMs: d.getTime(),
      line: isBn
        ? `• কাজ: ${t.title} — ${formatDhakaDateTimeLabel(d, true)}`
        : `• Task: ${t.title} — ${formatDhakaDateTimeLabel(d, false)}`,
    });
  }

  for (const ex of exams) {
    const d = ex.startAt?.toDate?.();
    if (!d || d.getTime() < nowMs - 3600_000) continue;
    rows.push({
      sortMs: d.getTime(),
      line: isBn
        ? `• পরীক্ষা: ${ex.title} — ${formatDhakaDateTimeLabel(d, true)}`
        : `• Exam: ${ex.title} — ${formatDhakaDateTimeLabel(d, false)}`,
    });
  }

  for (const al of alarms) {
    if (!al.enabled) continue;
    const dt = al.dateYmd ? buildDhakaDateTime(al.dateYmd, al.timeHHMM) : null;
    if (dt && dt.getTime() < nowMs - 3600_000) continue;
    const when = dt ? formatDhakaDateTimeLabel(dt, isBn) : al.timeHHMM;
    rows.push({
      sortMs: dt ? dt.getTime() : Number.MAX_SAFE_INTEGER - 1,
      line: isBn ? `• অ্যালার্ম: ${al.title} — ${when}` : `• Alarm: ${al.title} — ${when}`,
    });
  }

  if (rows.length === 0) {
    return {
      isEmpty: true,
      text: isBn
        ? 'আপনার সূচিতে এখনো কোনো কাজ, পরীক্ষা বা অ্যালার্ম যোগ করা হয়নি।'
        : 'Your schedule is empty — no tasks, exams, or alarms added yet.',
    };
  }

  rows.sort((a, b) => a.sortMs - b.sortMs);
  const top = rows.slice(0, 12).map((r) => r.line);
  const header = schedule
    ? (isBn ? 'আপনার সূচি:' : 'Your schedule:')
    : (isBn ? 'আপনার আসন্ন ডেডলাইন ও অ্যালার্ম:' : 'Your upcoming deadlines & alarms:');
  return { text: [header, ...top].join('\n') };
}

export function fetchRealScheduleReply(isBn: boolean): Promise<ShohopathiQueryReply> {
  return fetchRealDeadlinesReply(isBn, true);
}

/**
 * Saves a confirmed natural-language task directly to users/{uid}/tasks in Firestore.
 */
export async function saveTaskDraftToFirestore(
  draft: ParsedTaskDraft,
  reminderOffsetsMinutes: number[],
  isBn: boolean,
): Promise<{ id: string; dueAt: Date }> {
  const dueAt = buildDhakaDateTime(draft.date, draft.time);
  const desc =
    reminderOffsetsMinutes.length > 0
      ? isBn
        ? `রিমাইন্ডার: ${reminderOffsetsMinutes.map((m) => formatReminderOffsetLabel(m, true)).join(', ')}`
        : `Reminders: ${reminderOffsetsMinutes.map((m) => formatReminderOffsetLabel(m, false)).join(', ')}`
      : '';

  const id = await createTask({
    title: draft.title.trim(),
    description: desc,
    category: '',
    priority: 'medium',
    status: 'pending',
    timezone: DHAKA_TZ,
    dueAt,
    reminderOffsetsMinutes,
  });

  return { id, dueAt };
}

/**
 * Calls the Vercel Serverless Function endpoint (`/api/shohopathi`).
 * Sends the signed-in user's Firebase ID token and never touches GEMINI_API_KEY in frontend code.
 */
export async function askShohopathiServer(params: {
  message: string;
  language: 'bn' | 'en';
}): Promise<
  | { ok: true; reply: string }
  | { ok: false; reason: 'unavailable' | 'rate_limit' | 'auth_required' | 'error' }
> {
  try {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      return { ok: false, reason: 'auth_required' };
    }
    const idToken = await currentUser.getIdToken();

    const res = await fetch('/api/shohopathi', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        message: params.message.slice(0, 1000),
        language: params.language,
      }),
    });

    if (res.status === 401 || res.status === 403) {
      return { ok: false, reason: 'auth_required' };
    }
    if (res.status === 429) {
      return { ok: false, reason: 'rate_limit' };
    }
    if (res.status === 404 || res.status === 503) {
      return { ok: false, reason: 'unavailable' };
    }
    if (!res.ok) {
      return { ok: false, reason: 'error' };
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { ok: false, reason: 'unavailable' };
    }
    const data = (await res.json()) as { reply?: unknown };
    if (typeof data.reply === 'string' && data.reply.trim().length > 0) {
      return { ok: true, reply: data.reply.trim() };
    }
    return { ok: false, reason: 'unavailable' };
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
}
