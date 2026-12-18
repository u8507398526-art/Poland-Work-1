import { Language, PartnerAgency, VacancyPrivateNote } from '../types';
import { sanitizePhoneDigits } from '../services/telegramService';

/**
 * Companies present in the user's AitheriaGlobal24 spreadsheet (Sheet 1 + Компания 1).
 * Used as optional 1-click quick-add chips inside the CRM Agencies / Handover directory.
 */
export const CATALOG_COMPANY_PRESETS: string[] = [
  'Компания 1',
  'Компания 2',
  'Компания 3',
  'Компания 4',
  'Компания 5',
  'Компания 8',
  'Компания 9',
  'Компания 11',
  'Компания 12',
  'Компания 13',
  'Компания 16',
  'Компания 20',
  'Компания 22',
  'Компания 24',
  'Компания 25',
  'Компания 27',
  'Компания 28',
  'Компания 29',
  'Компания 31',
];

export const DEFAULT_CHECKLIST_PLACEHOLDER: Record<Language, string> = {
  ru: `Например:
1. ФИО латиницей (как в загранпаспорте)
2. Дата рождения
3. Гражданство и документ (PESEL / виза / карта побыту — фото)
4. Фото 1-й страницы загранпаспорта
5. Номер телефона (WhatsApp / Viber)
6. Дата приезда и город, откуда едете
7. Размер рабочей обуви и одежды`,
  ua: `Наприклад:
1. ПІБ латиницею (як у закордонному паспорті)
2. Дата народження
3. Громадянство та документ (PESEL / віза / карта побиту — фото)
4. Фото 1-ї сторінки закордонного паспорта
5. Номер телефону (WhatsApp / Viber)
6. Дата приїзду та місто, звідки їдете
7. Розмір робочого взуття та одягу`,
  pl: `Na przykład:
1. Imię i nazwisko (jak w paszporcie)
2. Data urodzenia
3. Obywatelstwo i dokument (PESEL / wiza / karta pobytu — zdjęcie)
4. Zdjęcie 1. strony paszportu
5. Numer telefonu (WhatsApp / Viber)
6. Data przyjazdu i miasto
7. Rozmiar obuwia i odzieży roboczej`,
};

/**
 * Extracts the partner company label from a vacancy's private CRM note.
 * Supports:
 *  - Explicit `note.agencyName` (e.g. "Компания 5")
 *  - Imported `note.factoryName` format ("ITeria — Компания 5" -> "Компания 5")
 *  - Imported note line ("Компания в таблице: Компания 5")
 */
export function extractCompanyFromNote(note?: VacancyPrivateNote | null): string {
  if (!note) return '';
  const explicit = (note.agencyName || '').trim();
  if (explicit) return explicit;

  const factory = (note.factoryName || '').trim();
  if (factory) {
    // Match explicit "Компания 5" / "Компанія 5" / "Company 5" / "Firma 5" inside factoryName
    const companyMatch = factory.match(/(?:компани[яи]|компан[іi][яї]|company|firma)\s*№?\s*\d+/i);
    if (companyMatch) {
      return normalizeCompanySpacing(companyMatch[0]);
    }
    // Split "Agency — Company" format
    const dashParts = factory.split(/\s+[—–-]\s+/);
    if (dashParts.length >= 2) {
      const tail = dashParts[dashParts.length - 1].trim();
      if (tail) return tail;
    }
  }

  const rawNote = note.note || '';
  const lineMatch = rawNote.match(/Компания в таблице:\s*([^\n\r]+)/i);
  if (lineMatch && lineMatch[1]?.trim()) {
    return normalizeCompanySpacing(lineMatch[1].trim());
  }

  return '';
}

