import { readSheet } from 'read-excel-file/browser';
import {
  Category,
  CitizenshipCode,
  City,
  DriverCategory,
  Vacancy,
  VacancyPolishRequirement,
  VacancyShiftType,
  VacancyStatus,
  VacancyTag,
  VacancyTemperatureType,
  VacancyWorkHours,
} from '../types';

export interface ParsedImportedVacancy {
  rowKey: string;
  sourceRowId: string;
  rawTitle: string;
  rawCity: string;
  rawCompany: string;
  rawB2B: string;
  rawActual: string;
  isActual: boolean;
  isUrgent: boolean;
  isDuplicate: boolean;
  resolvedCityLabel: string;
  suggestedNewCity?: City;
  vacancy: Vacancy;
  privateNote: {
    factoryName: string;
    note: string;
    maxAgeLimit: number | null;
  };
}

// Major Polish hub cities that can safely be matched from nearby towns (or auto-added if missing)
interface PolishHubDef {
  id: string;
  city: City;
  keywords: string[];
}

const POLISH_HUBS: PolishHubDef[] = [
  {
    id: 'warszawa',
    city: { id: 'warszawa', countryCode: 'PL', name: { ru: 'Варшава', ua: 'Варшава', pl: 'Warszawa' } },
    keywords: ['варшав', 'warszaw', 'легионов', 'legionow', 'вышкув', 'wyszk', 'карчев', 'karczew', 'отрембус', 'otrębus', 'орембус', 'кобыльк', 'kobyłk', 'духниц', 'duchnic', 'чемне', 'ciemne', 'радзымин', 'radzymin', 'натолин', 'natolin', 'насьельск', 'nasielsk', 'косево', 'kosewo', 'мшчонов', 'mszczon', 'жабья', 'żabia', 'здуново', 'zdunowo', 'модлин', 'modlin', 'закром', 'закроч', 'zakrocz', 'радзейовиц', 'radziejowic', 'вильга', 'wilga', 'рава-мазовец', 'скерневиц', 'соколув', 'мазовецк', 'гродзиск', 'grodzisk', 'прушкув', 'pruszków', 'pruszkow'],
  },
  {
    id: 'gdansk',
    city: { id: 'gdansk', countryCode: 'PL', name: { ru: 'Гданьск', ua: 'Гданськ', pl: 'Gdańsk' } },
    keywords: ['гданьск', 'gdańsk', 'gdansk', 'гдыня', 'гдыни', 'gdyni', 'нестепов', 'niestępow', 'говидлин', 'gowidlin', 'новый двор гданьск', 'реково', 'реково гурн', 'дзержонжн', 'жуково', 'żukow', 'бендзешин', 'będziszyn', 'прущ', 'pruszcz', 'болшево', 'bolszew', 'непоцоловиц', 'бродница гурн', 'эльблонг', 'орнета', 'ковале', 'kowale'],
  },
  {
    id: 'wroclaw',
    city: { id: 'wroclaw', countryCode: 'PL', name: { ru: 'Вроцлав', ua: 'Вроцлав', pl: 'Wrocław' } },
    keywords: ['вроцлав', 'wrocław', 'wroclaw', 'выкрот', 'болеславц', 'бискупиц', 'прусак', 'канты вроцлав', 'кшижовиц', 'добжиковиц', 'хоцьянов'],
  },
  {
    id: 'katowice',
    city: { id: 'katowice', countryCode: 'PL', name: { ru: 'Катовице', ua: 'Катовіце', pl: 'Katowice' } },
    keywords: ['катовиц', 'катовіц', 'katowic', 'гродкув', 'семьяновиц', 'семяновиц', 'бельско-бял', 'жоры', 'хелмек', 'хожув', 'мястечко-слёнск', 'голишув', 'голешув', 'цешин', 'сосновец', 'sosnowiec'],
  },
  {
    id: 'krakow',
    city: { id: 'krakow', countryCode: 'PL', name: { ru: 'Краков', ua: 'Краків', pl: 'Kraków' } },
    keywords: ['краков', 'краків', 'krakow', 'kraków', 'буковина', 'новы сонч', 'охманув', 'скавина'],
  },
  {
    id: 'lodz',
    city: { id: 'lodz', countryCode: 'PL', name: { ru: 'Лодзь', ua: 'Лодзь', pl: 'Łódź' } },
    keywords: ['лодз', 'łódź', 'lodz', 'згеж', 'zgierz', 'стрыкув', 'stryków', 'чижеминек', 'валовиц', 'серадз', 'колушки', 'прикона', 'вола быковск', 'воля быковск', 'пётркув', 'петркув', 'радомско', 'смолице', 'smolice', 'константынув', 'konstantynów'],
  },
  {
    id: 'poznan',
    city: { id: 'poznan', countryCode: 'PL', name: { ru: 'Познань', ua: 'Познань', pl: 'Poznań' } },
    keywords: ['познан', 'poznań', 'poznan', 'глухово', 'калиш', 'седлец', 'слубиц', 'витница', 'гожув', 'непрушево', 'niepruszewo'],
  },
  {
    id: 'bydgoszcz',
    city: { id: 'bydgoszcz', countryCode: 'PL', name: { ru: 'Быдгощ', ua: 'Бидгощ', pl: 'Bydgoszcz' } },
    keywords: ['быдгощ', 'бидгощ', 'bydgoszcz', 'влоцлавек', 'торунь', 'торун', 'иновроцлав', 'колоджейев', 'вавровиц', 'плоцк'],
  },
  {
    id: 'szczecin',
    city: { id: 'szczecin', countryCode: 'PL', name: { ru: 'Щецин', ua: 'Щецин', pl: 'Szczecin' } },
    keywords: ['щецин', 'szczecin', 'полице', 'пыжиц', 'лобез', 'старгард', 'карлино', 'karlino', 'колобжег', 'kołobrzeg'],
  },
  {
    id: 'rzeszow',
    city: { id: 'rzeszow', countryCode: 'PL', name: { ru: 'Жешув', ua: 'Жешув', pl: 'Rzeszów' } },
    keywords: ['жешув', 'rzeszów', 'rzeszow', 'колбушов', 'сталова-вол'],
  },
  {
    id: 'bialystok',
    city: { id: 'bialystok', countryCode: 'PL', name: { ru: 'Белосток', ua: 'Білосток', pl: 'Białystok' } },
    keywords: ['белосток', 'білосток', 'białystok', 'bialystok', 'сувалки', 'заблудув', 'элк', 'еelk'],
  },
  {
    id: 'zielona-gora',
    city: { id: 'zielona-gora', countryCode: 'PL', name: { ru: 'Зелёна-Гура', ua: 'Зелена-Гура', pl: 'Zielona Góra' } },
    keywords: ['зелёна-гур', 'зелена-гур', 'зелена гур', 'зеленой гур', 'zielona góra', 'полковиц', 'польковиц', 'жары', 'жагань'],
  },
  {
    id: 'opole',
    city: { id: 'opole', countryCode: 'PL', name: { ru: 'Ополе', ua: 'Ополе', pl: 'Opole' } },
    keywords: ['ополе', 'opole', 'добродзень', 'ченстохов'],
  },
  {
    id: 'radom',
    city: { id: 'radom', countryCode: 'PL', name: { ru: 'Радом', ua: 'Радом', pl: 'Radom' } },
    keywords: ['радом', 'radom', 'скаришев'],
  },
  {
    id: 'poland-wide',
    city: { id: 'poland-wide', countryCode: 'PL', name: { ru: 'Вся Польша', ua: 'Уся Польща', pl: 'Cała Polska' } },
    keywords: ['по всей польше', 'вся польша', 'уся польща', 'cała polska'],
  },
];

