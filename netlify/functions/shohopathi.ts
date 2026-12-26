import { GoogleGenAI } from '@google/genai';

interface NetlifyEvent {
  httpMethod?: string;
  body?: string | null;
}

interface NetlifyResponse {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}

const HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
};

function json(statusCode: number, payload: Record<string, unknown>): NetlifyResponse {
  return {
    statusCode,
    headers: HEADERS,
    body: JSON.stringify(payload),
  };
}

/**
 * Server-side Netlify Function for সহপাঠী complex questions.
 * Reads GEMINI_API_KEY strictly from Netlify server environment variables.
 * Never exposes API keys in browser bundles or returns simulated/sample answers.
 */
export async function handler(event: NetlifyEvent): Promise<NetlifyResponse> {
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: {
        ...HEADERS,
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
      body: '',
    };
  }

  if (event.httpMethod !== 'POST') {
    return json(405, { error: 'method_not_allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return json(503, { error: 'gemini_not_configured' });
  }

  let body: { message?: unknown; language?: unknown };
  try {
    body = JSON.parse(event.body || '{}') as { message?: unknown; language?: unknown };
  } catch {
    return json(400, { error: 'invalid_json' });
  }

  const message = typeof body.message === 'string' ? body.message.trim() : '';
  const language = body.language === 'bn' ? 'bn' : 'en';

  if (!message || message.length > 1000) {
    return json(400, { error: 'invalid_message' });
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const systemInstruction =
      language === 'bn'
        ? 'আপনি সময়মতো অ্যাপের সহকারী "সহপাঠী"। শুধুমাত্র শুদ্ধ বাংলায় সংক্ষিপ্ত ও স্পষ্ট উত্তর দিন (প্রয়োজনে শুধু সময়মতো বা Google Drive-এর মতো সঠিক নাম ইংরেজিতে থাকতে পারে)। কোনো ব্যবহারকারীর কাল্পনিক কাজ, পরীক্ষা, ডেডলাইন বা পরিকল্পনা কখনোই বানিয়ে বলবেন না। আপনার কাছে ব্যবহারকারীর ব্যক্তিগত ডেটা না থাকলে তা স্পষ্টভাবে বলুন।'
        : 'You are Shohopathi, the assistant inside the সময়মতো productivity app. Answer concisely and helpfully in clear English only. Never invent fake tasks, exams, deadlines, or schedules for the user. If you do not have access to their personal saved records, state that honestly.';

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: message,
      system_instruction: systemInstruction,
      store: false,
    });

    const reply = interaction.output_text?.trim();
    if (!reply) {
      return json(502, { error: 'empty_model_output' });
    }

    return json(200, { reply });
  } catch (err) {
    const messageText = err instanceof Error ? err.message : String(err);
    if (/429|RESOURCE_EXHAUSTED|quota/i.test(messageText)) {
      return json(429, { error: 'rate_limit' });
    }
    return json(502, { error: 'upstream_error' });
  }
}
