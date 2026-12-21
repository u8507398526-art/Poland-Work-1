import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import fs from 'fs';
import path from 'path';

interface VercelLikeRequest {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
}

interface VercelLikeResponse {
  status: (code: number) => VercelLikeResponse;
  json: (body: unknown) => void;
  setHeader?: (name: string, value: string) => void;
}

interface LocalizedPayload {
  ua: string;
  pl: string;
  ru: string;
}

interface TranslateVacancyResponse {
  title: LocalizedPayload;
  salary: LocalizedPayload;
  shortDescription: LocalizedPayload;
  fullDescription: LocalizedPayload;
}

const BOOTSTRAPPED_ADMIN_EMAILS = new Set([
  'u8507398526@gmail.com',
  'gurtowaia.n@gmail.com',
]);

const translateRateMap = new Map<string, number[]>();
const TRANSLATE_RATE_WINDOW_MS = 60 * 1000;
const TRANSLATE_RATE_MAX = 30;
const TRANSLATE_TIMEOUT_MS = 25_000;

function isTranslateRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (translateRateMap.get(ip) || []).filter(
    (ts) => now - ts < TRANSLATE_RATE_WINDOW_MS
  );
  if (recent.length >= TRANSLATE_RATE_MAX) {
    translateRateMap.set(ip, recent);
    return true;
  }
  recent.push(now);
  translateRateMap.set(ip, recent);
  if (translateRateMap.size > 300) {
    for (const [key, timestamps] of translateRateMap.entries()) {
      const kept = timestamps.filter((ts) => now - ts < TRANSLATE_RATE_WINDOW_MS);
      if (kept.length === 0) translateRateMap.delete(key);
      else translateRateMap.set(key, kept);
    }
  }
  return false;
}

function getClientIp(req: VercelLikeRequest): string {
  const raw = req.headers?.['x-forwarded-for'] || req.headers?.['X-Forwarded-For'];
  const header = Array.isArray(raw) ? raw[0] : raw;
  if (typeof header === 'string' && header.trim()) {
    return header.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function getFirebasePublicApiKey(): string {
  const fromEnv = (process.env.FIREBASE_WEB_API_KEY || '').trim();
  if (fromEnv) return fromEnv;
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { apiKey?: string };
      return typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '';
    }
  } catch {
    // Ignore config read errors
  }
  return '';
}

async function verifyAdminFirebaseToken(idToken: string): Promise<boolean> {
  const apiKey = getFirebasePublicApiKey();
  if (!apiKey || !idToken || idToken.length > 4096) return false;
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return false;
    const data = (await res.json()) as {
      users?: Array<{ email?: string; emailVerified?: boolean }>;
    };
    const user = data.users?.[0];
    if (!user?.email || user.emailVerified !== true) return false;
    return BOOTSTRAPPED_ADMIN_EMAILS.has(user.email.toLowerCase());
  } catch {
    return false;
  }
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          const err = new Error('TRANSLATE_TIMEOUT');
          err.name = 'TimeoutError';
          reject(err);
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function clampString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

