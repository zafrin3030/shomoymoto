import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import {
  AlarmClock,
  ArrowRight,
  BellOff,
  BellRing,
  CalendarClock,
  Check,
  MapPin,
  Repeat,
  Trash2,
  Volume2,
} from 'lucide-react';
import { onAuthStateChanged } from 'firebase/auth';
import { usePreferences, useToast } from '../app/providers';
import { auth } from './firebase';
import { deleteAlarmRecord, listAlarms, upsertAlarmRecord } from './firestoreApi';
import type { AlarmInput } from '../types/models';
import { Button } from '../components/ui/Primitives';

export type AlarmSourceType = 'task' | 'exam' | 'event' | 'wake';

// Wake-up alarm is currently unavailable (owner decision): creation is
// hidden/blocked and existing wake alarms never ring or push.
export const WAKE_ALARM_AVAILABLE = false;
export type AlarmLeadMinutes = number;
export type AlarmRepeat = 'once' | 'daily' | 'weekdays';

export interface AlarmRecord {
  id: string;
  sourceType: AlarmSourceType;
  title: string;
  room?: string;
  targetAtMs: number;
  leadMinutes: AlarmLeadMinutes;
  triggerAtMs: number;
  repeat?: AlarmRepeat;
  snoozedUntilMs?: number;
  enabled: boolean;
  dismissedAtMs?: number;
  createdAtMs: number;
  isTest?: boolean;
}

const ALARM_STORAGE_KEY = 'shomoymoto_alarms_v1';
// --- Firestore sync (so server push reminders can see alarms) -------------
function toAlarmInput(alarm: AlarmRecord): AlarmInput {
  const d = new Date(alarm.targetAtMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  const repeat = alarm.repeat ?? 'once';
  return {
    title: alarm.title,
    timeHHMM: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    ...(repeat === 'once'
      ? { dateYmd: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
      : {}),
    repeat,
    enabled: alarm.enabled && (WAKE_ALARM_AVAILABLE || alarm.sourceType !== 'wake' || !!alarm.isTest),
    kind: alarm.sourceType === 'exam' ? 'exam' : alarm.sourceType === 'task' ? 'task' : 'wake',
    leadMinutes: alarm.leadMinutes ?? 0,
  };
}


export const REMINDER_OPTIONS: { value: number; labelEn: string; labelBn: string }[] = [
  { value: 10080, labelEn: '1 week before', labelBn: '১ সপ্তাহ আগে' },
  { value: 2880, labelEn: '2 days before', labelBn: '২ দিন আগে' },
  { value: 1440, labelEn: '1 day before', labelBn: '১ দিন আগে' },
  { value: 720, labelEn: '12 hours before', labelBn: '১২ ঘণ্টা আগে' },
  { value: 360, labelEn: '6 hours before', labelBn: '৬ ঘণ্টা আগে' },
  { value: 180, labelEn: '3 hours before', labelBn: '৩ ঘণ্টা আগে' },
  { value: 60, labelEn: '1 hour before', labelBn: '১ ঘণ্টা আগে' },
  { value: 30, labelEn: '30 minutes before', labelBn: '৩০ মিনিট আগে' },
];

export const ALARM_LEAD_OPTIONS = REMINDER_OPTIONS;
export const EXAM_ALARM_LEAD_OPTIONS = REMINDER_OPTIONS;

const REMINDER_DEFAULTS_STORAGE_KEY = 'shomoymoto_default_reminder_leads_v1';
export const DEFAULT_REMINDER_LEADS: number[] = [30];
export const GOOGLE_CALENDAR_MAX_REMINDERS = 5;

export function normalizeLeadMinutes(lead?: number | number[] | null): number[] {
  const allowedOrder = REMINDER_OPTIONS.map((o) => o.value);
  const raw = Array.isArray(lead)
    ? lead
    : typeof lead === 'number' && !Number.isNaN(lead)
      ? [lead]
      : DEFAULT_REMINDER_LEADS;
  const unique = Array.from(new Set(raw.filter((n) => typeof n === 'number' && Number.isFinite(n) && n > 0)));
  return unique.sort((a, b) => {
    const ai = allowedOrder.indexOf(a);
    const bi = allowedOrder.indexOf(b);
    if (ai !== -1 && bi !== -1) return ai - bi;
    return b - a;
  });
}

export function readDefaultReminderLeads(): number[] {
  try {
    if (typeof window === 'undefined') return [...DEFAULT_REMINDER_LEADS];
    const raw = window.localStorage.getItem(REMINDER_DEFAULTS_STORAGE_KEY);
    if (!raw) return [...DEFAULT_REMINDER_LEADS];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [...DEFAULT_REMINDER_LEADS];
    const normalized = normalizeLeadMinutes(parsed.map((v) => Number(v)));
    return normalized.length > 0 ? normalized : [...DEFAULT_REMINDER_LEADS];
  } catch {
    return [...DEFAULT_REMINDER_LEADS];
  }
}

export function writeDefaultReminderLeads(leads: number[]): number[] {
  const normalized = normalizeLeadMinutes(leads);
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(REMINDER_DEFAULTS_STORAGE_KEY, JSON.stringify(normalized));
    }
  } catch {
    // Ignore storage errors
  }
  return normalized;
}

export function formatReminderOffsetLabel(minutes: number, isBn: boolean): string {
  const match = REMINDER_OPTIONS.find((opt) => opt.value === minutes);
  if (match) return isBn ? match.labelBn : match.labelEn;
  if (minutes >= 1440 && minutes % 1440 === 0) {
    const days = minutes / 1440;
    return isBn ? `${days} দিন আগে` : `${days} ${days === 1 ? 'day' : 'days'} before`;
  }
  if (minutes >= 60 && minutes % 60 === 0) {
    const hrs = minutes / 60;
    return isBn ? `${hrs} ঘণ্টা আগে` : `${hrs} ${hrs === 1 ? 'hour' : 'hours'} before`;
  }
  return isBn ? `${minutes} মিনিট আগে` : `${minutes} minutes before`;
}

