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
    if (!aName || aName.length < 3) return false;
    // Never let a bare generic word ("компания", "агентство") match a numbered company ("компания 5")
    if (/^(?:компания|компанія|агентство|company|firma|agency)$/i.test(aName)) return false;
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
    if (!aName || aName.length < 3) return false;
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

const COMPANY_HEADING_RE =
  /((?:компани[яи]|компан[іi][яї]|company|firma)\s*№?\s*\d+)/i;

const VACANCY_HEADER_PATTERNS = [
  /названи[ея]\s+ваканси/i,
  /^ваканси[яи]$/i,
  /ставка|зарплат|оплата\s+в\s+час/i,
  /\bb2b\b/i,
  /жиль[её]|проживани/i,
  /график\s+работ|смен[ыа]/i,
  /актуальност/i,
  /место\s+работ/i,
  /количество\s+мест|свободн.*мест/i,
];

/**
 * Detects whether a spreadsheet matrix is a VACANCIES catalog sheet (like "#Польша" with "Швея", salary, B2B, housing)
 * rather than a "Передача кандидатов" documents/questionnaire checklist sheet.
 */
export function isLikelyVacanciesSheet(matrix: string[][], sheetName?: string): boolean {
  const sName = (sheetName || '').trim().toLowerCase();
  if (/(передач|анкет|документ|подач|оформл|przekaz|handover)/i.test(sName)) {
    return false;
  }

  const topRows = matrix.slice(0, 4);
  let headerHits = 0;
  for (const row of topRows) {
    let rowHits = 0;
    for (const rawCell of row) {
      const cell = String(rawCell ?? '').trim();
      if (!cell || cell.length > 60) continue;
      if (VACANCY_HEADER_PATTERNS.some((re) => re.test(cell))) {
        rowHits++;
      }
    }
    if (rowHits > headerHits) headerHits = rowHits;
  }

  if (headerHits >= 2) return true;

  // Also check country-named vacancy tabs like "#Польша", "#Германия", "Польша", etc. when 1+ vacancy header matches
  if (
    headerHits >= 1 &&
    /^#?\s*(польш|герман|чехи|литв|бельг|испан|франц|polsk|niemc|czech)/i.test(sName)
  ) {
    return true;
  }

  return false;
}

