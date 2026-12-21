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

const BOOTSTRAPPED_ADMIN_EMAILS = new Set([
  'u8507398526@gmail.com',
  'gurtowaia.n@gmail.com',
]);
const MAX_DOWNLOAD_BYTES = 12 * 1024 * 1024; // 12 MB safety cap
const FETCH_TIMEOUT_MS = 15000;
const MAX_REDIRECTS = 4;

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

interface ParsedGoogleSheetTarget {
  primaryXlsxUrl: string;
  fallbackCsvUrl: string;
  fileStem: string;
}

function parseGoogleSheetUrl(rawUrl: string): ParsedGoogleSheetTarget | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:') return null;
  if (parsed.hostname.toLowerCase() !== 'docs.google.com') return null;

  // Optional numeric gid from query or hash (#gid=12345)
  let gid = parsed.searchParams.get('gid') || '';
  if (!gid && parsed.hash) {
    const hashMatch = parsed.hash.match(/gid=(\d{1,12})/);
    if (hashMatch) gid = hashMatch[1];
  }
  const safeGid = /^\d{1,12}$/.test(gid) ? gid : '';

  // Case 1: Published-to-web URL (/spreadsheets/d/e/2PACX-.../pub...)
  const pubMatch = parsed.pathname.match(/^\/spreadsheets\/d\/e\/(2PACX-[a-zA-Z0-9_-]{20,120})(?:\/|$)/);
  if (pubMatch) {
    const pubId = pubMatch[1];
    return {
      primaryXlsxUrl: `https://docs.google.com/spreadsheets/d/e/${encodeURIComponent(pubId)}/pub?output=xlsx`,
      fallbackCsvUrl: `https://docs.google.com/spreadsheets/d/e/${encodeURIComponent(pubId)}/pub?output=csv${safeGid ? `&gid=${encodeURIComponent(safeGid)}&single=true` : ''}`,
      fileStem: 'google-sheet',
    };
  }

  // Case 2: Standard Google Sheets URL (/spreadsheets/d/<ID>/...)
  const stdMatch = parsed.pathname.match(/^\/spreadsheets\/d\/([a-zA-Z0-9_-]{15,80})(?:\/|$)/);
  if (stdMatch) {
    const sheetId = stdMatch[1];
    return {
      primaryXlsxUrl: `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/export?format=xlsx`,
      fallbackCsvUrl: `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/export?format=csv${safeGid ? `&gid=${encodeURIComponent(safeGid)}` : ''}`,
      fileStem: `google-sheet-${sheetId.slice(0, 8)}`,
    };
  }

  return null;
}

function isAllowedGoogleDownloadHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (h === 'docs.google.com' || h === 'drive.google.com') return true;
  if (h.endsWith('.googleusercontent.com') && /^[a-z0-9.-]+$/.test(h)) return true;
  return false;
}

async function safeFetchGoogleBytes(startUrl: string): Promise<{
  ok: boolean;
  status: number;
  requiresAuth?: boolean;
  contentType: string;
  contentDisposition: string;
  buffer?: Buffer;
}> {
  let currentUrl = startUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const res = await fetch(currentUrl, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        'User-Agent': 'HelpWork-SheetSync/1.0',
      },
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) {
        return { ok: false, status: res.status, contentType: '', contentDisposition: '' };
      }
      let nextUrl: URL;
      try {
        nextUrl = new URL(location, currentUrl);
      } catch {
        return { ok: false, status: 400, contentType: '', contentDisposition: '' };
      }
      if (nextUrl.hostname.toLowerCase() === 'accounts.google.com') {
        return { ok: false, status: 403, requiresAuth: true, contentType: '', contentDisposition: '' };
      }
      if (nextUrl.protocol !== 'https:' || !isAllowedGoogleDownloadHost(nextUrl.hostname)) {
        return { ok: false, status: 403, contentType: '', contentDisposition: '' };
      }
      currentUrl = nextUrl.toString();
      continue;
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const contentDisposition = res.headers.get('content-disposition') || '';

    if (res.status === 401 || res.status === 403) {
      return { ok: false, status: res.status, requiresAuth: true, contentType, contentDisposition };
    }
    if (!res.ok) {
      return { ok: false, status: res.status, contentType, contentDisposition };
    }
    if (contentType.includes('text/html')) {
      return { ok: false, status: 403, requiresAuth: true, contentType, contentDisposition };
    }

    const contentLengthHeader = Number(res.headers.get('content-length') || '0');
    if (Number.isFinite(contentLengthHeader) && contentLengthHeader > MAX_DOWNLOAD_BYTES) {
      return { ok: false, status: 413, contentType, contentDisposition };
    }

    if (!res.body) {
      return { ok: false, status: 502, contentType, contentDisposition };
    }

    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > MAX_DOWNLOAD_BYTES) {
          await reader.cancel().catch(() => undefined);
          return { ok: false, status: 413, contentType, contentDisposition };
        }
        chunks.push(value);
      }
    }

    return {
      ok: true,
      status: 200,
      contentType,
      contentDisposition,
      buffer: Buffer.concat(chunks),
    };
  }

  return { ok: false, status: 508, contentType: '', contentDisposition: '' };
}