export function normalizeCompanySpacing(name: string): string {
  return name.replace(/\s+/g, ' ').trim();
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Finds the matching PartnerAgency for a company label (or factoryName),
 * making sure numbered names like "Компания 1" never falsely match "Компания 11".
 */
export function findMatchingAgency(
  companyOrFactory: string,
  agencies: PartnerAgency[]
): PartnerAgency | undefined {
  const raw = normalizeCompanySpacing(companyOrFactory);
  if (!raw || agencies.length === 0) return undefined;
  const lower = raw.toLowerCase();

  // 1. Exact case-insensitive match
  const exact = agencies.find((a) => normalizeCompanySpacing(a.name).toLowerCase() === lower);
  if (exact) return exact;

  // 2. Number-safe boundary match (e.g. "ITeria — Компания 5" matches "Компания 5", not "Компания 51")
  const boundaryMatch = agencies.find((a) => {
    const aName = normalizeCompanySpacing(a.name).toLowerCase();
    if (!aName || aName.length < 2) return false;
    const pattern = new RegExp(
      `(?:^|[\\s—–\\-,;(])${escapeRegExp(aName)}(?:$|[\\s—–\\-,;).:])`,
      'i'
    );
    return pattern.test(lower);
  });
  if (boundaryMatch) return boundaryMatch;

  // 3. Reverse match: agency name contains the extracted company token cleanly
  return agencies.find((a) => {
    const aName = normalizeCompanySpacing(a.name).toLowerCase();
    const pattern = new RegExp(
      `(?:^|[\\s—–\\-,;(])${escapeRegExp(lower)}(?:$|[\\s—–\\-,;).:])`,
      'i'
    );
    return pattern.test(aName);
  });
}

/**
 * Formats a clean, candidate-facing message with the company's handover document checklist.
 * Never includes confidential partner/company identifiers like "Компания 5" or NDA factory names.
 */
export function buildCandidateDocsMessage(params: {
  checklist: string;
  vacancyTitle?: string;
  cityName?: string;
  candidateName?: string;
  lang: Language;
}): string {
  const { checklist, vacancyTitle, cityName, candidateName, lang } = params;
  const trimmedChecklist = checklist.trim();
  const firstName = candidateName?.trim().split(/\s+/)[0] || '';

  const intro =
    lang === 'pl'
      ? firstName
        ? `Dzień dobry, ${firstName}! Oferta jest aktualna. Proszę wypełnić ankietę, abyśmy mogli przekazać ją dalej do dalszej rejestracji.${vacancyTitle ? `\nOferta: «${vacancyTitle}»${cityName ? ` (${cityName})` : ''}` : ''}`
        : `Dzień dobry! Oferta jest aktualna. Proszę wypełnić ankietę, abyśmy mogli przekazać ją dalej do dalszej rejestracji.${vacancyTitle ? `\nOferta: «${vacancyTitle}»${cityName ? ` (${cityName})` : ''}` : ''}`
      : lang === 'ua'
        ? firstName
          ? `Добрий день, ${firstName}! Вакансія актуальна. Прошу заповнити анкету, щоб можна було передати її далі для подальшого оформлення.${vacancyTitle ? `\nВакансія: «${vacancyTitle}»${cityName ? ` (${cityName})` : ''}` : ''}`
          : `Добрий день! Вакансія актуальна. Прошу заповнити анкету, щоб можна було передати її далі для подальшого оформлення.${vacancyTitle ? `\nВакансія: «${vacancyTitle}»${cityName ? ` (${cityName})` : ''}` : ''}`
        : firstName
          ? `Добрый день, ${firstName}! Вакансия актуальна. Прошу заполнить анкету, чтобы можно было передать её дальше для дальнейшего оформления.${vacancyTitle ? `\nВакансия: «${vacancyTitle}»${cityName ? ` (${cityName})` : ''}` : ''}`
          : `Добрый день! Вакансия актуальна. Прошу заполнить анкету, чтобы можно было передать её дальше для дальнейшего оформления.${vacancyTitle ? `\nВакансия: «${vacancyTitle}»${cityName ? ` (${cityName})` : ''}` : ''}`;

  return [intro, '', trimmedChecklist].join('\n').trim();
}

export function buildWhatsAppTextLink(phone: string | undefined, text: string): string {
  const encoded = encodeURIComponent(text);
  const digits = phone ? sanitizePhoneDigits(phone) : '';
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildViberShareLink(text: string): string {
  return `viber://forward?text=${encodeURIComponent(text)}`;
}

export function buildTelegramShareLink(text: string): string {
  return `https://t.me/share/url?url=${encodeURIComponent(' ')}&text=${encodeURIComponent(text)}`;
}

export interface ParsedHandoverEntry {
  name: string;
  checklist: string;
}

/**
 * Simple RFC-4180 CSV parser (handles quoted multiline cells common in Excel/Google Sheets exports).
 */
function parseCsvMatrix(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/**
 * Parses either:
 * 1) CSV / TSV exported or copied from the "Передача кандидатов" Excel / Google Sheets tab
 * 2) Free-form text blocks starting with "Компания 1", "Компания 2", "Компания 5", etc.
 */
export function parseHandoverImportText(rawText: string): ParsedHandoverEntry[] {
  const cleaned = rawText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return [];

  // Detect TSV (pasted directly from Excel/Google Sheets) or CSV
  const hasTabs = cleaned.includes('\t');
  const firstLine = cleaned.split(/\r?\n/)[0] || '';
  const commaCount = (firstLine.match(/,/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;

  if (hasTabs || commaCount >= 1 || semiCount >= 1) {
    const delimiter = hasTabs ? '\t' : semiCount > commaCount ? ';' : ',';
    const matrix = parseCsvMatrix(cleaned, delimiter).filter((r) =>
      r.some((c) => c.trim().length > 0)
    );

    if (matrix.length >= 1) {
      // Check if row 0 looks like a header
      const headerRow = matrix[0].map((c) => c.trim().toLowerCase());
      const hasHeader = headerRow.some((h) =>
        /(компани|компан|агентств|company|firma|передач|анкет|документ|данн|требован)/i.test(h)
      );

      let companyCol = headerRow.findIndex((h) =>
        /(компани|компан|агентств|названи|company|firma)/i.test(h)
      );
      if (companyCol < 0) companyCol = 0;

      const dataRows = hasHeader ? matrix.slice(1) : matrix;
      const byName = new Map<string, string[]>();
      let currentCompany = '';

      for (const row of dataRows) {
        const rawComp = normalizeCompanySpacing(row[companyCol] || '');
        const otherCells = row
          .filter((_, idx) => idx !== companyCol)
          .map((c) => c.trim())
          .filter(Boolean);

        if (rawComp) {
          currentCompany = rawComp;
        }
        if (!currentCompany) continue;

        if (otherCells.length > 0) {
          const list = byName.get(currentCompany) || [];
          list.push(otherCells.join('\n'));
          byName.set(currentCompany, list);
        } else if (!byName.has(currentCompany)) {
          byName.set(currentCompany, []);
        }
      }

      const tableEntries: ParsedHandoverEntry[] = Array.from(byName.entries())
        .map(([name, chunks]) => ({
          name: name.slice(0, 200),
          checklist: chunks.join('\n').trim().slice(0, 4000),
        }))
        .filter((e) => e.name.length > 0 && e.checklist.length > 0);

      if (tableEntries.length > 0) {
        return tableEntries;
      }
    }
  }

  // Fallback: free-form text blocks separated by lines starting with "Компания N" / "Компанія N"
  const lines = cleaned.split(/\r?\n/);
  const blockMap = new Map<string, string[]>();
  let activeName = '';

  const headingRegex = /^((?:компани[яи]|компан[іi][яї]|company|firma)\s*№?\s*\d+)(?:\s*[:\-—–]\s*(.*))?$/i;

  for (const line of lines) {
    const trimmed = line.trim();
    const match = trimmed.match(headingRegex);
    if (match) {
      activeName = normalizeCompanySpacing(match[1]);
      if (!blockMap.has(activeName)) blockMap.set(activeName, []);
      if (match[2]?.trim()) {
        blockMap.get(activeName)!.push(match[2].trim());
      }
    } else if (activeName && trimmed) {
      blockMap.get(activeName)!.push(trimmed);
    }
  }

  return Array.from(blockMap.entries())
    .map(([name, bodyLines]) => ({
      name: name.slice(0, 200),
      checklist: bodyLines.join('\n').trim().slice(0, 4000),
    }))
    .filter((e) => e.name.length > 0);
}
