import type { AlarmRepeat } from './alarms';

export interface ParsedWakeAlarm {
  label: string;
  date: string; // YYYY-MM-DD (local date)
  time: string; // HH:mm (24h)
  repeat: AlarmRepeat;
  formattedTimeLabel: string;
}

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

const BANGLA_WORD_NUMBERS: Record<string, number> = {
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
  ছয়: 6,
  ছয়: 6,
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
  নয়: 9,
  নয়: 9,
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

function toAsciiDigits(input: string): string {
  return input
    .normalize('NFC')
    .replace(/[০-৯]/g, (ch) => BANGLA_DIGITS[ch] ?? ch)
    .trim();
}

export function formatLocalYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function format12HourLabel(hours: number, minutes: number): string {
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const h12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${h12}:${String(minutes).padStart(2, '0')} ${suffix}`;
}

function resolveWordOrDigitCount(token: string): number {
  const num = Number(token);
  if (Number.isFinite(num) && num > 0) return num;
  return BANGLA_WORD_NUMBERS[token.toLowerCase()] ?? 1;
}

/**
 * Local deterministic parser for natural-language Bangla / English / Banglish
 * wake-up alarm commands so common requests work instantly without AI calls.
 *
 * Examples:
 * - "klk sokal 9 tai alarm set koro"
 * - "1 week por sokal 9 tai uthbo alarm dao"
 * - "kal bikele 5:30 pm alarm dao"
 * - "daily sokal 6:15 tai uthbo"
 * - "আগামীকাল সকাল ৮টায় অ্যালার্ম দাও"
 */
export function parseWakeAlarmPhrase(
  rawQuery: string,
  now = new Date(),
  isBn?: boolean,
): ParsedWakeAlarm | null {
  const normalized = toAsciiDigits(rawQuery);
  const lower = normalized.toLowerCase();

  // Do not hijack informational FAQ questions ("kivhabe", "how", "keno", "ki ki", trailing "?")
  if (
    lower.includes('?') ||
    /\b(kivhabe|kibhabe|keno|ki niye|ki ki|how to|what is|explain)\b/.test(lower) ||
    /(কিভাবে|কেন|কী কী|কি নিয়ে)/.test(lower)
  ) {
    return null;
  }

  const hasAlarmCue =
    /(alarm|wake|uthbo|uthe|jagai|jagiye|dako|set koro|alarm dao|অ্যালার্ম|এলার্ম|উঠব|উঠবো|ডাকো|ঘুম থেকে)/.test(
      lower,
    );
  if (!hasAlarmCue) return null;

  // 1) Repeat detection
  let repeat: AlarmRepeat = 'once';
  if (/\b(daily|everyday|every day|protidin|rooj|roj)\b|(প্রতিদিন|রোজ)/.test(lower)) {
    repeat = 'daily';
  } else if (/\b(weekdays|workdays|office days)\b|(সোম-শুক্র|সপ্তাহের দিন)/.test(lower)) {
    repeat = 'weekdays';
  }

  // 2) Time parsing (must find a valid hour to return a reliable confirm card)
  const isMorning =
    /\b(sokal|shokal|sokale|shokale|bhor|bhore|vor|fojor|fojore|morning|am)\b|(সকাল|সকালে|ভোর|ভোরে|ফজর)/.test(
      lower,
    );
  const isNoon = /\b(dupur|dupure|noon|midday)\b|(দুপুর|দুপুরে)/.test(lower);
  const isPmPeriod =
    /\b(bikal|bikele|bikale|sondha|sondhay|sandha|evening|afternoon|rat|raat|night|pm)\b|(বিকাল|বিকালে|বিকেল|বিকেলে|সন্ধ্যা|সন্ধ্যায়|রাত|রাতে)/.test(
      lower,
    );
  const isRatNight = /\b(rat|raat|night)\b|(রাত|রাতে)/.test(lower);

  let hours: number | null = null;
  let minutes = 0;

  // Strip relative day/week expressions so "1 week por" doesn't match as hour 1
  const timeSearchStr = lower
    .replace(
      /\b(\d+|ek|dui|tin|char|pach|choy|sat|shat|one|two|three|four|five)\s*(week|weeks|soptaho|soptahe|day|days|din)\s*(por|pore|later|after|from now)?\b/gi,
      ' ',
    )
    .replace(/((\d+|এক|দুই|তিন|চার|পাঁচ|ছয়|সাত)\s*(সপ্তাহ|দিন)\s*(পর|পরে)?)/gi, ' ');

  const timePatterns = [
    // e.g. "9:30 am", "10:15", "5.30 pm", "৯:১৫"
    /\b(\d{1,2})[:.](\d{2})\s*(am|pm)?\b/i,
    // e.g. "9 am", "9 pm", "9tai", "9 tai", "9 ta", "9 baje", "8টার", "8টায়"
    /(?:^|\s)(\d{1,2})\s*(am\b|pm\b|tai\b|ta\b|tay\b|baje\b|টায়|টায়|টার|টা)/i,
    // Fallback bare number after time period word: e.g. "sokal 9", "সকাল ৮", "rat 11"
    /(?:sokal|shokal|sokale|shokale|bhor|dupur|bikal|bikele|sondha|rat|raat|morning|evening|night|at|সকাল|সকালে|ভোর|দুপুর|বিকাল|বিকালে|বিকেল|সন্ধ্যা|রাত|রাতে)\s+(\d{1,2})(?:\b|\s|$)/i,
  ];

  let explicitMeridiem: 'am' | 'pm' | null = null;

  for (const pat of timePatterns) {
    const m = pat.exec(timeSearchStr);
    if (!m) continue;
    const hVal = Number(m[1]);
    if (!Number.isFinite(hVal) || hVal > 23) continue;

    if (pat === timePatterns[0]) {
      minutes = Math.min(59, Math.max(0, Number(m[2] || '0')));
      const mer = (m[3] || '').toLowerCase();
      if (mer === 'am' || mer === 'pm') explicitMeridiem = mer;
    } else if (pat === timePatterns[1]) {
      const unit = (m[2] || '').toLowerCase();
      if (unit === 'am' || unit === 'pm') explicitMeridiem = unit;
    }
    hours = hVal;
    break;
  }

  // Fallback Bangla word hour like "sokal noy tai" / "dupur baro ta"
  if (hours === null) {
    for (const [word, val] of Object.entries(BANGLA_WORD_NUMBERS)) {
      if (
        new RegExp(`(?:^|\\s)${word}(?:\\s*(?:tai|ta|tay|baje|am|pm|টায়|টায়|টা)|$)`, 'i').test(
          timeSearchStr,
        )
      ) {
        hours = val;
        break;
      }
    }
  }

  if (hours === null) return null;

  // Apply meridiem rules
  if (explicitMeridiem === 'pm' && hours < 12) {
    hours += 12;
  } else if (explicitMeridiem === 'am' && hours === 12) {
    hours = 0;
  } else if (!explicitMeridiem && hours <= 12) {
    if (isNoon) {
      if (hours >= 1 && hours <= 5) hours += 12;
    } else if (isPmPeriod) {
      if (isRatNight && hours === 12) hours = 0;
      else if (hours < 12) hours += 12;
    } else if (isMorning) {
      if (hours === 12) hours = 0;
    } else {
      // No period keyword: if <= 4 and "uthbo" not present keep as morning/upcoming; usually wake alarms 5..11 -> AM
      if (hours === 12) hours = 12;
    }
  }

  // 3) Date calculation
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes, 0, 0);
  let explicitDateMatched = false;

  const weekLaterMatch =
    /\b(\d+|ek|dui|tin|char|one|two|three)\s*(week|weeks|soptaho|soptahe|soptah)\s*(por|pore|later|after)?\b/i.exec(
      lower,
    ) ||
    /(\d+|এক|দুই|তিন|চার)\s*(সপ্তাহ)\s*(পর|পরে)?/i.exec(lower);

  const dayLaterMatch =
    /\b(\d+|ek|dui|tin|char|pach|choy|sat|one|two|three|four|five)\s*(day|days|din)\s*(por|pore|later|after)?\b/i.exec(
      lower,
    ) ||
    /(\d+|এক|দুই|তিন|চার|পাঁচ|ছয়|সাত)\s*(দিন)\s*(পর|পরে)?/i.exec(lower);

  if (weekLaterMatch) {
    const count = resolveWordOrDigitCount(weekLaterMatch[1]);
    target.setDate(target.getDate() + count * 7);
    explicitDateMatched = true;
  } else if (/\bnext week\b|(আগামী সপ্তাহ|আগামী সপ্তাহে)/.test(lower)) {
    target.setDate(target.getDate() + 7);
    explicitDateMatched = true;
  } else if (dayLaterMatch) {
    const count = resolveWordOrDigitCount(dayLaterMatch[1]);
    target.setDate(target.getDate() + count);
    explicitDateMatched = true;
  } else if (/\b(porshu|poroshu|parshu|day after tomorrow)\b|(আগামী পরশু|পরশু)/.test(lower)) {
    target.setDate(target.getDate() + 2);
    explicitDateMatched = true;
  } else if (/\b(\d{1,2})\s*(tarik|tarikh|tarike|date)\b|(\d{1,2})\s*তারিখ/.test(lower)) {
    const day = Number((lower.match(/\b(\d{1,2})\s*(?:tarik|tarikh|tarike|date)\b/) || lower.match(/(\d{1,2})\s*তারিখ/))?.[1]);
    if (day >= 1 && day <= 31) {
      target.setDate(day);
      if (target.getTime() <= now.getTime()) target.setMonth(target.getMonth() + 1);
    }
    explicitDateMatched = true;
  } else if (
    /\b(kal|klk|kalk|kalker|kalkey|tomorrow|tommorow)\b|(আগামীকাল|কালকে|কাল)/.test(lower)
  ) {
    // After midnight, "klk sokal" usually means this coming morning (today).
    if (!(now.getHours() < 5 && isMorning && target.getTime() > now.getTime())) {
      target.setDate(target.getDate() + 1);
    }
    explicitDateMatched = true;
  } else if (/\b(aj|ajke|aaj|today)\b|(আজকে|আজ)/.test(lower)) {
    explicitDateMatched = true;
  } else {
    // Check explicit weekday name
    const weekdayMatchers: Array<{ re: RegExp; day: number }> = [
      { re: /\b(sunday|robibar|robbar)\b|(রবিবার)/, day: 0 },
      { re: /\b(monday|sombar|shombar)\b|(সোমবার)/, day: 1 },
      { re: /\b(tuesday|mongolbar)\b|(মঙ্গলবার)/, day: 2 },
      { re: /\b(wednesday|budhbar)\b|(বুধবার)/, day: 3 },
      { re: /\b(thursday|brihospotibar)\b|(বৃহস্পতিবার)/, day: 4 },
      { re: /\b(friday|shukrobar|sukrobar)\b|(শুক্রবার)/, day: 5 },
      { re: /\b(saturday|shonibar|sonibar)\b|(শনিবার)/, day: 6 },
    ];
    for (const w of weekdayMatchers) {
      if (w.re.test(lower)) {
        const diff = (w.day - target.getDay() + 7) % 7;
        target.setDate(target.getDate() + (diff === 0 && target.getTime() <= now.getTime() ? 7 : diff));
        explicitDateMatched = true;
        break;
      }
    }
  }

  // If no explicit date ("sokal 8 tai alarm dao") or time for today already passed, roll to next occurrence
  if (!explicitDateMatched && target.getTime() <= now.getTime()) {
    target.setDate(target.getDate() + 1);
  } else if (target.getTime() <= now.getTime()) {
    // Even if user typed "aj sokal 7 tai" at 8 AM, safely schedule next day if repeating or bump +1d
    target.setDate(target.getDate() + 1);
  }

  if (repeat === 'weekdays') {
    while (target.getDay() === 0 || target.getDay() === 6) {
      target.setDate(target.getDate() + 1);
    }
  }

  // 4) Derive clean user-friendly label matching active language
  const useBn = isBn ?? /[\u0980-\u09FF]/.test(rawQuery);
  let label = useBn ? 'ওয়েক-আপ অ্যালার্ম' : 'Wake-up Alarm';
  if (/(ফজর|fojor|fajr)/.test(lower)) label = useBn ? 'ফজর / সকালের অ্যালার্ম' : 'Fajr / Morning Alarm';
  else if (/(class|ক্লাস)/.test(lower)) label = useBn ? 'ক্লাসের অ্যালার্ম' : 'Class Wake-Up';
  else if (/(exam|পরীক্ষা|porikkha)/.test(lower)) label = useBn ? 'পরীক্ষার প্রস্তুতির অ্যালার্ম' : 'Exam Prep Wake-Up';
  else if (/(office|অফিস|job|chakri)/.test(lower)) label = useBn ? 'অফিস / কাজের অ্যালার্ম' : 'Office / Work Wake-Up';
  else if (isMorning) label = useBn ? 'সকালের অ্যালার্ম' : 'Morning Alarm';
  else if (isPmPeriod) label = useBn ? 'বিকাল / সন্ধ্যার অ্যালার্ম' : 'Evening Alarm';

  return {
    label,
    date: formatLocalYmd(target),
    time: `${String(target.getHours()).padStart(2, '0')}:${String(target.getMinutes()).padStart(2, '0')}`,
    repeat,
    formattedTimeLabel: format12HourLabel(target.getHours(), target.getMinutes()),
  };
}
