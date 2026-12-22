import {
  Candidate,
  CandidateDocumentFlag,
  CountryCode,
  DocumentStatus,
  Language,
} from '../types';
import { getCountryByCode } from '../services/storageService';
import { pickLocalized } from '../i18n/translations';

export interface DocumentFlagOption {
  code: CandidateDocumentFlag;
  icon: string;
  label: Record<Language, string>;
  shortLabel: Record<Language, string>;
}

export const CANDIDATE_DOCUMENT_OPTIONS: DocumentFlagOption[] = [
  {
    code: 'biometric_passport',
    icon: '🛂',
    label: {
      ru: 'Загранпаспорт (биометрия)',
      ua: 'Закордонний паспорт (біометрія)',
      pl: 'Paszport biometryczny',
    },
    shortLabel: {
      ru: 'Биометрия',
      ua: 'Біометрія',
      pl: 'Biometria',
    },
  },
  {
    code: 'pesel_ukr',
    icon: '🇺🇦',
    label: {
      ru: 'PESEL UKR',
      ua: 'PESEL UKR',
      pl: 'PESEL UKR',
    },
    shortLabel: {
      ru: 'PESEL UKR',
      ua: 'PESEL UKR',
      pl: 'PESEL UKR',
    },
  },
  {
    code: 'karta_pobytu',
    icon: '💳',
    label: {
      ru: 'Карта побыту',
      ua: 'Карта побиту',
      pl: 'Karta pobytu',
    },
    shortLabel: {
      ru: 'Карта побыту',
      ua: 'Карта побиту',
      pl: 'Karta pobytu',
    },
  },
  {
    code: 'karta_pobytu_stamp',
    icon: '📩',
    label: {
      ru: 'Подача на карту («печать»)',
      ua: 'Подача на карту («печатка»)',
      pl: 'Wniosek o kartę (pieczątka)',
    },
    shortLabel: {
      ru: 'Подача на карту',
      ua: 'Подача на карту',
      pl: 'Pieczątka / wniosek',
    },
  },
  {
    code: 'work_visa',
    icon: '📄',
    label: {
      ru: 'Рабочая виза',
      ua: 'Робоча віза',
      pl: 'Wiza pracownicza',
    },
    shortLabel: {
      ru: 'Виза',
      ua: 'Віза',
      pl: 'Wiza',
    },
  },
  {
    code: 'karta_polaka',
    icon: '🇵🇱',
    label: {
      ru: 'Карта поляка',
      ua: 'Карта поляка',
      pl: 'Karta Polaka',
    },
    shortLabel: {
      ru: 'Карта поляка',
      ua: 'Карта поляка',
      pl: 'Karta Polaka',
    },
  },
  {
    code: 'eu_citizen',
    icon: '🇪🇺',
    label: {
      ru: 'Гражданство ЕС',
      ua: 'Громадянство ЄС',
      pl: 'Obywatelstwo UE',
    },
    shortLabel: {
      ru: 'Паспорт ЕС',
      ua: 'Паспорт ЄС',
      pl: 'Paszport UE',
    },
  },
  {
    code: 'no_passport',
    icon: '❌',
    label: {
      ru: 'Нет загранпаспорта',
      ua: 'Немає закордонного паспорта',
      pl: 'Brak paszportu',
    },
    shortLabel: {
      ru: 'Нет загранпаспорта',
      ua: 'Немає закордонного',
      pl: 'Brak paszportu',
    },
  },
];

export const ALLOWED_DOCUMENT_FLAGS: CandidateDocumentFlag[] = CANDIDATE_DOCUMENT_OPTIONS.map(
  (o) => o.code
);

export function derivePrimaryDocumentStatus(flags: CandidateDocumentFlag[]): DocumentStatus {
  if (flags.includes('eu_citizen')) return 'eu_citizen';
  if (flags.includes('karta_pobytu')) return 'karta_pobytu';
  if (flags.includes('work_visa')) return 'work_visa';
  if (flags.includes('pesel_ukr')) return 'pesel_ukr';
  if (flags.includes('biometric_passport')) return 'biometrics';
  return 'other';
}

