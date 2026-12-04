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
  { code: 'PL', flag: '🇵🇱', label: { ru: 'Польша', ua: 'Польща', pl: 'Polska' } },
  { code: 'UA', flag: '🇺🇦', label: { ru: 'Украина', ua: 'Україна', pl: 'Ukraina' } },
  { code: 'BY', flag: '🇧🇾', label: { ru: 'Беларусь', ua: 'Білорусь', pl: 'Białoruś' } },
  { code: 'MD', flag: '🇲🇩', label: { ru: 'Молдова', ua: 'Молдова', pl: 'Mołdawia' } },
  { code: 'GE', flag: '🇬🇪', label: { ru: 'Грузия', ua: 'Грузія', pl: 'Gruzja' } },
  { code: 'OTHER', flag: '🌍', label: { ru: 'Другая страна', ua: 'Інша країна', pl: 'Inny kraj' } },
];

export const ALLOWED_CITIZENSHIP_CODES: CitizenshipCode[] = [
  'PL',
  'UA',
  'BY',
  'MD',
  'GE',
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
  return codes
    .map((code) => {
      const opt = getCitizenshipOption(code);
      if (!opt) return '';
      if (code === 'OTHER') {
        const custom = (otherText || '').trim();
        if (custom) return withFlag ? `${opt.flag} ${custom}` : custom;
      }
      return withFlag ? `${opt.flag} ${opt.label[lang]}` : opt.label[lang];
    })
    .filter(Boolean)
    .join(', ');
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
