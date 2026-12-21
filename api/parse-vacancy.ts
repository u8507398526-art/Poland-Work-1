import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import fs from 'fs';
import path from 'path';

interface VercelLikeRequest {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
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

const BOOTSTRAPPED_ADMIN_EMAILS = new Set([
  'u8507398526@gmail.com',
  'gurtowaia.n@gmail.com',
]);

function clampString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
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

    const rawText = clampString(rawBody.rawText, 6000);
    if (rawText.length < 15) {
      res.status(400).json({ error: 'Вставьте текст вакансии (минимум 15 символов).' });
      return;
    }

    const citiesInput = Array.isArray(rawBody.cities)
      ? (rawBody.cities as Array<{ id?: unknown; name?: unknown }>)
          .slice(0, 120)
          .map((c) => ({
            id: clampString(c?.id, 80),
            name: clampString(c?.name, 100),
          }))
          .filter((c) => c.id && c.name)
      : [];

    const categoriesInput = Array.isArray(rawBody.categories)
      ? (rawBody.categories as Array<{ id?: unknown; name?: unknown }>)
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

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const systemInstruction = [
      'You are an expert recruitment operations assistant for Help Work (staffing in Poland and EU).',
      'Parse a raw job posting pasted from a partner agency (Telegram/Viber/email) into structured fields and clean, candidate-friendly descriptions in Ukrainian (ua), Polish (pl), and Russian (ru).',
      'CRITICAL RULES:',
      '- NEVER include private factory/employer brand names, coordinator phone numbers, or strict age limits in the public title, shortDescription, or fullDescription (keep public copy compliant and clean; extract factory/employer brand name into factoryName and strict age cap into maxAgeLimit).',
      '- Public title <= 140 chars, clear and attractive.',
      '- Public salary <= 100 chars with natural localized units ("зл/год нетто" UA, "zł/h netto" PL, "зл/час нетто" RU). Preserve student/PIT-0 rates if mentioned.',
      '- Public shortDescription <= 350 chars (1–2 crisp sentences summarizing duties, housing, shift).',
      '- Public fullDescription <= 3500 chars, neatly structured with bullet points/emojis (Обязанности, График, Ставка, Жильё, Требования).',
      '- Match matchedCityId ONLY to one of the provided city IDs if clearly matching (otherwise "").',
      '- Match matchedCategoryId ONLY to one of the provided category IDs (otherwise "").',
      '- For tags, pick only applicable values from: housing, noExperience, forMen, forWomen, forCouples, urgent.',
      '- For acceptedCitizenships, ONLY populate if the posting explicitly mentions specific nationalities (codes: PL, UA, BY, MD, GE, OTHER). Leave empty [] if open to all / not restricted.',
      '- For nextArrivalDate, extract YYYY-MM-DD relative to today (' + todayIso + ') if a specific arrival date is mentioned; otherwise "".',
      '- For spotsLeft, return integer > 0 if number of open spots is stated, otherwise -1.',
      '- For maxAgeLimit, return integer between 25 and 70 if an explicit age limit is stated, otherwise -1.',
    ].join('\n');

    const prompt = [
      `Today's date: ${todayIso}`,
      `Available cities: ${JSON.stringify(citiesInput)}`,
      `Available categories: ${JSON.stringify(categoriesInput)}`,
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
        nextArrivalDate: { type: Type.STRING },
        spotsLeft: { type: Type.INTEGER },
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
        factoryName: { type: Type.STRING },
        maxAgeLimit: { type: Type.INTEGER },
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
          ? 'ИИ-сервис временно перегружен — попробуйте ещё раз через пару секунд.'
          : 'Не удалось разобрать текст вакансии. Попробуйте ещё раз.',
      });
      return;
    }

    const parsed = JSON.parse(modelOutput) as Record<string, unknown>;
    const sanitizeLocalized = (obj: unknown, maxLen: number): LocalizedPayload => {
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

    res.status(200).json({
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
}