export function getEffectiveDocumentFlags(
  candidate: Pick<Candidate, 'documentFlags' | 'documentStatus'>
): CandidateDocumentFlag[] {
  if (Array.isArray(candidate.documentFlags) && candidate.documentFlags.length > 0) {
    return candidate.documentFlags;
  }
  switch (candidate.documentStatus) {
    case 'pesel_ukr':
      return ['pesel_ukr'];
    case 'karta_pobytu':
      return ['karta_pobytu'];
    case 'work_visa':
      return ['work_visa'];
    case 'biometrics':
      return ['biometric_passport'];
    case 'eu_citizen':
      return ['eu_citizen'];
    default:
      return [];
  }
}

export function getDocumentFlagLabel(
  code: CandidateDocumentFlag,
  lang: Language,
  compact = false
): string {
  const found = CANDIDATE_DOCUMENT_OPTIONS.find((o) => o.code === code);
  if (!found) return code;
  return compact ? found.shortLabel[lang] : found.label[lang];
}

export function formatCandidateDocuments(
  candidate: Pick<Candidate, 'documentFlags' | 'documentStatus'>,
  lang: Language,
  fallbackMap?: Record<DocumentStatus, string>,
  compact = false
): string {
  const flags = getEffectiveDocumentFlags(candidate);
  if (flags.length > 0) {
    return flags.map((code) => getDocumentFlagLabel(code, lang, compact)).join(', ');
  }
  return fallbackMap ? fallbackMap[candidate.documentStatus] || '—' : '—';
}

export interface EuDocCheckResult {
  status: 'ok' | 'warning' | 'hard_conflict' | 'neutral';
  scoreDelta: number;
  label?: string;
}

export function evaluateEuDocumentCompatibility(
  candidate: Pick<Candidate, 'documentFlags' | 'documentStatus' | 'citizenship'>,
  countryCode: CountryCode,
  lang: Language
): EuDocCheckResult {
  const flags = getEffectiveDocumentFlags(candidate);
  const hasEuPassport = flags.includes('eu_citizen') || candidate.citizenship === 'PL';
  const hasNoPassport = flags.includes('no_passport') && !hasEuPassport;
  const hasKartaPobytu = flags.includes('karta_pobytu');
  const hasVisa = flags.includes('work_visa');
  const hasKartaPolaka = flags.includes('karta_polaka');

  if (hasNoPassport) {
    if (countryCode !== 'PL') {
      return {
        status: 'hard_conflict',
        scoreDelta: -50,
        label:
          lang === 'pl'
            ? 'Brak paszportu — wyjazd do UE niemożliwy'
            : lang === 'ua'
              ? 'Немає закордонного паспорта — виїзд в ЄС неможливий'
              : 'Нет загранпаспорта — выезд в ЕС невозможен',
      };
    }
    if (!hasKartaPobytu) {
      return {
        status: 'warning',
        scoreDelta: -22,
        label:
          lang === 'pl'
            ? 'Brak paszportu — sprawdzić dokumenty'
            : lang === 'ua'
              ? 'Немає закордонного паспорта — перевірити документи'
              : 'Нет загранпаспорта — проверить документы',
      };
    }
  }

  // Non-Poland EU countries typically require EU passport, work visa, or residence card (PESEL UKR alone is Poland-specific)
  if (countryCode !== 'PL') {
    const countryName = pickLocalized(getCountryByCode(countryCode).name, lang);
    if (hasEuPassport) {
      return {
        status: 'ok',
        scoreDelta: 16,
        label:
          lang === 'pl'
            ? `Dokumenty UE OK (${countryName})`
            : lang === 'ua'
              ? `Документи для ${countryName} ОК`
              : `Документы для ${countryName} ОК`,
      };
    }
    if (hasVisa || hasKartaPobytu || hasKartaPolaka) {
      return {
        status: 'ok',
        scoreDelta: 8,
        label:
          lang === 'pl'
            ? 'Wiza / Karta pobytu'
            : lang === 'ua'
              ? 'Віза / Карта побиту'
              : 'Виза / Карта побыту',
      };
    }
    if (flags.length > 0) {
      return {
        status: 'warning',
        scoreDelta: -20,
        label:
          lang === 'pl'
            ? `Sprawdź dokumenty do ${countryName} (często wymagana wiza / karta / paszport UE)`
            : lang === 'ua'
              ? `Перевірити документи для ${countryName} (часто потрібна віза / карта / паспорт ЄС)`
              : `Проверить документы для ${countryName} (часто нужна виза / карта / паспорт ЕС)`,
      };
    }
  }

  return { status: 'neutral', scoreDelta: 0 };
}
