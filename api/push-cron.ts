import { createHash, timingSafeEqual } from 'node:crypto';
import { importPKCS8, SignJWT } from 'jose';
import { getQueryParam, sendJson, type ApiRequest, type ApiResponse } from './_lib/http.js';

/**
 * Vercel Serverless Function: /api/push-cron
 *
 * Called every minute by an external free cron (e.g. cron-job.org).
 * Finds task / exam / alarm reminders that became due in the last
 * 2 minutes and sends them as FCM web push to the owner's registered
 * browsers (users/{uid}/pushTokens). Each reminder is sent at most once:
 * a users/{uid}/pushSent/{key} document is created before sending and a
 * 409 (already exists) means it was already handled.
 *
 * Auth: CRON_SECRET via `x-cron-secret` header, `Authorization: Bearer`,
 * or `?secret=` query (for cron services that only do plain GETs).
 * Google access uses FIREBASE_SERVICE_ACCOUNT_JSON (service-account JSON
 * as a single env string). If either env var is missing the endpoint
 * skips gracefully instead of erroring.
 */

const WINDOW_MS = 2 * 60 * 1000;
const MAX_USERS = 1000;
const PAGE_SIZE = 300;

interface ServiceAccount {
  project_id?: string;
  client_email?: string;
  private_key?: string;
}

type FirestoreValue = Record<string, unknown>;
interface FirestoreDoc {
  name: string;
  fields?: Record<string, FirestoreValue>;
}

interface DueReminder {
  kind: 'task' | 'exam' | 'alarm' | 'announcement';
  itemId: string;
  title: string;
  triggerMs: number;
  dedupeSeed: string;
  titleBn?: string;
  titleEn?: string;
  bodyBn?: string;
  bodyEn?: string;
}

function secretMatches(provided: string | undefined, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function isAuthorized(req: ApiRequest, expected: string): boolean {
  const header = req.headers['x-cron-secret'];
  if (secretMatches(Array.isArray(header) ? header[0] : header, expected)) return true;
  const auth = req.headers.authorization;
  const authValue = Array.isArray(auth) ? auth[0] : auth;
  if (authValue?.startsWith('Bearer ') && secretMatches(authValue.slice(7).trim(), expected)) {
    return true;
  }
  return secretMatches(getQueryParam(req, 'secret'), expected);
}

async function mintGoogleAccessToken(sa: ServiceAccount): Promise<string> {
  const key = await importPKCS8((sa.private_key || '').replace(/\\n/g, '\n'), 'RS256');
  const assertion = await new SignJWT({
    scope:
      'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging',
  })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(sa.client_email || '')
    .setSubject(sa.client_email || '')
    .setAudience('https://oauth2.googleapis.com/token')
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(key);

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  if (!res.ok) throw new Error(`google_token_${res.status}`);
  const json = (await res.json()) as { access_token?: string };
  if (!json.access_token) throw new Error('google_token_missing');
  return json.access_token;
}

// --- Firestore REST helpers -------------------------------------------------

function fieldString(doc: FirestoreDoc, key: string): string | undefined {
  const v = doc.fields?.[key]?.stringValue;
  return typeof v === 'string' ? v : undefined;
}

function fieldBool(doc: FirestoreDoc, key: string): boolean | undefined {
  const v = doc.fields?.[key]?.booleanValue;
  return typeof v === 'boolean' ? v : undefined;
}

function fieldNumber(doc: FirestoreDoc, key: string): number | undefined {
  const f = doc.fields?.[key];
  if (!f) return undefined;
  if (typeof f.integerValue === 'string') return Number(f.integerValue);
  if (typeof f.doubleValue === 'number') return f.doubleValue;
  return undefined;
}

function fieldTimestampMs(doc: FirestoreDoc, key: string): number | undefined {
  const v = doc.fields?.[key]?.timestampValue;
  if (typeof v !== 'string') return undefined;
  const ms = Date.parse(v);
  return Number.isNaN(ms) ? undefined : ms;
}

function fieldNumberArray(doc: FirestoreDoc, key: string): number[] {
  const values = (doc.fields?.[key]?.arrayValue as { values?: FirestoreValue[] } | undefined)
    ?.values;
  if (!Array.isArray(values)) return [];
  const out: number[] = [];
  for (const v of values) {
    if (typeof v.integerValue === 'string') out.push(Number(v.integerValue));
    else if (typeof v.doubleValue === 'number') out.push(v.doubleValue);
  }
  return out.filter((n) => Number.isFinite(n) && n >= 0);
}

function docId(doc: FirestoreDoc): string {
  return doc.name.split('/').pop() || '';
}

async function listDocs(
  base: string,
  accessToken: string,
  collectionPath: string,
): Promise<FirestoreDoc[]> {
  const docs: FirestoreDoc[] = [];
  let pageToken: string | undefined;
  do {
    const url = new URL(`${base}/${collectionPath}`);
    url.searchParams.set('pageSize', String(PAGE_SIZE));
    url.searchParams.set('showMissing', 'true');
    if (pageToken) url.searchParams.set('pageToken', pageToken);
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (res.status === 404) return docs;
    if (!res.ok) throw new Error(`firestore_list_${collectionPath}_${res.status}`);
    const json = (await res.json()) as {
      documents?: FirestoreDoc[];
      nextPageToken?: string;
    };
    if (Array.isArray(json.documents)) docs.push(...json.documents);
    pageToken = json.nextPageToken;
  } while (pageToken && docs.length < PAGE_SIZE * 5);
  return docs;
}

/** Creates the dedupe doc. Returns false when it already existed. */
async function claimReminder(
  base: string,
  accessToken: string,
  uid: string,
  key: string,
  reminder: DueReminder,
): Promise<boolean> {
  const url = new URL(`${base}/users/${uid}/pushSent`);
  url.searchParams.set('documentId', key);
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      fields: {
        kind: { stringValue: reminder.kind },
        itemId: { stringValue: reminder.itemId },
        triggerAt: { timestampValue: new Date(reminder.triggerMs).toISOString() },
        sentAt: { timestampValue: new Date().toISOString() },
      },
    }),
  });
  if (res.status === 409) return false;
  if (!res.ok) throw new Error(`firestore_claim_${res.status}`);
  return true;
}