/**
 * RFC-4180 compliant CSV parser supporting multiline quoted fields, escaped quotes,
 * UTF-8 BOM, and automatic comma/semicolon delimiter detection.
 */
export function parseCsvMatrix(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  // Detect delimiter from the first non-quoted line
  const firstLineEnd = clean.search(/\r?\n/);
  const firstLine = firstLineEnd === -1 ? clean : clean.slice(0, firstLineEnd);
  const commaCount = (firstLine.match(/,/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const delimiter = semiCount > commaCount ? ';' : ',';

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"') {
        if (next === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\r') {
      if (next === '\n') i += 1;
      currentRow.push(currentField);
      if (currentRow.some((cell) => cell.trim() !== '')) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else if (ch === '\n') {
      currentRow.push(currentField);
      if (currentRow.some((cell) => cell.trim() !== '')) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    if (currentRow.some((cell) => cell.trim() !== '')) {
      rows.push(currentRow);
    }
  }

  return rows;
}

export async function readSpreadsheetToMatrix(file: File): Promise<string[][]> {
  const nameLower = file.name.toLowerCase();
  if (nameLower.endsWith('.xlsx') || nameLower.endsWith('.xlsm')) {
    const rawRows = await readSheet(file);
    return rawRows.map((row) =>
      row.map((cell) => {
        if (cell === null || cell === undefined) return '';
        if (cell instanceof Date && !Number.isNaN(cell.getTime())) {
          const dd = String(cell.getDate()).padStart(2, '0');
          const mm = String(cell.getMonth() + 1).padStart(2, '0');
          const yyyy = cell.getFullYear();
          return `${dd}.${mm}.${yyyy}`;
        }
        return String(cell);
      })
    );
  }

  // CSV / TSV / TXT fallback
  const text = await file.text();
  return parseCsvMatrix(text);
}

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/\s+/g, ' ').trim();
}

function findColIndex(headers: string[], candidates: string[]): number {
  for (const cand of candidates) {
    const idx = headers.findIndex((h) => h === cand || h.includes(cand));
    if (idx !== -1) return idx;
  }
  return -1;
}

function parseArrivalDateToIso(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  // DD.MM.YYYY
  const dotMatch = trimmed.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (dotMatch) {
    const dd = dotMatch[1].padStart(2, '0');
    const mm = dotMatch[2].padStart(2, '0');
    const yyyy = dotMatch[3];
    return `${yyyy}-${mm}-${dd}`;
  }
  // YYYY-MM-DD
  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }
  return '';
}

