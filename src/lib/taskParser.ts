export interface ParsedTaskDraft {
  title: string;
  date: string; // YYYY-MM-DD in Asia/Dhaka
  time: string; // HH:mm 24h in Asia/Dhaka
}

export type TaskParseResult =
  | { kind: 'none' }
  | {
      kind: 'ready';
      draft: ParsedTaskDraft;
    }
  | {
      kind: 'clarify';
      missing: 'title' | 'date' | 'time';
      partial: Partial<ParsedTaskDraft>;
    };

const BANGLA_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

const WORD_NUMBERS: Record<string, number> = {
  ek: 1,
  akta: 1,
  one: 1,
  এক: 1,
  dui: 2,
  two: 2,
  দুই: 2,
  tin: 3,
  three: 3,
  তিন: 3,
  char: 4,
  four: 4,
  চার: 4,
  pach: 5,
  five: 5,
  পাঁচ: 5,
  choy: 6,
  six: 6,
  ছয়: 6,
  ছয়: 6,
  sat: 7,
  shat: 7,
  seven: 7,
  সাত: 7,
  at: 8,
  aat: 8,
  eight: 8,
  আট: 8,
  noy: 9,
  nine: 9,
  নয়: 9,
  নয়: 9,
  dosh: 10,
  ten: 10,
  দশ: 10,
  egaro: 11,
  eleven: 11,
  এগারো: 11,
  baro: 12,
  twelve: 12,
  বারো: 12,
};

const DHAKA_TZ = 'Asia/Dhaka';