export function isLikelyVacanciesText(rawText: string): boolean {
  const cleaned = rawText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return false;
  const hasTabs = cleaned.includes('\t');
  const firstLine = cleaned.split(/\r?\n/)[0] || '';
  const commaCount = (firstLine.match(/,/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  if (!hasTabs && commaCount === 0 && semiCount === 0) return false;
  const delimiter = hasTabs ? '\t' : semiCount > commaCount ? ';' : ',';
  const matrix = parseCsvMatrix(cleaned, delimiter);
  return isLikelyVacanciesSheet(matrix);
}

/**
 * Parses a 2D Excel / CSV matrix from a "Передача кандидатов" sheet into company checklists.
 * Automatically handles:
 *  1) Horizontal layout (columns headed by "Компания 1", "Компания 2", "Компания 5"...)
 *  2) Vertical table layout (company name in one column, required docs/fields in adjacent columns, including merged-cell fill-down)
 *  3) Single-column block layout ("Компания 1" followed by lines of requirements)
 */
export function parseHandoverMatrix(matrix: string[][]): ParsedHandoverEntry[] {
  const nonEmptyRows = matrix
    .map((r) => r.map((c) => String(c ?? '').trim()))
    .filter((r) => r.some((c) => c.length > 0));
  if (nonEmptyRows.length === 0) return [];

  // 1. Check horizontal layout: any of the first 5 rows has >= 2 columns with "Компания N"
  for (let rIdx = 0; rIdx < Math.min(5, nonEmptyRows.length); rIdx++) {
    const row = nonEmptyRows[rIdx];
    const companyCols: { colIdx: number; name: string }[] = [];
    row.forEach((cell, cIdx) => {
      const m = cell.match(COMPANY_HEADING_RE);
      if (m) {
        companyCols.push({ colIdx: cIdx, name: normalizeCompanySpacing(cell) });
      }
    });
    if (companyCols.length >= 2) {
      const entries: ParsedHandoverEntry[] = [];
      for (const col of companyCols) {
        const lines: string[] = [];
        for (let i = rIdx + 1; i < nonEmptyRows.length; i++) {
          const val = (nonEmptyRows[i][col.colIdx] || '').trim();
          if (val) lines.push(val);
        }
        const checklist = lines.join('\n').trim().slice(0, 4000);
        if (checklist) {
          entries.push({ name: col.name.slice(0, 200), checklist });
        }
      }
      if (entries.length > 0) return entries;
    }
  }

  // 2. Check vertical table layout (2+ populated columns)
  const maxCols = nonEmptyRows.reduce((max, r) => Math.max(max, r.length), 0);
  if (maxCols >= 2) {
    let headerRowIdx = -1;
    let companyCol = -1;

    for (let rIdx = 0; rIdx < Math.min(5, nonEmptyRows.length); rIdx++) {
      const lowerRow = nonEmptyRows[rIdx].map((c) => c.toLowerCase());
      const foundCol = lowerRow.findIndex((h) =>
        /(компани|компан|агентств|названи|company|firma)/i.test(h)
      );
      const hasDocHeader = lowerRow.some((h) =>
        /(передач|анкет|документ|данн|требован|форм|услов|вопрос|инструкц|подач|ссылк)/i.test(h)
      );
      if (foundCol >= 0 && (hasDocHeader || lowerRow.filter(Boolean).length >= 2)) {
        headerRowIdx = rIdx;
        companyCol = foundCol;
        break;
      }
    }

    if (companyCol < 0) {
      let bestCol = 0;
      let bestMatches = 0;
      for (let c = 0; c < maxCols; c++) {
        let count = 0;
        for (const r of nonEmptyRows) {
          if (COMPANY_HEADING_RE.test(r[c] || '')) count++;
        }
        if (count > bestMatches) {
          bestMatches = count;
          bestCol = c;
        }
      }
      companyCol = bestCol;
    }

    const startRow = headerRowIdx >= 0 ? headerRowIdx + 1 : 0;
    const headerLabels = headerRowIdx >= 0 ? nonEmptyRows[headerRowIdx] : [];
    const byName = new Map<string, string[]>();
    let currentCompany = '';

    for (let i = startRow; i < nonEmptyRows.length; i++) {
      const row = nonEmptyRows[i];
      let rawComp = normalizeCompanySpacing(row[companyCol] || '');
      // If company column has just a number like "5" under a "Компания" header, normalize to "Компания 5"
      if (rawComp && /^\d+$/.test(rawComp)) {
        rawComp = `Компания ${rawComp}`;
      }

      const otherParts: string[] = [];
      row.forEach((cell, cIdx) => {
        if (cIdx === companyCol) return;
        const val = cell.trim();
        if (!val) return;
        const colHeader = (headerLabels[cIdx] || '').trim();
        if (
          colHeader &&
          maxCols >= 3 &&
          colHeader.length <= 45 &&
          !val.toLowerCase().startsWith(colHeader.toLowerCase())
        ) {
          otherParts.push(`${colHeader}: ${val}`);
        } else {
          otherParts.push(val);
        }
      });

      if (rawComp) {
        currentCompany = rawComp;
      }
      if (!currentCompany) continue;

      if (otherParts.length > 0) {
        const list = byName.get(currentCompany) || [];
        list.push(otherParts.join('\n'));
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

  // 3. Fallback: single-column / free-form blocks separated by "Компания N" headings
  const flatText = nonEmptyRows.map((r) => r.filter(Boolean).join(' — ')).join('\n');
  return parseBlockText(flatText);
}

function parseBlockText(text: string): ParsedHandoverEntry[] {
  const lines = text.split(/\r?\n/);
  const blockMap = new Map<string, string[]>();
  let activeName = '';

  const headingRegex =
    /^((?:компани[яи]|компан[іi][яї]|company|firma)\s*№?\s*\d+)(?:\s*[:\-—–]\s*(.*))?$/i;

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
    .filter((e) => e.name.length > 0 && e.checklist.length > 0);
}

/**
 * Picks the most likely "Передача кандидатов" sheet index from an uploaded Excel workbook.
 * Always skips sheets detected as vacancies lists (e.g. "#Польша") in favor of handover sheets.
 */
export function pickBestHandoverSheetIndex(
  sheets: Array<{ name: string; matrix: string[][] }>
): number {
  if (sheets.length <= 1) return 0;

  // 1. Direct sheet-name match for "Передача кандидатов" / "Анкеты" / "Документы"
  const byName = sheets.findIndex((s) =>
    /(передач|анкет|документ|кандидат|подач|оформл|przekaz|handover)/i.test(s.name)
  );
  if (byName >= 0) return byName;

  // 2. Best non-vacancy sheet with recognized companies
  let bestIdx = -1;
  let bestCount = 0;
  sheets.forEach((s, idx) => {
    if (isLikelyVacanciesSheet(s.matrix, s.name)) return;
    const count = parseHandoverMatrix(s.matrix).length;
    if (count > bestCount) {
      bestCount = count;
      bestIdx = idx;
    }
  });
  if (bestIdx >= 0) return bestIdx;

  // 3. First non-vacancy sheet even if empty/custom layout
  const firstNonVacancy = sheets.findIndex((s) => !isLikelyVacanciesSheet(s.matrix, s.name));
  return firstNonVacancy >= 0 ? firstNonVacancy : 0;
}

/**
 * Parses either:
 * 1) CSV / TSV exported or copied from the "Передача кандидатов" Excel / Google Sheets tab
 * 2) Free-form text blocks starting with "Компания 1", "Компания 2", "Компания 5", etc.
 */
export function parseHandoverImportText(rawText: string): ParsedHandoverEntry[] {
  const cleaned = rawText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return [];

  const hasTabs = cleaned.includes('\t');
  const firstLine = cleaned.split(/\r?\n/)[0] || '';
  const commaCount = (firstLine.match(/,/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;

  if (hasTabs || commaCount >= 1 || semiCount >= 1) {
    const delimiter = hasTabs ? '\t' : semiCount > commaCount ? ';' : ',';
    const matrix = parseCsvMatrix(cleaned, delimiter);
    const fromMatrix = parseHandoverMatrix(matrix);
    if (fromMatrix.length > 0) return fromMatrix;
  }

  return parseBlockText(cleaned);
}
