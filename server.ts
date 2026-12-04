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

const BOOTSTRAPPED_ADMIN_EMAIL = 'u8507398526@gmail.com';

interface RuntimeTelegramConfig {
  botToken: string;
  chatId: string;
  enabled: boolean;
}

// Server-memory cache populated only by a verified Firebase Admin (never written to disk, never returned to clients)
let runtimeTelegramConfig: RuntimeTelegramConfig | null = null;

// Lightweight per-IP rate limiter for public /api/notify-telegram (max 8 alerts per 10 min per IP)
const notifyRateMap = new Map<string, number[]>();
const NOTIFY_RATE_WINDOW_MS = 10 * 60 * 1000;
const NOTIFY_RATE_MAX = 8;

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (notifyRateMap.get(ip) || []).filter((ts) => now - ts < NOTIFY_RATE_WINDOW_MS);
  if (recent.length >= NOTIFY_RATE_MAX) {
    notifyRateMap.set(ip, recent);
    return true;
  }
  recent.push(now);
  notifyRateMap.set(ip, recent);
  if (notifyRateMap.size > 500) {
    for (const [key, timestamps] of notifyRateMap.entries()) {
      const kept = timestamps.filter((ts) => now - ts < NOTIFY_RATE_WINDOW_MS);
      if (kept.length === 0) notifyRateMap.delete(key);
      else notifyRateMap.set(key, kept);
    }
  }
  return false;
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
    return user.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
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
  if (fullName.length < 2 || digits.length < 7 || body.rodoAccepted !== true) {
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

  const waUrl = digits ? `https://wa.me/${digits}` : '';
  const tgUrl = buildSafeTelegramHref(telegramUsername, phone);
  const viberUrl = digits ? `viber://chat?number=%2B${digits}` : '';

  const lines = [
    `💜 <b>Новая заявка Help Work</b>`,
    `📌 <b>Вакансия:</b> ${escapeTelegramHtml(vacancyLabel)}`,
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
    try {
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

      const bodyObj =
        req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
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
    try {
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
        '- Adapt currency/unit labels naturally: e.g. "зл/год нетто" (ua), "zł/h netto" (pl), "зл/час нетто" (ru).',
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
            rawText = candidateText;
            break;
          }
          lastError = new Error('Empty translation response');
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

      if (!rawText) {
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
