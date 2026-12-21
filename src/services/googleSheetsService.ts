import { Language } from '../types';

export interface GoogleSheetTabData {
  name: string;
  sheetId: number;
  matrix: string[][];
}

export interface GoogleSpreadsheetReadResult {
  spreadsheetId: string;
  title: string;
  requestedGid: number | null;
  tabs: GoogleSheetTabData[];
}

export type GoogleSheetsErrorCode =
  | 'INVALID_URL'
  | 'AUTH_REQUIRED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'API_ERROR';

export class GoogleSheetsReadError extends Error {
  code: GoogleSheetsErrorCode;
  status?: number;

  constructor(code: GoogleSheetsErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'GoogleSheetsReadError';
    this.code = code;
    this.status = status;
  }
}

export function extractGoogleSpreadsheetTarget(
  rawUrl: string
): { spreadsheetId: string; gid: number | null } | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:') return null;
  if (parsed.hostname.toLowerCase() !== 'docs.google.com') return null;

  // Ignore published-to-web URLs (/d/e/2PACX-...) since those are public and don't use spreadsheetId API
  if (/^\/spreadsheets\/d\/e\//.test(parsed.pathname)) return null;

  const match = parsed.pathname.match(/^\/spreadsheets\/d\/([a-zA-Z0-9_-]{15,100})(?:\/|$)/);
  if (!match) return null;

  let gidStr = parsed.searchParams.get('gid') || '';
  if (!gidStr && parsed.hash) {
    const hashMatch = parsed.hash.match(/gid=(\d{1,15})/);
    if (hashMatch) gidStr = hashMatch[1];
  }
  const gidNum = /^\d{1,15}$/.test(gidStr) ? Number(gidStr) : null;

  return {
    spreadsheetId: match[1],
    gid: Number.isFinite(gidNum) ? gidNum : null,
  };
}

