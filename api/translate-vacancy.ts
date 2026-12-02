import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

interface VercelLikeRequest {
  method?: string;
  body?: unknown;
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
  if (req.method !== 'POST') {
    res.setHeader?.('Allow', 'POST');
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  try {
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

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction: [
          'You are a professional recruitment translator for a Polish staffing agency (Poland Work).',
          'Translate job vacancy fields accurately and idiomatically into Ukrainian (ua), Polish (pl), and Russian (ru).',
          'Rules:',
          '- Automatically detect the input language; keep the original language version accurate and polished.',
          '- Preserve all numbers, salary figures, currency amounts, schedules, bullet points, emojis, and line breaks.',
          '- Adapt currency/unit labels naturally: e.g. "зл/год нетто" (ua), "zł/h netto" (pl), "зл/час нетто" (ru).',
          '- Keep standard Polish legal/work terms recognizable (Umowa zlecenie, Umowa o pracę, PESEL UKR, UDT, BHP, Sanepid).',
          '- If an input field is empty, return empty strings for all three languages of that field.',
          '- Strictly respect maximum lengths: title <= 200 chars, salary <= 120 chars, shortDescription <= 600 chars, fullDescription <= 4000 chars.',
        ].join('\n'),
        responseMimeType: 'application/json',
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.LOW,
        },
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: LOCALIZED_OBJECT_SCHEMA,
            salary: LOCALIZED_OBJECT_SCHEMA,
            shortDescription: LOCALIZED_OBJECT_SCHEMA,
            fullDescription: LOCALIZED_OBJECT_SCHEMA,
          },
          required: ['title', 'salary', 'shortDescription', 'fullDescription'],
        },
      },
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      res.status(502).json({ error: 'Translation model returned an empty response.' });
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
    const message = err instanceof Error ? err.message : 'Translation failed.';
    console.error('[/api/translate-vacancy] error:', err);
    res.status(500).json({ error: message });
  }
}