function parseMaxAge(rawAge: string, fullText: string): number | null {
  const fromCol = rawAge.trim();
  const rangeMatch = fromCol.match(/(\d{2})\s*[-–—]\s*(\d{2})/);
  if (rangeMatch) {
    const max = parseInt(rangeMatch[2], 10);
    if (max >= 18 && max <= 80) return max;
  }
  const singleMatch = fromCol.match(/(\d{2})/);
  if (singleMatch) {
    const num = parseInt(singleMatch[1], 10);
    if (num >= 18 && num <= 80) return num;
  }
  const textMatch = fullText.match(/до\s*(\d{2})\s*(?:лет|років|lat)/i);
  if (textMatch) {
    const num = parseInt(textMatch[1], 10);
    if (num >= 18 && num <= 80) return num;
  }
  return null;
}

function parseSpotsLeft(raw: string): number | null {
  const match = raw.trim().match(/\d+/);
  if (!match) return null;
  const num = parseInt(match[0], 10);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.min(500, num);
}

function parseCitizenships(raw: string): {
  codes: CitizenshipCode[];
  other: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { codes: [], other: '' };
  const lower = trimmed.toLowerCase();
  if (lower.includes('всі') || lower.includes('все') || lower.includes('wszyst')) {
    return { codes: ['PL', 'UA', 'BY', 'MD', 'GE', 'OTHER'], other: '' };
  }

  const parts = trimmed
    .split(/[,;/\s]+/)
    .map((p) => p.trim().toUpperCase())
    .filter(Boolean);

  const knownSet = new Set<CitizenshipCode>();
  const otherList: string[] = [];

  for (const p of parts) {
    if (p === 'UA' || p.startsWith('УКР')) knownSet.add('UA');
    else if (p === 'BY' || p.startsWith('БЕЛ') || p.startsWith('БІЛ')) knownSet.add('BY');
    else if (p === 'MD' || p.startsWith('МОЛД')) knownSet.add('MD');
    else if (p === 'GE' || p.startsWith('ГРУЗ')) knownSet.add('GE');
    else if (p === 'PL' || p.startsWith('ПОЛЬ')) knownSet.add('PL');
    else {
      knownSet.add('OTHER');
      otherList.push(p);
    }
  }

  return {
    codes: Array.from(knownSet),
    other: otherList.join(', ').slice(0, 120),
  };
}