const LOCALIZED_OBJECT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    ua: { type: Type.STRING, description: 'Natural Ukrainian translation' },
    pl: { type: Type.STRING, description: 'Natural Polish translation' },
    ru: { type: Type.STRING, description: 'Natural Russian translation' },
  },
  required: ['ua', 'pl', 'ru'],
};

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  res.setHeader?.('Cache-Control', 'no-store');
  res.setHeader?.('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    res.setHeader?.('Allow', 'POST');
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  try {
    const rawAuth = req.headers?.authorization || req.headers?.Authorization;
    const authHeader = Array.isArray(rawAuth) ? rawAuth[0] || '' : rawAuth || '';
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const isVerifiedAdmin = await verifyAdminFirebaseToken(idToken);
    if (!isVerifiedAdmin) {
      res.status(403).json({ error: 'Доступ разрешён только администратору CRM.' });
      return;
    }

    if (isTranslateRateLimited(getClientIp(req))) {
      res.status(429).json({
        error: 'Слишком много запросов на перевод. Подождите минуту и попробуйте снова.',
      });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured in Vercel Environment Variables.' });
      return;
    }

    let rawBody: Record<string, unknown> = {};
    if (typeof req.body === 'string') {
      rawBody = JSON.parse(req.body) as Record<string, unknown>;
    } else if (req.body && typeof req.body === 'object') {
      rawBody = req.body as Record<string, unknown>;
    }

    const title = clampString(rawBody.title, 200);
    const salary = clampString(rawBody.salary, 120);
    const shortDescription = clampString(rawBody.shortDescription, 600);
    const fullDescription = clampString(rawBody.fullDescription, 4000);
    const sourceLangHint =
      rawBody.sourceLang === 'ua' ||
      rawBody.sourceLang === 'pl' ||
      rawBody.sourceLang === 'ru'
        ? rawBody.sourceLang
        : 'auto';

    if (!title && !salary && !shortDescription && !fullDescription) {
      res.status(400).json({ error: 'Nothing to translate. Enter at least a title or description.' });
      return;
    }

    if (title.length + salary.length + shortDescription.length + fullDescription.length > 6000) {
      res.status(400).json({ error: 'Слишком длинный текст для одного запроса (макс. 6000 символов).' });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const prompt = [
      `Source language hint: ${sourceLangHint} (auto-detect actual language of each field if mixed).`,
      'Translate the following Polish recruitment job vacancy into Ukrainian (ua), Polish (pl), and Russian (ru).',
      '',
      JSON.stringify(
        {
          title,
          salary,
          shortDescription,
          fullDescription,
        },
        null,
        2
      ),
    ].join('\n');

    const systemInstruction = [
      'You are a professional recruitment translator for a European staffing agency (Help Work — Poland & EU).',
      'Translate job vacancy fields accurately and idiomatically into Ukrainian (ua), Polish (pl), and Russian (ru).',
      'Rules:',
      '- Automatically detect the input language; keep the original language version accurate and polished.',
      '- Preserve all numbers, salary figures, currency amounts, schedules, bullet points, emojis, and line breaks.',
      '- Adapt hourly currency/unit labels naturally: "зл/год нетто" (ua — година/hour), "zł/godz. netto" or "zł/h netto" (pl), "зл/час нетто" (ru). Same for EUR: "€/год" (ua), "€/godz." (pl), "€/час" (ru).',
      '- Keep standard Polish legal/work terms recognizable (Umowa zlecenie, Umowa o pracę, PESEL UKR, UDT, BHP, Sanepid).',
      '- If an input field is empty, return empty strings for all three languages of that field.',
      '- Strictly respect maximum lengths: title <= 200 chars, salary <= 120 chars, shortDescription <= 600 chars, fullDescription <= 4000 chars.',
    ].join('\n');

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        title: LOCALIZED_OBJECT_SCHEMA,
        salary: LOCALIZED_OBJECT_SCHEMA,
        shortDescription: LOCALIZED_OBJECT_SCHEMA,
        fullDescription: LOCALIZED_OBJECT_SCHEMA,
      },
      required: ['title', 'salary', 'shortDescription', 'fullDescription'],
    };

    const attempts: Array<{ model: string; useThinking: boolean; delayMs: number }> = [
      { model: 'gemini-4-hydrogen', useThinking: true, delayMs: 0 },
      { model: 'gemini-3.1-flash-lite', useThinking: false, delayMs: 400 },
      { model: 'gemini-3.1-flash-lite', useThinking: false, delayMs: 1200 },
    ];

    let rawText = '';
    let lastError: unknown = null;

    for (const attempt of attempts) {
      if (attempt.delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, attempt.delayMs));
      }
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model: attempt.model,
            contents: prompt,
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              ...(attempt.useThinking
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
              responseSchema,
            },
          }),
          TRANSLATE_TIMEOUT_MS
        );
        const candidateText = (response.text ?? '').trim();
        if (candidateText) {
          rawText = candidateText;
          break;
        }
        lastError = new Error('Empty translation response');
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        if (err instanceof Error && err.name === 'TimeoutError') {
          break;
        }
        const isTransient =
          /503|429|500|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded|temporarily/i.test(
            msg
          );
        if (!isTransient && attempt.model === 'gemini-3.1-flash-lite') {
          break;
        }
      }
    }

    if (!rawText) {
      const isTimeout = lastError instanceof Error && lastError.name === 'TimeoutError';
      if (isTimeout) {
        res.status(504).json({
          error: 'Превышено время ожидания перевода (25 сек). Попробуйте нажать «Перевести» ещё раз.',
        });
        return;
      }
      const errMsg = lastError instanceof Error ? lastError.message : '';
      const isOverloaded = /503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded/i.test(
        errMsg
      );
      res.status(isOverloaded ? 503 : 502).json({
        error: isOverloaded
          ? 'Сервис перевода временно перегружен — попробуйте нажать «Перевести» ещё раз через пару секунд.'
          : 'Не удалось выполнить автоперевод. Попробуйте ещё раз.',
      });
      return;
    }

    const parsed = JSON.parse(rawText) as TranslateVacancyResponse;

    const sanitizeLocalized = (
      obj: Partial<LocalizedPayload> | undefined,
      fallback: string,
      maxLen: number
    ): LocalizedPayload => ({
      ua: clampString(obj?.ua || fallback, maxLen),
      pl: clampString(obj?.pl || fallback, maxLen),
      ru: clampString(obj?.ru || fallback, maxLen),
    });

    res.status(200).json({
      title: sanitizeLocalized(parsed.title, title, 200),
      salary: sanitizeLocalized(parsed.salary, salary, 120),
      shortDescription: sanitizeLocalized(parsed.shortDescription, shortDescription, 600),
      fullDescription: sanitizeLocalized(parsed.fullDescription, fullDescription, 4000),
    });
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : 'Translation failed.';
    console.error('[/api/translate-vacancy] error:', err);
    const isOverloaded = /503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded/i.test(
      rawMsg
    );
    res.status(isOverloaded ? 503 : 500).json({
      error: isOverloaded
        ? 'Сервис перевода временно перегружен — попробуйте нажать «Перевести» ещё раз через пару секунд.'
        : rawMsg,
    });
  }
}