async function deleteDoc(accessToken: string, docName: string): Promise<void> {
  await fetch(`https://firestore.googleapis.com/v1/${docName}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  }).catch(() => undefined);
}

// --- Timezone helpers (alarm wall-clock times) ------------------------------

function zonedParts(date: Date, timeZone: string): { y: number; m: number; d: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return { y: get('year'), m: get('month'), d: get('day') };
}

function timezoneOffsetMs(date: Date, timeZone: string): number {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts = dtf.formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const hour = get('hour') === 24 ? 0 : get('hour');
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), hour, get('minute'), get('second'));
  return asUtc - date.getTime();
}

/** UTC ms for a wall-clock date+time inside `timeZone`. */
function zonedTimeToUtcMs(
  y: number,
  m: number,
  d: number,
  hh: number,
  mm: number,
  timeZone: string,
): number {
  const utcGuess = Date.UTC(y, m - 1, d, hh, mm, 0);
  return utcGuess - timezoneOffsetMs(new Date(utcGuess), timeZone);
}

// --- Due-reminder collection ------------------------------------------------

function inWindow(triggerMs: number, nowMs: number): boolean {
  return triggerMs > nowMs - WINDOW_MS && triggerMs <= nowMs;
}

function collectOffsetReminders(
  kind: 'task' | 'exam',
  docs: FirestoreDoc[],
  targetKey: 'dueAt' | 'startAt',
  nowMs: number,
): DueReminder[] {
  const out: DueReminder[] = [];
  for (const doc of docs) {
    if (kind === 'task') {
      if (fieldBool(doc, 'isDeleted') === true) continue;
      if (fieldString(doc, 'status') === 'completed') continue;
    }
    const targetMs = fieldTimestampMs(doc, targetKey);
    if (targetMs === undefined) continue;
    const title = fieldString(doc, 'title') || '';
    for (const offset of fieldNumberArray(doc, 'reminderOffsetsMinutes')) {
      const triggerMs = targetMs - offset * 60 * 1000;
      if (!inWindow(triggerMs, nowMs)) continue;
      out.push({
        kind,
        itemId: docId(doc),
        title,
        triggerMs,
        dedupeSeed: `${kind}:${docId(doc)}:${offset}:${targetMs}`,
      });
    }
  }
  return out;
}

function collectAlarmReminders(
  docs: FirestoreDoc[],
  timeZone: string,
  nowMs: number,
): DueReminder[] {
  const out: DueReminder[] = [];
  const today = zonedParts(new Date(nowMs), timeZone);

  for (const doc of docs) {
    if (fieldBool(doc, 'enabled') !== true) continue;
    const timeHHMM = fieldString(doc, 'timeHHMM') || '';
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(timeHHMM);
    if (!match) continue;
    const hh = Number(match[1]);
    const mm = Number(match[2]);
    const repeat = fieldString(doc, 'repeat') || 'once';
    const dateYmd = fieldString(doc, 'dateYmd');
    const leadMinutes = fieldNumber(doc, 'leadMinutes') ?? 0;
    const title = fieldString(doc, 'title') || '';

    // Check yesterday/today/tomorrow (in the user's zone) so a lead time
    // crossing midnight still fires on the right run.
    for (const dayShift of [-1, 0, 1]) {
      const base = new Date(Date.UTC(today.y, today.m - 1, today.d + dayShift));
      const y = base.getUTCFullYear();
      const m = base.getUTCMonth() + 1;
      const d = base.getUTCDate();
      const ymd = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const weekday = base.getUTCDay(); // weekday of that calendar date

      if (repeat === 'once' && dateYmd && dateYmd !== ymd) continue;
      if (repeat === 'weekdays' && (weekday === 0 || weekday === 6)) continue;
      if (repeat === 'weekends' && weekday !== 0 && weekday !== 6) continue;

      const occurrenceMs = zonedTimeToUtcMs(y, m, d, hh, mm, timeZone);
      const triggerMs = occurrenceMs - leadMinutes * 60 * 1000;
      if (!inWindow(triggerMs, nowMs)) continue;
      out.push({
        kind: 'alarm',
        itemId: docId(doc),
        title,
        triggerMs,
        dedupeSeed: `alarm:${docId(doc)}:${ymd}:${timeHHMM}:${leadMinutes}`,
      });
    }
  }
  return out;
}

function collectAnnouncementReminders(docs: FirestoreDoc[], nowMs: number): DueReminder[] {
  const out: DueReminder[] = [];
  for (const doc of docs) {
    if (fieldString(doc, 'status') !== 'published') continue;
    const createdMs = fieldTimestampMs(doc, 'createdAt');
    if (createdMs === undefined || !inWindow(createdMs, nowMs)) continue;
    out.push({
      kind: 'announcement',
      itemId: docId(doc),
      title: fieldString(doc, 'titleEn') || fieldString(doc, 'titleBn') || '',
      triggerMs: createdMs,
      dedupeSeed: `announcement:${docId(doc)}`,
      titleBn: fieldString(doc, 'titleBn'),
      titleEn: fieldString(doc, 'titleEn'),
      bodyBn: fieldString(doc, 'bodyBn'),
      bodyEn: fieldString(doc, 'bodyEn'),
    });
  }
  return out;
}

// --- FCM send ----------------------------------------------------------------

function notificationText(
  reminder: DueReminder,
  language: string,
): { title: string; body: string } {
  const isBn = language === 'bn';
  const name = reminder.title.trim();
  if (reminder.kind === 'announcement') {
    const title = (isBn ? reminder.titleBn || reminder.titleEn : reminder.titleEn || reminder.titleBn) || (isBn ? 'ঘোষণা' : 'Announcement');
    let body = (isBn ? reminder.bodyBn || reminder.bodyEn : reminder.bodyEn || reminder.bodyBn) || '';
    if (body.length > 120) body = `${body.slice(0, 117).trimEnd()}...`;
    return { title, body };
  }
  if (reminder.kind === 'exam') {
    return {
      title: isBn ? 'পরীক্ষার রিমাইন্ডার' : 'Exam reminder',
      body: name || (isBn ? 'আপনার পরীক্ষা কাছাকাছি।' : 'Your exam is coming up.'),
    };
  }
  if (reminder.kind === 'alarm') {
    return {
      title: isBn ? 'অ্যালার্ম' : 'Alarm',
      body: name || (isBn ? 'আপনার অ্যালার্মের সময় হয়েছে।' : 'It is time for your alarm.'),
    };
  }
  return {
    title: isBn ? 'কাজের রিমাইন্ডার' : 'Task reminder',
    body: name || (isBn ? 'আপনার একটি কাজ বাকি আছে।' : 'You have a task coming up.'),
  };
}

/** Returns 'sent' | 'invalid-token' | 'failed'. */
async function sendPush(
  projectId: string,
  accessToken: string,
  token: string,
  reminder: DueReminder,
  language: string,
): Promise<'sent' | 'invalid-token' | 'failed'> {
  const { title, body } = notificationText(reminder, language);
  try {
    const res = await fetch(
      `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: {
            token,
            notification: { title, body },
            data: { url: '/', kind: reminder.kind, itemId: reminder.itemId },
            webpush: {
              notification: { icon: '/pwa-192x192.png', badge: '/pwa-192x192.png' },
              fcm_options: { link: '/' },
            },
          },
        }),
      },
    );
    if (res.ok) return 'sent';
    const text = await res.text().catch(() => '');
    if (
      res.status === 404 ||
      text.includes('UNREGISTERED') ||
      text.includes('registration-token-not-registered') ||
      text.includes('invalid-registration-token')
    ) {
      return 'invalid-token';
    }
    return 'failed';
  } catch {
    return 'failed';
  }
}