function extractSalaryLine(fullText: string): string {
  const lines = fullText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const payIdx = lines.findIndex((l) => /оплата|зарплат|ставка/i.test(l));
  const candidateLines = payIdx >= 0 ? lines.slice(payIdx + 1, payIdx + 6) : lines.slice(0, 8);

  const rateValues: number[] = [];
  let sawHourlyNetto = false;
  let sawHourlyBrutto = false;
  let firstRateLine = '';
  let monthlyLine = '';

  for (const rawLine of candidateLines) {
    if (/^[📄📦📅🏠🚌👕🩺🍽📝💸📍]/.test(rawLine)) break;
    const clean = rawLine.replace(/^[•\-–—*]\s*/, '').trim();
    if (!clean) continue;

    // Monthly salary (e.g. 5 160,00 PLN брутто/месяц or 4650–6200 зл/мес нетто)
    if (/(?:мес|міс|mies|brutto\/мес|нетто в месяц)/i.test(clean) && /\d{4}/.test(clean.replace(/\s+/g, ''))) {
      if (!monthlyLine) monthlyLine = clean;
      continue;
    }

    // Skip surcharge / overtime / percentage / deduction lines
    if (
      /(?:\+\d+\s*%|за ночн|за сверхуроч|за работу в суббот|доплат|преми|бонус|аванс|удерж|медкомис|санитар|жиль|проезд|пропуск|воскресень|питани|выплат)/i.test(
        clean
      )
    ) {
      continue;
    }

    // Hourly rate (18..65 zł) — match whole numbers directly tied to currency/range, never decimal tails or percentages
    const rateMatches = Array.from(
      clean.matchAll(/(?<![.,\d+%])(\d{2}(?:[.,]\d{1,2})?)(?=\s*(?:[-–—]|zł|зл|pln|нетто|брутто|netto|brutto|в час|\/час))/gi)
    ).map((m) => m[1]);
    if (rateMatches.length > 0 && /(?:zł|зл|pln)/i.test(clean)) {
      if (!firstRateLine) firstRateLine = clean;
      if (/нетто|netto/i.test(clean)) sawHourlyNetto = true;
      if (/брутто|brutto/i.test(clean)) sawHourlyBrutto = true;
      for (const n of rateMatches) {
        const val = parseFloat(n.replace(',', '.'));
        if (val >= 18 && val <= 65) {
          rateValues.push(val);
        }
      }
    }
  }

  if (rateValues.length > 0) {
    const min = Math.min(...rateValues);
    const max = Math.max(...rateValues);
    const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0$/, '').replace('.', ','));
    const taxLabel = sawHourlyBrutto && !sawHourlyNetto ? 'брутто' : 'нетто';
    if (max > min + 0.4) {
      return `${fmt(min)}–${fmt(max)} зл/час ${taxLabel}`;
    }
    return `${fmt(min)} зл/час ${taxLabel}`;
  }

  if (monthlyLine) {
    return monthlyLine
      .replace(/^(?:стабильная|базовая|средняя)?\s*(?:ставка|зарплата|оплата)\s*[:\-–—]\s*/i, '')
      .replace(/\s*[—–-]\s*(?:базовая|стабильная)\s+ставка.*$/i, '')
      .replace(/PLN|zł/gi, 'зл')
      .replace(/брутто\s*\/\s*месяц/gi, '/мес брутто')
      .replace(/нетто\s*\/\s*месяц/gi, '/мес нетто')
      .replace(/зл\s*\/\s*месяц/gi, 'зл/мес')
      .replace(/зл\s+\/мес/gi, 'зл/мес')
      .replace(/(?:зл\s+){2,}/gi, 'зл ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 90);
  }

  if (firstRateLine) {
    return firstRateLine.slice(0, 90);
  }

  return 'По договорённости';
}

function detectCategoryId(title: string, fullText: string, categories: Category[]): string {
  const hay = `${title} ${fullText.slice(0, 400)}`.toLowerCase();
  const hasCat = (id: string) => categories.some((c) => c.id === id);

  if (/(водител|погрузчик|карщик|вилочн|udt|шофер|трактор|мусоровоз)/i.test(title.toLowerCase())) {
    if (hasCat('drivers')) return 'drivers';
  }
  if (/(убор|горничн|прачечн|клининг|мойк)/i.test(title.toLowerCase())) {
    if (hasCat('cleaning')) return 'cleaning';
  }
  if (/(повар|кондитер|макдональдс|кухн|ресторан|официант|кассир|парикмахер|маникюр)/i.test(title.toLowerCase())) {
    if (hasCat('horeca')) return 'horeca';
  }
  if (/(строй|арматур|бетон|монтажник|лесов|столяр|сварщик|шлифовщик|электромонтаж|маляр|окон)/i.test(title.toLowerCase())) {
    if (hasCat('construction')) return 'construction';
  }
  if (/(склад|комплектов|кладовщик|сортиров|посылок|грузчик|упаковщик.*сканер|логистик)/i.test(hay)) {
    if (hasCat('warehouse')) return 'warehouse';
  }
  if (/(производств|завод|фабрик|швея|пекар|мясн|куриц|салат|стейк|наггетс|морожен|снек|овощ|фрукт|бакале|пончик|печень|оператор|мебел|дерев|норков|растени|цветовод)/i.test(hay)) {
    if (hasCat('production')) return 'production';
  }

  return categories[0]?.id || 'production';
}