export function ReminderOptionsSelector({
  selectedMinutes,
  onChange,
  isBn,
  label,
  showGoogleCalendarNote = false,
}: {
  selectedMinutes: number[];
  onChange: (next: number[]) => void;
  isBn: boolean;
  label?: string;
  showGoogleCalendarNote?: boolean;
}) {
  const toggleMinute = (val: number) => {
    if (selectedMinutes.includes(val)) {
      onChange(selectedMinutes.filter((m) => m !== val));
    } else {
      onChange(normalizeLeadMinutes([...selectedMinutes, val]));
    }
  };

  const exceedsGoogleMax = selectedMinutes.length > GOOGLE_CALENDAR_MAX_REMINDERS;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-[#102A43] dark:text-white">
          {label ??
            (isBn
              ? 'রিমাইন্ডারের সময় (একাধিক বেছে নিতে পারবেন)'
              : 'Reminder times (select multiple)')}
        </span>
        {selectedMinutes.length > 0 && (
          <button
            type="button"
            onClick={() => onChange([])}
            className="text-[12px] font-semibold text-[#1565C0] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E88E5] dark:text-[#29B6F6]"
          >
            {isBn ? 'সব মুছুন' : 'Clear all'}
          </button>
        )}
      </div>
      <div
        role="group"
        aria-label={isBn ? 'রিমাইন্ডারের সময়' : 'Reminder times'}
        className="flex flex-wrap gap-2"
      >
        {REMINDER_OPTIONS.map((opt) => {
          const checked = selectedMinutes.includes(opt.value);
          return (
            <button
              key={opt.value}
              type="button"
              role="checkbox"
              aria-checked={checked}
              onClick={() => toggleMinute(opt.value)}
              className={`inline-flex min-h-[36px] max-w-full cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-left text-[12px] leading-snug font-semibold transition-all duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E88E5] focus-visible:ring-offset-1 dark:focus-visible:ring-[#29B6F6] dark:focus-visible:ring-offset-[#0C1B2E] ${
                checked
                  ? 'border-transparent bg-brand-gradient text-white shadow-[0_4px_12px_-4px_rgba(30,136,229,0.5)]'
                  : 'border-[#DCE6EF] bg-white text-[#334E68] hover:border-[#1E88E5] hover:text-[#102A43] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#C7DEEE] dark:hover:border-[#29B6F6] dark:hover:text-white'
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border transition-colors ${
                  checked
                    ? 'border-white/70 bg-white/25 text-white'
                    : 'border-[#9FB3C8] bg-transparent dark:border-[#486581]'
                }`}
              >
                {checked && <Check className="h-3 w-3 stroke-[3]" />}
              </span>
              <span className="whitespace-nowrap">{isBn ? opt.labelBn : opt.labelEn}</span>
            </button>
          );
        })}
      </div>
      {(exceedsGoogleMax || showGoogleCalendarNote) && (
        <p className="text-[12px] leading-relaxed text-[#5B7186] dark:text-[#9FB3C8]">
          {isBn
            ? 'Google Calendar এক ইভেন্টে সর্বোচ্চ ৫টি রিমাইন্ডার রাখে। ৫টির বেশি বেছে নিলে সময়মতো অ্যাপে সবগুলো থাকবে, আর Google Calendar-এ সবচেয়ে কাছের ৫টি পাঠানো হবে।'
            : 'Google Calendar supports up to 5 reminders per event. If you pick more than 5, all of them stay active in this app and the 5 closest to the start time are sent to Google Calendar.'}
        </p>
      )}
    </div>
  );
}

export const ALARM_REPEAT_OPTIONS: { value: AlarmRepeat; labelEn: string; labelBn: string }[] = [
  { value: 'once', labelEn: 'Once', labelBn: 'একবার' },
  { value: 'daily', labelEn: 'Daily', labelBn: 'প্রতিদিন' },
  { value: 'weekdays', labelEn: 'Weekdays (Mon–Fri)', labelBn: 'সপ্তাহের দিন (সোম–শুক্র)' },
];

export function formatAlarmRepeatLabel(repeat: AlarmRepeat | undefined, isBn: boolean): string {
  const r = repeat || 'once';
  if (r === 'daily') return isBn ? 'প্রতিদিন' : 'Daily';
  if (r === 'weekdays') return isBn ? 'সোম–শুক্র' : 'Weekdays';
  return isBn ? 'একবার' : 'Once';
}

export function cleanOptionalRoom(room?: string | null): string | undefined {
  if (typeof room !== 'string') return undefined;
  const cleaned = room.normalize('NFC').replace(/\s+/g, ' ').trim();
  return cleaned.length > 0 ? cleaned.slice(0, 120) : undefined;
}

export function parseNoticeDateTimeMs(dateStr: string, timeStr?: string): number {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateStr || '').trim());
  const now = new Date();
  const year = dateMatch ? Number(dateMatch[1]) : now.getFullYear();
  const month = dateMatch ? Number(dateMatch[2]) - 1 : now.getMonth();
  const day = dateMatch ? Number(dateMatch[3]) : now.getDate();

  let hours = 9;
  let minutes = 0;

  if (timeStr && timeStr.trim()) {
    const startPart = timeStr.split(/[–—-]/)[0]?.trim() || timeStr.trim();
    const ampmMatch = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i.exec(startPart);
    if (ampmMatch) {
      let h = Number(ampmMatch[1]);
      const m = Number(ampmMatch[2] || '0');
      const meridiem = ampmMatch[3].toLowerCase();
      if (meridiem === 'pm' && h < 12) h += 12;
      if (meridiem === 'am' && h === 12) h = 0;
      hours = Math.min(23, Math.max(0, h));
      minutes = Math.min(59, Math.max(0, m));
    } else {
      const h24Match = /(\d{1,2}):(\d{2})/.exec(startPart);
      if (h24Match) {
        hours = Math.min(23, Math.max(0, Number(h24Match[1])));
        minutes = Math.min(59, Math.max(0, Number(h24Match[2])));
      }
    }
  }

  return new Date(year, month, day, hours, minutes, 0, 0).getTime();
}

export function parseLocalDateTimeInput(dateStr: string, timeStr: string): number {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateStr || '').trim());
  const timeMatch = /^(\d{1,2}):(\d{2})$/.exec((timeStr || '').trim());
  const now = new Date();
  const year = dateMatch ? Number(dateMatch[1]) : now.getFullYear();
  const month = dateMatch ? Number(dateMatch[2]) - 1 : now.getMonth();
  const day = dateMatch ? Number(dateMatch[3]) : now.getDate();
  const hours = timeMatch ? Math.min(23, Math.max(0, Number(timeMatch[1]))) : 7;
  const minutes = timeMatch ? Math.min(59, Math.max(0, Number(timeMatch[2]))) : 0;
  return new Date(year, month, day, hours, minutes, 0, 0).getTime();
}

