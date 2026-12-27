import { GoogleGenAI } from '@google/genai';
import { AuthVerificationError, verifyFirebaseBearerToken } from './_lib/firebaseAuth.js';
import {
  applyCors,
  BodyReadError,
  checkRateLimit,
  readJsonBody,
  sendJson,
  type ApiRequest,
  type ApiResponse,
} from './_lib/http.js';

const MAX_BODY_BYTES = 8 * 1024; // 8 KB
const MAX_MESSAGE_LENGTH = 1000;
const RATE_LIMIT_MAX = 20;
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute
const MODEL_TIMEOUT_MS = 25 * 1000; // 25 seconds

function sanitizeMessage(raw: string): string {
  // Strip ASCII control characters except newlines and tabs
  return raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('UPSTREAM_TIMEOUT')), timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

/**
 * Vercel Serverless Function: POST /api/shohopathi
 * - Reads GEMINI_API_KEY strictly from server environment variables.
 * - Verifies Firebase ID token (`Authorization: Bearer`) before calling Gemini.
 * - Returns honest BN/EN JSON errors when unconfigured, unauthorized, rate-limited, or timed out.
 */
export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  applyCors(req, res, 'POST, OPTIONS');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, {
      error: 'method_not_allowed',
      messageEn: 'Method not allowed.',
      messageBn: 'এই অনুরোধ পদ্ধতি অনুমোদিত নয়।',
    });
    return;
  }

  let authUser;
  try {
    authUser = await verifyFirebaseBearerToken(req, { requireVerifiedEmail: true });
  } catch (err) {
    if (err instanceof AuthVerificationError) {
      sendJson(res, err.statusCode, {
        error: err.code,
        messageEn:
          err.code === 'email_not_verified'
            ? 'Please verify your email address before using Shohopathi AI.'
            : 'Please sign in to use Shohopathi AI.',
        messageBn:
          err.code === 'email_not_verified'
            ? 'সহপাঠী ব্যবহার করতে অনুগ্রহ করে আগে আপনার ইমেইল যাচাই করুন।'
            : 'সহপাঠী ব্যবহার করতে অনুগ্রহ করে আগে লগইন করুন।',
      });
      return;
    }
    sendJson(res, 401, {
      error: 'invalid_token',
      messageEn: 'Authentication failed.',
      messageBn: 'পরিচয় যাচাই করা যায়নি।',
    });
    return;
  }

  if (!checkRateLimit(`shohopathi:${authUser.uid}`, RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_MS)) {
    sendJson(res, 429, {
      error: 'rate_limit',
      messageEn: 'Too many requests right now. Please wait a moment and try again.',
      messageBn: 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ অপেক্ষা করে আবার চেষ্টা করুন।',
    });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    sendJson(res, 503, {
      error: 'gemini_not_configured',
      messageEn: "Shohopathi's AI service is currently unavailable.",
      messageBn: 'এই মুহূর্তে সহপাঠীর এআই সেবা চালু নেই।',
    });
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req, MAX_BODY_BYTES);
  } catch (err) {
    if (err instanceof BodyReadError) {
      sendJson(res, err.statusCode, {
        error: err.code,
        messageEn:
          err.code === 'payload_too_large'
            ? 'Your message is too large.'
            : 'Invalid request body.',
        messageBn:
          err.code === 'payload_too_large'
            ? 'আপনার বার্তাটি অনেক বড়।'
            : 'অনুরোধের তথ্য সঠিক নয়।',
      });
      return;
    }
    sendJson(res, 400, {
      error: 'invalid_json',
      messageEn: 'Invalid request body.',
      messageBn: 'অনুরোধের তথ্য সঠিক নয়।',
    });
    return;
  }

  const rawMessage = typeof body.message === 'string' ? body.message : '';
  const message = sanitizeMessage(rawMessage);
  const language = body.language === 'bn' ? 'bn' : 'en';

  if (!message || message.length > MAX_MESSAGE_LENGTH) {
    sendJson(res, 400, {
      error: 'invalid_message',
      messageEn: `Please enter a message between 1 and ${MAX_MESSAGE_LENGTH} characters.`,
      messageBn: `অনুগ্রহ করে ১ থেকে ${MAX_MESSAGE_LENGTH} অক্ষরের মধ্যে একটি বার্তা লিখুন।`,
    });
    return;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'shomoymoto-vercel' } },
    });

    const systemInstruction =
      `Current date and time in Asia/Dhaka: ${new Date().toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' })}. Always use Asia/Dhaka time for today, tomorrow, alarms and deadlines. ` + 'You are Shohopathi, the friendly assistant inside the Shomoymoto app. Reply in the same language style as the user: Bangla script if they write Bangla, Banglish if they write Banglish, English if they write English. Keep replies short, warm and clear. ' +
      'App knowledge: Shomoymoto helps with tasks, exams, alarms, calendar agenda, daily/monthly expenses (user writes the place/category in their own words), notes, documents in the user own Google Drive, Google Calendar reminders, official government job links (users apply on the official site, Shomoymoto only tracks records), notice photo reading, Bangla/English, dark/light mode and PWA install. ' +
      'Never invent the user tasks, exams, deadlines, expenses or documents. If you do not have their personal data, say so and guide them to the right page or quick action. For creating a task or alarm, ask for missing date/time instead of guessing. After midnight, "klk sokal" means this coming morning. If the user corrects a date or time, accept the correction. Never mention internal systems, keys, models or costs.';

    const interaction = await withTimeout(
      ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: message,
        config: { systemInstruction },
      }),
      MODEL_TIMEOUT_MS,
    );

    const reply = interaction.text?.trim();
    if (!reply) {
      sendJson(res, 502, {
        error: 'empty_model_output',
        messageEn: 'Could not generate a response right now. Please try again.',
        messageBn: 'এই মুহূর্তে উত্তর তৈরি করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
      });
      return;
    }

    sendJson(res, 200, { reply });
  } catch (err) {
    const messageText = err instanceof Error ? err.message : String(err);
    if (messageText === 'UPSTREAM_TIMEOUT') {
      sendJson(res, 504, {
        error: 'timeout',
        messageEn: 'The AI request timed out. Please try again.',
        messageBn: 'উত্তর আসতে বেশি সময় লেগেছে। অনুগ্রহ করে আবার চেষ্টা করুন।',
      });
      return;
    }
    if (/429|RESOURCE_EXHAUSTED|quota/i.test(messageText)) {
      sendJson(res, 429, {
        error: 'rate_limit',
        messageEn: "Shohopathi's AI service has reached its rate limit right now.",
        messageBn: 'এই মুহূর্তে সহপাঠীর এআই সেবার সীমা শেষ হয়েছে।',
      });
      return;
    }
    sendJson(res, 502, {
      error: 'upstream_error',
      messageEn: 'Could not reach the AI service right now. Please try again later.',
      messageBn: 'এই মুহূর্তে এআই সেবার সাথে সংযোগ করা যাচ্ছে না। কিছুক্ষণ পর আবার চেষ্টা করুন।',
    });
  }
}
