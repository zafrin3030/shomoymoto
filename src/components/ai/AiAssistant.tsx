import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  AlarmClock,
  ArrowUp,
  CalendarPlus,
  Camera,
  Check,
  Clock,
  ExternalLink,
  ListChecks,
  Maximize2,
  Minimize2,
  RotateCcw,
  Send,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { usePreferences, useToast } from '../../app/providers';
import { resolveShohopathiReply } from '../../data/shohopathiFaq';
import { auth } from '../../lib/firebase';
import {
  isDeadlineCheckQuery,
  isScheduleQuery,
  isTodayPlanQuery,
  parseNaturalTaskPhrase,
  type ParsedTaskDraft,
} from '../../lib/taskParser';
import {
  askShohopathiServer,
  fetchRealDeadlinesReply,
  fetchRealScheduleReply,
  fetchRealTodayPlanReply,
  saveTaskDraftToFirestore,
} from '../../lib/shohopathiData';
import { uploadPhoto, validatePhotoFile } from '../../lib/photoUpload';
import {
  DriveRequiredDialog,
  isDocumentFile,
  useDocumentUploadGuard,
} from '../ui/DriveRequiredDialog';

interface NoticeExamRow {
  id: string;
  course: string;
  date: string;
  time: string;
  room: string;
}
import {
  ALARM_REPEAT_OPTIONS,
  ReminderOptionsSelector,
  buildNoticeExamAlarms,
  parseLocalDateTimeInput,
  useAlarms,
  type AlarmRepeat,
} from '../../lib/alarms';
import { parseWakeAlarmPhrase, type ParsedWakeAlarm } from '../../lib/alarmParser';
import { Button, ButtonArrowCircle, Input } from '../ui/Primitives';
import { SurfaceCard } from '../ui/PageSystem';

/**
 * Cute soft round blue–cyan Coco-style mascot avatar for সহপাঠী:
 * big round friendly eyes with white catchlights, small sweet smile,
 * pink blush cheeks, tiny two-leaf sprout on head, and seamless soft glow.
 */
export function ShohopathiAvatar({
  className = 'h-9 w-9',
  animated = true,
}: {
  className?: string;
  animated?: boolean;
}) {
  const uid = useId();
  const bodyGradId = `${uid}-body`;
  const haloGradId = `${uid}-halo`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`${className} ${animated ? 'sm-avatar-wiggle' : ''}`}
    >
      <defs>
        <radialGradient id={bodyGradId} cx="42%" cy="28%" r="68%">
          <stop offset="0%" stopColor="#B8EDFF" />
          <stop offset="52%" stopColor="#56CCFF" />
          <stop offset="100%" stopColor="#1E88E5" />
        </radialGradient>
        <radialGradient id={haloGradId} cx="50%" cy="46%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.52" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Soft ambient floor shadow */}
      <ellipse cx="32" cy="57.4" rx="13.5" ry="2.8" fill="#1E88E5" opacity="0.24" />

      <g className={animated ? 'sm-avatar-bob' : undefined}>
        {/* Tiny happy head sprout */}
        <g className={animated ? 'sm-avatar-sprout' : undefined}>
          <path
            d="M32 16.8 Q31.6 11.8 33.4 9.6"
            stroke="#10B981"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M32.4 11.4 C28.2 7.2 23.0 8.6 24.4 12.2 C25.5 14.8 30.2 14.2 32.4 11.4 Z"
            fill="#6EE7B7"
          />
          <path
            d="M32.8 10.6 C36.2 5.4 42.0 6.8 40.4 11.2 C39.1 14.4 34.6 13.5 32.8 10.6 Z"
            fill="#A7F3D0"
          />
        </g>

        {/* Cute soft stubby paws */}
        <ellipse
          cx="11.4"
          cy="39.8"
          rx="4.2"
          ry="3.1"
          transform="rotate(-24 11.4 39.8)"
          fill="#38BDF8"
        />
        <ellipse
          cx="52.6"
          cy="37.2"
          rx="4.2"
          ry="3.1"
          transform="rotate(26 52.6 37.2)"
          fill="#38BDF8"
        />

        {/* Soft chubby round blue-cyan body */}
        <path
          d="M32 15.2 C46.4 15.2 53.6 23.8 53.6 36.8 C53.6 48.4 44.8 55.2 32 55.2 C19.2 55.2 10.4 48.4 10.4 36.8 C10.4 23.8 17.6 15.2 32 15.2 Z"
          fill={`url(#${bodyGradId})`}
        />

        {/* Gentle translucent inner highlight glow */}
        <ellipse cx="32" cy="36" rx="17" ry="14" fill={`url(#${haloGradId})`} />

        {/* Soft glossy forehead sheen */}
        <ellipse
          cx="24.6"
          cy="22.4"
          rx="7.2"
          ry="2.9"
          transform="rotate(-16 24.6 22.4)"
          fill="#FFFFFF"
          opacity="0.52"
        />
        <circle cx="34.4" cy="20.2" r="1.4" fill="#FFFFFF" opacity="0.48" />

        {/* Big round friendly eyes with glossy white catchlights & natural blink */}
        <g className={animated ? 'sm-avatar-eye' : undefined}>
          <circle cx="23.8" cy="35.4" r="4.1" fill="#0F2942" />
          <circle cx="22.3" cy="33.8" r="1.65" fill="#FFFFFF" />
          <circle cx="25.2" cy="36.9" r="0.75" fill="#FFFFFF" />
          <ellipse cx="23.8" cy="38.1" rx="1.6" ry="0.55" fill="#7DD3FC" opacity="0.55" />
        </g>

        <g className={animated ? 'sm-avatar-eye' : undefined}>
          <circle cx="40.2" cy="35.4" r="4.1" fill="#0F2942" />
          <circle cx="38.7" cy="33.8" r="1.65" fill="#FFFFFF" />
          <circle cx="41.6" cy="36.9" r="0.75" fill="#FFFFFF" />
          <ellipse cx="40.2" cy="38.1" rx="1.6" ry="0.55" fill="#7DD3FC" opacity="0.55" />
        </g>

        {/* Warm pink blush cheeks */}
        <ellipse cx="17.8" cy="40.2" rx="3.4" ry="2.1" fill="#FF7EA5" opacity="0.75" />
        <ellipse cx="46.2" cy="40.2" rx="3.4" ry="2.1" fill="#FF7EA5" opacity="0.75" />

        {/* Small sweet gentle smile */}
        <path
          d="M29.4 39.6 Q32 42.6 34.6 39.6"
          stroke="#0F2942"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

/**
 * Shared glowing circular badge containing the cute সহপাঠী mascot,
 * calibrated for crisp contrast in both light and dark modes.
 */
export function ShohopathiAvatarBadge({
  size = 'md',
  animated = true,
}: {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  animated?: boolean;
}) {
  const sizes: Record<'xs' | 'sm' | 'md' | 'lg', { box: string; svg: string }> = {
    xs: { box: 'h-6 w-6', svg: 'h-5 w-5' },
    sm: { box: 'h-10 w-10', svg: 'h-8 w-8' },
    md: { box: 'h-11 w-11', svg: 'h-9 w-9' },
    lg: { box: 'h-12 w-12', svg: 'h-10 w-10' },
  };
  return (
    <span
      className={`sm-avatar-host inline-flex ${sizes[size].box} shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#FFFFFF] via-[#F0F9FF] to-[#D6F0FF] ring-1 ring-[#29B6F6]/45 shadow-[0_6px_18px_-4px_rgba(30,136,229,0.34)] dark:from-[#102846] dark:via-[#0C1F38] dark:to-[#071526] dark:ring-[#29B6F6]/50 dark:shadow-[0_6px_18px_-4px_rgba(41,182,246,0.42)]`}
    >
      <ShohopathiAvatar className={sizes[size].svg} animated={animated} />
    </span>
  );
}

export interface AiChatMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  includeNoticeTable?: boolean;
  alarmDraft?: ParsedWakeAlarm;
  alarmConfirmed?: boolean;
  taskDraft?: ParsedTaskDraft;
  taskReminders?: number[];
  taskStatus?: 'draft' | 'saving' | 'saved' | 'cancelled';
  taskError?: string;
  timestamp: string;
}

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Dhaka' });
}

/**
 * Shared wave-styled সহপাঠী (Shohopathi) panel.
 * Supports `public` mode (pre-login Q&A on landing/public pages) and
 * `workspace` mode (notice photo, daily plan, deadlines + Q&A).
 */