export function clampExamLeadMinutes(leadMinutes: number): number {
  return leadMinutes > 0 ? leadMinutes : 30;
}

export function computeAlarmTriggerMs(
  targetAtMs: number,
  leadMinutes: number,
  sourceType?: AlarmSourceType,
): number {
  const effectiveLead =
    sourceType === 'exam' ? clampExamLeadMinutes(leadMinutes) : Math.max(0, leadMinutes);
  return targetAtMs - effectiveLead * 60_000;
}

/**
 * Computes the next firing target timestamp for repeating alarms (`daily` / `weekdays`)
 * strictly in the future after `nowMs`, preserving local wall-clock hour & minute.
 */
export function computeNextRepeatTargetMs(
  currentTargetMs: number,
  repeat: AlarmRepeat,
  nowMs = Date.now(),
): number {
  if (repeat === 'once') return currentTargetMs;
  const d = new Date(currentTargetMs);
  const hour = d.getHours();
  const minute = d.getMinutes();

  for (let i = 0; i < 14; i++) {
    d.setDate(d.getDate() + 1);
    d.setHours(hour, minute, 0, 0);
    const dayOfWeek = d.getDay(); // 0=Sun, 6=Sat
    if (d.getTime() <= nowMs) continue;
    if (repeat === 'daily') return d.getTime();
    if (repeat === 'weekdays' && dayOfWeek >= 1 && dayOfWeek <= 5) {
      return d.getTime();
    }
  }
  return currentTargetMs + 24 * 60 * 60_000;
}

export function isExamAlarmAtOrPastStart(alarm: AlarmRecord, nowMs: number): boolean {
  return alarm.sourceType === 'exam' && !alarm.isTest && nowMs >= alarm.targetAtMs;
}

export function getEffectiveAlarmTriggerMs(alarm: AlarmRecord): number {
  return alarm.snoozedUntilMs ?? alarm.triggerAtMs;
}

export function getNextDueAlarm(alarms: AlarmRecord[], nowMs: number): AlarmRecord | undefined {
  return alarms
    .filter(
      (a) =>
        a.enabled &&
        (WAKE_ALARM_AVAILABLE || a.sourceType !== 'wake' || !!a.isTest) &&
        !a.dismissedAtMs &&
        !isExamAlarmAtOrPastStart(a, nowMs) &&
        getEffectiveAlarmTriggerMs(a) <= nowMs,
    )
    .sort((a, b) => getEffectiveAlarmTriggerMs(a) - getEffectiveAlarmTriggerMs(b))[0];
}

export function buildNoticeExamAlarms(
  rows: Array<{ id: string; course: string; date: string; time?: string; room?: string }>,
  leadMinutes: number | number[],
  nowMs = Date.now(),
): AlarmRecord[] {
  const leads = normalizeLeadMinutes(leadMinutes);
  const result: AlarmRecord[] = [];
  for (const r of rows) {
    if (!r.course.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(r.date.trim())) continue;
    const targetAtMs = parseNoticeDateTimeMs(r.date, r.time);
    const room = cleanOptionalRoom(r.room);
    for (const lead of leads) {
      result.push({
        id: `exam:${r.id}:${lead}`,
        sourceType: 'exam' as const,
        title: r.course.trim(),
        ...(room ? { room } : {}),
        targetAtMs,
        leadMinutes: lead as AlarmLeadMinutes,
        triggerAtMs: computeAlarmTriggerMs(targetAtMs, lead, 'exam'),
        repeat: 'once' as const,
        enabled: targetAtMs > nowMs,
        createdAtMs: nowMs,
      });
    }
  }
  return result;
}

function readStoredAlarms(): AlarmRecord[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(ALARM_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is AlarmRecord =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as AlarmRecord).id === 'string' &&
          typeof (item as AlarmRecord).title === 'string' &&
          typeof (item as AlarmRecord).targetAtMs === 'number' &&
          typeof (item as AlarmRecord).triggerAtMs === 'number',
      )
      .map((item) => {
        const room = cleanOptionalRoom(item.room);
        const repeat: AlarmRepeat =
          item.repeat === 'daily' || item.repeat === 'weekdays' ? item.repeat : 'once';
        return {
          ...item,
          room,
          repeat,
        };
      });
  } catch {
    return [];
  }
}

function writeStoredAlarms(alarms: AlarmRecord[]) {
  try {
    if (typeof window === 'undefined') return;
    const persistent = alarms.filter((a) => !a.isTest);
    window.localStorage.setItem(ALARM_STORAGE_KEY, JSON.stringify(persistent));
  } catch {
    // Ignore storage quota / private mode failures gracefully
  }
}

type AudioContextCtor = typeof AudioContext;

function getAudioContextClass(): AudioContextCtor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return w.AudioContext || w.webkitAudioContext;
}

class LoudAlarmPlayer {
  private ctx: AudioContext | null = null;
  private loopId: number | null = null;
  private vibrateId: number | null = null;

  public prime() {
    const Ctor = getAudioContextClass();
    if (!Ctor) return;
    try {
      if (!this.ctx) {
        this.ctx = new Ctor();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
    } catch {
      // Ignore audio errors
    }
  }

  private playChimeBurst() {
    this.prime();
    const ctx = this.ctx;
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const pattern = [
        { offset: 0, freq: 880, dur: 0.16, peak: 0.65 },
        { offset: 0.2, freq: 1174.66, dur: 0.16, peak: 0.72 },
        { offset: 0.4, freq: 880, dur: 0.16, peak: 0.65 },
        { offset: 0.6, freq: 1318.51, dur: 0.26, peak: 0.75 },
      ];

      for (const note of pattern) {
        const oscMain = ctx.createOscillator();
        const oscSub = ctx.createOscillator();
        const gain = ctx.createGain();

        oscMain.type = 'triangle';
        oscMain.frequency.setValueAtTime(note.freq, now + note.offset);

        oscSub.type = 'sine';
        oscSub.frequency.setValueAtTime(note.freq * 0.5, now + note.offset);

        gain.gain.setValueAtTime(0.001, now + note.offset);
        gain.gain.exponentialRampToValueAtTime(note.peak, now + note.offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + note.offset + note.dur);

        oscMain.connect(gain);
        oscSub.connect(gain);
        gain.connect(ctx.destination);

        oscMain.start(now + note.offset);
        oscSub.start(now + note.offset);
        oscMain.stop(now + note.offset + note.dur + 0.02);
        oscSub.stop(now + note.offset + note.dur + 0.02);
      }
    } catch {
      // Ignore playback errors
    }
  }