function extractFilenameFromDisposition(disposition: string, fallbackName: string): string {
  const utf8Match = disposition.match(/filename\*\s*=\s*UTF-8''([^;\r\n]+)/i);
  if (utf8Match?.[1]) {
    try {
      const decoded = decodeURIComponent(utf8Match[1]).replace(/[/\\?%*:|"<>]/g, '_').trim();
      if (decoded) return decoded.slice(0, 120);
    } catch {
      // Ignore malformed encoding
    }
  }
  const plainMatch = disposition.match(/filename\s*=\s*"?([^";\r\n]+)"?/i);
  if (plainMatch?.[1]) {
    const cleaned = plainMatch[1].replace(/[/\\?%*:|"<>]/g, '_').trim();
    if (cleaned) return cleaned.slice(0, 120);
  }
  return fallbackName;
}

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  res.setHeader?.('Cache-Control', 'no-store');
  res.setHeader?.('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  try {
    const rawAuth = req.headers?.authorization;
    const authHeader = Array.isArray(rawAuth) ? rawAuth[0] || '' : rawAuth || '';
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const isVerifiedAdmin = await verifyAdminFirebaseToken(idToken);
    if (!isVerifiedAdmin) {
      res.status(403).json({ error: 'Доступ разрешён только администратору CRM.' });
      return;
    }

    const body =
      req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const rawUrl = clampString(body.url, 1000);
    const target = parseGoogleSheetUrl(rawUrl);

    if (!target) {
      res.status(400).json({
        error:
          'Вставьте корректную ссылку на Google Таблицу (начинается с https://docs.google.com/spreadsheets/d/...).',
      });
      return;
    }

    // 1. Prefer full .xlsx workbook (preserves all tabs: Польша, Чехия, Литва, etc.)
    let result = await safeFetchGoogleBytes(target.primaryXlsxUrl);
    let isXlsx = Boolean(
      result.ok &&
        result.buffer &&
        result.buffer.length >= 4 &&
        result.buffer[0] === 0x50 &&
        result.buffer[1] === 0x4b
    );

    // 2. Fallback to CSV export if .xlsx export failed (unless auth/access denied or too large)
    if (!isXlsx && !result.requiresAuth && result.status !== 413) {
      result = await safeFetchGoogleBytes(target.fallbackCsvUrl);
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
      res.status(413).json({
        error: 'Файл таблицы слишком большой (максимум 12 МБ).',
      });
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

    const fallbackExt = isXlsx ? 'xlsx' : 'csv';
    const rawFileName = extractFilenameFromDisposition(
      result.contentDisposition,
      `${target.fileStem}.${fallbackExt}`
    );
    const fileName = rawFileName.toLowerCase().endsWith(`.${fallbackExt}`)
      ? rawFileName
      : `${rawFileName}.${fallbackExt}`;
    const mimeType = isXlsx
      ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      : 'text/csv;charset=utf-8';

    res.status(200).json({
      fileName,
      mimeType,
      dataBase64: result.buffer.toString('base64'),
    });
  } catch (err: unknown) {
    const isTimeout = err instanceof Error && err.name === 'TimeoutError';
    res.status(isTimeout ? 504 : 500).json({
      error: isTimeout
        ? 'Google Таблицы отвечали слишком долго. Попробуйте нажать кнопку ещё раз.'
        : 'Не удалось получить таблицу из Google Sheets.',
    });
  }
}
