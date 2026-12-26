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

export type StudentStudyLocation = 'none' | 'poland' | 'abroad';

export const ALLOWED_STUDENT_STUDY_LOCATIONS: StudentStudyLocation[] = [
  'none',
  'poland',
  'abroad',
];

export function getEffectiveStudentStudyLocation(
  candidate: Pick<Candidate, 'age' | 'isStudentUnder26' | 'studentStudyLocation'>
): StudentStudyLocation {
  if (candidate.age !== null && candidate.age >= 26) {
    return 'none';
  }
  if (
    candidate.studentStudyLocation === 'poland' ||
    candidate.studentStudyLocation === 'abroad' ||
    candidate.studentStudyLocation === 'none'
  ) {
    return candidate.studentStudyLocation;
  }
  return candidate.isStudentUnder26 ? 'poland' : 'none';
}

export function isEligibleStudentUnder26(
  candidate: Pick<Candidate, 'age' | 'isStudentUnder26' | 'studentStudyLocation'>
): boolean {
  if (candidate.age !== null && candidate.age >= 26) {
    return false;
  }
  if (candidate.studentStudyLocation === 'poland' || candidate.studentStudyLocation === 'abroad') {
    return true;
  }
  if (candidate.studentStudyLocation === 'none') {
    return false;
  }
  return Boolean(candidate.isStudentUnder26);
}

export function formatStudentStatusBadge(
  candidate: Pick<Candidate, 'age' | 'isStudentUnder26' | 'studentStudyLocation'>,
  lang: Language
): string {
  if (!isEligibleStudentUnder26(candidate)) return '';
  if (candidate.studentStudyLocation === 'abroad') {
    return lang === 'pl'
      ? 'Student <26 (uczelnia zagr.)'
      : lang === 'ua'
        ? 'Студент <26 (ВНЗ загр.)'
        : 'Студент <26 (ВУЗ загр.)';
  }
  if (candidate.studentStudyLocation === 'poland') {
    return lang === 'pl' ? 'Student <26 (PL)' : 'Студент <26 (PL)';
  }
  return lang === 'pl' ? 'Student <26' : 'Студент <26';
}

export function formatStudentStatusSummary(
  candidate: Pick<Candidate, 'age' | 'isStudentUnder26' | 'studentStudyLocation'>,
  lang: Language
): string {
  if (isEligibleStudentUnder26(candidate)) {
    if (candidate.studentStudyLocation === 'abroad') {
      return lang === 'pl'
        ? 'Tak — uczelnia za granicą / w Ukrainie (wymagane zaświadczenie + tłumaczenie; 0% ZUS + PIT-0)'
        : lang === 'ua'
          ? 'Так — ВНЗ в Україні / іншій країні (потрібна довідка з ВНЗ + переклад; 0% ZUS + PIT-0)'
          : 'Да — ВУЗ в Украине / другой стране (нужна справка из ВУЗа + перевод; 0% ZUS + PIT-0)';
    }
    if (candidate.studentStudyLocation === 'poland') {
      return lang === 'pl'
        ? 'Tak — uczelnia / szkoła w Polsce (legitymacja lub zaświadczenie; 0% ZUS + PIT-0)'
        : lang === 'ua'
          ? 'Так — ВНЗ / поліцеальна школа в Польщі (legitymacja або довідка; 0% ZUS + PIT-0)'
          : 'Да — ВУЗ / полицеальная школа в Польше (legitymacja или справка; 0% ZUS + PIT-0)';
    }
    return lang === 'pl'
      ? 'Tak (0% ZUS + PIT-0)'
      : lang === 'ua'
        ? 'Так (0% ZUS + PIT-0)'
        : 'Да (0% ZUS + PIT-0)';
  }

  if (candidate.age !== null && candidate.age < 26) {
    return lang === 'pl'
      ? 'Nie uczy się — brak statusu studenta (do 26 lat tylko PIT-0, bez zwolnienia z ZUS)'
      : lang === 'ua'
        ? 'Не навчається — без статусу студента (до 26 років лише PIT-0, без звільнення від ZUS)'
        : 'Не учится — без статуса студента (до 26 лет только PIT-0, без льготы ZUS)';
  }

  return '';
}