  private triggerVibration() {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([550, 180, 550, 180, 750]);
      }
    } catch {
      // Ignore unsupported vibrate environments
    }
  }

  public start() {
    this.stop();
    this.playChimeBurst();
    this.triggerVibration();
    if (typeof window !== 'undefined') {
      this.loopId = window.setInterval(() => {
        this.playChimeBurst();
      }, 1250);
      this.vibrateId = window.setInterval(() => {
        this.triggerVibration();
      }, 2400);
    }
  }

  public stop() {
    if (this.loopId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.loopId);
      this.loopId = null;
    }
    if (this.vibrateId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.vibrateId);
      this.vibrateId = null;
    }
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(0);
      }
    } catch {
      // Ignore
    }
  }
}

interface AlarmContextValue {
  alarms: AlarmRecord[];
  activeAlarm: AlarmRecord | null;
  defaultReminderLeads: number[];
  setDefaultReminderLeads: (leads: number[]) => void;
  getAlarm: (id: string) => AlarmRecord | undefined;
  getAlarmsByPrefix: (prefix: string) => AlarmRecord[];
  upsertAlarm: (
    input: Omit<AlarmRecord, 'triggerAtMs' | 'createdAtMs'> & {
      triggerAtMs?: number;
      createdAtMs?: number;
    },
  ) => AlarmRecord;
  upsertAlarms: (items: AlarmRecord[]) => void;
  toggleAlarmEnabled: (id: string) => void;
  toggleAlarmsByPrefix: (prefix: string) => void;
  removeAlarm: (id: string) => void;
  removeAlarmsByPrefix: (prefix: string) => void;
  snoozeActiveAlarm: (minutes: 5 | 10) => void;
  dismissActiveAlarm: () => void;
  triggerTestAlarm: (isBn?: boolean) => void;
  primeAudio: () => void;
}

const AlarmContext = createContext<AlarmContextValue | undefined>(undefined);