// --- Handler ------------------------------------------------------------------

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'method_not_allowed' });
    return;
  }

  const cronSecret = process.env.CRON_SECRET?.trim() || '';
  if (!cronSecret) {
    sendJson(res, 503, { ok: false, skipped: true, reason: 'cron_secret_not_configured' });
    return;
  }
  if (!isAuthorized(req, cronSecret)) {
    sendJson(res, 401, { ok: false, error: 'unauthorized' });
    return;
  }

  let saRaw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim() || '';
  if (saRaw && !saRaw.startsWith('{')) { try { saRaw = Buffer.from(saRaw, 'base64').toString('utf8'); } catch { /* keep raw */ } }
  if (!saRaw) {
    sendJson(res, 503, { ok: false, skipped: true, reason: 'service_account_not_configured' });
    return;
  }

  let sa: ServiceAccount;
  try {
    sa = JSON.parse(saRaw) as ServiceAccount;
  } catch {
    sendJson(res, 503, { ok: false, skipped: true, reason: 'service_account_invalid_json' });
    return;
  }
  const projectId =
    sa.project_id || process.env.FIREBASE_PROJECT_ID?.trim() || 'shomoymoto-94e09';
  if (!sa.client_email || !sa.private_key) {
    sendJson(res, 503, { ok: false, skipped: true, reason: 'service_account_incomplete' });
    return;
  }

  const nowMs = Date.now();
  const counts = { users: 0, due: 0, sent: 0, deduped: 0, invalidTokens: 0, errors: 0 };

  try {
    const accessToken = await mintGoogleAccessToken(sa);
    const base = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;
    const users = (await listDocs(base, accessToken, 'users')).slice(0, MAX_USERS);
    let announcementReminders: DueReminder[] = [];
    try {
      announcementReminders = collectAnnouncementReminders(
        await listDocs(base, accessToken, 'announcements'),
        nowMs,
      );
    } catch {
      counts.errors += 1;
    }

    for (const userDoc of users) {
      const uid = docId(userDoc);
      if (!uid) continue;
      // push token presence is the consent; legacy pushEnabled=false defaults must not block
      counts.users += 1;
      const language = fieldString(userDoc, 'language') || 'en';
      const timeZone = fieldString(userDoc, 'timezone') || 'Asia/Dhaka';

      try {
        const [tokenDocs, taskDocs, examDocs, alarmDocs] = await Promise.all([
          listDocs(base, accessToken, `users/${uid}/pushTokens`),
          listDocs(base, accessToken, `users/${uid}/tasks`),
          listDocs(base, accessToken, `users/${uid}/exams`),
          listDocs(base, accessToken, `users/${uid}/alarms`),
        ]);

        const tokens = tokenDocs
          .map((d) => ({ name: d.name, token: fieldString(d, 'token') || '' }))
          .filter((t) => t.token.length > 0);
        if (tokens.length === 0) continue;

        let alarmReminders: DueReminder[] = [];
        try {
          alarmReminders = collectAlarmReminders(alarmDocs, timeZone, nowMs);
        } catch {
          alarmReminders = collectAlarmReminders(alarmDocs, 'Asia/Dhaka', nowMs);
        }

        const due = [
          ...collectOffsetReminders('task', taskDocs, 'dueAt', nowMs),
          ...collectOffsetReminders('exam', examDocs, 'startAt', nowMs),
          ...alarmReminders,
          ...announcementReminders,
        ];
        counts.due += due.length;

        for (const reminder of due) {
          const key = createHash('sha256')
            .update(`${uid}|${reminder.dedupeSeed}`)
            .digest('hex');
          let claimed = false;
          try {
            claimed = await claimReminder(base, accessToken, uid, key, reminder);
          } catch {
            counts.errors += 1;
            continue;
          }
          if (!claimed) {
            counts.deduped += 1;
            continue;
          }
          for (const { name, token } of tokens) {
            const result = await sendPush(projectId, accessToken, token, reminder, language);
            if (result === 'sent') counts.sent += 1;
            else if (result === 'invalid-token') {
              counts.invalidTokens += 1;
              await deleteDoc(accessToken, name);
            } else counts.errors += 1;
          }
        }
      } catch {
        counts.errors += 1;
      }
    }

    sendJson(res, 200, { ok: true, ...counts });
  } catch {
    sendJson(res, 500, { ok: false, error: 'push_cron_failed', ...counts });
  }
}
