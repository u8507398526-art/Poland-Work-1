import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function clampString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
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

const LOCALIZED_OBJECT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    ua: { type: Type.STRING, description: 'Natural Ukrainian translation' },
    pl: { type: Type.STRING, description: 'Natural Polish translation' },
    ru: { type: Type.STRING, description: 'Natural Russian translation' },
  },
  required: ['ua', 'pl', 'ru'],
};

const BOOTSTRAPPED_ADMIN_EMAILS = new Set([
  'u8507398526@gmail.com',
  'gurtowaia.n@gmail.com',
]);

interface RuntimeTelegramConfig {
  botToken: string;
  chatId: string;
  enabled: boolean;
}

// Server-memory cache populated only by a verified Firebase Admin (never written to disk, never returned to clients)
let runtimeTelegramConfig: RuntimeTelegramConfig | null = null;

// Lightweight per-IP rate limiter for public /api/notify-telegram (max 5 alerts per hour per IP)
const notifyRateMap = new Map<string, number[]>();
const NOTIFY_RATE_WINDOW_MS = 60 * 60 * 1000;
const NOTIFY_RATE_MAX = 5;

const translateRateMap = new Map<string, number[]>();
const TRANSLATE_RATE_WINDOW_MS = 60 * 1000;
const TRANSLATE_RATE_MAX = 30;
const TRANSLATE_TIMEOUT_MS = 25_000;

function checkRateLimit(
  bucket: Map<string, number[]>,
  ip: string,
  windowMs: number,
  maxRequests: number
): boolean {
  const now = Date.now();
  const recent = (bucket.get(ip) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= maxRequests) {
    bucket.set(ip, recent);
    return true;
  }
  recent.push(now);
  bucket.set(ip, recent);
  if (bucket.size > 500) {
    for (const [key, timestamps] of bucket.entries()) {
      const kept = timestamps.filter((ts) => now - ts < windowMs);
      if (kept.length === 0) bucket.delete(key);
      else bucket.set(key, kept);
    }
  }
  return false;
}

function isRateLimited(ip: string): boolean {
  return checkRateLimit(notifyRateMap, ip, NOTIFY_RATE_WINDOW_MS, NOTIFY_RATE_MAX);
}