export function AiAssistantPanelContent({
  mode = 'workspace',
  compact = false,
  inPopover = false,
  externalNoticeTrigger = 0,
  uploadedFileName = '',
  uploadedPreviewUrl = null,
  onUploadedImage,
}: {
  mode?: 'public' | 'workspace';
  compact?: boolean;
  inPopover?: boolean;
  externalNoticeTrigger?: number;
  uploadedFileName?: string;
  uploadedPreviewUrl?: string | null;
  onUploadedImage?: (url: string, name: string) => void;
}) {
  const { language } = usePreferences();
  const isBn = language === 'bn';
  const { pushToast } = useToast();
  const docGuard = useDocumentUploadGuard();
  const { defaultReminderLeads, upsertAlarm, upsertAlarms, removeAlarmsByPrefix, primeAudio } = useAlarms();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const [inputText, setInputText] = useState('');
  const [isSendingAi, setIsSendingAi] = useState(false);
  const [rows, setRows] = useState<NoticeExamRow[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [enableExamAlarm, setEnableExamAlarm] = useState(true);
  const [examAlarmLeads, setExamAlarmLeads] = useState<number[]>(() => defaultReminderLeads);
  const buildWelcomeText = (bn: boolean, currentMode: 'public' | 'workspace') =>
    currentMode === 'public'
      ? bn
        ? 'আসসালামু আলাইকুম! আমি সহপাঠী। সময়মতো ব্যবহার, ফিচার, ফ্রি সুবিধা, চাকরির সার্কুলার বা খরচ লেখা নিয়ে যেকোনো প্রশ্ন বাংলায় করতে পারেন।'
        : 'Hi! I am Shohopathi. Ask me anything about সময়মতো — features, free access, verified official job sites, expenses, or Drive documents.'
      : bn
        ? 'আসসালামু আলাইকুম! আমি সহপাঠী। নোটিশের ছবি দিলে পরীক্ষার তারিখ ক্যালেন্ডারে সাজিয়ে দেব, অথবা আজকের পরিকল্পনা ও ডেডলাইন দেখে নেব।'
        : 'Hi! I am Shohopathi. Send a notice photo to organize exam dates into your calendar, plan today, or check deadlines.';

  const [messages, setMessages] = useState<AiChatMessage[]>(() => [
    {
      id: 'welcome',
      role: 'assistant',
      text: buildWelcomeText(isBn, mode),
      timestamp: nowTimeLabel(),
    },
  ]);

  // Keep welcome message synced when the user switches BN / EN
  useEffect(() => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === 'welcome' ? { ...m, text: buildWelcomeText(isBn, mode) } : m,
      ),
    );
  }, [isBn, mode]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isSendingAi]);

  // Allow parent full page to trigger a notice extraction message
  useEffect(() => {
    if (externalNoticeTrigger <= 0) return;
    setConfirmed(false);
    setMessages((prev) => [
      ...prev,
      {
        id: `u-ext-${externalNoticeTrigger}`,
        role: 'user',
        text: uploadedFileName
          ? isBn
            ? `ছবি আপলোড: ${uploadedFileName}`
            : `Uploaded notice: ${uploadedFileName}`
          : isBn
            ? 'নোটিশের ছবি দিন'
            : 'Upload notice photo',
        timestamp: nowTimeLabel(),
      },
      {
        id: `a-ext-${externalNoticeTrigger}`,
        role: 'assistant',
        text: isBn
          ? 'ছবি থেকে পরীক্ষার সূচি সাজানো হয়েছে। ক্যালেন্ডারে যোগ করার আগে তারিখ, সময় ও রুম যাচাই করুন।'
          : 'Exam rows prepared from your notice. Edit any field below and confirm to add them to your calendar.',
        includeNoticeTable: true,
        timestamp: nowTimeLabel(),
      },
    ]);
  }, [externalNoticeTrigger, uploadedFileName, isBn]);

  const sendMessage = async (rawText: string) => {
    const clean = rawText.normalize('NFC').trim();
    if (!clean || isSendingAi) return;

    const timeId = Date.now();
    const userMsg: AiChatMessage = {
      id: `u-${timeId}`,
      role: 'user',
      text: clean,
      timestamp: nowTimeLabel(),
    };
    setInputText('');

    // 0. Schedule question -> real tasks/exams/alarms, never feature list
    if (mode === 'workspace' && isScheduleQuery(clean)) {
      setMessages((prev) => [...prev, userMsg]);
      setIsSendingAi(true);
      try {
        const res = await fetchRealScheduleReply(isBn);
        setMessages((prev) => [...prev, { id: `a-${Date.now()}`, role: 'assistant', text: res.text, timestamp: nowTimeLabel() }]);
      } finally { setIsSendingAi(false); }
      return;
    }

    // 1. Today's plan (real Firestore tasks + exams in Asia/Dhaka)
    if (isTodayPlanQuery(clean)) {
      setMessages((prev) => [...prev, userMsg]);
      setIsSendingAi(true);
      try {
        const res = await fetchRealTodayPlanReply(isBn);
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: res.text,
            timestamp: nowTimeLabel(),
          },
        ]);
      } finally {
        setIsSendingAi(false);
      }
      return;
    }

    // 2. Deadlines / exams / alarms (real Firestore only)
    if (isDeadlineCheckQuery(clean)) {
      setMessages((prev) => [...prev, userMsg]);
      setIsSendingAi(true);
      try {
        const res = await fetchRealDeadlinesReply(isBn);
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: res.text,
            timestamp: nowTimeLabel(),
          },
        ]);
      } finally {
        setIsSendingAi(false);
      }
      return;
    }

    // 2b. Date correction for the last unconfirmed alarm draft ("27 tarik hbe")
    const correction = clean.match(/^(\d{1,2})\s*(tarik|tarikh|tarike|date)?\s*(hbe|hobe|koren|koro)?$/i);
    const lastAlarmMsg = [...messages].reverse().find((m) => m.alarmDraft && !m.alarmConfirmed);
    if (correction && lastAlarmMsg?.alarmDraft) {
      const day = Number(correction[1]);
      if (day >= 1 && day <= 31) {
        const base = new Date(`${lastAlarmMsg.alarmDraft.date}T${lastAlarmMsg.alarmDraft.time}:00`);
        base.setDate(day);
        if (base.getTime() <= Date.now()) base.setMonth(base.getMonth() + 1);
        const ymd = `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(base.getDate()).padStart(2, '0')}`;
        setMessages((prev) => [
          ...prev.map((m) => m.id === lastAlarmMsg.id && m.alarmDraft ? { ...m, alarmDraft: { ...m.alarmDraft, date: ymd } } : m),
          userMsg,
          { id: `a-${timeId + 1}`, role: 'assistant', text: isBn ? `ঠিক আছে, অ্যালার্মের তারিখ ${ymd} করে দিয়েছি। উপরের কার্ডে যাচাই করে নিশ্চিত করুন।` : `Done — alarm date changed to ${ymd}. Review the card above and confirm.`, timestamp: nowTimeLabel() },
        ]);
        return;
      }
    }

    // 3. Natural wake-up alarm phrase
    const parsedAlarm = parseWakeAlarmPhrase(clean, new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Dhaka' })), isBn);
    if (parsedAlarm) {
      // Wake-up alarm is currently unavailable — do not create a draft.
      setMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: `a-${timeId + 1}`,
          role: 'assistant',
          text: isBn
            ? 'ওয়েক-আপ অ্যালার্ম এখন unavailable। তবে টাস্ক বা পরীক্ষার রিমাইন্ডার সেট করতে পারি — বললেই করে দিচ্ছি।'
            : 'Wake-up alarm is currently unavailable. I can still set task or exam reminders for you.',
          timestamp: nowTimeLabel(),
        },
      ]);
      return;
    }

    // 4. Natural task statement (Bangla / Banglish / English)
    const parsedTask = parseNaturalTaskPhrase(clean, new Date());
    if (parsedTask.kind === 'clarify') {
      const clarifyText =
        parsedTask.missing === 'title'
          ? isBn
            ? 'কাজটির নাম কী হবে? যেমন: "আগামীকাল সকাল ৯টায় ডেটাবেজ অ্যাসাইনমেন্ট জমা"। '
            : 'What should the task title be? For example: "Tomorrow 9am database assignment submission".'
          : parsedTask.missing === 'date'
            ? isBn
              ? `"${parsedTask.partial.title}" কাজটির তারিখ কোন দিন? যেমন: আজ, আগামীকাল, বা YYYY-MM-DD।`
              : `Which date is "${parsedTask.partial.title}" due? For example: today, tomorrow, or YYYY-MM-DD.`
            : isBn
              ? `"${parsedTask.partial.title}" কাজটির সময় কখন? যেমন: সকাল ৯টা, বিকাল ৫টা, বা 17:00।`
              : `What time is "${parsedTask.partial.title}" due? For example: 9 AM, 5 PM, or 17:00.`;

      setMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: `a-${timeId + 1}`,
          role: 'assistant',
          text: clarifyText.trim(),
          timestamp: nowTimeLabel(),
        },
      ]);
      return;
    }

    if (parsedTask.kind === 'ready') {
      setMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: `a-${timeId + 1}`,
          role: 'assistant',
          text: isBn
            ? 'কাজের বিবরণ বুঝে নিয়েছি। নিচে যাচাই করে রিমাইন্ডার বেছে নিন এবং সংরক্ষণ করুন:'
            : 'I extracted the task details below. Review, pick your reminders, and confirm to save:',
          taskDraft: parsedTask.draft,
          taskReminders: [...defaultReminderLeads],
          taskStatus: 'draft',
          timestamp: nowTimeLabel(),
        },
      ]);
      return;
    }

    // 5. Offline deterministic FAQ match
    const faqReply = resolveShohopathiReply(clean, isBn);
    if (faqReply.matched) {
      if (faqReply.includeNoticeTable) setConfirmed(false);
      setMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: `a-${timeId + 1}`,
          role: 'assistant',
          text: faqReply.text,
          includeNoticeTable: faqReply.includeNoticeTable,
          timestamp: nowTimeLabel(),
        },
      ]);
      return;
    }

    // 6. Server-side Gemini Vercel Function (/api/shohopathi, honest fallback if unavailable)
    setMessages((prev) => [...prev, userMsg]);
    setIsSendingAi(true);
    try {
      const serverRes = await askShohopathiServer({
        message: clean,
        language: isBn ? 'bn' : 'en',
      });
      const replyText = serverRes.ok
        ? serverRes.reply
        : serverRes.reason === 'auth_required'
          ? isBn
            ? 'এই প্রশ্নের উত্তর দিতে অনুগ্রহ করে আগে যাচাইকৃত অ্যাকাউন্টে লগইন করুন।'
            : 'Please sign in with a verified account to ask Shohopathi AI.'
          : serverRes.reason === 'rate_limit'
            ? isBn
              ? 'এই মুহূর্তে সহপাঠীর এআই সেবার সীমা শেষ হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।'
              : "Shohopathi's AI service has reached its rate limit right now. Please try again in a moment."
            : isBn
              ? 'এই মুহূর্তে সহপাঠীর এআই সেবা চালু নেই (সার্ভার কী সেট করা হয়নি বা সংযোগ পাওয়া যায়নি)। আজকের পরিকল্পনা, ডেডলাইন, অ্যালার্ম বা কাজ যোগ করার সুবিধাগুলো এখনই ব্যবহার করতে পারেন।'
              : "Shohopathi's AI service is currently unavailable (server key not configured or unreachable). You can still check today's plan, deadlines, set alarms, or add tasks right here.";

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: replyText,
          timestamp: nowTimeLabel(),
        },
      ]);
    } finally {
      setIsSendingAi(false);
    }
  };

  const updateTaskDraft = (msgId: string, field: keyof ParsedTaskDraft, value: string) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId && m.taskDraft
          ? {
              ...m,
              taskError: undefined,
              taskDraft: { ...m.taskDraft, [field]: value },
            }
          : m,
      ),
    );
  };

  const updateTaskReminders = (msgId: string, minutes: number[]) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, taskReminders: minutes } : m)),
    );
  };

  const handleConfirmTaskDraft = async (msg: AiChatMessage) => {
    if (!msg.taskDraft || msg.taskStatus === 'saving' || msg.taskStatus === 'saved') return;
    if (!auth.currentUser) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msg.id
            ? {
                ...m,
                taskError: isBn
                  ? 'কাজ সংরক্ষণ করতে আগে লগইন করুন।'
                  : 'Please sign in before saving a task.',
              }
            : m,
        ),
      );
      return;
    }

    const title = msg.taskDraft.title.normalize('NFC').trim();
    if (!title || !msg.taskDraft.date || !msg.taskDraft.time) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msg.id
            ? {
                ...m,
                taskError: isBn
                  ? 'শিরোনাম, তারিখ ও সময় সবগুলো পূরণ করুন।'
                  : 'Please enter title, date, and time.',
              }
            : m,
        ),
      );
      return;
    }

    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, taskStatus: 'saving', taskError: undefined } : m)),
    );

    try {
      const reminders = msg.taskReminders ?? [];
      const { id, dueAt } = await saveTaskDraftToFirestore(
        { ...msg.taskDraft, title },
        reminders,
        isBn,
      );

      if (reminders.length > 0) {
        const dueMs = dueAt.getTime();
        const nowMs = Date.now();
        const preDueAlarms = reminders
          .filter((lead) => dueMs - lead * 60_000 > nowMs)
          .map((lead) => ({
            id: `task:${id}:${lead}`,
            sourceType: 'task' as const,
            title,
            targetAtMs: dueMs,
            leadMinutes: lead,
            triggerAtMs: dueMs - lead * 60_000,
            repeat: 'once' as const,
            enabled: true,
            createdAtMs: nowMs,
          }));
        if (preDueAlarms.length > 0) {
          upsertAlarms(preDueAlarms);
        }
      }

      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, taskStatus: 'saved' } : m)),
      );
      pushToast(
        isBn ? `কাজ সংরক্ষিত হয়েছে: ${title}` : `Task saved: ${title}`,
        'success',
      );
    } catch (err) {
      const errMsg =
        err instanceof Error && !err.message.trim().startsWith('{')
          ? err.message
          : isBn
            ? 'কাজ সংরক্ষণ করা যায়নি।'
            : 'Could not save task.';
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, taskStatus: 'draft', taskError: errMsg } : m)),
      );
    }
  };

  const handleCancelTaskDraft = (msgId: string) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId ? { ...m, taskStatus: 'cancelled', taskError: undefined } : m,
      ),
    );
  };

  const updateAlarmDraft = (msgId: string, field: keyof ParsedWakeAlarm, value: string) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId && m.alarmDraft
          ? {
              ...m,
              alarmConfirmed: false,
              alarmDraft: { ...m.alarmDraft, [field]: value },
            }
          : m,
      ),
    );
  };

  const handleConfirmWakeAlarm = (msg: AiChatMessage) => {
    if (!msg.alarmDraft) return;
    primeAudio();
    const draft = msg.alarmDraft;
    const targetAtMs = parseLocalDateTimeInput(draft.date, draft.time);
    const cleanLabel = draft.label.normalize('NFC').trim() || (isBn ? 'ওয়েক-আপ অ্যালার্ম' : 'Wake-up Alarm');

    upsertAlarm({
      id: `wake:${msg.id}`,
      sourceType: 'wake',
      title: cleanLabel,
      targetAtMs,
      leadMinutes: 0,
      repeat: draft.repeat,
      enabled: true,
    });

    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, alarmConfirmed: true } : m)),
    );
    pushToast(
      isBn
        ? `অ্যালার্ম সেট হয়েছে (${draft.date} · ${draft.time})।`
        : `Wake-up alarm set for ${draft.date} at ${draft.time}.`,
      'success',
    );
  };

  const processNoticePhotoFile = async (file: File) => {
    const validationErr = validatePhotoFile(file, isBn);
    if (validationErr) {
      pushToast(validationErr, 'info');
      return;
    }
    try {
      const uploaded = await uploadPhoto(file, 'notice_photo');
      onUploadedImage?.(uploaded.url, uploaded.fileName);
      setConfirmed(false);
      setMessages((prev) => [
        ...prev,
        {
          id: `u-img-${Date.now()}`,
          role: 'user',
          text: isBn ? `নোটিশ ছবি: ${uploaded.fileName}` : `Notice photo: ${uploaded.fileName}`,
          timestamp: nowTimeLabel(),
        },
        {
          id: `a-img-${Date.now() + 1}`,
          role: 'assistant',
          text: isBn
            ? 'ছবিটি লোড হয়েছে। নিচে পরীক্ষার তারিখ, সময় ও রুম যোগ করে ক্যালেন্ডারে নিশ্চিত করুন।'
            : 'Image received. Add or edit the exam rows below and confirm to save them to your calendar.',
          includeNoticeTable: true,
          timestamp: nowTimeLabel(),
        },
      ]);
    } catch {
      pushToast(
        isBn ? 'ছবিটি প্রক্রিয়া করা যায়নি।' : 'Could not process the image.',
        'error',
      );
    }
  };

  const handleIncomingAttachment = (file: File) => {
    // Non-image documents (PDF/DOCX/etc.) strictly require Google Drive — never saved locally
    if (isDocumentFile(file)) {
      if (!docGuard.requireDriveForDocument()) {
        return;
      }
      pushToast(
        isBn
          ? 'PDF ও ডকুমেন্ট আপলোড করতে ডকুমেন্টস পেজ ব্যবহার করুন — সেখানে ফাইলটি সরাসরি আপনার Google Drive-এ সংরক্ষিত হবে।'
          : 'Please upload PDFs and documents from the Documents page so they save directly to your Google Drive.',
        'info',
      );
      return;
    }
    void processNoticePhotoFile(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    handleIncomingAttachment(file);
  };

  const handlePanelDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
  };

  const handlePanelDrop = (e: React.DragEvent<HTMLDivElement>) => {
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    e.preventDefault();
    handleIncomingAttachment(file);
  };

  const handlePanelPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const file = e.clipboardData?.files?.[0];
    if (!file) return;
    e.preventDefault();
    handleIncomingAttachment(file);
  };

  const updateRow = (id: string, field: keyof NoticeExamRow, value: string) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: value } : r)));
  };

  const handleConfirmCalendar = () => {
    const validRows = rows.filter((r) => r.course.trim() && r.date.trim());
    if (validRows.length === 0) {
      pushToast(
        isBn
          ? 'অন্তত একটি বিষয়ের নাম ও তারিখ দিন।'
          : 'Please include at least one subject and exam date.',
        'info',
      );
      return;
    }

    for (const r of validRows) {
      removeAlarmsByPrefix(`exam:${r.id}`);
    }
    if (enableExamAlarm && examAlarmLeads.length > 0) {
      const scheduled = buildNoticeExamAlarms(validRows, examAlarmLeads);
      upsertAlarms(scheduled);
    }

    setConfirmed(true);
    pushToast(
      isBn
        ? `${validRows.length}টি পরীক্ষার তারিখ ক্যালেন্ডারে নিশ্চিত হয়েছে${enableExamAlarm ? ' (অ্যালার্ম চালুসহ)' : ''}।`
        : `${validRows.length} exam dates confirmed for your calendar${enableExamAlarm ? ' (with alarm on)' : ''}.`,
      'success',
    );
  };

  const publicQuestions = isBn
    ? [
        'সময়মতো কী নিয়ে?',
        'কী কী ফিচার আছে?',
        'এটি কি ফ্রি?',
        'চাকরির সার্কুলার কীভাবে পাব?',
        'খরচ কীভাবে লিখব?',
        'আগামীকাল সকাল ৯টায় অ্যালার্ম সেট করো',
      ]
    : [
        'What is সময়মতো about?',
        'What features are included?',
        'Is it free to use?',
        'How do I find official job sites?',
        'How do I log expenses?',
        'Set an alarm for 9 AM tomorrow',
      ];

  const workspaceActions = isBn
    ? [
        {
          id: 'alarm',
          label: 'কাল সকাল ৯টায় অ্যালার্ম',
          icon: AlarmClock,
          onClick: () => sendMessage('আগামীকাল সকাল ৯টায় অ্যালার্ম সেট করো'),
        },
        {
          id: 'plan',
          label: 'আজকের পরিকল্পনা সাজাও',
          icon: ListChecks,
          onClick: () => sendMessage('আজকের পরিকল্পনা সাজাও'),
        },
        {
          id: 'deadline',
          label: 'ডেডলাইন দেখো',
          icon: Clock,
          onClick: () => sendMessage('ডেডলাইন দেখো'),
        },
      ]
    : [
        {
          id: 'alarm',
          label: '9 AM alarm tomorrow',
          icon: AlarmClock,
          onClick: () => sendMessage('Set an alarm for 9 AM tomorrow'),
        },
        {
          id: 'plan',
          label: 'Plan my day',
          icon: ListChecks,
          onClick: () => sendMessage('Plan my day'),
        },
        {
          id: 'deadline',
          label: 'Check deadlines',
          icon: Clock,
          onClick: () => sendMessage('Check deadlines'),
        },
      ];

  return (
    <div
      onDragOver={handlePanelDragOver}
      onDrop={handlePanelDrop}
      onPaste={handlePanelPaste}
      className={
        inPopover
          ? 'flex min-h-0 min-w-0 max-w-full flex-1 flex-col gap-3 overflow-x-hidden'
          : 'flex min-w-0 max-w-full flex-col gap-4 overflow-x-hidden'
      }
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="sr-only"
      />
      <DriveRequiredDialog {...docGuard.dialogProps} />

      {/* Quick actions / pre-login quick questions row */}
      <div className="flex min-w-0 max-w-full shrink-0 flex-wrap items-center gap-1.5 sm:gap-2">
        {mode === 'public' ? (
          publicQuestions.map((qText) => (
            <button
              key={qText}
              type="button"
              onClick={() => sendMessage(qText)}
              className="sm-nav-item inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#DCE6EF] bg-[#F4F7FA] px-3 py-1.5 text-left text-[12px] font-semibold text-[#102A43] hover:border-[#1E88E5]/45 hover:bg-[#1E88E5]/8 dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-[#FFFFFF] dark:hover:border-[#29B6F6]/60 dark:hover:bg-[#29B6F6]/12 sm:text-[13px]"
            >
              <Sparkles className="h-3 w-3 shrink-0 text-[#1E88E5] dark:text-[#29B6F6]" aria-hidden="true" />
              <span>{qText}</span>
            </button>
          ))
        ) : (
          <>
            {workspaceActions.map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.id}
                  type="button"
                  onClick={act.onClick}
                  className="sm-nav-item inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#DCE6EF] bg-[#F4F7FA] px-3 py-1.5 text-left text-[12px] font-semibold text-[#102A43] hover:border-[#1E88E5]/45 hover:bg-[#1E88E5]/8 dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-[#FFFFFF] dark:hover:border-[#29B6F6]/60 dark:hover:bg-[#29B6F6]/12 sm:text-[13px]"
                >
                  <Icon className="h-3.5 w-3.5 shrink-0 text-[#1E88E5] dark:text-[#29B6F6]" aria-hidden="true" />
                  <span>{act.label}</span>
                </button>
              );
            })}
          </>
        )}
      </div>

      {/* Chat message stream */}
      <div
        className={`${
          inPopover
            ? 'min-h-[120px] flex-1 overscroll-contain'
            : compact
              ? 'max-h-[340px]'
              : 'min-h-[320px] max-h-[520px]'
        } min-w-0 max-w-full space-y-3 overflow-x-hidden overflow-y-auto rounded-[28px_20px_28px_20px] border border-[#DCE6EF] bg-[#F4F7FA]/90 p-3 dark:border-[#1B3350] dark:bg-[#050D1A]/75 sm:p-4`}
      >
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div key={msg.id} className={`flex w-full min-w-0 flex-col ${isUser ? 'items-end' : 'items-start'}`}>
              <div
                className={`sm-rise-in min-w-0 ${
                  msg.includeNoticeTable ? 'w-full sm:w-auto sm:max-w-[94%]' : 'max-w-[92%]'
                } whitespace-pre-line break-words [overflow-wrap:anywhere] px-3.5 py-3 text-[14px] leading-[1.55] sm:px-4 ${
                  isUser
                    ? 'bg-brand-gradient rounded-[22px_22px_6px_22px] font-semibold text-[#FFFFFF] shadow-[0_6px_16px_-6px_rgba(30,136,229,0.5)]'
                    : 'rounded-[22px_22px_22px_6px] border border-[#DCE6EF] bg-[#FFFFFF] text-[#102A43] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#FFFFFF]'
                }`}
              >
                {!isUser && (
                  <div className="mb-1.5 flex flex-wrap items-center gap-2">
                    <ShohopathiAvatarBadge size="xs" animated={false} />
                    <span className="text-[12px] font-bold">
                      {isBn ? 'সহপাঠী' : 'Shohopathi'}
                    </span>
                  </div>
                )}
                <p className="break-words [overflow-wrap:anywhere]">{msg.text}</p>

                {/* Inline extracted notice exam items */}
                {msg.includeNoticeTable && (
                  <div className="mt-4 min-w-0 space-y-3 border-t border-[#DCE6EF] pt-3 dark:border-[#1B3350]">
                    {uploadedPreviewUrl && (
                      <div className="overflow-hidden rounded-[18px] border border-[#DCE6EF] dark:border-[#1B3350]">
                        <img
                          src={uploadedPreviewUrl}
                          alt={uploadedFileName || 'Uploaded notice'}
                          className="max-h-36 w-full bg-[#102A43]/5 object-contain dark:bg-white/5"
                        />
                      </div>
                    )}

                    {/* Mobile (< sm): stacked wave cards with full wrapped subject & full-width readable fields */}
                    <div className="space-y-3 sm:hidden">
                      {rows.map((row, idx) => (
                        <div
                          key={row.id}
                          className="surface-card wave-card-alt min-w-0 space-y-2.5 border border-[#DCE6EF] bg-[#F4F7FA] p-3.5 dark:border-[#1B3350] dark:bg-[#050D1A]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold uppercase tracking-wide text-[#1E88E5] dark:text-[#29B6F6]">
                              {isBn ? `পরীক্ষা ${idx + 1}` : `Exam ${idx + 1}`}
                            </span>
                          </div>

                          <div className="min-w-0 space-y-1">
                            <label className="block text-[11px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                              {isBn ? 'বিষয় / কোর্স' : 'Subject / Course'}
                            </label>
                            <textarea
                              rows={2}
                              value={row.course}
                              onChange={(e) => updateRow(row.id, 'course', e.target.value)}
                              aria-label="Course name"
                              className="block w-full min-w-0 resize-none rounded-[18px] border border-[#DCE6EF] bg-[#FFFFFF] px-3 py-2 text-[13px] leading-[1.4] font-semibold text-[#102A43] break-words focus:border-[#1E88E5] focus:outline-none dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#FFFFFF] dark:focus:border-[#29B6F6]"
                            />
                          </div>

                          <div className="min-w-0 space-y-1">
                            <label className="block text-[11px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                              {isBn ? 'তারিখ' : 'Date'}
                            </label>
                            <input
                              type="date"
                              value={row.date}
                              onChange={(e) => updateRow(row.id, 'date', e.target.value)}
                              aria-label="Exam date"
                              className="block min-h-[40px] w-full min-w-0 rounded-full border border-[#DCE6EF] bg-[#FFFFFF] px-3.5 py-2 text-[13px] font-medium text-[#102A43] focus:border-[#1E88E5] focus:outline-none dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#FFFFFF] dark:focus:border-[#29B6F6]"
                            />
                          </div>

                          <div className="min-w-0 space-y-1">
                            <label className="block text-[11px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                              {isBn ? 'সময়' : 'Time'}
                            </label>
                            <textarea
                              rows={1}
                              value={row.time}
                              onChange={(e) => updateRow(row.id, 'time', e.target.value)}
                              aria-label="Exam time"
                              className="block w-full min-w-0 resize-none rounded-[18px] border border-[#DCE6EF] bg-[#FFFFFF] px-3 py-2 text-[13px] leading-[1.4] font-medium text-[#102A43] break-words focus:border-[#1E88E5] focus:outline-none dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#FFFFFF] dark:focus:border-[#29B6F6]"
                            />
                          </div>

                          <div className="min-w-0 space-y-1">
                            <label className="block text-[11px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                              {isBn ? 'রুম / হল (ঐচ্ছিক)' : 'Room (optional)'}
                            </label>
                            <textarea
                              rows={1}
                              value={row.room}
                              onChange={(e) => updateRow(row.id, 'room', e.target.value)}
                              placeholder={isBn ? 'খালি রাখতে পারেন' : 'Optional — leave blank'}
                              aria-label="Room (optional)"
                              className="block w-full min-w-0 resize-none rounded-[18px] border border-[#DCE6EF] bg-[#FFFFFF] px-3 py-2 text-[13px] leading-[1.4] font-medium text-[#102A43] break-words placeholder:text-[#5B7186]/70 focus:border-[#1E88E5] focus:outline-none dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#FFFFFF] dark:placeholder:text-[#9FB3C8]/60 dark:focus:border-[#29B6F6]"
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Desktop/Web (>= sm): keep existing horizontal 12-column row grid */}
                    <div className="hidden space-y-2 sm:block">
                      {rows.map((row) => (
                        <div
                          key={row.id}
                          className="grid grid-cols-12 gap-2 rounded-[20px] border border-[#DCE6EF] bg-[#F4F7FA]/90 p-3 dark:border-[#1B3350] dark:bg-[#050D1A]/75"
                        >
                          <Input
                            value={row.course}
                            onChange={(e) => updateRow(row.id, 'course', e.target.value)}
                            aria-label="Course name"
                            className="col-span-5 min-h-[40px] min-w-0 text-[13px]"
                          />
                          <Input
                            type="date"
                            value={row.date}
                            onChange={(e) => updateRow(row.id, 'date', e.target.value)}
                            aria-label="Exam date"
                            className="col-span-3 min-h-[40px] min-w-0 text-[13px]"
                          />
                          <Input
                            value={row.time}
                            onChange={(e) => updateRow(row.id, 'time', e.target.value)}
                            aria-label="Exam time"
                            className="col-span-2 min-h-[40px] min-w-0 text-[13px]"
                          />
                          <Input
                            value={row.room}
                            onChange={(e) => updateRow(row.id, 'room', e.target.value)}
                            placeholder={isBn ? 'রুম (ঐচ্ছিক)' : 'Room (opt.)'}
                            aria-label="Room (optional)"
                            className="col-span-2 min-h-[40px] min-w-0 text-[13px]"
                          />
                        </div>
                      ))}
                    </div>

                    {/* Exam Alarm toggle — strictly before exam only, silent at exam start */}
                    <div className="space-y-1.5 rounded-[20px] border border-[#DCE6EF] bg-[#F4F7FA]/85 px-3.5 py-2.5 dark:border-[#1B3350] dark:bg-[#050D1A]/70">
                      <div className="flex flex-col gap-2.5">
                        <label className="flex items-center gap-2 text-[12px] font-semibold text-[#102A43] dark:text-white">
                          <input
                            type="checkbox"
                            checked={enableExamAlarm}
                            onChange={(e) => {
                              if (e.target.checked) {
                                primeAudio();
                                if (examAlarmLeads.length === 0) {
                                  setExamAlarmLeads(defaultReminderLeads);
                                }
                              }
                              setEnableExamAlarm(e.target.checked);
                            }}
                            className="h-4 w-4 rounded accent-[#1E88E5]"
                          />
                          <AlarmClock className="h-3.5 w-3.5 shrink-0 text-[#1E88E5] dark:text-[#29B6F6]" aria-hidden="true" />
                          <span>
                            {isBn ? 'পরীক্ষার আগে অ্যালার্ম বাজবে' : 'Turn on pre-exam alarm'}
                          </span>
                        </label>
                        {enableExamAlarm && (
                          <div className="pt-1 pl-0 sm:pl-6">
                            <ReminderOptionsSelector
                              selectedMinutes={examAlarmLeads}
                              onChange={setExamAlarmLeads}
                              isBn={isBn}
                            />
                          </div>
                        )}
                      </div>
                      <p className="pl-6 text-[11px] text-[#5B7186] dark:text-[#9FB3C8]">
                        {isBn
                          ? 'শুধু পরীক্ষার আগে বাজবে — পরীক্ষা শুরু হলে নিজে থেকেই চুপ হয়ে যাবে।'
                          : 'Rings before exam only — automatically silent when exam starts.'}
                      </p>
                    </div>

                    <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                      <span className="text-[12px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                        {confirmed
                          ? isBn
                            ? 'ক্যালেন্ডারে নিশ্চিত হয়েছে'
                            : 'Confirmed for calendar'
                          : isBn
                            ? 'যাচাই করে নিশ্চিত করুন (রুম ঐচ্ছিক)'
                            : 'Review & confirm (room optional)'}
                      </span>
                      <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                        <Button
                          variant="secondary"
                          size="sm"
                          className="w-full justify-center max-sm:h-auto max-sm:whitespace-normal max-sm:py-2.5 sm:w-auto"
                          onClick={() => {
                            setRows([]);
                            setConfirmed(false);
                          }}
                        >
                          <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{isBn ? 'রিসেট' : 'Reset'}</span>
                        </Button>
                        <Button
                          variant={confirmed ? 'green' : 'lime'}
                          size="sm"
                          className="w-full justify-center max-sm:h-auto max-sm:whitespace-normal max-sm:py-2.5 sm:w-auto"
                          onClick={handleConfirmCalendar}
                        >
                          {confirmed ? (
                            <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          ) : (
                            <CalendarPlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          )}
                          <span>
                            {confirmed
                              ? isBn
                                ? 'নিশ্চিত'
                                : 'Confirmed'
                              : isBn
                                ? 'ক্যালেন্ডারে যোগ'
                                : 'Confirm to calendar'}
                          </span>
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Inline Wake-Up Alarm Confirmation Card from natural language */}
                {msg.alarmDraft && (
                  <div className="mt-3 min-w-0 space-y-3 rounded-[22px] border border-[#DCE6EF] bg-[#F4F7FA] p-3.5 dark:border-[#1B3350] dark:bg-[#050D1A]">
                    <div className="flex items-center gap-2 text-[12px] font-bold text-[#1E88E5] dark:text-[#29B6F6]">
                      <AlarmClock className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{isBn ? 'ওয়েক-আপ অ্যালার্ম নিশ্চিত করুন' : 'Confirm Wake-Up Alarm'}</span>
                    </div>

                    <div className="space-y-2.5">
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                          {isBn ? 'লেবেল' : 'Label'}
                        </label>
                        <Input
                          value={msg.alarmDraft.label}
                          onChange={(e) => updateAlarmDraft(msg.id, 'label', e.target.value)}
                          className="min-h-[38px] text-[13px]"
                        />
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                            {isBn ? 'তারিখ' : 'Date'}
                          </label>
                          <Input
                            type="date"
                            value={msg.alarmDraft.date}
                            onChange={(e) => updateAlarmDraft(msg.id, 'date', e.target.value)}
                            className="min-h-[38px] text-[13px]"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                            {isBn ? 'সময়' : 'Time'}
                          </label>
                          <Input
                            type="time"
                            value={msg.alarmDraft.time}
                            onChange={(e) => updateAlarmDraft(msg.id, 'time', e.target.value)}
                            className="min-h-[38px] text-[13px]"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                          {isBn ? 'পুনরাবৃত্তি' : 'Repeat'}
                        </label>
                        <select
                          value={msg.alarmDraft.repeat}
                          onChange={(e) =>
                            updateAlarmDraft(msg.id, 'repeat', e.target.value as AlarmRepeat)
                          }
                          className="w-full rounded-full border border-[#DCE6EF] bg-[#FFFFFF] px-3.5 py-2 text-[13px] font-medium text-[#102A43] focus:border-[#1E88E5] focus:outline-none dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-white"
                        >
                          {ALARM_REPEAT_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {isBn ? opt.labelBn : opt.labelEn}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <Button
                      variant={msg.alarmConfirmed ? 'green' : 'lime'}
                      size="sm"
                      className="w-full justify-center"
                      onClick={() => handleConfirmWakeAlarm(msg)}
                    >
                      {msg.alarmConfirmed ? (
                        <Check className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <AlarmClock className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>
                        {msg.alarmConfirmed
                          ? isBn
                            ? 'অ্যালার্ম সেট হয়েছে'
                            : 'Alarm set'
                          : isBn
                            ? 'অ্যালার্ম সেট করুন'
                            : 'Confirm & Set Alarm'}
                      </span>
                    </Button>
                  </div>
                )}
                {/* Inline Task Confirmation Card from natural language (saved only on confirm) */}
                {msg.taskDraft && (
                  <div className="mt-3 min-w-0 space-y-3 rounded-[22px] border border-[#DCE6EF] bg-[#F4F7FA] p-3.5 dark:border-[#1B3350] dark:bg-[#050D1A]">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-[12px] font-bold text-[#1E88E5] dark:text-[#29B6F6]">
                        <ListChecks className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{isBn ? 'কাজ নিশ্চিত করুন' : 'Confirm Task'}</span>
                      </div>
                      {msg.taskStatus === 'saved' && (
                        <span className="text-[11px] font-semibold text-[#0F7A46] dark:text-[#32D583]">
                          {isBn ? 'সংরক্ষিত' : 'Saved'}
                        </span>
                      )}
                      {msg.taskStatus === 'cancelled' && (
                        <span className="text-[11px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                          {isBn ? 'বাতিল হয়েছে' : 'Cancelled'}
                        </span>
                      )}
                    </div>

                    <div className="space-y-2.5">
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                          {isBn ? 'কাজের নাম' : 'Title'}
                        </label>
                        <Input
                          value={msg.taskDraft.title}
                          disabled={msg.taskStatus === 'saved' || msg.taskStatus === 'cancelled' || msg.taskStatus === 'saving'}
                          onChange={(e) => updateTaskDraft(msg.id, 'title', e.target.value)}
                          className="min-h-[38px] text-[13px]"
                        />
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                            {isBn ? 'তারিখ' : 'Date'}
                          </label>
                          <Input
                            type="date"
                            value={msg.taskDraft.date}
                            disabled={msg.taskStatus === 'saved' || msg.taskStatus === 'cancelled' || msg.taskStatus === 'saving'}
                            onChange={(e) => updateTaskDraft(msg.id, 'date', e.target.value)}
                            className="min-h-[38px] text-[13px]"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                            {isBn ? 'সময়' : 'Time'}
                          </label>
                          <Input
                            type="time"
                            value={msg.taskDraft.time}
                            disabled={msg.taskStatus === 'saved' || msg.taskStatus === 'cancelled' || msg.taskStatus === 'saving'}
                            onChange={(e) => updateTaskDraft(msg.id, 'time', e.target.value)}
                            className="min-h-[38px] text-[13px]"
                          />
                        </div>
                      </div>

                      <div>
                        <p className="mb-1.5 text-[11px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                          {isBn ? 'রিমাইন্ডার সময়' : 'Reminders'}
                        </p>
                        <div className={msg.taskStatus === 'saved' || msg.taskStatus === 'cancelled' || msg.taskStatus === 'saving' ? 'pointer-events-none opacity-65' : ''}>
                          <ReminderOptionsSelector
                            selectedMinutes={msg.taskReminders ?? []}
                            onChange={(next) => updateTaskReminders(msg.id, next)}
                            isBn={isBn}
                          />
                        </div>
                      </div>
                    </div>

                    {msg.taskError && (
                      <p className="text-[12px] font-medium text-red-600 dark:text-red-400" role="alert">
                        {msg.taskError}
                      </p>
                    )}

                    {msg.taskStatus !== 'saved' && msg.taskStatus !== 'cancelled' && (
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <Button
                          variant="secondary"
                          size="sm"
                          className="justify-center sm:flex-1"
                          disabled={msg.taskStatus === 'saving'}
                          onClick={() => handleCancelTaskDraft(msg.id)}
                        >
                          {isBn ? 'বাতিল করুন' : 'Cancel'}
                        </Button>
                        <Button
                          variant="lime"
                          size="sm"
                          className="justify-center sm:flex-1"
                          disabled={msg.taskStatus === 'saving'}
                          onClick={() => void handleConfirmTaskDraft(msg)}
                        >
                          <Check className="h-4 w-4" aria-hidden="true" />
                          <span>
                            {msg.taskStatus === 'saving'
                              ? isBn
                                ? 'সংরক্ষণ হচ্ছে...'
                                : 'Saving...'
                              : isBn
                                ? 'কাজ সংরক্ষণ করুন'
                                : 'Confirm & Save'}
                          </span>
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
              <span className="mt-1 px-2 text-[11px] text-[#5B7186]/80 dark:text-[#9FB3C8]/75 tabular-nums">
                {msg.timestamp}
              </span>
            </div>
          );
        })}
        {isSendingAi && (
          <div className="flex w-full items-start">
            <div className="rounded-[22px_22px_22px_6px] border border-[#DCE6EF] bg-[#FFFFFF] px-4 py-3 text-[13px] text-[#5B7186] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#9FB3C8]">
              {isBn ? 'সহপাঠী ভাবছে...' : 'Shohopathi is thinking...'}
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input form accepting Bangla and English */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage(inputText);
        }}
        className="flex min-w-0 max-w-full shrink-0 items-center gap-2"
      >
        <Input
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          disabled={isSendingAi}
          placeholder={isBn ? 'সহপাঠীকে কিছু জিজ্ঞাসা করুন...' : 'Ask Shohopathi anything...'}
          aria-label={isBn ? 'সহপাঠীকে লিখুন' : 'Message Shohopathi'}
          className="min-w-0 flex-1"
        />
        {mode === 'workspace' && (
          <button type="button" onClick={() => fileInputRef.current?.click()}
            aria-label={isBn ? 'নোটিশ বা পরীক্ষার ছবি আপলোড' : 'Upload notice or exam photo'}
            title={isBn ? 'নোটিশ বা পরীক্ষার ছবি আপলোড' : 'Upload notice or exam photo'}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#DCE6EF] bg-[#FFFFFF] text-[#1E88E5] transition-colors hover:bg-[#1E88E5]/8 dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#29B6F6]">
            <ArrowUp className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
        <Button type="submit" variant="lime" size="md" disabled={isSendingAi} aria-label={isBn ? 'পাঠান' : 'Send'}>
          <Send className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">{isBn ? 'পাঠান' : 'Send'}</span>
        </Button>
      </form>
    </div>
  );
}

const SHOHOPATHI_BTN_SIZE = 58;
const SHOHOPATHI_BOUND_W = 72;
const SHOHOPATHI_BOUND_H = 86;
const SHOHOPATHI_POS_KEY = 'shomoymoto_shohopathi_pos_v3';

interface FloatingPos {
  x: number;
  y: number;
}

function clampFloatingPos(x: number, y: number, vw: number, vh: number): FloatingPos {
  const marginX = vw < 768 ? 14 : 18;
  const minX = marginX;
  const maxX = Math.max(minX, vw - SHOHOPATHI_BOUND_W - marginX);
  const minY = 74;
  const maxY = Math.max(minY, vh - SHOHOPATHI_BOUND_H - 18);
  return {
    x: Math.round(Math.min(maxX, Math.max(minX, x))),
    y: Math.round(Math.min(maxY, Math.max(minY, y))),
  };
}

function getDefaultFloatingPos(vw: number, vh: number): FloatingPos {
  const isMobile = vw < 768;
  const x = vw - SHOHOPATHI_BOUND_W - (isMobile ? 16 : 24);
  const y = vh - SHOHOPATHI_BOUND_H - (isMobile ? 104 : 36);
  return clampFloatingPos(x, y, vw, vh);
}

function loadSavedFloatingPos(vw: number, vh: number): FloatingPos {
  try {
    const raw = localStorage.getItem(SHOHOPATHI_POS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FloatingPos>;
      if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
        // Reset stale/invalid top-left desktop positions (orb stuck under header)
        if (vw >= 768 && parsed.x < 80 && parsed.y < 80) return getDefaultFloatingPos(vw, vh);
        return clampFloatingPos(parsed.x, parsed.y, vw, vh);
      }
    }
  } catch {
    // ignore storage failures
  }
  return getDefaultFloatingPos(vw, vh);
}

function persistFloatingPos(pos: FloatingPos): void {
  try {
    localStorage.setItem(SHOHOPATHI_POS_KEY, JSON.stringify(pos));
  } catch {
    // ignore storage failures
  }
}

/**
 * Floating draggable blue–cyan round mascot orb ("সহপাঠী") positioned comfortably above
 * bottom navigation and footers. Mouse + touch draggable, remembers position, and opens
 * an anchored wave panel near the button without ever overflowing the screen.
 */
export function FloatingAiButton({
  mode = 'workspace',
  fullPageTo,
  externalOpen,
  onExternalOpenChange,
}: {
  mode?: 'public' | 'workspace';
  fullPageTo?: string;
  externalOpen?: boolean;
  onExternalOpenChange?: (open: boolean) => void;
}) {
  const { language } = usePreferences();
  const isBn = language === 'bn';
  const [internalOpen, setInternalOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  const isOpen = externalOpen !== undefined ? externalOpen : internalOpen;
  const setOpen = (next: boolean) => {
    if (!next) {
      setIsExpanded(false);
    }
    if (onExternalOpenChange) {
      onExternalOpenChange(next);
    } else {
      setInternalOpen(next);
    }
  };

  const [viewport, setViewport] = useState(() =>
    typeof window !== 'undefined'
      ? { w: window.innerWidth, h: window.innerHeight }
      : { w: 1200, h: 800 },
  );
  const [pos, setPos] = useState<FloatingPos>(() =>
    typeof window !== 'undefined'
      ? loadSavedFloatingPos(window.innerWidth, window.innerHeight)
      : { x: 1110, y: 620 },
  );
  const latestPosRef = useRef<FloatingPos>(pos);
  const [isDragging, setIsDragging] = useState(false);

  const dragRef = useRef<{
    pointerId: number | null;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  }>({
    pointerId: null,
    startX: 0,
    startY: 0,
    origX: pos.x,
    origY: pos.y,
    moved: false,
  });
  const suppressClickRef = useRef(false);

  // Keep button safely clamped inside viewport on window resize
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setViewport({ w: vw, h: vh });
      setPos((cur) => {
        const clamped = clampFloatingPos(cur.x, cur.y, vw, vh);
        latestPosRef.current = clamped;
        return clamped;
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Escape exits fullscreen first, then closes popover.
  // Body scroll is locked only in expanded/fullscreen mode; with the small
  // panel open the background page must remain scrollable.
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    if (isExpanded) {
      document.body.style.overflow = 'hidden';
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isExpanded) {
          setIsExpanded(false);
        } else {
          setOpen(false);
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [isOpen, isExpanded]);

  const startDrag = (clientX: number, clientY: number, pointerId: number | null) => {
    if (dragRef.current.pointerId !== null) return;
    suppressClickRef.current = false;
    const state = {
      pointerId: pointerId ?? -1,
      startX: clientX,
      startY: clientY,
      origX: latestPosRef.current.x,
      origY: latestPosRef.current.y,
      moved: false,
    };
    dragRef.current = state;
    const applyMove = (cx: number, cy: number) => {
      const dx = cx - state.startX;
      const dy = cy - state.startY;
      if (!state.moved && Math.hypot(dx, dy) > 4) {
        state.moved = true;
        setIsDragging(true);
      }
      if (state.moved) {
        const next = clampFloatingPos(state.origX + dx, state.origY + dy, window.innerWidth, window.innerHeight);
        latestPosRef.current = next;
        setPos(next);
      }
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
    const finish = () => {
      cleanup();
      if (state.moved) {
        suppressClickRef.current = true;
        persistFloatingPos(latestPosRef.current);
        window.setTimeout(() => { suppressClickRef.current = false; }, 200);
      }
      dragRef.current.pointerId = null;
      setIsDragging(false);
    };
    const onPointerMove = (ev: PointerEvent) => {
      if (state.pointerId !== -1 && ev.pointerId !== state.pointerId) return;
      ev.preventDefault();
      applyMove(ev.clientX, ev.clientY);
    };
    const onPointerUp = (ev: PointerEvent) => {
      if (state.pointerId !== -1 && ev.pointerId !== state.pointerId) return;
      finish();
    };
    const onMouseMove = (ev: MouseEvent) => { ev.preventDefault(); applyMove(ev.clientX, ev.clientY); };
    const onMouseUp = () => finish();
    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp, { passive: false });
    window.addEventListener('pointercancel', onPointerUp, { passive: false });
    window.addEventListener('mousemove', onMouseMove, { passive: false });
    window.addEventListener('mouseup', onMouseUp, { passive: false });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    startDrag(e.clientX, e.clientY, e.pointerId);
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    // Fallback only if pointerdown did not already start a drag
    if (dragRef.current.pointerId === null) startDrag(e.clientX, e.clientY, null);
  };

  const handleClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    setOpen(true);
  };

  // Anchored responsive popover geometry:
  // - Mobile (<768px): cleanly anchored above mobile bottom nav, capped at 82dvh & full viewport safe margin
  // - Desktop (>=768px): anchored near dragged button, maxHeight 600px, never clipped on any edge
  const isMobile = viewport.w < 768;
  const mobileBottom = viewport.h < 540 ? 16 : 92;
  const popoverStyle: React.CSSProperties = isMobile
    ? {
        left: '12px',
        right: '12px',
        width: 'calc(100vw - 24px)',
        maxWidth: 'calc(100vw - 24px)',
        bottom: `${mobileBottom}px`,
        maxHeight: `min(82dvh, calc(100dvh - ${mobileBottom + 16}px))`,
      }
    : (() => {
        const margin = 16;
        const maxDeskH = 600;
        const panelW = Math.min(420, viewport.w - margin * 2);
        const preferRightAlign = pos.x + SHOHOPATHI_BOUND_W / 2 >= viewport.w / 2;
        const rawLeft = preferRightAlign ? pos.x + SHOHOPATHI_BOUND_W - panelW : pos.x;
        const panelLeft = Math.min(viewport.w - panelW - margin, Math.max(margin, rawLeft));

        const spaceAbove = pos.y - margin - 12;
        const spaceBelow = viewport.h - (pos.y + SHOHOPATHI_BOUND_H) - margin - 12;
        const deskStyle: React.CSSProperties = {
          left: `${panelLeft}px`,
          width: `${panelW}px`,
        };

        if (spaceAbove >= 320 || spaceAbove >= spaceBelow) {
          if (spaceAbove >= 260) {
            deskStyle.bottom = `${viewport.h - pos.y + 12}px`;
            deskStyle.maxHeight = `${Math.min(maxDeskH, spaceAbove)}px`;
          } else {
            deskStyle.top = `${margin}px`;
            deskStyle.maxHeight = `${Math.min(maxDeskH, viewport.h - margin * 2)}px`;
          }
        } else if (spaceBelow >= 260) {
          deskStyle.top = `${pos.y + SHOHOPATHI_BOUND_H + 12}px`;
          deskStyle.maxHeight = `${Math.min(maxDeskH, spaceBelow)}px`;
        } else {
          deskStyle.top = `${margin}px`;
          deskStyle.maxHeight = `${Math.min(maxDeskH, viewport.h - margin * 2)}px`;
        }
        return deskStyle;
      })();

  const expandedStyle: React.CSSProperties = {
    inset: 0,
    width: '100vw',
    maxWidth: '100vw',
    height: '100dvh',
    maxHeight: '100dvh',
    borderRadius: 0,
    paddingTop: 'max(1rem, env(safe-area-inset-top))',
    paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
    paddingLeft: 'max(1rem, env(safe-area-inset-left))',
    paddingRight: 'max(1rem, env(safe-area-inset-right))',
  };

  const buttonTitle = isBn ? 'সহপাঠী খুলুন (টেনে সরানো যায়)' : 'Shohopathi — drag or tap';

  return (
    <>
      {/* Draggable circular mascot orb + nearby small সহপাঠী pill */}
      <div
        style={{
          width: `${SHOHOPATHI_BOUND_W}px`,
          left: `${pos.x}px`,
          top: `${pos.y}px`,
        }}
        className="fixed z-[60] touch-none select-none"
      >
        <div className={`group relative flex flex-col items-center ${!isDragging && !isOpen ? 'sm-float-idle' : ''}`}>
          <button
            type="button"
            onPointerDown={handlePointerDown}
            onMouseDown={handleMouseDown}
            onDragStart={(e) => e.preventDefault()}
            onClick={handleClick}
            title={buttonTitle}
            aria-label={buttonTitle}
            aria-expanded={isOpen}
            style={{ width: `${SHOHOPATHI_BTN_SIZE}px`, height: `${SHOHOPATHI_BTN_SIZE}px` }}
            className={`sm-avatar-host relative flex touch-none items-center justify-center rounded-full bg-gradient-to-b from-[#FFFFFF] via-[#F0F9FF] to-[#D6F0FF] ring-2 ring-[#29B6F6]/70 transition-shadow duration-200 dark:from-[#102846] dark:via-[#0C1F38] dark:to-[#071526] dark:ring-[#29B6F6]/60 ${
              isDragging
                ? 'scale-105 cursor-grabbing shadow-[0_18px_40px_-6px_rgba(30,136,229,0.68),0_0_26px_rgba(41,182,246,0.45)]'
                : 'cursor-grab shadow-[0_12px_30px_-6px_rgba(30,136,229,0.48),0_0_22px_rgba(41,182,246,0.34)] hover:scale-105 hover:shadow-[0_16px_38px_-6px_rgba(30,136,229,0.62),0_0_26px_rgba(41,182,246,0.45)]'
            }`}
          >
            <ShohopathiAvatar className="pointer-events-none h-12 w-12" animated={!isDragging} />
            {/* Cyan notification dot */}
            <span
              aria-hidden="true"
              className="sm-dot-pulse pointer-events-none absolute -top-0.5 right-0.5 h-3.5 w-3.5 rounded-full bg-[#29B6F6] ring-2 ring-[#FFFFFF] dark:ring-[#050D1A]"
            />
          </button>

          {/* Compact nearby label pill ("সহপাঠী") — subtle at rest & emphasized on hover/focus */}
          <span
            aria-hidden="true"
            className="pointer-events-none mt-1.5 rounded-full border border-[#DCE6EF] bg-[#FFFFFF]/95 px-2.5 py-0.5 text-[11px] leading-[14px] font-extrabold text-[#102A43] shadow-[0_4px_12px_rgba(30,136,229,0.18)] transition-all duration-150 group-hover:scale-105 group-hover:border-[#1E88E5]/55 dark:border-[#1B3350] dark:bg-[#0C1B2E]/95 dark:text-[#FFFFFF] dark:group-hover:border-[#29B6F6]/60"
          >
            সহপাঠী
          </span>
        </div>
      </div>

      {/* Anchored responsive wave panel near the floating button (portaled to body) */}
      {isOpen &&
        (() => {
          const dialogNode = (
            <div
              className={`sm-backdrop-fade fixed inset-0 z-50 bg-transparent ${
                isExpanded ? '' : 'pointer-events-none'
              }`}
              role="dialog"
              aria-modal={isExpanded}
              aria-label="সহপাঠী"
              onClick={(e) => {
                if (isExpanded && e.target === e.currentTarget) setOpen(false);
              }}
            >
              <div
                style={isExpanded ? expandedStyle : popoverStyle}
                className={
                  isExpanded
                    ? 'fixed inset-0 flex flex-col overflow-x-hidden bg-[#FFFFFF] text-[#102A43] transition-[inset,border-radius,width,height] duration-200 dark:bg-[#0C1B2E] dark:text-[#FFFFFF]'
                    : 'sm-modal-spring surface-card wave-modal pointer-events-auto fixed flex flex-col overflow-x-hidden border border-[#DCE6EF] bg-[#FFFFFF] p-4 text-[#102A43] opacity-100 shadow-[0_24px_60px_-12px_rgba(16,42,67,0.35)] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#FFFFFF] sm:p-5'
                }
              >
                <div
                  className={`flex shrink-0 items-center justify-between gap-2.5 border-b border-[#DCE6EF] pb-3 dark:border-[#1B3350] ${
                    isExpanded ? 'mx-auto w-full max-w-4xl' : ''
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <ShohopathiAvatarBadge size="sm" />
                    <div className="min-w-0">
                      <h2 className="truncate text-[17px] leading-[22px] font-bold">
                        {isBn ? 'সহপাঠী' : 'Shohopathi'}
                      </h2>
                      <p className="truncate text-[12px] text-[#5B7186] dark:text-[#9FB3C8]">
                        {mode === 'public'
                          ? isBn
                            ? 'সময়মতো সম্পর্কে যেকোনো প্রশ্ন করুন'
                            : 'Ask anything about সময়মতো'
                          : isBn
                            ? 'সহপাঠী সহায়ক'
                            : 'Quick assistant'}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsExpanded((v) => !v)}
                      aria-pressed={isExpanded}
                      title={
                        isExpanded
                          ? isBn
                            ? 'ছোট করুন'
                            : 'Minimise'
                          : isBn
                            ? 'বড় করুন'
                            : 'Expand'
                      }
                      aria-label={
                        isExpanded
                          ? isBn
                            ? 'ছোট করুন'
                            : 'Minimise'
                          : isBn
                            ? 'বড় করুন'
                            : 'Expand'
                      }
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#DCE6EF] text-[#1565C0] transition-colors hover:border-[#1E88E5]/60 hover:bg-[#1E88E5]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E88E5] dark:border-[#1B3350] dark:text-[#29B6F6] dark:hover:border-[#29B6F6]/60 dark:hover:bg-[#29B6F6]/15"
                    >
                      {isExpanded ? (
                        <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                    {fullPageTo && (
                      <Link
                        to={fullPageTo}
                        onClick={() => setOpen(false)}
                        title={isBn ? 'সম্পূর্ণ পেজ' : 'Full page'}
                        aria-label={isBn ? 'সম্পূর্ণ সহপাঠী পেজ খুলুন' : 'Open full Shohopathi page'}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#DCE6EF] text-[#1565C0] transition-colors hover:border-[#1E88E5]/50 hover:bg-[#1E88E5]/8 dark:border-[#1B3350] dark:text-[#29B6F6]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      title={isBn ? 'বন্ধ করুন' : 'Close'}
                      aria-label={isBn ? 'সহপাঠী বন্ধ করুন' : 'Close Shohopathi'}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#DCE6EF] text-[#5B7186] transition-colors hover:border-[#1E88E5]/45 hover:text-[#102A43] dark:border-[#1B3350] dark:text-[#9FB3C8] dark:hover:text-[#FFFFFF]"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div
                  className={`mt-3 flex min-h-0 flex-1 flex-col overflow-hidden ${
                    isExpanded ? 'mx-auto w-full max-w-4xl' : ''
                  }`}
                >
                  <AiAssistantPanelContent mode={mode} compact={!isExpanded} inPopover />
                </div>
              </div>
            </div>
          );
          return typeof document !== 'undefined' ? createPortal(dialogNode, document.body) : dialogNode;
        })()}
    </>
  );
}

/**
 * Prominent Dashboard Side-Column সহপাঠী Wave Card.
 */
export function DashboardAiCard({
  to,
  onOpen,
}: {
  to?: string;
  onOpen?: () => void;
}) {
  const { language } = usePreferences();
  const isBn = language === 'bn';

  const cardContent = (
    <SurfaceCard padding="p-6" altWave className="relative overflow-hidden group cursor-pointer border border-[#DCE6EF] transition-all duration-200 hover:border-[#1E88E5]/50 active:scale-[0.99] dark:border-[#1B3350]">
      <svg
        aria-hidden="true"
        viewBox="0 0 240 80"
        preserveAspectRatio="none"
        className="pointer-events-none absolute right-0 bottom-0 h-20 w-44 text-[#29B6F6]/[0.18] dark:text-[#29B6F6]/[0.12]"
      >
        <path
          d="M240,18 C190,40 150,12 100,48 C60,74 30,66 0,80 L240,80 Z"
          fill="currentColor"
        />
      </svg>

      <div className="relative z-10 flex items-start gap-3">
        <ShohopathiAvatarBadge size="md" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-2">
            <h2 className="text-[18px] leading-[24px] font-semibold text-[#102A43] dark:text-[#FFFFFF]">
              {isBn ? 'সহপাঠী' : 'Shohopathi'}
            </h2>
          </div>
          <p className="mt-1.5 text-[14px] leading-[1.5] text-[#5B7186] dark:text-[#9FB3C8]">
            {isBn
              ? 'নোটিশের ছবি দিলে পরীক্ষার রুটিন ক্যালেন্ডারে সাজিয়ে দেব।'
              : 'Upload a notice photo to organize exam dates into your calendar.'}
          </p>
        </div>
      </div>

      <div className="relative z-10 mt-5">
        <Button variant="lime" size="sm" className="w-full justify-between pointer-events-none">
          <span>{isBn ? 'সহপাঠী খুলুন' : 'Open Shohopathi'}</span>
          <ButtonArrowCircle tone="dark" />
        </Button>
      </div>
    </SurfaceCard>
  );

  if (to) {
    return (
      <Link
        to={to}
        aria-label={isBn ? 'সহপাঠী খুলুন' : 'Open Shohopathi'}
        className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E88E5] rounded-[28px]"
      >
        {cardContent}
      </Link>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen?.();
        }
      }}
      aria-label={isBn ? 'সহপাঠী খুলুন' : 'Open Shohopathi'}
      className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E88E5] rounded-[28px]"
    >
      {cardContent}
    </div>
  );
}
