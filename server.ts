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

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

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

      res.json({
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
    console.log(`Poland Work server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
