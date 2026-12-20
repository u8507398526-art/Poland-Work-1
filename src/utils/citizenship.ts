import { CitizenshipCode, Language } from '../types';

export interface CitizenshipOption {
  code: CitizenshipCode;
  flag: string;
  label: {
    ru: string;
    ua: string;
    pl: string;
  };
}

export const CITIZENSHIP_OPTIONS: CitizenshipOption[] = [
  { code: 'UA', flag: '🇺🇦', label: { ru: 'Украина', ua: 'Україна', pl: 'Ukraina' } },
  { code: 'MD', flag: '🇲🇩', label: { ru: 'Молдова', ua: 'Молдова', pl: 'Mołdawia' } },
  { code: 'BY', flag: '🇧🇾', label: { ru: 'Беларусь', ua: 'Білорусь', pl: 'Białoruś' } },
  { code: 'GE', flag: '🇬🇪', label: { ru: 'Грузия', ua: 'Грузія', pl: 'Gruzja' } },
  { code: 'PL', flag: '🇵🇱', label: { ru: 'Польша', ua: 'Польща', pl: 'Polska' } },
  { code: 'OTHER', flag: '🌍', label: { ru: 'Другие страны', ua: 'Інші країни', pl: 'Inne kraje' } },
];

export const ALLOWED_CITIZENSHIP_CODES: CitizenshipCode[] = [
  'UA',
  'MD',
  'BY',
  'GE',
  'PL',
  'OTHER',
];

export function getCitizenshipOption(code: CitizenshipCode | '' | undefined): CitizenshipOption | undefined {
  if (!code) return undefined;
  return CITIZENSHIP_OPTIONS.find((item) => item.code === code);
}

export function formatCandidateCitizenship(
  code: CitizenshipCode | '' | undefined,
  otherText: string | undefined,
  lang: Language,
  withFlag = true
): string {
  if (!code) return '';
  const option = getCitizenshipOption(code);
  if (!option) return '';
  if (code === 'OTHER') {
    const custom = (otherText || '').trim();
    if (custom) {
      return withFlag ? `${option.flag} ${custom}` : custom;
    }
  }
  return withFlag ? `${option.flag} ${option.label[lang]}` : option.label[lang];
}

export function formatAcceptedCitizenships(
  codes: CitizenshipCode[] | undefined,
  otherText: string | undefined,
  lang: Language,
  withFlag = true
): string {
  if (!codes || codes.length === 0) return '';
  const unique = Array.from(new Set(codes));
  const custom = (otherText || '').trim();

  // All 6 codes selected without extra restriction → concise "All nationalities"
  if (unique.length >= ALLOWED_CITIZENSHIP_CODES.length && !custom) {
    const label =
      lang === 'pl'
        ? 'Wszystkie narodowości'
        : lang === 'ua'
          ? 'Усі національності'
          : 'Все национальности';
    return withFlag ? `🌍 ${label}` : label;
  }

  // "All except X" pattern (5 codes including OTHER + custom starting with кроме/окрім/без)
  if (
    unique.length === ALLOWED_CITIZENSHIP_CODES.length - 1 &&
    unique.includes('OTHER') &&
    /^(?:кроме|окрім|без|oprócz)/i.test(custom)
  ) {
    const prefix = lang === 'pl' ? 'Wszystkie' : lang === 'ua' ? 'Усі' : 'Все';
    return withFlag ? `🌍 ${prefix}, ${custom}` : `${prefix}, ${custom}`;
  }

  // Display in canonical CITIZENSHIP_OPTIONS order
  const ordered = ALLOWED_CITIZENSHIP_CODES.filter((c) => unique.includes(c));
  return ordered
    .map((code) => {
      const opt = getCitizenshipOption(code);
      if (!opt) return '';
      if (code === 'OTHER') {
        if (custom) return withFlag ? `${opt.flag} ${custom}` : custom;
      }
      return withFlag ? `${opt.flag} ${opt.label[lang]}` : opt.label[lang];
    })
    .filter(Boolean)
    .join(', ');
}

export function formatAcceptedCitizenshipsCompact(
  codes: CitizenshipCode[] | undefined,
  otherText: string | undefined,
  lang: Language
): string {
  if (!codes || codes.length === 0) return '';
  const unique = Array.from(new Set(codes));
  const custom = (otherText || '').trim();

  if (unique.length >= ALLOWED_CITIZENSHIP_CODES.length && !custom) {
    return lang === 'pl'
      ? '🌍 Wszystkie narodowości'
      : lang === 'ua'
        ? '🌍 Усі національності'
        : '🌍 Все национальности';
  }

  if (
    unique.length === ALLOWED_CITIZENSHIP_CODES.length - 1 &&
    unique.includes('OTHER') &&
    /^(?:кроме|окрім|без|oprócz)/i.test(custom)
  ) {
    const prefix = lang === 'pl' ? 'Wszystkie' : lang === 'ua' ? 'Усі' : 'Все';
    return `🌍 ${prefix}, ${custom}`;
  }

  const ordered = ALLOWED_CITIZENSHIP_CODES.filter((c) => unique.includes(c));
  return ordered
    .map((code) => {
      const opt = getCitizenshipOption(code);
      if (!opt) return '';
      if (code === 'OTHER') {
        if (custom) {
          const shortCustom = custom.length > 26 ? `${custom.slice(0, 24).trim()}…` : custom;
          return `${opt.flag} ${shortCustom}`;
        }
        return `${opt.flag} ${opt.label[lang]}`;
      }
      return `${opt.flag} ${opt.code}`;
    })
    .filter(Boolean)
    .join(' · ');
}

export type CitizenshipCompatibility = 'exact' | 'open' | 'mismatch' | 'unknown';

export function checkCitizenshipCompatibility(
  candidateCitizenship: CitizenshipCode | '' | undefined,
  vacancyAccepted: CitizenshipCode[] | undefined
): CitizenshipCompatibility {
  const accepted = vacancyAccepted || [];
  if (accepted.length === 0) {
    return 'open';
  }
  if (!candidateCitizenship) {
    return 'unknown';
  }
  return accepted.includes(candidateCitizenship) ? 'exact' : 'mismatch';
}