function escapeSheetTitleForA1(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

function normalizeValuesToMatrix(rawValues: unknown): string[][] {
  if (!Array.isArray(rawValues)) return [];
  const rows: string[][] = [];
  for (const row of rawValues) {
    if (!Array.isArray(row)) continue;
    const cleaned = row.map((cell) => {
      if (cell === null || cell === undefined) return '';
      return String(cell);
    });
    if (cleaned.some((c) => c.trim().length > 0)) {
      rows.push(cleaned);
    }
  }
  return rows;
}

function formatSheetsErrorMessage(
  code: GoogleSheetsErrorCode,
  lang: Language,
  accountEmail?: string | null
): string {
  if (code === 'INVALID_URL') {
    return lang === 'pl'
      ? 'Wklej poprawny link do Arkusza Google (https://docs.google.com/spreadsheets/d/...).'
      : lang === 'ua'
        ? 'Вставте коректне посилання на Google Таблицю (https://docs.google.com/spreadsheets/d/...).'
        : 'Вставьте корректную ссылку на Google Таблицу (https://docs.google.com/spreadsheets/d/...).';
  }
  if (code === 'AUTH_REQUIRED') {
    return lang === 'pl'
      ? 'Sesja Google Sheets wygasła. Kliknij przycisk „Połącz Google Sheets”, aby odnowić dostęp.'
      : lang === 'ua'
        ? 'Сесія Google Таблиць завершилась. Натисніть «Підключити Google Таблиці», щоб оновити доступ.'
        : 'Сессия доступа к Google Таблицам истекла. Нажмите «Подключить Google Таблицы», чтобы обновить доступ.';
  }
  if (code === 'FORBIDDEN') {
    const acc = accountEmail ? ` (${accountEmail})` : '';
    return lang === 'pl'
      ? `Brak dostępu do tego arkusza dla konta${acc}. Upewnij się, że zalogowałeś się na to samo konto Google, na które udostępniono tabelę, i wyraziłeś zgodę na odczyt Google Sheets.`
      : lang === 'ua'
        ? `Немає доступу до цієї таблиці для акаунта${acc}. Переконайтеся, що ви увійшли в той самий Google-акаунт, на який відкрито таблицю, і дозволили читання Google Таблиць.`
        : `Нет доступа к этой таблице с аккаунта${acc}. Убедитесь, что вы вошли в тот же Google-аккаунт, на который открыта таблица, и отметили галочку чтения Google Таблиц.`;
  }
  if (code === 'NOT_FOUND') {
    return lang === 'pl'
      ? 'Nie znaleziono Arkusza Google pod tym linkiem. Sprawdź, czy link został skopiowany w całości.'
      : lang === 'ua'
        ? 'Google Таблицю за цим посиланням не знайдено. Перевірте, чи скопійовано посилання повністю.'
        : 'Google Таблица по этой ссылке не найдена. Проверьте, что ссылка скопирована полностью.';
  }
  return lang === 'pl'
    ? 'Nie udało się odczytać danych z Google Sheets. Spróbuj ponownie.'
    : lang === 'ua'
      ? 'Не вдалося прочитати дані з Google Таблиць. Спробуйте ще раз.'
      : 'Не удалось прочитать данные из Google Таблиц. Попробуйте ещё раз.';
}

export async function fetchGoogleSpreadsheetTabs(
  rawUrl: string,
  accessToken: string,
  lang: Language,
  accountEmail?: string | null
): Promise<GoogleSpreadsheetReadResult> {
  const target = extractGoogleSpreadsheetTarget(rawUrl);
  if (!target) {
    throw new GoogleSheetsReadError(
      'INVALID_URL',
      formatSheetsErrorMessage('INVALID_URL', lang, accountEmail)
    );
  }

  // 1. Read spreadsheet metadata first (never hardcode "Sheet1")
  const metaUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    target.spreadsheetId
  )}?fields=properties.title,sheets.properties(sheetId,title,sheetType)`;

  const metaRes = await fetch(metaUrl, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (metaRes.status === 401) {
    throw new GoogleSheetsReadError(
      'AUTH_REQUIRED',
      formatSheetsErrorMessage('AUTH_REQUIRED', lang, accountEmail),
      401
    );
  }
  if (metaRes.status === 403) {
    throw new GoogleSheetsReadError(
      'FORBIDDEN',
      formatSheetsErrorMessage('FORBIDDEN', lang, accountEmail),
      403
    );
  }
  if (metaRes.status === 404) {
    throw new GoogleSheetsReadError(
      'NOT_FOUND',
      formatSheetsErrorMessage('NOT_FOUND', lang, accountEmail),
      404
    );
  }
  if (!metaRes.ok) {
    throw new GoogleSheetsReadError(
      'API_ERROR',
      formatSheetsErrorMessage('API_ERROR', lang, accountEmail),
      metaRes.status
    );
  }

  const metaJson = (await metaRes.json()) as {
    properties?: { title?: string };
    sheets?: Array<{
      properties?: {
        sheetId?: number;
        title?: string;
        sheetType?: string;
      };
    }>;
  };

  const title = (metaJson.properties?.title || 'Google Sheets').trim();
  const gridSheets = (metaJson.sheets || [])
    .map((s) => s.properties)
    .filter(
      (p): p is { sheetId: number; title: string; sheetType?: string } =>
        Boolean(p && typeof p.title === 'string' && p.title.length > 0 && (!p.sheetType || p.sheetType === 'GRID'))
    );

  if (gridSheets.length === 0) {
    return {
      spreadsheetId: target.spreadsheetId,
      title,
      requestedGid: target.gid,
      tabs: [],
    };
  }

  // 2. Batch-fetch cell values across all grid tabs in chunks of 8 ranges to keep URL lengths safe
  const tabs: GoogleSheetTabData[] = [];
  const CHUNK_SIZE = 8;

  for (let i = 0; i < gridSheets.length; i += CHUNK_SIZE) {
    const chunk = gridSheets.slice(i, i + CHUNK_SIZE);
    const params = new URLSearchParams({
      valueRenderOption: 'FORMATTED_VALUE',
      dateTimeRenderOption: 'FORMATTED_STRING',
    });
    chunk.forEach((s) => {
      params.append('ranges', escapeSheetTitleForA1(s.title));
    });

    const batchUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      target.spreadsheetId
    )}/values:batchGet?${params.toString()}`;

    const batchRes = await fetch(batchUrl, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (batchRes.status === 401) {
      throw new GoogleSheetsReadError(
        'AUTH_REQUIRED',
        formatSheetsErrorMessage('AUTH_REQUIRED', lang, accountEmail),
        401
      );
    }
    if (batchRes.status === 403) {
      throw new GoogleSheetsReadError(
        'FORBIDDEN',
        formatSheetsErrorMessage('FORBIDDEN', lang, accountEmail),
        403
      );
    }
    if (!batchRes.ok) {
      throw new GoogleSheetsReadError(
        'API_ERROR',
        formatSheetsErrorMessage('API_ERROR', lang, accountEmail),
        batchRes.status
      );
    }

    const batchJson = (await batchRes.json()) as {
      valueRanges?: Array<{
        range?: string;
        values?: unknown[][];
      }>;
    };

    const valueRanges = batchJson.valueRanges || [];
    chunk.forEach((sheetProp, idx) => {
      const vr = valueRanges[idx];
      const matrix = normalizeValuesToMatrix(vr?.values);
      if (matrix.length > 0) {
        tabs.push({
          name: sheetProp.title,
          sheetId: typeof sheetProp.sheetId === 'number' ? sheetProp.sheetId : idx,
          matrix,
        });
      }
    });
  }

  return {
    spreadsheetId: target.spreadsheetId,
    title,
    requestedGid: target.gid,
    tabs,
  };
}