export function AlarmProvider({ children }: { children: React.ReactNode }) {
  const [alarms, setAlarms] = useState<AlarmRecord[]>(readStoredAlarms);
  const [defaultReminderLeads, setDefaultReminderLeadsState] = useState<number[]>(
    readDefaultReminderLeads,
  );
  const [activeAlarm, setActiveAlarm] = useState<AlarmRecord | null>(null);
  const playerRef = useRef<LoudAlarmPlayer | null>(null);

  if (!playerRef.current) {
    playerRef.current = new LoudAlarmPlayer();
  }

  useEffect(() => {
    writeStoredAlarms(alarms);
  }, [alarms]);

  // Sync alarms to Firestore (diff-based, fire-and-forget) so the server
  // push-cron can send reminders when the app is closed. Local behaviour
  // is unchanged; sync never writes back into local state.
  const [authUid, setAuthUid] = useState<string | null>(null);
  const syncedRef = useRef<{ uid: string | null; snapshot: Map<string, string>; reconciled: boolean }>({
    uid: null,
    snapshot: new Map(),
    reconciled: false,
  });

  useEffect(() => onAuthStateChanged(auth, (user) => setAuthUid(user?.uid ?? null)), []);

  useEffect(() => {
    if (!authUid) return;
    const state = syncedRef.current;
    if (state.uid !== authUid) {
      state.uid = authUid;
      state.snapshot = new Map();
      state.reconciled = false;
    }
    const current = new Map<string, string>();
    for (const alarm of alarms) {
      if (alarm.isTest) continue;
      current.set(alarm.id, JSON.stringify(toAlarmInput(alarm)));
    }
    // Upsert new/changed (includes all existing alarms on first sync).
    for (const [id, json] of current) {
      if (state.snapshot.get(id) !== json) {
        state.snapshot.set(id, json);
        upsertAlarmRecord(id, JSON.parse(json) as AlarmInput).catch(() => undefined);
      }
    }
    // Delete removed.
    for (const id of Array.from(state.snapshot.keys())) {
      if (!current.has(id)) {
        state.snapshot.delete(id);
        deleteAlarmRecord(id).catch(() => undefined);
      }
    }
    // Once per sign-in: remove stale Firestore alarms no longer present locally.
    if (!state.reconciled) {
      state.reconciled = true;
      const localIds = new Set(current.keys());
      listAlarms(200)
        .then((remote) => {
          for (const doc of remote) {
            if (!localIds.has(doc.id)) deleteAlarmRecord(doc.id).catch(() => undefined);
          }
        })
        .catch(() => undefined);
    }
  }, [alarms, authUid]);


  useEffect(() => {
    return () => {
      playerRef.current?.stop();
    };
  }, []);

  const primeAudio = useCallback(() => {
    playerRef.current?.prime();
  }, []);

  const fireBrowserNotificationIfPermitted = useCallback((alarm: AlarmRecord) => {
    try {
      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        window.Notification.permission === 'granted'
      ) {
        const roomSuffix = alarm.room ? ` · ${alarm.room}` : '';
        new window.Notification(`সময়মতো Alarm: ${alarm.title}`, {
          body: `${new Date(alarm.targetAtMs).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })}${roomSuffix}`,
          icon: '/icons/icon-192.png',
          tag: `shomoymoto-alarm-${alarm.id}`,
        });
      }
    } catch {
      // Notification API optional
    }
  }, []);

  // Poll every 2.5s while app is open/installed:
  // 1) Silence any active exam alarm immediately once the exam starts
  // 2) Auto-disable past-start exam alarms so they never ring during exams
  // 3) Fire next due alarm
  useEffect(() => {
    const checkDue = () => {
      const now = Date.now();

      if (activeAlarm && isExamAlarmAtOrPastStart(activeAlarm, now)) {
        playerRef.current?.stop();
        setAlarms((prev) =>
          prev.map((a) =>
            a.id === activeAlarm.id
              ? { ...a, enabled: false, dismissedAtMs: now, snoozedUntilMs: undefined }
              : a,
          ),
        );
        setActiveAlarm(null);
        return;
      }

      if (activeAlarm) return;

      const hasExpiredExam = alarms.some((a) => a.enabled && isExamAlarmAtOrPastStart(a, now));
      if (hasExpiredExam) {
        setAlarms((prev) =>
          prev.map((a) =>
            a.enabled && isExamAlarmAtOrPastStart(a, now)
              ? { ...a, enabled: false, dismissedAtMs: now, snoozedUntilMs: undefined }
              : a,
          ),
        );
      }

      const due = getNextDueAlarm(alarms, now);
      if (due) {
        setActiveAlarm(due);
        playerRef.current?.start();
        fireBrowserNotificationIfPermitted(due);
      }
    };

    checkDue();
    const timer = window.setInterval(checkDue, 2500);
    return () => window.clearInterval(timer);
  }, [alarms, activeAlarm, fireBrowserNotificationIfPermitted]);

  const upsertAlarm = useCallback(
    (
      input: Omit<AlarmRecord, 'triggerAtMs' | 'createdAtMs'> & {
        triggerAtMs?: number;
        createdAtMs?: number;
      },
    ): AlarmRecord => {
      playerRef.current?.prime();
      const now = Date.now();
      const room = cleanOptionalRoom(input.room);
      const effectiveLead =
        input.sourceType === 'exam' ? clampExamLeadMinutes(input.leadMinutes) : input.leadMinutes;
      const repeat: AlarmRepeat =
        input.sourceType === 'wake' &&
        (input.repeat === 'daily' || input.repeat === 'weekdays')
          ? input.repeat
          : 'once';
      const triggerAtMs =
        input.triggerAtMs ?? computeAlarmTriggerMs(input.targetAtMs, effectiveLead, input.sourceType);

      const record: AlarmRecord = {
        ...input,
        enabled: input.enabled && (WAKE_ALARM_AVAILABLE || input.sourceType !== 'wake' || !!input.isTest),
        room,
        repeat,
        leadMinutes: effectiveLead,
        triggerAtMs,
        createdAtMs: input.createdAtMs ?? now,
        snoozedUntilMs: undefined,
        dismissedAtMs: undefined,
      };
      setAlarms((prev) => {
        const filtered = prev.filter((a) => a.id !== record.id);
        return [record, ...filtered].sort(
          (a, b) => getEffectiveAlarmTriggerMs(a) - getEffectiveAlarmTriggerMs(b),
        );
      });
      return record;
    },
    [],
  );

  const upsertAlarms = useCallback((items: AlarmRecord[]) => {
    if (items.length === 0) return;
    playerRef.current?.prime();
    setAlarms((prev) => {
      const map = new Map(prev.map((a) => [a.id, a]));
      for (const item of items) {
        const room = cleanOptionalRoom(item.room);
        const lead =
          item.sourceType === 'exam' ? clampExamLeadMinutes(item.leadMinutes) : item.leadMinutes;
        const triggerAtMs = computeAlarmTriggerMs(item.targetAtMs, lead, item.sourceType);
        map.set(item.id, {
          ...item,
          enabled: item.enabled && (WAKE_ALARM_AVAILABLE || item.sourceType !== 'wake' || !!item.isTest),
          room,
          leadMinutes: lead,
          triggerAtMs,
          snoozedUntilMs: undefined,
          dismissedAtMs: undefined,
        });
      }
      return Array.from(map.values()).sort(
        (a, b) => getEffectiveAlarmTriggerMs(a) - getEffectiveAlarmTriggerMs(b),
      );
    });
  }, []);

  const setDefaultReminderLeads = useCallback((leads: number[]) => {
    const saved = writeDefaultReminderLeads(leads);
    setDefaultReminderLeadsState(saved);
  }, []);

  const getAlarm = useCallback((id: string) => alarms.find((a) => a.id === id), [alarms]);

  const getAlarmsByPrefix = useCallback(
    (prefix: string) => alarms.filter((a) => a.id === prefix || a.id.startsWith(`${prefix}:`)),
    [alarms],
  );

  const toggleAlarmEnabled = useCallback((id: string) => {
    playerRef.current?.prime();
    const now = Date.now();
    setAlarms((prev) =>
      prev.map((a) => {
        if (a.id !== id) return a;
        const nextEnabled = !a.enabled;
        if (!nextEnabled) {
          return { ...a, enabled: false };
        }
        // Re-enabling a repeating wake alarm rolls its next target to future if missed
        let nextTarget = a.targetAtMs;
        if ((a.repeat === 'daily' || a.repeat === 'weekdays') && nextTarget <= now) {
          nextTarget = computeNextRepeatTargetMs(nextTarget, a.repeat, now);
        }
        return {
          ...a,
          enabled: true,
          targetAtMs: nextTarget,
          triggerAtMs: computeAlarmTriggerMs(nextTarget, a.leadMinutes, a.sourceType),
          dismissedAtMs: undefined,
          snoozedUntilMs: undefined,
        };
      }),
    );
  }, []);

  const toggleAlarmsByPrefix = useCallback((prefix: string) => {
    playerRef.current?.prime();
    const now = Date.now();
    setAlarms((prev) => {
      const matching = prev.filter((a) => a.id === prefix || a.id.startsWith(`${prefix}:`));
      if (matching.length === 0) return prev;
      const anyEnabled = matching.some((a) => a.enabled);
      const nextEnabled = !anyEnabled;
      return prev.map((a) => {
        if (a.id !== prefix && !a.id.startsWith(`${prefix}:`)) return a;
        if (!nextEnabled) return { ...a, enabled: false };
        let nextTarget = a.targetAtMs;
        if ((a.repeat === 'daily' || a.repeat === 'weekdays') && nextTarget <= now) {
          nextTarget = computeNextRepeatTargetMs(nextTarget, a.repeat, now);
        }
        return {
          ...a,
          enabled: true,
          targetAtMs: nextTarget,
          triggerAtMs: computeAlarmTriggerMs(nextTarget, a.leadMinutes, a.sourceType),
          dismissedAtMs: undefined,
          snoozedUntilMs: undefined,
        };
      });
    });
  }, []);

  const removeAlarm = useCallback(
    (id: string) => {
      setAlarms((prev) => prev.filter((a) => a.id !== id));
      if (activeAlarm?.id === id) {
        playerRef.current?.stop();
        setActiveAlarm(null);
      }
    },
    [activeAlarm],
  );

  const removeAlarmsByPrefix = useCallback(
    (prefix: string) => {
      const isMatch = (id: string) => id === prefix || id.startsWith(`${prefix}:`);
      setAlarms((prev) => prev.filter((a) => !isMatch(a.id)));
      if (activeAlarm && isMatch(activeAlarm.id)) {
        playerRef.current?.stop();
        setActiveAlarm(null);
      }
    },
    [activeAlarm],
  );

  const snoozeActiveAlarm = useCallback(
    (minutes: 5 | 10) => {
      playerRef.current?.stop();
      if (!activeAlarm) return;
      const now = Date.now();
      const snoozeUntil = now + minutes * 60_000;

      // Never snooze an exam alarm at or past exam start time
      if (activeAlarm.sourceType === 'exam' && snoozeUntil >= activeAlarm.targetAtMs) {
        setAlarms((prev) =>
          prev.map((a) =>
            a.id === activeAlarm.id
              ? { ...a, dismissedAtMs: now, enabled: false, snoozedUntilMs: undefined }
              : a,
          ),
        );
        setActiveAlarm(null);
        return;
      }

      if (activeAlarm.isTest) {
        setAlarms((prev) => [
          {
            ...activeAlarm,
            snoozedUntilMs: snoozeUntil,
            dismissedAtMs: undefined,
          },
          ...prev.filter((a) => a.id !== activeAlarm.id),
        ]);
      } else {
        setAlarms((prev) =>
          prev.map((a) =>
            a.id === activeAlarm.id
              ? { ...a, snoozedUntilMs: snoozeUntil, dismissedAtMs: undefined, enabled: true }
              : a,
          ),
        );
      }
      setActiveAlarm(null);
    },
    [activeAlarm],
  );

  const dismissActiveAlarm = useCallback(() => {
    playerRef.current?.stop();
    if (!activeAlarm) return;
    if (activeAlarm.isTest) {
      setAlarms((prev) => prev.filter((a) => a.id !== activeAlarm.id));
    } else {
      const now = Date.now();
      const repeat = activeAlarm.repeat || 'once';
      if (repeat === 'daily' || repeat === 'weekdays') {
        const nextTarget = computeNextRepeatTargetMs(activeAlarm.targetAtMs, repeat, now);
        const nextTrigger = computeAlarmTriggerMs(
          nextTarget,
          activeAlarm.leadMinutes,
          activeAlarm.sourceType,
        );
        setAlarms((prev) =>
          prev.map((a) =>
            a.id === activeAlarm.id
              ? {
                  ...a,
                  targetAtMs: nextTarget,
                  triggerAtMs: nextTrigger,
                  enabled: true,
                  dismissedAtMs: undefined,
                  snoozedUntilMs: undefined,
                }
              : a,
          ),
        );
      } else {
        setAlarms((prev) =>
          prev.map((a) =>
            a.id === activeAlarm.id
              ? { ...a, dismissedAtMs: now, enabled: false, snoozedUntilMs: undefined }
              : a,
          ),
        );
      }
    }
    setActiveAlarm(null);
  }, [activeAlarm]);

  const triggerTestAlarm = useCallback((isBn = false) => {
    const now = Date.now();
    const testAlarm: AlarmRecord = {
      id: `test:${now}`,
      sourceType: 'wake',
      title: isBn ? 'নমুনা ওয়েক-আপ অ্যালার্ম' : 'Sample Wake-Up Alarm',
      targetAtMs: now,
      leadMinutes: 0,
      triggerAtMs: now,
      repeat: 'once',
      enabled: true,
      createdAtMs: now,
      isTest: true,
    };
    setActiveAlarm(testAlarm);
    playerRef.current?.start();
  }, []);

  const value = useMemo<AlarmContextValue>(
    () => ({
      alarms,
      activeAlarm,
      defaultReminderLeads,
      setDefaultReminderLeads,
      getAlarm,
      getAlarmsByPrefix,
      upsertAlarm,
      upsertAlarms,
      toggleAlarmEnabled,
      toggleAlarmsByPrefix,
      removeAlarm,
      removeAlarmsByPrefix,
      snoozeActiveAlarm,
      dismissActiveAlarm,
      triggerTestAlarm,
      primeAudio,
    }),
    [
      alarms,
      activeAlarm,
      defaultReminderLeads,
      setDefaultReminderLeads,
      getAlarm,
      getAlarmsByPrefix,
      upsertAlarm,
      upsertAlarms,
      toggleAlarmEnabled,
      toggleAlarmsByPrefix,
      removeAlarm,
      removeAlarmsByPrefix,
      snoozeActiveAlarm,
      dismissActiveAlarm,
      triggerTestAlarm,
      primeAudio,
    ],
  );

  return (
    <AlarmContext.Provider value={value}>
      {children}
      <FullScreenAlarmOverlay />
    </AlarmContext.Provider>
  );
}