function resolveCityForRow(
  rawPlace: string,
  fullText: string,
  existingCities: City[]
): {
  cityId: string;
  resolvedCityLabel: string;
  exactTownName: string;
  suggestedNewCity?: City;
} {
  // Clean "Выкроты, Польша" -> "Выкроты"
  const cleanPlace = rawPlace
    .replace(/,?\s*польша/gi, '')
    .replace(/,?\s*polska/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  // First line of description often has "| Выкроты (25 км от Болеславца, регион Вроцлав)"
  const firstLine = (fullText.split(/\r?\n/)[0] || '').trim();
  const combinedHay = `${cleanPlace} ${firstLine}`.toLowerCase();

  // 1. Direct match against existing cities in DB
  for (const c of existingCities) {
    const names = [c.name.ru, c.name.ua, c.name.pl].map((n) => n.toLowerCase());
    if (names.some((n) => n.length >= 3 && cleanPlace.toLowerCase().includes(n))) {
      return {
        cityId: c.id,
        resolvedCityLabel: c.name.ru,
        exactTownName: cleanPlace,
      };
    }
  }

  // 2. Match against Polish hubs (handles suburbs & "20 км от Варшавы", "рядом с Гданьском", etc.)
  for (const hub of POLISH_HUBS) {
    if (hub.keywords.some((kw) => combinedHay.includes(kw))) {
      const inDb = existingCities.find((c) => c.id === hub.id);
      if (inDb) {
        return {
          cityId: inDb.id,
          resolvedCityLabel: inDb.name.ru,
          exactTownName: cleanPlace,
        };
      }
      return {
        cityId: hub.city.id,
        resolvedCityLabel: hub.city.name.ru,
        exactTownName: cleanPlace,
        suggestedNewCity: hub.city,
      };
    }
  }

  // 3. Fallback to Warsaw or first Polish city in DB
  const fallback =
    existingCities.find((c) => c.id === 'warszawa') ||
    existingCities.find((c) => (c.countryCode || 'PL') === 'PL') ||
    existingCities[0];

  return {
    cityId: fallback?.id || 'warszawa',
    resolvedCityLabel: fallback?.name.ru || 'Варшава',
    exactTownName: cleanPlace,
  };
}

function buildShortSummary(
  exactTown: string,
  resolvedHub: string,
  contract: string,
  hoursRaw: string,
  housingCol: string,
  housingPrice: string,
  couplesHousing: string,
  fullText: string
): string {
  const parts: string[] = [];

  if (exactTown && !exactTown.toLowerCase().includes(resolvedHub.toLowerCase())) {
    parts.push(`Локация: ${exactTown} (рядом: ${resolvedHub})`);
  }
  if (contract.trim()) {
    parts.push(contract.trim());
  }
  if (hoursRaw.trim()) {
    parts.push(`${hoursRaw.trim()} ч/мес`);
  }

  const housingLower = housingCol.toLowerCase();
  const priceTrim = housingPrice.trim();
  if (housingLower.includes('своём') || housingLower.includes('своем')) {
    parts.push('На своём жилье');
  } else if (priceTrim === '0' || /бесплатно/i.test(priceTrim)) {
    parts.push('Жильё бесплатно');
  } else if (priceTrim) {
    parts.push(`Жильё: ${priceTrim}`);
  } else if (housingLower.includes('есть')) {
    parts.push('Жильё предоставляется');
  }

  if (/да|yes|tak/i.test(couplesHousing.trim())) {
    parts.push('Есть комнаты для пар');
  }

  if (/без опыта/i.test(fullText)) {
    parts.push('Можно без опыта');
  }

  const summary = parts.join(' · ');
  return summary.slice(0, 580);
}

function sanitizePublicDescription(fullText: string): string {
  // Remove any accidental B2B / commission lines if they ever appear inside description text
  const cleanedLines = fullText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => !/\bb2b\b/i.test(line));
  return cleanedLines.join('\n').trim().slice(0, 3950);
}