export function getDhakaNowParts(now = new Date()): {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  ymd: string;
  weekday: number; // 0=Sun..6=Sat
} {
  const dtf = new Intl.DateTimeFormat('en-CA', {
    timeZone: DHAKA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  });
  const parts = dtf.formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const year = Number(get('year'));
  const month = Number(get('month'));
  const day = Number(get('day'));
  const wdMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return {
    year,
    month,
    day,
    ymd: `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    weekday: wdMap[get('weekday')] ?? 0,
  };
}

function addDaysToYmd(baseYmd: string, deltaDays: number): string {
  const [y, m, d] = baseYmd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function toAsciiDigits(input: string): string {
  return input
    .normalize('NFC')
    .replace(/[০-৯]/g, (ch) => BANGLA_DIGITS[ch] ?? ch)
    .trim();
}

function resolveCount(token: string): number {
  const num = Number(token);
  if (Number.isFinite(num) && num > 0) return num;
  return WORD_NUMBERS[token.toLowerCase()] ?? 1;
}

/**
 * Detects explicit "today's plan" requests in Bangla, Banglish, or English.
 */
export function isTodayPlanQuery(rawQuery: string): boolean {
  const lower = toAsciiDigits(rawQuery).toLowerCase();
  if (lower.includes('?') && /\b(how|what is|ki ki|kivhabe|কীভাবে)\b/.test(lower)) return false;
  return (
    /(আজকের\s*(পরিকল্পনা|প্ল্যান|রুটিন|কাজ)|আজ\s*কী\s*কী\s*কাজ|আজকের\s*কাজের\s*তালিকা)/.test(lower) ||
    /\b(ajker\s*plan|ajker\s*kaj|plan\s*my\s*day|today'?s?\s*plan|arrange\s*today|schedule\s*today|plan\s*sajao|today\s*tasks?)\b/.test(lower)
  );
}

/**
 * Detects explicit "upcoming deadlines / exams / alarms" check requests.
 */
export function isDeadlineCheckQuery(rawQuery: string): boolean {
  const lower = toAsciiDigits(rawQuery).toLowerCase();
  return (
    /(ডেডলাইন|আসন্ন\s*পরীক্ষা|পরীক্ষার\s*তারিখ|শেষ\s*তারিখ|বাকি\s*কাজ)/.test(lower) ||
    /\b(check\s*deadlines?|my\s*deadlines?|upcoming\s*deadlines?|deadline\s*check|shesh\s*tarikh|upcoming\s*exams?|my\s*exams?)\b/.test(lower)
  );
}

/** Detects "what is my schedule" questions (Bangla / Banglish / English). */
export function isScheduleQuery(rawQuery: string): boolean {
  const lower = toAsciiDigits(rawQuery).toLowerCase();
  return (
    /(আমার\s*(সূচি|শিডিউল|রুটিন)|শিডিউল\s*কী|সূচি\s*কী|আজ\s*কী\s*কী\s*আছে|কী\s*কী\s*কাজ\s*আছে)/.test(lower) ||
    /\b(amr|amar|my)\s+(schedule|routine|plan)\b/.test(lower) ||
    /\b(schedule|routine)\s+(ki\s*ki|ki|ase|ache|what)\b/.test(lower) ||
    /\bwhat('s| is) (on )?my (schedule|routine|plan)\b/.test(lower) ||
    /\b(ki\s*ki\s*(kaj|ase|ache)|kaj\s*ki\s*ki)\b/.test(lower)
  );
}

/**
 * Deterministic natural-language task parser for Bangla script, Banglish, and English.
 * Never guesses missing title/date/time — asks for clarification when ambiguous.
 *
 * Examples:
 * - "amr klk sokal 9 tai database assignment submission"
 * - "আগামীকাল সকাল ৯টায় ডেটাবেজ অ্যাসাইনমেন্ট জমা"
 * - "tomorrow 9am database assignment submission"
 */
export function parseNaturalTaskPhrase(rawQuery: string, now = new Date()): TaskParseResult {
  const original = rawQuery.normalize('NFC').trim();
  const normalized = toAsciiDigits(original);
  const lower = normalized.toLowerCase();

  // Do not hijack questions, FAQ prompts, alarm-only commands, plan/deadline requests
  if (
    isTodayPlanQuery(original) ||
    isDeadlineCheckQuery(original) ||
    isScheduleQuery(original) ||
    lower.includes('?') ||
    /\b(kivhabe|kibhabe|keno|ki niye|ki ki|how to|what is|explain|feature|free|circular|job link|google drive|install|password|offline|dark mode|light mode|theme|language|bhasha|notice photo|notice chhobi)\b/.test(
      lower,
    ) ||
    /(কীভাবে|কিভাবে|কেন|কী নিয়ে|কী কী|ফিচার|ফ্রি|সার্কুলার|পাসওয়ার্ড|অফলাইন|নোটিশের ছবি|পরীক্ষার সূচি যোগ)/.test(lower) ||
    /(alarm|wake\s*me|uthbo|jagai|jagiye|dako|অ্যালার্ম|এলার্ম|উঠব|উঠবো|ঘুম থেকে)/.test(lower)
  ) {
    return { kind: 'none' };
  }

  // Must look like a task/action statement or include clear task cue + date/time
  const hasExplicitTaskCue =
    /\b(add\s*task|new\s*task|task|remind\s*me|submit|submission|assignment|homework|project|report|presentation|deadline|due|exam|quiz|viva|meeting|class|kaj|joma|amar|amr)\b/.test(
      lower,
    ) ||
    /(কাজ\s*যোগ|নতুন\s*কাজ|জমা|অ্যাসাইনমেন্ট|হোমওয়ার্ক|প্রজেক্ট|রিপোর্ট|প্রেজেন্টেশন|মনে\s*করিয়ে|রিমাইন্ডার|কুইজ|ভাইভা|মিটিং|সাবমিশন|সাবমিট|পরীক্ষা|পড়া)/.test(
      lower,
    );

  // Extract DATE (in Asia/Dhaka)
  const todayParts = getDhakaNowParts(now);
  let dateYmd: string | null = null;
  let working = normalized;

  const isoDateMatch = /\b(20\d{2}-\d{2}-\d{2})\b/.exec(working);
  const weekLaterMatch =
    /\b(\d+|ek|dui|tin|char|one|two|three)\s*(week|weeks|soptaho|soptahe|soptah)\s*(por|pore|later|after)?\b/i.exec(
      working,
    ) || /(\d+|এক|দুই|তিন|চার)\s*(সপ্তাহ)\s*(পর|পরে)?/i.exec(working);
  const dayLaterMatch =
    /\b(\d+|ek|dui|tin|char|pach|choy|sat|one|two|three|four|five)\s*(day|days|din)\s*(por|pore|later|after)?\b/i.exec(
      working,
    ) || /(\d+|এক|দুই|তিন|চার|পাঁচ|ছয়|সাত)\s*(দিন)\s*(পর|পরে)?/i.exec(working);

  const monthNames: Record<string, number> = {january:1,jan:1,januari:1,february:2,feb:2,march:3,mar:3,april:4,apr:4,may:5,june:6,jun:6,july:7,jul:7,august:8,aug:8,september:9,sep:9,october:10,oct:10,november:11,nov:11,december:12,dec:12};
  const monthAlt = Object.keys(monthNames).join('|');
  const ymdName = new RegExp(`\\b(20\\d{2})\\s+(${monthAlt})\\s+(\\d{1,2})\\b`, 'i').exec(working);
  const dmyName = new RegExp(`\\b(\\d{1,2})\\s+(${monthAlt})(?:\\s+(20\\d{2}))?\\b`, 'i').exec(working);
  if (ymdName) {
    dateYmd = `${ymdName[1]}-${String(monthNames[ymdName[2].toLowerCase()]).padStart(2,'0')}-${String(Number(ymdName[3])).padStart(2,'0')}`;
    working = working.replace(ymdName[0], ' ');
  } else if (dmyName) {
    dateYmd = `${dmyName[3] || todayParts.year}-${String(monthNames[dmyName[2].toLowerCase()]).padStart(2,'0')}-${String(Number(dmyName[1])).padStart(2,'0')}`;
    working = working.replace(dmyName[0], ' ');
  } else if (isoDateMatch) {
    dateYmd = isoDateMatch[1];
    working = working.replace(isoDateMatch[0], ' ');
  } else if (weekLaterMatch) {
    dateYmd = addDaysToYmd(todayParts.ymd, resolveCount(weekLaterMatch[1]) * 7);
    working = working.replace(weekLaterMatch[0], ' ');
  } else if (/\bnext week\b/i.test(working) || /(আগামী সপ্তাহে|আগামী সপ্তাহ)/.test(working)) {
    dateYmd = addDaysToYmd(todayParts.ymd, 7);
    working = working.replace(/\bnext week\b|(আগামী সপ্তাহে|আগামী সপ্তাহ)/gi, ' ');
  } else if (dayLaterMatch) {
    dateYmd = addDaysToYmd(todayParts.ymd, resolveCount(dayLaterMatch[1]));
    working = working.replace(dayLaterMatch[0], ' ');
  } else if (
    /\b(porshu|poroshu|parshu|day after tomorrow)\b/i.test(working) ||
    /(আগামী পরশু|পরশু)/.test(working)
  ) {
    dateYmd = addDaysToYmd(todayParts.ymd, 2);
    working = working.replace(/\b(porshu|poroshu|parshu|day after tomorrow)\b|(আগামী পরশু|পরশু)/gi, ' ');
  } else if (
    /\b(kal|klk|kalk|kalker|kalkey|tomorrow|tommorow)\b/i.test(working) ||
    /(আগামীকাল|কালকে|কাল)/.test(working)
  ) {
    dateYmd = addDaysToYmd(todayParts.ymd, 1);
    working = working.replace(
      /\b(kal|klk|kalk|kalker|kalkey|tomorrow|tommorow)\b|(আগামীকাল|কালকে|কাল)/gi,
      ' ',
    );
  } else if (/\b(aj|ajke|aaj|today)\b/i.test(working) || /(আজকে|আজ)/.test(working)) {
    dateYmd = todayParts.ymd;
    working = working.replace(/\b(aj|ajke|aaj|today)\b|(আজকে|আজ)/gi, ' ');
  } else {
    const weekdayMatchers: Array<{ re: RegExp; day: number }> = [
      { re: /\b(sunday|robibar|robbar)\b|(রবিবার)/i, day: 0 },
      { re: /\b(monday|sombar|shombar)\b|(সোমবার)/i, day: 1 },
      { re: /\b(tuesday|mongolbar)\b|(মঙ্গলবার)/i, day: 2 },
      { re: /\b(wednesday|budhbar)\b|(বুধবার)/i, day: 3 },
      { re: /\b(thursday|brihospotibar)\b|(বৃহস্পতিবার)/i, day: 4 },
      { re: /\b(friday|shukrobar|sukrobar)\b|(শুক্রবার)/i, day: 5 },
      { re: /\b(saturday|shonibar|sonibar)\b|(শনিবার)/i, day: 6 },
    ];
    for (const w of weekdayMatchers) {
      const m = w.re.exec(working);
      if (m) {
        const diff = (w.day - todayParts.weekday + 7) % 7 || 7;
        dateYmd = addDaysToYmd(todayParts.ymd, diff);
        working = working.replace(m[0], ' ');
        break;
      }
    }
  }

  // Extract TIME
  const isMorning =
    /\b(sokal|shokal|sokale|shokale|bhor|bhore|vor|fojor|fojore|morning|am)\b/i.test(lower) ||
    /(সকাল|সকালে|ভোর|ভোরে|ফজর)/.test(lower);
  const isNoon = /\b(dupur|dupure|noon|midday)\b/i.test(lower) || /(দুপুর|দুপুরে)/.test(lower);
  const isPmPeriod =
    /\b(bikal|bikele|bikale|sondha|sondhay|sandha|evening|afternoon|rat|raat|night|pm)\b/i.test(
      lower,
    ) || /(বিকাল|বিকালে|বিকেল|বিকেলে|সন্ধ্যা|সন্ধ্যায়|রাত|রাতে)/.test(lower);
  const isRatNight = /\b(rat|raat|night)\b/i.test(lower) || /(রাত|রাতে)/.test(lower);

  let hours: number | null = null;
  let minutes = 0;
  let explicitMeridiem: 'am' | 'pm' | null = null;

  const timePatterns: RegExp[] = [
    /(?:^|\s|at\s)(\d{1,2})[:.](\d{2})\s*(am|pm)?(?:\b|\s|$)/i,
    /(?:^|\s|at\s)(\d{1,2})\s*(am\b|pm\b|tai\b|ta\b|tay\b|baje\b|টায়|টায়|টার|টা)/i,
    /(?:sokal|shokal|sokale|shokale|bhor|dupur|bikal|bikele|sondha|rat|raat|morning|afternoon|evening|night|at|সকাল|সকালে|ভোর|দুপুর|বিকাল|বিকালে|বিকেল|সন্ধ্যা|রাত|রাতে)\s+(\d{1,2})(?:\b|\s|$)/i,
  ];

  for (let i = 0; i < timePatterns.length; i += 1) {
    const m = timePatterns[i].exec(working);
    if (!m) continue;
    const hVal = Number(m[1]);
    if (!Number.isFinite(hVal) || hVal > 23) continue;
    if (i === 0) {
      minutes = Math.min(59, Math.max(0, Number(m[2] || '0')));
      const mer = (m[3] || '').toLowerCase();
      if (mer === 'am' || mer === 'pm') explicitMeridiem = mer;
    } else if (i === 1) {
      const unit = (m[2] || '').toLowerCase();
      if (unit === 'am' || unit === 'pm') explicitMeridiem = unit;
    }
    hours = hVal;
    working = working.replace(m[0], ' ');
    break;
  }

  let timeHHMM: string | null = null;
  if (hours !== null) {
    if (explicitMeridiem === 'pm' && hours < 12) hours += 12;
    else if (explicitMeridiem === 'am' && hours === 12) hours = 0;
    else if (!explicitMeridiem && hours <= 12) {
      if (isNoon && hours >= 1 && hours <= 5) hours += 12;
      else if (isPmPeriod) {
        if (isRatNight && hours === 12) hours = 0;
        else if (hours < 12) hours += 12;
      } else if (isMorning && hours === 12) {
        hours = 0;
      }
    }
    timeHHMM = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  }

  // Strip helper period/filler tokens to isolate clean title
  const cleanedTitle = working
    .replace(
      /\b(tarik|tarikh|date|amr|amar|ami|add\s*task|new\s*task|create\s*task|task|remind\s*me\s*to|remind\s*me|please|plz|at|on|by|for|to|sokal|shokal|sokale|shokale|bhor|bhore|vor|dupur|dupure|noon|bikal|bikele|bikale|sondha|sondhay|sandha|evening|afternoon|morning|rat|raat|night|korte|hobe|ase|ache|joma\s*dite\s*hobe|add\s*koro|set\s*koro)\b/gi,
      ' ',
    )
    .replace(
      /(আমার|কাজ\s*যোগ\s*করো|কাজ\s*যোগ|নতুন\s*কাজ|যোগ\s*করো|মনে\s*করিয়ে\s*দিও|মনে\s*করিয়ে\s*দাও|সকালে|সকাল|ভোরে|ভোর|দুপুরে|দুপুর|বিকালে|বিকাল|বিকেলে|বিকেল|সন্ধ্যায়|সন্ধ্যা|রাতে|রাত|টায়|টায়|টার|টা|এ|তে|দিতে\s*হবে|করতে\s*হবে|আছে|হবে)/gi,
      ' ',
    )
    .replace(/^[,\-–—:;.\s]+|[,\-–—:;.\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Only treat as task intent if there is an explicit cue OR both date and time were found
  if (!hasExplicitTaskCue && !(dateYmd && timeHHMM)) {
    return { kind: 'none' };
  }

  // Require at least date/time or explicit task cue before clarifying
  const partial: Partial<ParsedTaskDraft> = {
    ...(cleanedTitle ? { title: cleanedTitle } : {}),
    ...(dateYmd ? { date: dateYmd } : {}),
    ...(timeHHMM ? { time: timeHHMM } : {}),
  };

  if (!cleanedTitle) {
    return { kind: 'clarify', missing: 'title', partial };
  }
  if (!dateYmd) {
    return { kind: 'clarify', missing: 'date', partial };
  }
  if (!timeHHMM) {
    return { kind: 'clarify', missing: 'time', partial };
  }

  return {
    kind: 'ready',
    draft: {
      title: cleanedTitle,
      date: dateYmd,
      time: timeHHMM,
    },
  };
}