export function useAlarms(): AlarmContextValue {
  const ctx = useContext(AlarmContext);
  if (!ctx) throw new Error('useAlarms must be used inside AlarmProvider');
  return ctx;
}

export function FullScreenAlarmOverlay() {
  const { language } = usePreferences();
  const isBn = language === 'bn';
  const { activeAlarm, snoozeActiveAlarm, dismissActiveAlarm } = useAlarms();

  if (!activeAlarm || typeof document === 'undefined') return null;

  const sourceLabel =
    activeAlarm.sourceType === 'exam'
      ? isBn
        ? 'পরীক্ষার আগে অ্যালার্ম'
        : 'Exam Reminder Alarm'
      : activeAlarm.sourceType === 'wake'
        ? isBn
          ? 'ওয়েক-আপ অ্যালার্ম'
          : 'Wake-Up Alarm'
        : activeAlarm.sourceType === 'event'
          ? isBn
            ? 'ক্যালেন্ডার অ্যালার্ম'
            : 'Event Alarm'
          : isBn
            ? 'টাস্ক অ্যালার্ম'
            : 'Task Alarm';

  const targetTimeLabel = new Date(activeAlarm.targetAtMs).toLocaleString(
    isBn ? 'bn-BD' : 'en-US',
    {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    },
  );

  const cleanRoom = cleanOptionalRoom(activeAlarm.room);
  const now = Date.now();
  const canSnooze5 =
    activeAlarm.sourceType !== 'exam' || now + 5 * 60_000 < activeAlarm.targetAtMs;
  const canSnooze10 =
    activeAlarm.sourceType !== 'exam' || now + 10 * 60_000 < activeAlarm.targetAtMs;

  return createPortal(
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="shomoymoto-alarm-title"
      className="sm-backdrop-fade fixed inset-0 z-[100] flex items-center justify-center bg-[#050D1A]/95 p-4 text-white backdrop-blur-xl sm:p-6"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-80 w-80 rounded-full bg-[#1E88E5]/25 blur-3xl sm:h-[420px] sm:w-[420px]"
      />

      <div className="sm-modal-spring relative flex w-full max-w-md flex-col items-center rounded-[36px_28px_36px_28px] border border-[#29B6F6]/45 bg-gradient-to-b from-[#0C1B2E] via-[#081526] to-[#050D1A] px-6 py-8 text-center shadow-[0_28px_90px_-16px_rgba(30,136,229,0.55)] sm:px-8 sm:py-10">
        <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-brand-gradient shadow-[0_0_48px_rgba(41,182,246,0.65)]">
          <span
            aria-hidden="true"
            className="absolute inset-0 animate-ping rounded-full bg-[#29B6F6]/40"
          />
          <AlarmClock className="relative h-11 w-11 animate-bounce text-white" aria-hidden="true" />
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#29B6F6]/45 bg-[#1E88E5]/20 px-4 py-1 text-[12px] font-bold tracking-wide text-[#7DD3FC]">
            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            {sourceLabel}
          </span>
          {activeAlarm.repeat && activeAlarm.repeat !== 'once' && (
            <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[12px] font-semibold text-[#C7DEEE]">
              <Repeat className="h-3 w-3" aria-hidden="true" />
              {formatAlarmRepeatLabel(activeAlarm.repeat, isBn)}
            </span>
          )}
        </div>

        <h2
          id="shomoymoto-alarm-title"
          className="mt-4 break-words [overflow-wrap:anywhere] text-[24px] leading-[1.25] font-extrabold text-white sm:text-[28px]"
        >
          {activeAlarm.title}
        </h2>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[14px] font-semibold text-[#C7DEEE]">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/8 px-3.5 py-1.5">
            <CalendarClock className="h-4 w-4 text-[#29B6F6]" aria-hidden="true" />
            {targetTimeLabel}
          </span>
          {cleanRoom && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/8 px-3.5 py-1.5">
              <MapPin className="h-4 w-4 text-[#29B6F6]" aria-hidden="true" />
              {cleanRoom}
            </span>
          )}
        </div>

        {activeAlarm.sourceType === 'exam' && (
          <p className="mt-3 text-[12px] text-[#9FB3C8]">
            {isBn
              ? 'পরীক্ষা শুরু হলে এই অ্যালার্ম নিজে থেকেই চুপ হয়ে যাবে।'
              : 'Auto-silences the moment your exam begins.'}
          </p>
        )}

        {(canSnooze5 || canSnooze10) && (
          <div className="mt-8 grid w-full grid-cols-2 gap-3">
            {canSnooze5 && (
              <button
                type="button"
                onClick={() => snoozeActiveAlarm(5)}
                className="min-h-[48px] rounded-full border border-[#29B6F6]/40 bg-white/8 px-4 py-3 text-[14px] font-semibold text-white transition-transform hover:bg-white/15 active:scale-95"
              >
                {isBn ? '৫ মি স্নুজ' : 'Snooze 5 min'}
              </button>
            )}
            {canSnooze10 && (
              <button
                type="button"
                onClick={() => snoozeActiveAlarm(10)}
                className="min-h-[48px] rounded-full border border-[#29B6F6]/40 bg-white/8 px-4 py-3 text-[14px] font-semibold text-white transition-transform hover:bg-white/15 active:scale-95"
              >
                {isBn ? '১০ মি স্নুজ' : 'Snooze 10 min'}
              </button>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={dismissActiveAlarm}
          className="bg-brand-gradient mt-4 flex min-h-[54px] w-full items-center justify-center rounded-full px-6 py-3.5 text-[16px] font-bold text-white shadow-[0_14px_34px_-10px_rgba(41,182,246,0.75)] transition-transform hover:brightness-105 active:scale-95"
        >
          {isBn ? 'অ্যালার্ম বন্ধ করুন' : 'Dismiss'}
        </button>
      </div>
    </div>,
    document.body,
  );
}

/**
 * Reusable Settings / Notifications Alarm section with quick link to the full
 * Alarms page, test button, active alarms list, and honest silent-mode explanation.
 */
export function AlarmSettingsCard() {
  const { language } = usePreferences();
  const isBn = language === 'bn';
  const { pushToast } = useToast();
  const location = useLocation();
  const {
    alarms,
    defaultReminderLeads,
    setDefaultReminderLeads,
    toggleAlarmEnabled,
    removeAlarm,
    triggerTestAlarm,
  } = useAlarms();

  const alarmsPagePath = '/app/alarms';
  const visibleAlarms = alarms.filter((a) => !a.isTest && (WAKE_ALARM_AVAILABLE || a.sourceType !== 'wake'));

  return (
    <div className="surface-card wave-card-alt border border-[#DCE6EF] bg-[#FFFFFF] p-6 dark:border-[#1B3350] dark:bg-[#0C1B2E]">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-gradient text-white shadow-[0_6px_18px_-4px_rgba(30,136,229,0.45)]">
            <AlarmClock className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-[18px] leading-[24px] font-semibold text-[#102A43] dark:text-[#FFFFFF]">
              {isBn ? 'পরীক্ষা ও টাস্ক অ্যালার্ম' : 'Exam & Task Alarms'}
            </h2>
            <p className="mt-1 text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
              {isBn
                ? 'ওয়েক-আপ অ্যালার্ম এখন unavailable। পরীক্ষা/টাস্ক অ্যালার্ম শুধু পরীক্ষার আগেই বাজবে।'
                : 'Wake-up alarm is currently unavailable. Exam alarms ring before your exam and stay silent when it starts.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to={alarmsPagePath}>
            <Button variant="secondary" size="sm">
              <span>{isBn ? 'অ্যালার্ম পেজ' : 'Open Alarms'}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </Link>
          <Button variant="lime" size="sm" onClick={() => triggerTestAlarm(isBn)}>
            <Volume2 className="h-4 w-4" aria-hidden="true" />
            {isBn ? 'অ্যালার্ম পরীক্ষা' : 'Test alarm'}
          </Button>
        </div>
      </div>

      {/* Default Reminder Offsets */}
      <div className="mt-5 rounded-[22px] border border-[#DCE6EF] bg-[#F4F7FA]/75 p-4 dark:border-[#1B3350] dark:bg-[#050D1A]/75">
        <ReminderOptionsSelector
          selectedMinutes={defaultReminderLeads}
          onChange={setDefaultReminderLeads}
          isBn={isBn}
          label={
            isBn
              ? 'ডিফল্ট পরীক্ষা ও টাস্ক রিমাইন্ডার সময় (একাধিক বেছে নিতে পারবেন)'
              : 'Default exam & task reminder times (select multiple)'
          }
          showGoogleCalendarNote
        />
      </div>

      {/* Honest limitation note in simple user words */}
      <div className="mt-4 rounded-[22px] border border-[#DCE6EF] bg-[#F4F7FA] p-4 text-[13px] leading-[1.55] text-[#334E68] dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-[#C7DEEE]">
        <p className="font-semibold text-[#102A43] dark:text-white">
          {isBn ? 'গুরুত্বপূর্ণ তথ্য:' : 'Good to know:'}
        </p>
        <p className="mt-1">
          {isBn
            ? 'সময়মতো খোলা বা ফোনে ইনস্টল করা থাকলে অ্যালার্মের শব্দ ও ভাইব্রেশন বাজবে। ফোন Silent বা Do Not Disturb মোডে থাকলে অথবা অ্যাপ পুরোপুরি বন্ধ করে দিলে অ্যালার্মের শব্দ নাও বাজতে পারে — তাই ব্যাকআপ হিসেবে Google Calendar ও অ্যাপ নোটিফিকেশন চালু রাখুন।'
            : 'Alarm sound and vibration work while সময়মতো is open or running as an installed app. Your phone Silent or Do Not Disturb mode, or completely closing the app, may stop alarm sound — so keep Google Calendar and App Notifications enabled alongside alarms.'}
        </p>
      </div>

      {/* Scheduled Alarms List */}
      <div className="mt-5">
        <p className="text-[13px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
          {isBn
            ? `নির্ধারিত অ্যালার্ম (${visibleAlarms.length})`
            : `Scheduled alarms (${visibleAlarms.length})`}
        </p>

        {visibleAlarms.length === 0 ? (
          <p className="mt-2 rounded-[20px] border border-dashed border-[#DCE6EF] px-4 py-4 text-[13px] text-[#5B7186] dark:border-[#1B3350] dark:text-[#9FB3C8]">
            {isBn
              ? 'এখনো কোনো অ্যালার্ম সেট করা হয়নি। অ্যালার্ম পেজ থেকে বা সহপাঠীকে বলে সহজেই অ্যালার্ম সেট করুন।'
              : 'No alarms scheduled yet. Open Alarms or tell Shohopathi (e.g. "Set an alarm for 9 AM tomorrow") to set one.'}
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-[#DCE6EF] rounded-[22px] border border-[#DCE6EF] bg-[#F4F7FA]/60 dark:divide-[#1B3350] dark:border-[#1B3350] dark:bg-[#050D1A]/60">
            {visibleAlarms.map((alarm) => {
              const room = cleanOptionalRoom(alarm.room);
              const triggerLabel = new Date(getEffectiveAlarmTriggerMs(alarm)).toLocaleString(
                isBn ? 'bn-BD' : 'en-US',
                { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' },
              );
              return (
                <li
                  key={alarm.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-[14px] font-semibold text-[#102A43] dark:text-white">
                        {alarm.title}
                      </p>
                      {alarm.repeat && alarm.repeat !== 'once' && (
                        <span className="rounded-full bg-[#1E88E5]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#1565C0] dark:bg-[#29B6F6]/15 dark:text-[#7DD3FC]">
                          {formatAlarmRepeatLabel(alarm.repeat, isBn)}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[12px] text-[#5B7186] dark:text-[#9FB3C8]">
                      {triggerLabel}
                      {alarm.leadMinutes > 0
                        ? ` · ${formatReminderOffsetLabel(alarm.leadMinutes, isBn)}`
                        : ''}
                      {room ? ` · ${room}` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        toggleAlarmEnabled(alarm.id);
                        pushToast(
                          alarm.enabled
                            ? isBn
                              ? 'অ্যালার্ম বন্ধ করা হয়েছে।'
                              : 'Alarm paused.'
                            : isBn
                              ? 'অ্যালার্ম চালু হয়েছে।'
                              : 'Alarm enabled.',
                          'info',
                        );
                      }}
                      aria-label={alarm.enabled ? 'Turn off alarm' : 'Turn on alarm'}
                      className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold transition-colors ${
                        alarm.enabled
                          ? 'border-transparent bg-brand-gradient text-white'
                          : 'border-[#DCE6EF] bg-white text-[#5B7186] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#9FB3C8]'
                      }`}
                    >
                      {alarm.enabled ? (
                        <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{alarm.enabled ? (isBn ? 'চালু' : 'On') : isBn ? 'বন্ধ' : 'Off'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        removeAlarm(alarm.id);
                        pushToast(isBn ? 'অ্যালার্ম মুছে ফেলা হয়েছে।' : 'Alarm removed.', 'info');
                      }}
                      aria-label={`Remove alarm for ${alarm.title}`}
                      className="flex h-9 w-9 items-center justify-center rounded-full text-[#5B7186] hover:bg-[#1E88E5]/10 hover:text-[#102A43] dark:text-[#9FB3C8] dark:hover:bg-white/10 dark:hover:text-white"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