function isTranslateRateLimited(ip: string): boolean {
  return checkRateLimit(translateRateMap, ip, TRANSLATE_RATE_WINDOW_MS, TRANSLATE_RATE_MAX);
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

function getFirebasePublicApiKey(): string {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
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

function escapeTelegramHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function sanitizeDigits(value: string): string {
  return value.replace(/[^\d]/g, '');
}

function buildSafeTelegramHref(username: string, phone: string): string {
  const trimmed = username.trim();
  if (trimmed) {
    if (/^[\d+\s()-]{7,}$/.test(trimmed)) {
      const digits = sanitizeDigits(trimmed);
      return digits ? `https://t.me/+${digits}` : '';
    }
    const cleaned = trimmed.replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, '');
    if (cleaned) return `https://t.me/${encodeURIComponent(cleaned)}`;
  }
  const digits = sanitizeDigits(phone);
  return digits ? `https://t.me/+${digits}` : '';
}

function formatServerCandidateTelegramHtml(
  body: Record<string, unknown>,
  crmBaseUrl: string
): {
  valid: boolean;
  html: string;
} {
  const fullName = clampString(body.fullName, 150);
  const phone = clampString(body.phone, 40);
  const digits = sanitizeDigits(phone);
  if (fullName.length < 2 || digits.length < 7 || digits.length > 16 || body.rodoAccepted !== true) {
    return { valid: false, html: '' };
  }
  const rawCandidateId = clampString(body.candidateId, 128);
  const safeCandidateId = /^[a-zA-Z0-9_-]{1,128}$/.test(rawCandidateId) ? rawCandidateId : '';
  const crmMatchUrl =
    crmBaseUrl && safeCandidateId
      ? `${crmBaseUrl}/?matchCandidate=${encodeURIComponent(safeCandidateId)}`
      : '';

  const vacancyLabel = clampString(body.vacancyLabel, 240) || 'Анкета в базу (общая)';
  const sphereLabel = clampString(body.sphereLabel, 240) || '—';
  const applicantTypeLabel = clampString(body.applicantTypeLabel, 80);
  const citizenshipLabel = clampString(body.citizenshipLabel, 100);
  const locationLabel = clampString(body.locationLabel, 80);
  const urgencyLabel = clampString(body.urgencyLabel, 80);
  const relocationLabel = clampString(body.relocationLabel, 180);
  const workConditionsLabel = clampString(body.workConditionsLabel, 180);
  const currentCity = clampString(body.currentCity, 100) || '—';
  const ageNum =
    typeof body.age === 'number' && Number.isFinite(body.age) && body.age >= 16 && body.age <= 90
      ? Math.round(body.age)
      : null;
  const documentLabel = clampString(body.documentLabel, 80) || '—';
  const polishLabel = clampString(body.polishLabel, 80) || '—';
  const sanepidLabel = clampString(body.sanepidLabel, 80) || '—';
  const driverLabel = clampString(body.driverLabel, 120) || '—';
  const housingLabel = clampString(body.housingLabel, 40) || '—';
  const experience = clampString(body.experience, 1000);
  const comment = clampString(body.comment, 1000);
  const activeMessengers = clampString(body.activeMessengers, 80);
  const telegramUsername = clampString(body.telegramUsername, 80);
  const leadSourceLabel = clampString(body.leadSourceLabel, 100);
  const referredBy = clampString(body.referredBy, 120);

  const waUrl = digits ? `https://wa.me/${digits}` : '';
  const tgUrl = buildSafeTelegramHref(telegramUsername, phone);
  const viberUrl = digits ? `viber://chat?number=%2B${digits}` : '';

  const lines = [
    `💜 <b>Новая заявка Help Work</b>`,
    `📌 <b>Вакансия:</b> ${escapeTelegramHtml(vacancyLabel)}`,
    leadSourceLabel ? `📣 <b>Источник:</b> ${escapeTelegramHtml(leadSourceLabel)}` : '',
    referredBy ? `🤝 <b>По рекомендации:</b> ${escapeTelegramHtml(referredBy)}` : '',
    ``,
    `👤 <b>Кандидат:</b> ${escapeTelegramHtml(fullName)}`,
    applicantTypeLabel ? `👥 <b>Кто ищет:</b> ${escapeTelegramHtml(applicantTypeLabel)}` : '',
    citizenshipLabel ? `🏳️ <b>Гражданство:</b> ${escapeTelegramHtml(citizenshipLabel)}` : '',
    ageNum ? `🎂 <b>Возраст:</b> ${ageNum}` : '',
    locationLabel ? `🌍 <b>Где сейчас:</b> ${escapeTelegramHtml(locationLabel)}` : '',
    urgencyLabel ? `⏱ <b>Выход:</b> ${escapeTelegramHtml(urgencyLabel)}` : '',
    `📍 <b>Город сейчас:</b> ${escapeTelegramHtml(currentCity)}`,
    relocationLabel ? `🧭 <b>Переезд:</b> ${escapeTelegramHtml(relocationLabel)}` : '',
    `💼 <b>Сферы:</b> ${escapeTelegramHtml(sphereLabel)}`,
    workConditionsLabel ? `⚙️ <b>Условия:</b> ${escapeTelegramHtml(workConditionsLabel)}` : '',
    `📄 <b>Документы:</b> ${escapeTelegramHtml(documentLabel)}`,
    `🗣 <b>Польский:</b> ${escapeTelegramHtml(polishLabel)}`,
    `🩺 <b>Санкнижка:</b> ${escapeTelegramHtml(sanepidLabel)}`,
    `🚘 <b>Права:</b> ${escapeTelegramHtml(driverLabel)}`,
    `🏠 <b>Нужно жильё:</b> ${escapeTelegramHtml(housingLabel)}`,
    experience ? `🛠 <b>Опыт:</b> ${escapeTelegramHtml(experience)}` : '',
    comment ? `💬 <b>Комментарий:</b> ${escapeTelegramHtml(comment)}` : '',
    ``,
    `📞 <b>Телефон:</b> <code>${escapeTelegramHtml(phone)}</code>`,
    activeMessengers ? `📲 <b>Мессенджеры:</b> ${escapeTelegramHtml(activeMessengers)}` : '',
    telegramUsername
      ? `✈️ <b>Telegram:</b> ${escapeTelegramHtml(telegramUsername.startsWith('@') ? telegramUsername : `@${telegramUsername}`)}`
      : '',
    ``,
    `⚡️ <b>Быстрая связь:</b>`,
    waUrl ? `• <a href="${waUrl}">Написать в WhatsApp</a>` : '',
    tgUrl ? `• <a href="${tgUrl}">Открыть Telegram</a>` : '',
    viberUrl ? `• Viber: <code>${viberUrl}</code>` : '',
    crmMatchUrl ? `` : '',
    crmMatchUrl ? `🔎 <a href="${crmMatchUrl}">Подобрать вакансию в CRM</a>` : '',
  ].filter(Boolean);

  return { valid: true, html: lines.join('\n') };
}

async function createServer() {
  const app = express();
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });
  app.use(express.json({ limit: '1mb' }));

  // Verified Admin-only endpoint to sync Telegram bot settings into server RAM for preview/Node runtime
  app.post('/api/telegram-sync', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const isVerifiedAdmin = await verifyAdminFirebaseToken(idToken);
      if (!isVerifiedAdmin) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }

      const botToken = clampString(req.body?.botToken, 200);
      const chatId = clampString(req.body?.chatId, 80);
      const enabled = Boolean(req.body?.enabled);

      runtimeTelegramConfig = { botToken, chatId, enabled };
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to sync Telegram settings.' });
    }
  });

  // Public candidate notification relay — keeps Telegram Bot Token strictly on the server
  app.post('/api/notify-telegram', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const bodyObj =
        req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};

      // Silent honeypot filter for automated bots
      if (typeof bodyObj.website === 'string' && bodyObj.website.trim().length > 0) {
        res.status(200).json({ sent: false, reason: 'filtered' });
        return;
      }

      const forwarded = typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : req.socket.remoteAddress || 'unknown';
      if (isRateLimited(forwarded)) {
        res.status(429).json({ sent: false, reason: 'rate_limited' });
        return;
      }

      const envToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
      const envChatId = (process.env.TELEGRAM_CHAT_ID || '').trim();
      const useEnv = Boolean(envToken && envChatId);
      const useRuntime = Boolean(
        runtimeTelegramConfig?.enabled &&
          runtimeTelegramConfig.botToken &&
          runtimeTelegramConfig.chatId
      );

      if (!useEnv && !useRuntime) {
        res.status(200).json({ sent: false, reason: 'not_configured' });
        return;
      }

      const botToken = useEnv ? envToken : runtimeTelegramConfig!.botToken;
      const chatId = useEnv ? envChatId : runtimeTelegramConfig!.chatId;
      const envAppUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
      const protoHeader = req.headers['x-forwarded-proto'];
      const proto = typeof protoHeader === 'string' ? protoHeader.split(',')[0].trim() : req.protocol;
      const host = req.get('host') || '';
      const inferredBase = host && (proto === 'http' || proto === 'https') ? `${proto}://${host}` : '';
      const crmBaseUrl = /^https?:\/\//i.test(envAppUrl) ? envAppUrl : inferredBase;

      const formatted = formatServerCandidateTelegramHtml(bodyObj, crmBaseUrl);
      if (!formatted.valid) {
        res.status(400).json({ sent: false, reason: 'invalid_payload' });
        return;
      }

      const tgRes = await fetch(
        `https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: formatted.html,
            parse_mode: 'HTML',
            disable_web_page_preview: true,
          }),
        }
      );

      if (!tgRes.ok) {
        res.status(200).json({ sent: false, reason: `HTTP ${tgRes.status}` });
        return;
      }
      const data = (await tgRes.json()) as { ok?: boolean; description?: string };
      res.status(200).json({ sent: Boolean(data.ok), reason: data.description });
    } catch (err: unknown) {
      const reason = err instanceof Error ? err.message : 'network_error';
      res.status(200).json({ sent: false, reason });
    }
  });

  app.post('/api/translate-vacancy', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const authHeader = req.headers.authorization || '';
      const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const isVerifiedAdmin = await verifyAdminFirebaseToken(idToken);
      if (!isVerifiedAdmin) {
        res.status(403).json({ error: 'Доступ разрешён только администратору CRM.' });
        return;
      }

      const forwarded = typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : req.socket.remoteAddress || 'unknown';
      if (isTranslateRateLimited(forwarded)) {
        res.status(429).json({
          error: 'Слишком много запросов на перевод. Подождите минуту и попробуйте снова.',
        });
        return;
      }

      const title = clampString(req.body?.title, 200);
      const salary = clampString(req.body?.salary, 120);
      const shortDescription = clampString(req.body?.shortDescription, 600);
      const fullDescription = clampString(req.body?.fullDescription, 4000);
      const sourceLangHint =
        req.body?.sourceLang === 'ua' ||
        req.body?.sourceLang === 'pl' ||
        req.body?.sourceLang === 'ru'
          ? req.body.sourceLang
          : 'auto';

      if (!title && !salary && !shortDescription && !fullDescription) {
        res.status(400).json({ error: 'Nothing to translate. Enter at least a title or description.' });
        return;
      }

      if (title.length + salary.length + shortDescription.length + fullDescription.length > 6000) {
        res.status(400).json({ error: 'Слишком длинный текст для одного запроса (макс. 6000 символов).' });
        return;
      }

      const ai = getGeminiClient();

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
        if (lastError instanceof Error && lastError.name === 'TimeoutError') {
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

      res.json({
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
  });

  // Admin-only AI vacancy parser: extracts structured fields + RU/UA/PL copy from raw agency message
  app.post('/api/parse-vacancy', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const isVerifiedAdmin = await verifyAdminFirebaseToken(idToken);
      if (!isVerifiedAdmin) {
        res.status(403).json({ error: 'Доступ разрешён только администратору CRM.' });
        return;
      }

      const rawText = clampString(req.body?.rawText, 6000);
      if (rawText.length < 15) {
        res.status(400).json({ error: 'Вставьте текст вакансии (минимум 15 символов).' });
        return;
      }

      const citiesInput = Array.isArray(req.body?.cities)
        ? (req.body.cities as Array<{ id?: unknown; name?: unknown }>)
            .slice(0, 120)
            .map((c) => ({
              id: clampString(c?.id, 80),
              name: clampString(c?.name, 100),
            }))
            .filter((c) => c.id && c.name)
        : [];

      const categoriesInput = Array.isArray(req.body?.categories)
        ? (req.body.categories as Array<{ id?: unknown; name?: unknown }>)
            .slice(0, 80)
            .map((c) => ({
              id: clampString(c?.id, 80),
              name: clampString(c?.name, 100),
            }))
            .filter((c) => c.id && c.name)
        : [];

      const validCityIds = new Set(citiesInput.map((c) => c.id));
      const validCategoryIds = new Set(categoriesInput.map((c) => c.id));
      const todayIso = new Date().toISOString().slice(0, 10);

      const ai = getGeminiClient();

      const systemInstruction = [
        'You are an expert recruitment operations assistant for Help Work (staffing in Poland and EU).',
        'Parse a raw job posting pasted from a partner agency (Telegram/Viber/email) into structured fields and clean, candidate-friendly descriptions in Ukrainian (ua), Polish (pl), and Russian (ru).',
        'CRITICAL RULES:',
        '- NEVER include private factory/employer brand names, coordinator phone numbers, or strict age limits in the public title, shortDescription, or fullDescription (keep public copy compliant and clean; extract factory/employer brand name into factoryName and strict age cap into maxAgeLimit).',
        '- Public title <= 140 chars, clear and attractive (e.g. "Работник склада брендовой одежды").',
        '- Public salary <= 100 chars with natural localized units ("зл/год нетто" UA, "zł/h netto" PL, "зл/час нетто" RU). Preserve student/PIT-0 rates if mentioned.',
        '- Public shortDescription <= 350 chars (1–2 crisp sentences summarizing duties, housing, shift).',
        '- Public fullDescription <= 3500 chars, neatly structured with bullet points/emojis (Обязанности, График, Ставка, Жильё, Требования).',
        '- Match matchedCityId ONLY to one of the provided city IDs if clearly matching (otherwise "").',
        '- Match matchedCategoryId ONLY to one of the provided category IDs (otherwise "").',
        '- For tags, pick only applicable values from: housing, noExperience, forMen, forWomen, forCouples, urgent.',
        '- For acceptedCitizenships, ONLY populate if the posting explicitly mentions specific nationalities (codes: PL, UA, BY, MD, GE, OTHER). Leave empty [] if open to all / not restricted.',
        '- For nextArrivalDate, extract YYYY-MM-DD relative to today (' + todayIso + ') if a specific arrival date is mentioned; otherwise "".',
        '- For spotsLeft, return integer > 0 if number of open spots is stated, otherwise -1.',
        '- For maxAgeLimit, return integer between 25 and 70 if an explicit age limit (e.g. "до 50 лет", "do 45 lat") is stated, otherwise -1.',
      ].join('\n');

      const prompt = [
        `Today's date: ${todayIso}`,
        `Available cities (pick matchedCityId from here if matching): ${JSON.stringify(citiesInput)}`,
        `Available categories (pick matchedCategoryId from here): ${JSON.stringify(categoriesInput)}`,
        '',
        'RAW AGENCY JOB POSTING:',
        rawText,
      ].join('\n');

      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          title: LOCALIZED_OBJECT_SCHEMA,
          salary: LOCALIZED_OBJECT_SCHEMA,
          shortDescription: LOCALIZED_OBJECT_SCHEMA,
          fullDescription: LOCALIZED_OBJECT_SCHEMA,
          matchedCityId: { type: Type.STRING },
          matchedCategoryId: { type: Type.STRING },
          tags: {
            type: Type.ARRAY,
            items: {
              type: Type.STRING,
              enum: ['housing', 'noExperience', 'forMen', 'forWomen', 'forCouples', 'urgent'],
            },
          },
          nextArrivalDate: { type: Type.STRING, description: 'YYYY-MM-DD or empty string' },
          spotsLeft: { type: Type.INTEGER, description: 'Open spots count or -1 if unspecified' },
          requiresSanepid: { type: Type.BOOLEAN },
          locationRequirement: {
            type: Type.STRING,
            enum: ['in_poland_only', 'accepts_abroad'],
          },
          shiftType: {
            type: Type.STRING,
            enum: ['day_only', 'day_and_night'],
          },
          workHours: {
            type: Type.STRING,
            enum: ['8h', '10_12h', 'flexible'],
          },
          temperatureType: {
            type: Type.STRING,
            enum: ['warm', 'cool'],
          },
          polishRequirement: {
            type: Type.STRING,
            enum: ['none', 'basic', 'conversational'],
          },
          requiredDriverCategories: {
            type: Type.ARRAY,
            items: {
              type: Type.STRING,
              enum: ['B', 'C', 'C+E', 'D', 'UDT'],
            },
          },
          hasPit0Bonus: { type: Type.BOOLEAN },
          acceptedCitizenships: {
            type: Type.ARRAY,
            items: {
              type: Type.STRING,
              enum: ['PL', 'UA', 'BY', 'MD', 'GE', 'OTHER'],
            },
          },
          acceptedCitizenshipOther: { type: Type.STRING },
          factoryName: { type: Type.STRING, description: 'Private factory/company name or empty string' },
          maxAgeLimit: { type: Type.INTEGER, description: 'Age limit number (e.g. 50) or -1 if none' },
        },
        required: [
          'title',
          'salary',
          'shortDescription',
          'fullDescription',
          'matchedCityId',
          'matchedCategoryId',
          'tags',
          'nextArrivalDate',
          'spotsLeft',
          'requiresSanepid',
          'locationRequirement',
          'shiftType',
          'workHours',
          'temperatureType',
          'polishRequirement',
          'requiredDriverCategories',
          'hasPit0Bonus',
          'acceptedCitizenships',
          'acceptedCitizenshipOther',
          'factoryName',
          'maxAgeLimit',
        ],
      };

      const attempts: Array<{ model: string; useThinking: boolean; delayMs: number }> = [
        { model: 'gemini-4-hydrogen', useThinking: true, delayMs: 0 },
        { model: 'gemini-3.1-flash-lite', useThinking: false, delayMs: 400 },
        { model: 'gemini-3.1-flash-lite', useThinking: false, delayMs: 1200 },
      ];

      let modelOutput = '';
      let lastError: unknown = null;

      for (const attempt of attempts) {
        if (attempt.delayMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, attempt.delayMs));
        }
        try {
          const response = await ai.models.generateContent({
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
          });
          const candidateText = (response.text ?? '').trim();
          if (candidateText) {
            modelOutput = candidateText;
            break;
          }
          lastError = new Error('Empty parse response');
        } catch (err) {
          lastError = err;
          const msg = err instanceof Error ? err.message : String(err);
          const isTransient =
            /503|429|500|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded|temporarily/i.test(
              msg
            );
          if (!isTransient && attempt.model === 'gemini-3.1-flash-lite') {
            break;
          }
        }
      }

      if (!modelOutput) {
        const errMsg = lastError instanceof Error ? lastError.message : '';
        const isOverloaded = /503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded/i.test(
          errMsg
        );
        res.status(isOverloaded ? 503 : 502).json({
          error: isOverloaded
            ? 'ИИ-сервис временно перегружен — попробуйте нажать «Разобрать» ещё раз через пару секунд.'
            : 'Не удалось разобрать текст вакансии. Попробуйте ещё раз.',
        });
        return;
      }

      const parsed = JSON.parse(modelOutput) as Record<string, unknown>;
      const sanitizeLocalized = (
        obj: unknown,
        maxLen: number
      ): LocalizedPayload => {
        const rec = obj && typeof obj === 'object' ? (obj as Partial<LocalizedPayload>) : {};
        return {
          ua: clampString(rec.ua || rec.ru || rec.pl || '', maxLen),
          pl: clampString(rec.pl || rec.ru || rec.ua || '', maxLen),
          ru: clampString(rec.ru || rec.ua || rec.pl || '', maxLen),
        };
      };

      const allowedTags = new Set(['housing', 'noExperience', 'forMen', 'forWomen', 'forCouples', 'urgent']);
      const allowedDrivers = new Set(['B', 'C', 'C+E', 'D', 'UDT']);
      const allowedCitizenships = new Set(['PL', 'UA', 'BY', 'MD', 'GE', 'OTHER']);

      const rawDate = clampString(parsed.nextArrivalDate, 20);
      const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : '';
      const rawSpots = typeof parsed.spotsLeft === 'number' && Number.isFinite(parsed.spotsLeft)
        ? Math.round(parsed.spotsLeft)
        : -1;
      const rawMaxAge = typeof parsed.maxAgeLimit === 'number' && Number.isFinite(parsed.maxAgeLimit)
        ? Math.round(parsed.maxAgeLimit)
        : -1;

      const matchedCityId = clampString(parsed.matchedCityId, 80);
      const matchedCategoryId = clampString(parsed.matchedCategoryId, 80);

      res.json({
        title: sanitizeLocalized(parsed.title, 200),
        salary: sanitizeLocalized(parsed.salary, 120),
        shortDescription: sanitizeLocalized(parsed.shortDescription, 600),
        fullDescription: sanitizeLocalized(parsed.fullDescription, 4000),
        matchedCityId: validCityIds.has(matchedCityId) ? matchedCityId : '',
        matchedCategoryId: validCategoryIds.has(matchedCategoryId) ? matchedCategoryId : '',
        tags: Array.isArray(parsed.tags)
          ? Array.from(new Set(parsed.tags.filter((t): t is string => typeof t === 'string' && allowedTags.has(t))))
          : [],
        nextArrivalDate: safeDate,
        spotsLeft: rawSpots >= 0 && rawSpots <= 200 ? rawSpots : null,
        requiresSanepid: Boolean(parsed.requiresSanepid),
        locationRequirement:
          parsed.locationRequirement === 'in_poland_only' ? 'in_poland_only' : 'accepts_abroad',
        shiftType: parsed.shiftType === 'day_only' ? 'day_only' : 'day_and_night',
        workHours:
          parsed.workHours === '8h' || parsed.workHours === 'flexible' ? parsed.workHours : '10_12h',
        temperatureType: parsed.temperatureType === 'cool' ? 'cool' : 'warm',
        polishRequirement:
          parsed.polishRequirement === 'basic' || parsed.polishRequirement === 'conversational'
            ? parsed.polishRequirement
            : 'none',
        requiredDriverCategories: Array.isArray(parsed.requiredDriverCategories)
          ? Array.from(
              new Set(
                parsed.requiredDriverCategories.filter(
                  (d): d is string => typeof d === 'string' && allowedDrivers.has(d)
                )
              )
            )
          : [],
        hasPit0Bonus: Boolean(parsed.hasPit0Bonus),
        acceptedCitizenships: Array.isArray(parsed.acceptedCitizenships)
          ? Array.from(
              new Set(
                parsed.acceptedCitizenships.filter(
                  (c): c is string => typeof c === 'string' && allowedCitizenships.has(c)
                )
              )
            )
          : [],
        acceptedCitizenshipOther: clampString(parsed.acceptedCitizenshipOther, 100),
        factoryName: clampString(parsed.factoryName, 160),
        maxAgeLimit: rawMaxAge >= 18 && rawMaxAge <= 80 ? rawMaxAge : null,
      });
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : 'Failed to parse vacancy.';
      console.error('[/api/parse-vacancy] error:', err);
      const isOverloaded = /503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded/i.test(
        rawMsg
      );
      res.status(isOverloaded ? 503 : 500).json({
        error: isOverloaded
          ? 'ИИ-сервис временно перегружен — попробуйте ещё раз через пару секунд.'
          : rawMsg,
      });
    }
  });

  // Admin-only Google Sheets sync proxy: strictly validates docs.google.com spreadsheet IDs, blocks SSRF/non-Google redirects
  app.post('/api/fetch-google-sheet', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const authHeader = req.headers.authorization || '';
      const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const isVerifiedAdmin = await verifyAdminFirebaseToken(idToken);
      if (!isVerifiedAdmin) {
        res.status(403).json({ error: 'Доступ разрешён только администратору CRM.' });
        return;
      }

      const rawUrl = clampString(req.body?.url, 1000);
      let parsed: URL;
      try {
        parsed = new URL(rawUrl);
      } catch {
        res.status(400).json({
          error:
            'Вставьте корректную ссылку на Google Таблицу (начинается с https://docs.google.com/spreadsheets/d/...).',
        });
        return;
      }

      if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'docs.google.com') {
        res.status(400).json({
          error:
            'Поддерживаются только ссылки Google Таблиц (https://docs.google.com/spreadsheets/d/...).',
        });
        return;
      }

      let gid = parsed.searchParams.get('gid') || '';
      if (!gid && parsed.hash) {
        const hashMatch = parsed.hash.match(/gid=(\d{1,12})/);
        if (hashMatch) gid = hashMatch[1];
      }
      const safeGid = /^\d{1,12}$/.test(gid) ? gid : '';

      let primaryXlsxUrl = '';
      let fallbackCsvUrl = '';
      let fileStem = 'google-sheet';

      const pubMatch = parsed.pathname.match(
        /^\/spreadsheets\/d\/e\/(2PACX-[a-zA-Z0-9_-]{20,120})(?:\/|$)/
      );
      const stdMatch = parsed.pathname.match(/^\/spreadsheets\/d\/([a-zA-Z0-9_-]{15,80})(?:\/|$)/);

      if (pubMatch) {
        const pubId = pubMatch[1];
        primaryXlsxUrl = `https://docs.google.com/spreadsheets/d/e/${encodeURIComponent(pubId)}/pub?output=xlsx`;
        fallbackCsvUrl = `https://docs.google.com/spreadsheets/d/e/${encodeURIComponent(pubId)}/pub?output=csv${safeGid ? `&gid=${encodeURIComponent(safeGid)}&single=true` : ''}`;
      } else if (stdMatch) {
        const sheetId = stdMatch[1];
        primaryXlsxUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/export?format=xlsx`;
        fallbackCsvUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/export?format=csv${safeGid ? `&gid=${encodeURIComponent(safeGid)}` : ''}`;
        fileStem = `google-sheet-${sheetId.slice(0, 8)}`;
      } else {
        res.status(400).json({
          error:
            'Не удалось найти ID таблицы в ссылке. Скопируйте полную ссылку из адресной строки Google Таблиц.',
        });
        return;
      }

      const MAX_BYTES = 12 * 1024 * 1024;
      const isAllowedHost = (host: string) => {
        const h = host.toLowerCase();
        return (
          h === 'docs.google.com' ||
          h === 'drive.google.com' ||
          (h.endsWith('.googleusercontent.com') && /^[a-z0-9.-]+$/.test(h))
        );
      };

      const fetchSafely = async (startUrl: string) => {
        let currentUrl = startUrl;
        for (let hop = 0; hop <= 4; hop += 1) {
          const upstream = await fetch(currentUrl, {
            method: 'GET',
            redirect: 'manual',
            signal: AbortSignal.timeout(15000),
            headers: { 'User-Agent': 'HelpWork-SheetSync/1.0' },
          });

          if (upstream.status >= 300 && upstream.status < 400) {
            const loc = upstream.headers.get('location');
            if (!loc) return { ok: false, status: upstream.status, requiresAuth: false, disposition: '' };
            let next: URL;
            try {
              next = new URL(loc, currentUrl);
            } catch {
              return { ok: false, status: 400, requiresAuth: false, disposition: '' };
            }
            if (next.hostname.toLowerCase() === 'accounts.google.com') {
              return { ok: false, status: 403, requiresAuth: true, disposition: '' };
            }
            if (next.protocol !== 'https:' || !isAllowedHost(next.hostname)) {
              return { ok: false, status: 403, requiresAuth: false, disposition: '' };
            }
            currentUrl = next.toString();
            continue;
          }

          const ct = (upstream.headers.get('content-type') || '').toLowerCase();
          const disposition = upstream.headers.get('content-disposition') || '';
          if (upstream.status === 401 || upstream.status === 403 || ct.includes('text/html')) {
            return { ok: false, status: 403, requiresAuth: true, disposition };
          }
          if (!upstream.ok) {
            return { ok: false, status: upstream.status, requiresAuth: false, disposition };
          }
          const lenHeader = Number(upstream.headers.get('content-length') || '0');
          if (Number.isFinite(lenHeader) && lenHeader > MAX_BYTES) {
            return { ok: false, status: 413, requiresAuth: false, disposition };
          }
          if (!upstream.body) {
            return { ok: false, status: 502, requiresAuth: false, disposition };
          }

          const reader = upstream.body.getReader();
          const chunks: Uint8Array[] = [];
          let total = 0;
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              total += value.byteLength;
              if (total > MAX_BYTES) {
                await reader.cancel().catch(() => undefined);
                return { ok: false, status: 413, requiresAuth: false, disposition };
              }
              chunks.push(value);
            }
          }
          return {
            ok: true,
            status: 200,
            requiresAuth: false,
            disposition,
            buffer: Buffer.concat(chunks),
          };
        }
        return { ok: false, status: 508, requiresAuth: false, disposition: '' };
      };

      let result = await fetchSafely(primaryXlsxUrl);
      let isXlsx = Boolean(
        result.ok &&
          result.buffer &&
          result.buffer.length >= 4 &&
          result.buffer[0] === 0x50 &&
          result.buffer[1] === 0x4b
      );

      if (!isXlsx && !result.requiresAuth && result.status !== 413) {
        result = await fetchSafely(fallbackCsvUrl);
        isXlsx = false;
      }

      if (result.requiresAuth) {
        res.status(403).json({
          error:
            'Нет доступа к таблице. В Google Таблицах нажмите «Настройки доступа» → «Все, у кого есть ссылка» → «Читатель», и попробуйте снова.',
        });
        return;
      }
      if (result.status === 413) {
        res.status(413).json({ error: 'Файл таблицы слишком большой (максимум 12 МБ).' });
        return;
      }
      if (!result.ok || !result.buffer || result.buffer.length === 0) {
        res.status(502).json({
          error:
            'Не удалось загрузить таблицу из Google Sheets. Проверьте ссылку и доступ по ссылке («Читатель»).',
        });
        return;
      }

      if (!isXlsx) {
        const headText = result.buffer.subarray(0, 300).toString('utf8').trim().toLowerCase();
        if (headText.startsWith('<!doctype html') || headText.startsWith('<html')) {
          res.status(403).json({
            error:
              'Google запросил вход в аккаунт. Откройте в таблице «Настройки доступа» → «Все, у кого есть ссылка» → «Читатель».',
          });
          return;
        }
      }

      const ext = isXlsx ? 'xlsx' : 'csv';
      let fileName = `${fileStem}.${ext}`;
      const utf8Match = result.disposition.match(/filename\*\s*=\s*UTF-8''([^;\r\n]+)/i);
      const plainMatch = result.disposition.match(/filename\s*=\s*"?([^";\r\n]+)"?/i);
      if (utf8Match?.[1]) {
        try {
          const dec = decodeURIComponent(utf8Match[1]).replace(/[/\\?%*:|"<>]/g, '_').trim();
          if (dec) fileName = dec.slice(0, 120);
        } catch {
          // Ignore malformed filename
        }
      } else if (plainMatch?.[1]) {
        const clean = plainMatch[1].replace(/[/\\?%*:|"<>]/g, '_').trim();
        if (clean) fileName = clean.slice(0, 120);
      }
      if (!fileName.toLowerCase().endsWith(`.${ext}`)) {
        fileName = `${fileName}.${ext}`;
      }

      res.json({
        fileName,
        mimeType: isXlsx
          ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          : 'text/csv;charset=utf-8',
        dataBase64: result.buffer.toString('base64'),
      });
    } catch (err: unknown) {
      const isTimeout = err instanceof Error && err.name === 'TimeoutError';
      console.error('[/api/fetch-google-sheet] error:', err);
      res.status(isTimeout ? 504 : 500).json({
        error: isTimeout
          ? 'Google Таблицы отвечали слишком долго. Попробуйте нажать кнопку ещё раз.'
          : 'Не удалось получить таблицу из Google Sheets.',
      });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('App not built. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Help Work server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