function buildLocalizedSalary(salaryRu: string): { ru: string; ua: string; pl: string } {
  const cleanRu = salaryRu.slice(0, 120);
  const cleanUa = cleanRu
    .replace(/зл\/час/gi, 'зл/год')
    .replace(/зл\/мес/gi, 'зл/міс')
    .replace(/По договорённости/gi, 'За домовленістю')
    .slice(0, 120);
  const cleanPl = cleanRu
    .replace(/зл\/час/gi, 'zł/h')
    .replace(/зл\/мес/gi, 'zł/mies.')
    .replace(/нетто/gi, 'netto')
    .replace(/брутто/gi, 'brutto')
    .replace(/По договорённости/gi, 'Do uzgodnienia')
    .slice(0, 120);
  return { ru: cleanRu, ua: cleanUa, pl: cleanPl };
}

export function mapMatrixToImportedVacancies(
  matrix: string[][],
  options: {
    agencyTag: string;
    existingCities: City[];
    categories: Category[];
    existingVacancies: Vacancy[];
    defaultStatus: VacancyStatus;
  }
): ParsedImportedVacancy[] {
  if (matrix.length < 2) return [];

  const rawHeaders = matrix[0].map((cell) => normalizeHeader(cell || ''));

  const colId = findColIndex(rawHeaders, ['id', '№']);
  const colTitle = findColIndex(rawHeaders, ['product', 'название вакансии', 'должность', 'вакансия', 'title']);
  const colCompany = findColIndex(rawHeaders, ['название компании', 'компания', 'завод', 'company']);
  const colActual = findColIndex(rawHeaders, ['актуально', 'статус', 'status']);
  const colUrgent = findColIndex(rawHeaders, ['не срочно', 'срочно', 'срочность', 'urgent']);
  const colPlace = findColIndex(rawHeaders, ['место работы', 'город', 'локация', 'city']);
  const colArrival = findColIndex(rawHeaders, ['выход на работу', 'дата заезда', 'приезд', 'заезд']);
  const colHours = findColIndex(rawHeaders, ['часов', 'часы', 'график']);
  const colContract = findColIndex(rawHeaders, ['тип договора', 'договор', 'umowa']);
  const colAudience = findColIndex(rawHeaders, ['мужчины/женщины/пары', 'пол', 'кандидаты', 'кого']);
  const colSpots = findColIndex(rawHeaders, ['кол-во мест', 'количество мест', 'мест', 'spots']);
  const colAge = findColIndex(rawHeaders, ['возраст', 'вік', 'wiek']);
  const colHousingType = findColIndex(rawHeaders, ['на своём жилье', 'на своем жилье', 'жилье', 'жильё']);
  const colCouplesHousing = findColIndex(rawHeaders, ['жилье для пар', 'жильё для пар', 'для пар']);
  const colHousingPrice = findColIndex(rawHeaders, ['цена жилья', 'стоимость жилья']);
  const colB2B = findColIndex(rawHeaders, ['b2b', 'комиссия', 'ставка агентства']);
  const colCitizenships = findColIndex(rawHeaders, ['принимаемые гражданства', 'гражданств', 'национальност']);
  const colFullDesc = findColIndex(rawHeaders, ['полное описание', 'описание', 'description']);

  const existingKeys = new Set(
    options.existingVacancies.map(
      (v) => `${v.title.ru.trim().toLowerCase()}|${v.cityId}`
    )
  );

  const results: ParsedImportedVacancy[] = [];
  const nowIso = new Date().toISOString();
  const baseTs = Date.now();

  for (let rowIdx = 1; rowIdx < matrix.length; rowIdx += 1) {
    const row = matrix[rowIdx];
    const get = (idx: number) => (idx >= 0 && idx < row.length ? (row[idx] || '').trim() : '');

    const rawTitle = get(colTitle);
    const fullRaw = get(colFullDesc);
    if (!rawTitle && !fullRaw) continue;

    const sourceRowId = get(colId) || String(rowIdx);
    const rawCompany = get(colCompany);
    const rawActual = get(colActual);
    const rawUrgent = get(colUrgent);
    const rawPlace = get(colPlace);
    const rawArrival = get(colArrival);
    const rawHours = get(colHours);
    const rawContract = get(colContract);
    const rawAudience = get(colAudience);
    const rawSpots = get(colSpots);
    const rawAge = get(colAge);
    const rawHousingType = get(colHousingType);
    const rawCouplesHousing = get(colCouplesHousing);
    const rawHousingPrice = get(colHousingPrice);
    const rawB2B = get(colB2B);
    const rawCitizenships = get(colCitizenships);

    const isActual = !/не\s*актуальн|архив|закрыт|stop|стоп/i.test(rawActual);
    const isUrgent =
      /^срочно$/i.test(rawUrgent) ||
      (/\bсрочно\b/i.test(rawUrgent) && !/не\s*срочно/i.test(rawUrgent));

    const cityResolution = resolveCityForRow(rawPlace, fullRaw, options.existingCities);
    const categoryId = detectCategoryId(rawTitle, fullRaw, options.categories);

    // Format clean public title (if town differs from hub city, append town in parentheses for clarity)
    let publicTitleRu = rawTitle || 'Вакансия в Польше';
    if (
      cityResolution.exactTownName &&
      !publicTitleRu.toLowerCase().includes(cityResolution.exactTownName.toLowerCase()) &&
      !cityResolution.exactTownName.toLowerCase().includes(cityResolution.resolvedCityLabel.toLowerCase()) &&
      !/по всей польше/i.test(cityResolution.exactTownName)
    ) {
      publicTitleRu = `${publicTitleRu} — ${cityResolution.exactTownName}`;
    }
    publicTitleRu = publicTitleRu.slice(0, 200);

    // Tags
    const tagsSet = new Set<VacancyTag>();
    const audLower = rawAudience.toLowerCase();
    if (/мужчин|чоловік/i.test(audLower)) tagsSet.add('forMen');
    if (/женщин|жінк/i.test(audLower)) tagsSet.add('forWomen');
    if (/пар/i.test(audLower) || /да|yes|tak/i.test(rawCouplesHousing)) tagsSet.add('forCouples');
    if (/есть\s*жиль/i.test(rawHousingType) || (rawHousingPrice && !/на\s*сво/i.test(rawHousingType))) {
      tagsSet.add('housing');
    }
    if (/без опыта|обучают на месте|можно без опыта/i.test(fullRaw)) {
      tagsSet.add('noExperience');
    }
    if (isUrgent) {
      tagsSet.add('urgent');
    }

    // Shift type
    const fullLower = fullRaw.toLowerCase();
    let shiftType: VacancyShiftType = 'day_and_night';
    if (/без ночных|только дневные|одна дневная смена|1 смена.*0[5678]:00/i.test(fullLower)) {
      shiftType = 'day_only';
    } else if (/ночн|22:00|18:00–06:00|18:00-06:00|3 смены|три смены/i.test(fullLower)) {
      shiftType = 'day_and_night';
    } else if (/06:00–14:00.*14:00–22:00|6:00–14:00.*14:00–22:00/i.test(fullLower) && !/22:00–06:00/i.test(fullLower)) {
      shiftType = 'day_only';
    }

    // Work hours
    let workHours: VacancyWorkHours = 'flexible';
    if (/10[–\- ]?12\s*час|по 12 часов|12 часов в день|12 часов в смену/i.test(fullLower)) {
      workHours = '10_12h';
    } else if (/по 8 часов|8 часов в день|8 часов в смену/i.test(fullLower) && !/12 часов/i.test(fullLower)) {
      workHours = '8h';
    } else if (rawHours) {
      const hNums = rawHours.match(/\d{3}/g)?.map((n) => parseInt(n, 10)) || [];
      const maxH = hNums.length ? Math.max(...hNums) : 0;
      if (maxH >= 230) workHours = '10_12h';
      else if (maxH > 0 && maxH <= 190) workHours = '8h';
    }

    // Temperature
    let temperatureType: VacancyTemperatureType = 'warm';
    if (/(?:от\s*0|0°c|2-4°c|4–8\s*°c|\+6\s*до\s*\+10|-25|-30|морозильн|холодный\s*(?:цех|склад)|на улице)/i.test(fullLower)) {
      temperatureType = 'cool';
    }

    // Polish requirement
    let polishRequirement: VacancyPolishRequirement = 'none';
    if (/свободное владение польским|коммуникативн.*польск|польск.*коммуникативн|уровень\s*b1|разговорный польский/i.test(fullLower)) {
      polishRequirement = 'conversational';
    } else if (/минимальн.*польск|базов.*польск|понимание польского|уровень\s*a2|польск.*начальный/i.test(fullLower)) {
      polishRequirement = 'basic';
    }

    // Sanepid
    const requiresSanepid =
      /(?:санитарная\s*книж|санкниж|санэпид|sanepid|сальмонелл)/i.test(fullLower) &&
      !/санитарная\s*книж[а-я]*\s*не\s*требует/i.test(fullLower);

    // Driver categories
    const driverSet = new Set<DriverCategory>();
    if (/\budt\b/i.test(fullRaw)) driverSet.add('UDT');
    if (/категории\s*b\b|прав[а-я\s]*категории\s*b|водительск[а-я\s]*прав[а-я\s]*категории\s*b/i.test(fullLower)) {
      driverSet.add('B');
    }
    if (/категории\s*c\+e|кат\.\s*c\+e/i.test(fullLower)) driverSet.add('C+E');
    else if (/категории\s*c\b/i.test(fullLower)) driverSet.add('C');
    if (/категории\s*d\b/i.test(fullLower)) driverSet.add('D');

    // PIT-0 / youth bonus
    const hasPit0Bonus = /до\s*26\s*лет|студент|pit-?2|pit-?0/i.test(fullLower);

    // Citizenships
    const { codes: acceptedCitizenships, other: acceptedCitizenshipOther } =
      parseCitizenships(rawCitizenships);

    const salaryRu = extractSalaryLine(fullRaw);
    const localizedSalary = buildLocalizedSalary(salaryRu);

    const shortRu = buildShortSummary(
      cityResolution.exactTownName,
      cityResolution.resolvedCityLabel,
      rawContract,
      rawHours,
      rawHousingType,
      rawHousingPrice,
      rawCouplesHousing,
      fullRaw
    );
    const cleanPublicFull = sanitizePublicDescription(fullRaw || shortRu);

    const vacancyId = `vac-imp-${baseTs}-${rowIdx}`;
    const maxAgeLimit = parseMaxAge(rawAge, fullRaw);
    const agencyClean = options.agencyTag.trim() || 'ITeria';

    // Strictly PRIVATE CRM metadata (never visible on public site)
    const factoryName = rawCompany
      ? `${agencyClean} — ${rawCompany}`.slice(0, 200)
      : agencyClean.slice(0, 200);

    const privateNoteLines: string[] = [
      `Агентство: ${agencyClean}`,
      rawCompany ? `Компания в таблице: ${rawCompany}` : '',
      rawB2B ? `B2B ставка (комиссия): ${rawB2B.replace(/\s+/g, ' ')}` : '',
      `ID строки в таблице: #${sourceRowId}`,
      rawAge ? `Возраст по таблице: ${rawAge}` : '',
      rawActual && !isActual ? `Статус в таблице: ${rawActual}` : '',
    ].filter(Boolean);

    const vacancy: Vacancy = {
      id: vacancyId,
      title: {
        ru: publicTitleRu,
        ua: publicTitleRu,
        pl: publicTitleRu,
      },
      cityId: cityResolution.cityId,
      categoryId,
      salary: localizedSalary,
      tags: Array.from(tagsSet).slice(0, 6),
      shortDescription: {
        ru: shortRu,
        ua: shortRu,
        pl: shortRu,
      },
      fullDescription: {
        ru: cleanPublicFull,
        ua: cleanPublicFull,
        pl: cleanPublicFull,
      },
      status: options.defaultStatus,
      createdAt: nowIso,
      updatedAt: nowIso,
      nextArrivalDate: parseArrivalDateToIso(rawArrival),
      spotsLeft: parseSpotsLeft(rawSpots),
      requiresSanepid,
      locationRequirement: 'accepts_abroad',
      shiftType,
      workHours,
      temperatureType,
      polishRequirement,
      requiredDriverCategories: Array.from(driverSet).slice(0, 5),
      hasPit0Bonus,
      acceptedCitizenships,
      acceptedCitizenshipOther,
    };

    const dupKey = `${publicTitleRu.toLowerCase()}|${cityResolution.cityId}`;
    const isDuplicate = existingKeys.has(dupKey);

    results.push({
      rowKey: `${sourceRowId}-${rowIdx}`,
      sourceRowId,
      rawTitle: rawTitle || publicTitleRu,
      rawCity: rawPlace || cityResolution.resolvedCityLabel,
      rawCompany,
      rawB2B,
      rawActual: rawActual || 'Актуально',
      isActual,
      isUrgent,
      isDuplicate,
      resolvedCityLabel: cityResolution.resolvedCityLabel,
      suggestedNewCity: cityResolution.suggestedNewCity,
      vacancy,
      privateNote: {
        factoryName,
        note: privateNoteLines.join('\n').slice(0, 1500),
        maxAgeLimit,
      },
    });
  }

  return results;
}
