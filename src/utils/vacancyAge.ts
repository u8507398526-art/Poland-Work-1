import { Language, Vacancy } from '../types';

function clampAgeLimit(raw: number): number | null {
  if (!Number.isFinite(raw)) return null;
  const rounded = Math.round(raw);
  if (rounded < 18 || rounded > 80) return null;
  return rounded;
}

/**
 * Extracts a numeric maximum age limit from public vacancy text (RU / UA / PL).
 * Handles formats like: "до 50 лет", "до 55 років", "do 45 lat", "18-50 лет", "возраст: 18–55", "wiek do 52".
 */
export function parseAgeLimitFromPublicText(text: string): number | null {
  if (!text) return null;
  const normalized = text.replace(/[\u2013\u2014]/g, '-');

  // 1. Explicit "до N лет / років / lat / р."
  const uptoMatch = normalized.match(
    /(?:^|[^\p{L}\p{N}])(?:до|do)\s*(\d{2})\s*(?:лет|года|год|років|року|рік|р\.?|lat|l\.?|roku)?(?=$|[^\p{L}\p{N}])/iu
  );
  if (uptoMatch) {
    const candidate = clampAgeLimit(Number(uptoMatch[1]));
    if (candidate !== null && candidate >= 25) return candidate;
  }

  // 2. Range "18-50" near age context or followed by years unit
  const rangeWithUnit = normalized.match(
    /(?:^|[^\d])(?:1[6-9]|[2-5]\d)\s*-\s*(\d{2})\s*(?:лет|года|років|р\.?|lat|l\.?)(?=$|[^\p{L}\p{N}])/iu
  );
  if (rangeWithUnit) {
    const candidate = clampAgeLimit(Number(rangeWithUnit[1]));
    if (candidate !== null && candidate >= 25) return candidate;
  }

  // 3. Explicit label "возраст / вік / wiek ... 18-55"
  const labeledMatch = normalized.match(
    /(?:возраст|вік|wiek)[^\n.]{0,24}?(?:до|do|-)\s*(\d{2})/iu
  );
  if (labeledMatch) {
    const candidate = clampAgeLimit(Number(labeledMatch[1]));
    if (candidate !== null && candidate >= 25) return candidate;
  }

  return null;
}

/**
 * Resolves the effective max age limit for a public vacancy:
 * prefers explicit `vacancy.maxAgeLimit` (18..80), falling back to text parsing in public descriptions.
 */
export function resolveVacancyMaxAge(vacancy: Vacancy): number | null {
  if (typeof vacancy.maxAgeLimit === 'number' && Number.isFinite(vacancy.maxAgeLimit)) {
    const clamped = clampAgeLimit(vacancy.maxAgeLimit);
    if (clamped !== null) return clamped;
  }
  const combined = [
    vacancy.shortDescription?.ru || '',
    vacancy.fullDescription?.ru || '',
    vacancy.shortDescription?.ua || '',
    vacancy.shortDescription?.pl || '',
    vacancy.title?.ru || '',
  ]
    .filter(Boolean)
    .join('\n');
  return parseAgeLimitFromPublicText(combined);
}

export function formatAgeLimitBadge(maxAge: number, lang: Language): string {
  if (lang === 'pl') return `Do ${maxAge} lat`;
  if (lang === 'ua') return `До ${maxAge} р.`;
  return `До ${maxAge} лет`;
}
