import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FileCheck2,
  GraduationCap,
  Heart,
  MapPin,
  MessageCircle,
  Plane,
  RotateCcw,
  Send,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type { QuizPrefill } from './QuickJobQuizModal';
import { pickLocalized, translations } from '../i18n/translations';
import {
  AgencyContacts,
  ApplicantType,
  Candidate,
  CandidateDocumentFlag,
  CandidateLocation,
  Category,
  CitizenshipCode,
  City,
  CountryCode,
  DocumentStatus,
  DriverCategory,
  Language,
  PolishLevel,
  PreferredHours,
  RelocationReadiness,
  SanepidStatus,
  StartUrgency,
  Vacancy,
  VacancyPolishRequirement,
} from '../types';
import {
  EUROPEAN_COUNTRIES,
  getCityCountryCode,
  getCountryByCode,
} from '../services/storageService';
import { sanitizePhoneDigits } from '../services/telegramService';
import {
  CITIZENSHIP_OPTIONS,
  checkCitizenshipCompatibility,
} from '../utils/citizenship';
import {
  CANDIDATE_DOCUMENT_OPTIONS,
  derivePrimaryDocumentStatus,
  StudentStudyLocation,
} from '../utils/documents';
import { formatDayMonth, formatSpotsLeft } from '../utils/dateUtils';

const DRAFT_STORAGE_KEY = 'helpwork_application_draft_v1';

const POLISH_RANK: Record<PolishLevel | VacancyPolishRequirement, number> = {
  none: 0,
  basic: 1,
  conversational: 2,
  fluent: 3,
};

interface SavedApplicationDraft {
  fullName?: string;
  phone?: string;
  messengers?: { telegram: boolean; whatsapp: boolean; viber: boolean };
  telegramUsername?: string;
  applicantType?: ApplicantType;
  citizenship?: CitizenshipCode | '';
  citizenshipOther?: string;
  age?: string;
  currentCity?: string;
  currentLocation?: CandidateLocation;
  startUrgency?: StartUrgency;
  relocationReadiness?: RelocationReadiness;
  preferredCountries?: CountryCode[];
  selectedCategoryIds?: string[];
  customSphereEnabled?: boolean;
  customSphere?: string;
  nightShiftsOk?: boolean;
  preferredHours?: PreferredHours;
  coldEnvironmentOk?: boolean;
  experience?: string;
  documentStatus?: DocumentStatus;
  documentFlags?: CandidateDocumentFlag[];
  isStudentUnder26?: boolean;
  studentStudyLocation?: StudentStudyLocation;
  polishLevel?: PolishLevel;
  sanepid?: SanepidStatus;
  hasDriverLicense?: boolean;
  driverCategories?: DriverCategory[];
  hasOwnCar?: boolean;
  needsHousing?: boolean;
  comment?: string;
  referredBy?: string;
}

interface SubmittedMatchProfile {
  categoryIds: string[];
  currentCity: string;
  applicantType: ApplicantType;
  citizenship: CitizenshipCode | '';
  relocationReadiness: RelocationReadiness;
  preferredCountries: CountryCode[];
  currentLocation: CandidateLocation;
  nightShiftsOk: boolean;
  coldEnvironmentOk: boolean;
  polishLevel: PolishLevel;
  hasDriverLicense: boolean;
  driverCategories: DriverCategory[];
  needsHousing: boolean;
  age: number | null;
  isStudentUnder26: boolean;
  excludedVacancyIds: string[];
}

export interface ReserveFilterPrefill {
  countryCode?: CountryCode;
  cityName?: string;
  categoryId?: string;
  citizenship?: CitizenshipCode;
  searchQuery?: string;
  summaryLabel?: string;
}

interface ApplicationModalProps {
  isOpen: boolean;
  vacancy: Vacancy | null;
  vacancyNumber?: number;
  favoriteVacancies?: Vacancy[];
  activeVacancies?: Vacancy[];
  cities?: City[];
  activeNumberMap?: Record<string, number>;
  categories: Category[];
  lang: Language;
  onClose: () => void;
  onRemoveFavoriteVacancy?: (vacancyId: string) => void;
  onClearFavorites?: () => void;
  onOpenVacancyDetail?: (vacancy: Vacancy) => void;
  onOpenRodo?: () => void;
  onChangeLang?: (lang: Language) => void;
  directFormMode?: boolean;
  initialCountries?: CountryCode[];
  quizPrefill?: QuizPrefill | null;
  reserveFilterPrefill?: ReserveFilterPrefill | null;
  defaultLeadSource?: string;
  defaultReferredBy?: string;
  contacts?: AgencyContacts;
  onSubmitCandidate: (
    candidate: Omit<
      Candidate,
      | 'id'
      | 'createdAt'
      | 'status'
      | 'recruiterNotes'
      | 'reputationTags'
      | 'documentExpiryDate'
      | 'documentExpiryType'
      | 'nextCallDate'
      | 'contactLogs'
    >
  ) => Promise<void>;
}

const DRIVER_CATEGORIES: DriverCategory[] = ['B', 'C', 'C+E', 'D', 'UDT'];
const POLISH_LEVELS: PolishLevel[] = ['none', 'basic', 'conversational', 'fluent'];
const SANEPID_STATUSES: SanepidStatus[] = ['has', 'no', 'willing'];

function legacyDocStatusToFlags(status?: DocumentStatus): CandidateDocumentFlag[] {
  switch (status) {
    case 'eu_citizen':
      return ['eu_citizen'];
    case 'karta_pobytu':
      return ['karta_pobytu'];
    case 'work_visa':
      return ['work_visa'];
    case 'biometrics':
      return ['biometric_passport'];
    case 'pesel_ukr':
      return ['pesel_ukr'];
    default:
      return [];
  }
}

const QUICK_COPY: Record<
  Language,
  {
    applicantTypeLabel: string;
    applicantTypes: Record<Exclude<ApplicantType, ''>, string>;
    currentLocationLabel: string;
    locations: Record<CandidateLocation, string>;
    startUrgencyLabel: string;
    urgencies: Record<StartUrgency, string>;
    relocationLabel: string;
    relocations: Record<RelocationReadiness, string>;
    countriesLabel: string;
    multiSphereHint: string;
    workConditionsTitle: string;
    nightShiftsLabel: string;
    nightYes: string;
    nightNo: string;
    hoursLabel: string;
    hoursOptions: Record<PreferredHours, string>;
    coldLabel: string;
    coldYes: string;
    coldNo: string;
  }
> = {
  ru: {
    applicantTypeLabel: 'Кто ищет работу',
    applicantTypes: {
      man: 'Мужчина',
      woman: 'Женщина',
      couple: 'Семейная пара',
      two_people: '2 человека вместе',
    },
    currentLocationLabel: 'Где вы сейчас находитесь',
    locations: {
      in_poland: 'Уже в Польше',
      in_eu: 'В другой стране ЕС',
      in_ukraine: 'В Украине',
    },
    startUrgencyLabel: 'Когда готовы выйти на работу',
    urgencies: {
      asap: 'Срочно (1–3 дня)',
      '1_2_weeks': 'Через 1–2 недели',
      month: 'Через месяц',
      browsing: 'Пока присматриваюсь',
    },
    relocationLabel: 'Готовность к переезду',
    relocations: {
      local_only: 'Только мой город',
      poland_wide: 'По всей Польше',
      eu_wide: 'Другие страны ЕС',
    },
    countriesLabel: 'Какие страны рассматриваете',
    multiSphereHint: 'Можно выбрать несколько сфер сразу',
    workConditionsTitle: 'Условия работы и график',
    nightShiftsLabel: 'Ночные смены',
    nightYes: 'Готов к ночным',
    nightNo: 'Только дневные',
    hoursLabel: 'Желаемый график',
    hoursOptions: {
      any: 'Любой',
      '10_12h': '10–12 часов',
      '8h': '8 часов',
    },
    coldLabel: 'Прохладный цех (+2…+8°C)',
    coldYes: 'Готов',
    coldNo: 'Только тёплое помещение',
  },
  ua: {
    applicantTypeLabel: 'Хто шукає роботу',
    applicantTypes: {
      man: 'Чоловік',
      woman: 'Жінка',
      couple: 'Сімейна пара',
      two_people: '2 людини разом',
    },
    currentLocationLabel: 'Де ви зараз перебуваєте',
    locations: {
      in_poland: 'Вже у Польщі',
      in_eu: 'В іншій країні ЄС',
      in_ukraine: 'В Україні',
    },
    startUrgencyLabel: 'Коли готові вийти на роботу',
    urgencies: {
      asap: 'Терміново (1–3 дні)',
      '1_2_weeks': 'Через 1–2 тижні',
      month: 'Через місяць',
      browsing: 'Поки приглядаюсь',
    },
    relocationLabel: 'Готовність до переїзду',
    relocations: {
      local_only: 'Тільки моє місто',
      poland_wide: 'По всій Польщі',
      eu_wide: 'Інші країни ЄС',
    },
    countriesLabel: 'Які країни розглядаєте',
    multiSphereHint: 'Можна обрати кілька сфер одразу',
    workConditionsTitle: 'Умови роботи та графік',
    nightShiftsLabel: 'Нічні зміни',
    nightYes: 'Готовий до нічних',
    nightNo: 'Тільки денні',
    hoursLabel: 'Бажаний графік',
    hoursOptions: {
      any: 'Будь-який',
      '10_12h': '10–12 годин',
      '8h': '8 годин',
    },
    coldLabel: 'Прохолодний цех (+2…+8°C)',
    coldYes: 'Готовий',
    coldNo: 'Тільки тепле приміщення',
  },
  pl: {
    applicantTypeLabel: 'Kto szuka pracy',
    applicantTypes: {
      man: 'Mężczyzna',
      woman: 'Kobieta',
      couple: 'Para',
      two_people: '2 osoby razem',
    },
    currentLocationLabel: 'Gdzie obecnie przebywasz',
    locations: {
      in_poland: 'Już w Polsce',
      in_eu: 'W innym kraju UE',
      in_ukraine: 'Na Ukrainie',
    },
    startUrgencyLabel: 'Kiedy możesz zacząć pracę',
    urgencies: {
      asap: 'Pilnie (1–3 dni)',
      '1_2_weeks': 'Za 1–2 tygodnie',
      month: 'Za miesiąc',
      browsing: 'Na razie sprawdzam',
    },
    relocationLabel: 'Gotowość do relokacji',
    relocations: {
      local_only: 'Tylko moje miasto',
      poland_wide: 'Cała Polska',
      eu_wide: 'Inne kraje UE',
    },
    countriesLabel: 'Jakie kraje bierzesz pod uwagę',
    multiSphereHint: 'Możesz wybrać kilka branż naraz',
    workConditionsTitle: 'Warunki pracy i grafik',
    nightShiftsLabel: 'Zmiany nocne',
    nightYes: 'Tak, mogą być nocne',
    nightNo: 'Tylko dzienne',
    hoursLabel: 'Preferowany grafik',
    hoursOptions: {
      any: 'Dowolny',
      '10_12h': '10–12 godzin',
      '8h': '8 godzin',
    },
    coldLabel: 'Chłodna hala (+2…+8°C)',
    coldYes: 'Tak, pasuje',
    coldNo: 'Tylko ciepłe pomieszczenie',
  },
};

export function ApplicationModal({
  isOpen,
  vacancy,
  vacancyNumber,
  favoriteVacancies = [],
  activeVacancies = [],
  cities = [],
  activeNumberMap = {},
  categories,
  lang,
  onClose,
  onRemoveFavoriteVacancy,
  onClearFavorites,
  onOpenVacancyDetail,
  onOpenRodo,
  onChangeLang,
  directFormMode = false,
  initialCountries,
  quizPrefill,
  reserveFilterPrefill,
  defaultLeadSource,
  defaultReferredBy,
  contacts,
  onSubmitCandidate,
}: ApplicationModalProps) {
  const dict = translations[lang];
  const qc = QUICK_COPY[lang];

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [messengers, setMessengers] = useState({
    telegram: false,
    whatsapp: false,
    viber: false,
  });
  const [telegramUsername, setTelegramUsername] = useState('');
  const [applicantType, setApplicantType] = useState<ApplicantType>('');
  const [citizenship, setCitizenship] = useState<CitizenshipCode | ''>('');
  const [citizenshipOther, setCitizenshipOther] = useState('');
  const [age, setAge] = useState('');
  const [currentCity, setCurrentCity] = useState('');
  const [currentLocation, setCurrentLocation] = useState<CandidateLocation>('in_poland');
  const [startUrgency, setStartUrgency] = useState<StartUrgency>('asap');
  const [relocationReadiness, setRelocationReadiness] =
    useState<RelocationReadiness>('poland_wide');
  const [preferredCountries, setPreferredCountries] = useState<CountryCode[]>(['PL']);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [customSphereEnabled, setCustomSphereEnabled] = useState(false);
  const [customSphere, setCustomSphere] = useState('');
  const [nightShiftsOk, setNightShiftsOk] = useState(true);
  const [preferredHours, setPreferredHours] = useState<PreferredHours>('any');
  const [coldEnvironmentOk, setColdEnvironmentOk] = useState(true);
  const [experience, setExperience] = useState('');
  const [documentFlags, setDocumentFlags] = useState<CandidateDocumentFlag[]>(['pesel_ukr']);
  const [isStudentUnder26, setIsStudentUnder26] = useState(false);
  const [studentStudyLocation, setStudentStudyLocation] = useState<StudentStudyLocation>('none');
  const [polishLevel, setPolishLevel] = useState<PolishLevel>('basic');
  const [sanepid, setSanepid] = useState<SanepidStatus>('no');
  const [hasDriverLicense, setHasDriverLicense] = useState(false);
  const [driverCategories, setDriverCategories] = useState<DriverCategory[]>([]);
  const [hasOwnCar, setHasOwnCar] = useState(false);
  const [needsHousing, setNeedsHousing] = useState(true);
  const [comment, setComment] = useState('');
  const [referredBy, setReferredBy] = useState('');
  const [rodoAccepted, setRodoAccepted] = useState(false);
  const [websiteHp, setWebsiteHp] = useState('');

  const [formStep, setFormStep] = useState<1 | 2>(1);
  const [showOptionalFields, setShowOptionalFields] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submittedApplicantName, setSubmittedApplicantName] = useState('');
  const [referralCopied, setReferralCopied] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const [submittedProfile, setSubmittedProfile] = useState<SubmittedMatchProfile | null>(null);
  const draftHydratedRef = useRef(false);
  const formScrollRef = useRef<HTMLDivElement>(null);

  const documentStatus = useMemo(
    () => derivePrimaryDocumentStatus(documentFlags),
    [documentFlags]
  );

  const parsedAgeNumber = age.trim() ? Number(age) : null;
  const isOver25 =
    parsedAgeNumber !== null &&
    Number.isFinite(parsedAgeNumber) &&
    parsedAgeNumber >= 26;

  const handleSelectStudentStudyLocation = (loc: StudentStudyLocation) => {
    setStudentStudyLocation(loc);
    setIsStudentUnder26(loc !== 'none');
  };

  const handleAgeInputChange = (nextAge: string) => {
    setAge(nextAge);
    const num = nextAge.trim() ? Number(nextAge) : null;
    if (num !== null && Number.isFinite(num) && num >= 26) {
      setStudentStudyLocation('none');
      setIsStudentUnder26(false);
    }
  };

  const isMultiFavoritesMode = !vacancy && favoriteVacancies.length > 0;

  const clearSavedDraft = () => {
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    setDraftRestored(false);
  };

  useEffect(() => {
    if (!isOpen) {
      draftHydratedRef.current = false;
      return;
    }

    setError('');
    setSubmitted(false);
    setSubmitting(false);
    setSubmittedProfile(null);
    setFormStep(1);
    setShowOptionalFields(Boolean(defaultReferredBy));

    let loadedDraft: SavedApplicationDraft | null = null;
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SavedApplicationDraft;
        const hasMeaningfulContent = Boolean(
          parsed.fullName?.trim() ||
            parsed.phone?.trim() ||
            parsed.currentCity?.trim() ||
            parsed.experience?.trim() ||
            parsed.comment?.trim() ||
            parsed.telegramUsername?.trim() ||
            parsed.applicantType ||
            parsed.citizenship
        );
        if (hasMeaningfulContent) {
          loadedDraft = parsed;
        }
      }
    } catch {
      loadedDraft = null;
    }

    if (loadedDraft) {
      setFullName(loadedDraft.fullName || '');
      setPhone(loadedDraft.phone || '');
      if (loadedDraft.messengers) setMessengers(loadedDraft.messengers);
      setTelegramUsername(loadedDraft.telegramUsername || '');
      setApplicantType(loadedDraft.applicantType || '');
      setCitizenship(loadedDraft.citizenship || '');
      setCitizenshipOther(loadedDraft.citizenshipOther || '');
      setAge(loadedDraft.age || '');
      setCurrentCity(loadedDraft.currentCity || '');
      if (loadedDraft.currentLocation) setCurrentLocation(loadedDraft.currentLocation);
      if (loadedDraft.startUrgency) setStartUrgency(loadedDraft.startUrgency);
      if (loadedDraft.relocationReadiness) setRelocationReadiness(loadedDraft.relocationReadiness);
      if (Array.isArray(loadedDraft.preferredCountries) && loadedDraft.preferredCountries.length > 0) {
        setPreferredCountries(loadedDraft.preferredCountries);
      }
      setCustomSphereEnabled(Boolean(loadedDraft.customSphereEnabled));
      setCustomSphere(loadedDraft.customSphere || '');
      if (typeof loadedDraft.nightShiftsOk === 'boolean') setNightShiftsOk(loadedDraft.nightShiftsOk);
      if (loadedDraft.preferredHours) setPreferredHours(loadedDraft.preferredHours);
      if (typeof loadedDraft.coldEnvironmentOk === 'boolean') {
        setColdEnvironmentOk(loadedDraft.coldEnvironmentOk);
      }
      setExperience(loadedDraft.experience || '');
      if (Array.isArray(loadedDraft.documentFlags)) {
        setDocumentFlags(loadedDraft.documentFlags);
      } else if (loadedDraft.documentStatus) {
        setDocumentFlags(legacyDocStatusToFlags(loadedDraft.documentStatus));
      }
      const restoredAgeNum = loadedDraft.age?.trim() ? Number(loadedDraft.age) : null;
      const restoredOver25 =
        restoredAgeNum !== null && Number.isFinite(restoredAgeNum) && restoredAgeNum >= 26;
      if (restoredOver25) {
        setStudentStudyLocation('none');
        setIsStudentUnder26(false);
      } else if (
        loadedDraft.studentStudyLocation === 'poland' ||
        loadedDraft.studentStudyLocation === 'abroad' ||
        loadedDraft.studentStudyLocation === 'none'
      ) {
        setStudentStudyLocation(loadedDraft.studentStudyLocation);
        setIsStudentUnder26(loadedDraft.studentStudyLocation !== 'none');
      } else if (typeof loadedDraft.isStudentUnder26 === 'boolean') {
        setIsStudentUnder26(loadedDraft.isStudentUnder26);
        setStudentStudyLocation(loadedDraft.isStudentUnder26 ? 'poland' : 'none');
      }
      if (loadedDraft.polishLevel) setPolishLevel(loadedDraft.polishLevel);
      if (loadedDraft.sanepid) setSanepid(loadedDraft.sanepid);
      if (typeof loadedDraft.hasDriverLicense === 'boolean') {
        setHasDriverLicense(loadedDraft.hasDriverLicense);
      }
      if (Array.isArray(loadedDraft.driverCategories)) {
        setDriverCategories(loadedDraft.driverCategories);
      }
      if (typeof loadedDraft.hasOwnCar === 'boolean') setHasOwnCar(loadedDraft.hasOwnCar);
      if (typeof loadedDraft.needsHousing === 'boolean') setNeedsHousing(loadedDraft.needsHousing);
      setComment(loadedDraft.comment || '');
      setReferredBy(loadedDraft.referredBy || defaultReferredBy || '');
      setDraftRestored(true);

      const draftCats = Array.isArray(loadedDraft.selectedCategoryIds)
        ? loadedDraft.selectedCategoryIds
        : [];
      if (vacancy?.categoryId) {
        setSelectedCategoryIds(Array.from(new Set([vacancy.categoryId, ...draftCats])).slice(0, 10));
      } else if (favoriteVacancies.length > 0) {
        const favCats = favoriteVacancies.map((v) => v.categoryId).filter(Boolean);
        setSelectedCategoryIds(Array.from(new Set([...favCats, ...draftCats])).slice(0, 10));
      } else if (draftCats.length > 0) {
        setSelectedCategoryIds(draftCats);
      } else if (categories.length > 0) {
        setSelectedCategoryIds([categories[0].id]);
      }
    } else {
      setDraftRestored(false);
      setReferredBy(defaultReferredBy || '');
      if (initialCountries && initialCountries.length > 0) {
        setPreferredCountries(initialCountries);
        if (initialCountries.some((c) => c !== 'PL')) {
          setRelocationReadiness('eu_wide');
        }
      } else if (vacancy) {
        const vacCity = cities.find((c) => c.id === vacancy.cityId);
        const vacCountry = getCityCountryCode(vacCity);
        setPreferredCountries([vacCountry]);
        if (vacCountry !== 'PL') {
          setRelocationReadiness('eu_wide');
        }
      }
      if (vacancy) {
        setSelectedCategoryIds(vacancy.categoryId ? [vacancy.categoryId] : []);
      } else if (favoriteVacancies.length > 0) {
        const favCats = Array.from(
          new Set(favoriteVacancies.map((v) => v.categoryId).filter(Boolean))
        ).slice(0, 10);
        setSelectedCategoryIds(
          favCats.length > 0 ? favCats : categories.length > 0 ? [categories[0].id] : []
        );
      } else if (categories.length > 0) {
        setSelectedCategoryIds([categories[0].id]);
      }
    }

    // Apply answers from 30-second Quick Quiz if user came from quiz
    if (quizPrefill) {
      if (quizPrefill.applicantType) setApplicantType(quizPrefill.applicantType);
      if (quizPrefill.citizenship) setCitizenship(quizPrefill.citizenship);
      if (quizPrefill.currentLocation) setCurrentLocation(quizPrefill.currentLocation);
      if (quizPrefill.startUrgency) setStartUrgency(quizPrefill.startUrgency);
      setNightShiftsOk(quizPrefill.nightShiftsOk);
      setColdEnvironmentOk(quizPrefill.coldEnvironmentOk);
      setNeedsHousing(quizPrefill.needsHousing);
      setPolishLevel(quizPrefill.polishLevel);
      if (quizPrefill.categoryIds.length > 0) {
        const merged = vacancy?.categoryId
          ? Array.from(new Set([vacancy.categoryId, ...quizPrefill.categoryIds]))
          : quizPrefill.categoryIds;
        setSelectedCategoryIds(merged.slice(0, 10));
      }
      if (!vacancy && quizPrefill.cityNames && quizPrefill.cityNames.length > 0) {
        const cityPrefix =
          lang === 'pl'
            ? 'Preferowane miasto:'
            : lang === 'ua'
              ? 'Бажане місто:'
              : 'Желаемый город:';
        setComment((prev) =>
          prev.trim() ? prev : `${cityPrefix} ${quizPrefill.cityNames.join(', ')}`
        );
      }
    }

    // Apply direction prefill if user clicked "Leave reserve application" from an empty filter state
    if (reserveFilterPrefill) {
      if (reserveFilterPrefill.countryCode) {
        setPreferredCountries([reserveFilterPrefill.countryCode]);
        if (reserveFilterPrefill.countryCode !== 'PL') {
          setRelocationReadiness('eu_wide');
        }
      }
      if (reserveFilterPrefill.categoryId) {
        setSelectedCategoryIds([reserveFilterPrefill.categoryId]);
      }
      if (reserveFilterPrefill.citizenship) {
        setCitizenship(reserveFilterPrefill.citizenship);
      }
      const noteBits = [
        reserveFilterPrefill.cityName
          ? `${lang === 'pl' ? 'Miasto' : lang === 'ua' ? 'Місто' : 'Город'}: ${reserveFilterPrefill.cityName}`
          : '',
        reserveFilterPrefill.searchQuery
          ? `${lang === 'pl' ? 'Zapytanie' : lang === 'ua' ? 'Запит' : 'Запрос'}: ${reserveFilterPrefill.searchQuery}`
          : '',
      ].filter(Boolean);
      if (noteBits.length > 0) {
        const prefix =
          lang === 'pl'
            ? 'Rezerwa — interesuje kierunek:'
            : lang === 'ua'
              ? 'Резерв — цікавить напрямок:'
              : 'Резерв — интересует направление:';
        setComment((prev) => (prev.trim() ? prev : `${prefix} ${noteBits.join(', ')}`));
      }
    }

    draftHydratedRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, vacancy, categories, quizPrefill, reserveFilterPrefill, defaultReferredBy]);

  // Auto-save form draft to localStorage while candidate is filling out the form (never saves rodoAccepted)
  useEffect(() => {
    if (!isOpen || submitted || !draftHydratedRef.current) return;
    const hasMeaningfulContent = Boolean(
      fullName.trim() ||
        phone.trim() ||
        currentCity.trim() ||
        experience.trim() ||
        comment.trim() ||
        telegramUsername.trim() ||
        applicantType ||
        citizenship
    );
    if (!hasMeaningfulContent) return;

    const timer = window.setTimeout(() => {
      try {
        const draft: SavedApplicationDraft = {
          fullName,
          phone,
          messengers,
          telegramUsername,
          applicantType,
          citizenship,
          citizenshipOther,
          age,
          currentCity,
          currentLocation,
          startUrgency,
          relocationReadiness,
          preferredCountries,
          selectedCategoryIds,
          customSphereEnabled,
          customSphere,
          nightShiftsOk,
          preferredHours,
          coldEnvironmentOk,
          experience,
          documentStatus,
          documentFlags,
          isStudentUnder26: !isOver25 && studentStudyLocation !== 'none',
          studentStudyLocation: isOver25 ? 'none' : studentStudyLocation,
          polishLevel,
          sanepid,
          hasDriverLicense,
          driverCategories,
          hasOwnCar,
          needsHousing,
          comment,
          referredBy,
        };
        localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
      } catch {
        // ignore storage quota errors
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [
    isOpen,
    submitted,
    fullName,
    phone,
    messengers,
    telegramUsername,
    applicantType,
    citizenship,
    citizenshipOther,
    age,
    currentCity,
    currentLocation,
    startUrgency,
    relocationReadiness,
    preferredCountries,
    selectedCategoryIds,
    customSphereEnabled,
    customSphere,
    nightShiftsOk,
    preferredHours,
    coldEnvironmentOk,
    experience,
    documentStatus,
    documentFlags,
    isStudentUnder26,
    studentStudyLocation,
    isOver25,
    polishLevel,
    sanepid,
    hasDriverLicense,
    driverCategories,
    hasOwnCar,
    needsHousing,
    comment,
    referredBy,
  ]);

  const resetForm = () => {
    setFullName('');
    setPhone('');
    setMessengers({ telegram: false, whatsapp: false, viber: false });
    setTelegramUsername('');
    setApplicantType('');
    setCitizenship('');
    setCitizenshipOther('');
    setAge('');
    setCurrentCity('');
    setCurrentLocation('in_poland');
    setStartUrgency('asap');
    setRelocationReadiness('poland_wide');
    setPreferredCountries(['PL']);
    setSelectedCategoryIds(categories.length > 0 ? [categories[0].id] : []);
    setCustomSphereEnabled(false);
    setCustomSphere('');
    setNightShiftsOk(true);
    setPreferredHours('any');
    setColdEnvironmentOk(true);
    setExperience('');
    setDocumentFlags(['pesel_ukr']);
    setIsStudentUnder26(false);
    setStudentStudyLocation('none');
    setPolishLevel('basic');
    setSanepid('no');
    setHasDriverLicense(false);
    setDriverCategories([]);
    setHasOwnCar(false);
    setNeedsHousing(true);
    setComment('');
    setReferredBy(defaultReferredBy || '');
    setRodoAccepted(false);
    setWebsiteHp('');
    setFormStep(1);
    setShowOptionalFields(false);
    setError('');
  };

  // Compute top 2–3 instant matching active vacancies for the success screen (strictly public fields only)
  const instantMatches = useMemo(() => {
    if (!submittedProfile || activeVacancies.length === 0) return [] as Vacancy[];

    const scored = activeVacancies
      .filter((v) => !submittedProfile.excludedVacancyIds.includes(v.id))
      .map((v) => {
        let score = 0;
        const vCity = cities.find((c) => c.id === v.cityId);
        const vCountryCode = getCityCountryCode(vCity);

        if (submittedProfile.categoryIds.includes(v.categoryId)) score += 35;

        const allowedCountries: CountryCode[] =
          submittedProfile.preferredCountries.length > 0
            ? submittedProfile.preferredCountries
            : ['PL'];
        if (allowedCountries.includes(vCountryCode)) score += 18;
        else score -= 45;

        const candCityNorm = submittedProfile.currentCity.trim().toLowerCase();
        if (candCityNorm && vCity) {
          const matchesCity = [vCity.name.ru, vCity.name.ua, vCity.name.pl].some(
            (n) =>
              n.toLowerCase().includes(candCityNorm) || candCityNorm.includes(n.toLowerCase())
          );
          if (matchesCity) score += 30;
          else if (submittedProfile.relocationReadiness === 'local_only') score -= 35;
        }

        const isCouple =
          submittedProfile.applicantType === 'couple' ||
          submittedProfile.applicantType === 'two_people';
        if (isCouple) {
          if (v.tags.includes('forCouples')) score += 25;
          else score -= 50;
        } else if (submittedProfile.applicantType === 'man') {
          if (v.tags.includes('forMen') || v.tags.includes('forCouples')) score += 15;
          else if (v.tags.includes('forWomen')) score -= 50;
        } else if (submittedProfile.applicantType === 'woman') {
          if (v.tags.includes('forWomen') || v.tags.includes('forCouples')) score += 15;
          else if (v.tags.includes('forMen')) score -= 50;
        }

        const citCompat = checkCitizenshipCompatibility(
          submittedProfile.citizenship,
          v.acceptedCitizenships
        );
        if (citCompat === 'exact') score += 25;
        else if (citCompat === 'mismatch') score -= 60;

        if (
          v.locationRequirement === 'in_poland_only' &&
          submittedProfile.currentLocation !== 'in_poland'
        ) {
          score -= 45;
        }

        if (submittedProfile.needsHousing) {
          if (v.tags.includes('housing')) score += 15;
          else score -= 30;
        }

        if (!submittedProfile.nightShiftsOk) {
          if (v.shiftType === 'day_only') score += 14;
          else score -= 28;
        }

        if (!submittedProfile.coldEnvironmentOk && v.temperatureType === 'cool') {
          score -= 30;
        }

        const reqPolish = v.polishRequirement || 'none';
        if (reqPolish !== 'none') {
          if (POLISH_RANK[submittedProfile.polishLevel] >= POLISH_RANK[reqPolish]) score += 10;
          else score -= 25;
        }

        const reqDrivers = v.requiredDriverCategories || [];
        if (reqDrivers.length > 0) {
          const hasMatch =
            submittedProfile.hasDriverLicense &&
            reqDrivers.some((dc) => submittedProfile.driverCategories.includes(dc));
          if (hasMatch) score += 16;
          else score -= 35;
        }

        if (
          (submittedProfile.isStudentUnder26 ||
            (submittedProfile.age !== null && submittedProfile.age < 26)) &&
          v.hasPit0Bonus
        ) {
          score += 14;
        }

        return { vacancy: v, score };
      })
      .filter((entry) => entry.score >= -15)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((entry) => entry.vacancy);

    return scored;
  }, [submittedProfile, activeVacancies, cities]);

  const toggleDriverCategory = (cat: DriverCategory) => {
    setDriverCategories((prev) =>
      prev.includes(cat) ? prev.filter((item) => item !== cat) : [...prev, cat]
    );
  };

  const toggleCategoryId = (catId: string) => {
    setSelectedCategoryIds((prev) =>
      prev.includes(catId) ? prev.filter((item) => item !== catId) : [...prev, catId]
    );
  };

  const togglePreferredCountry = (code: CountryCode) => {
    setPreferredCountries((prev) => {
      const next = prev.includes(code)
        ? prev.length > 1
          ? prev.filter((c) => c !== code)
          : prev
        : [...prev, code];
      if (next.some((c) => c !== 'PL')) {
        setRelocationReadiness('eu_wide');
      } else if (relocationReadiness === 'eu_wide') {
        setRelocationReadiness('poland_wide');
      }
      return next;
    });
  };

  const toggleDocumentFlag = (flag: CandidateDocumentFlag) => {
    setDocumentFlags((prev) => {
      if (prev.includes(flag)) {
        return prev.filter((item) => item !== flag);
      }
      if (flag === 'no_passport') {
        return [...prev.filter((item) => item !== 'biometric_passport'), 'no_passport'];
      }
      if (flag === 'biometric_passport') {
        return [...prev.filter((item) => item !== 'no_passport'), 'biometric_passport'];
      }
      return [...prev, flag];
    });
  };

  const scrollFormToTop = () => {
    formScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goToStep = (targetStep: 1 | 2) => {
    if (targetStep === 2) {
      if (!fullName.trim() || !phone.trim()) {
        setError(dict.form.requiredError);
        scrollFormToTop();
        return;
      }
      if (sanitizePhoneDigits(phone).length < 9) {
        setError(dict.form.phoneError);
        scrollFormToTop();
        return;
      }
    }
    setError('');
    setFormStep(targetStep);
    scrollFormToTop();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (formStep === 1) {
      goToStep(2);
      return;
    }

    if (!fullName.trim() || !phone.trim()) {
      setError(dict.form.requiredError);
      setFormStep(1);
      scrollFormToTop();
      return;
    }

    if (sanitizePhoneDigits(phone).length < 9) {
      setError(dict.form.phoneError);
      setFormStep(1);
      scrollFormToTop();
      return;
    }

    if (!rodoAccepted) {
      setError(dict.form.rodoError);
      scrollFormToTop();
      return;
    }

    // Silent honeypot trap for automated spam bots
    if (websiteHp.trim().length > 0) {
      setSubmittedApplicantName(fullName.trim());
      setSubmitted(true);
      resetForm();
      return;
    }

    setSubmitting(true);
    try {
      const parsedAge = age.trim() ? Number.parseInt(age.trim(), 10) : null;
      const safeAge = parsedAge && !Number.isNaN(parsedAge) ? parsedAge : null;

      let targetVacancyId: string | null = vacancy ? vacancy.id : null;
      let numberedSnapshot = '';
      let interestedIds: string[] = [];

      if (vacancy) {
        const rawTitle = pickLocalized(vacancy.title, lang);
        numberedSnapshot = vacancyNumber ? `№${vacancyNumber} · ${rawTitle}` : rawTitle;
        interestedIds = [vacancy.id];
      } else if (favoriteVacancies.length > 0) {
        targetVacancyId = favoriteVacancies[0].id;
        interestedIds = favoriteVacancies.map((fv) => fv.id).slice(0, 10);
        const prefix =
          lang === 'pl'
            ? `Ulubione (${favoriteVacancies.length}): `
            : lang === 'ua'
              ? `Обрані (${favoriteVacancies.length}): `
              : `Избранные (${favoriteVacancies.length}): `;
        const joined = favoriteVacancies
          .map((fv) => {
            const num = activeNumberMap[fv.id];
            const t = pickLocalized(fv.title, lang);
            return num ? `№${num} ${t}` : t;
          })
          .join(', ');
        numberedSnapshot = `${prefix}${joined}`.slice(0, 240);
      } else if (reserveFilterPrefill?.summaryLabel) {
        const reservePrefix =
          lang === 'pl' ? 'Rezerwa: ' : lang === 'ua' ? 'Резерв: ' : 'Резерв: ';
        numberedSnapshot = `${reservePrefix}${reserveFilterPrefill.summaryLabel}`.slice(0, 240);
      }

      const finalCategoryIds = selectedCategoryIds.slice(0, 10);
      const finalCountries: CountryCode[] =
        preferredCountries.length > 0 ? preferredCountries : ['PL'];
      const finalRelocation: RelocationReadiness = finalCountries.some((c) => c !== 'PL')
        ? 'eu_wide'
        : relocationReadiness;

      const profileSnapshot: SubmittedMatchProfile = {
        categoryIds: finalCategoryIds,
        currentCity: currentCity.trim(),
        applicantType,
        citizenship,
        relocationReadiness: finalRelocation,
        preferredCountries: finalCountries,
        currentLocation,
        nightShiftsOk,
        coldEnvironmentOk,
        polishLevel,
        hasDriverLicense,
        driverCategories: hasDriverLicense ? driverCategories : [],
        needsHousing,
        age: safeAge,
        isStudentUnder26:
          (safeAge === null || safeAge < 26) && studentStudyLocation !== 'none',
        excludedVacancyIds: interestedIds,
      };

      const cleanedReferredBy = referredBy.trim().slice(0, 120);
      const resolvedLeadSource =
        defaultLeadSource && defaultLeadSource !== 'direct'
          ? defaultLeadSource
          : cleanedReferredBy
            ? 'referral'
            : 'direct';

      const eligibleStudentLocation: StudentStudyLocation =
        safeAge !== null && safeAge >= 26 ? 'none' : studentStudyLocation;
      const eligibleStudentFlag = eligibleStudentLocation !== 'none';

      await onSubmitCandidate({
        vacancyId: targetVacancyId,
        vacancyTitleSnapshot: numberedSnapshot,
        interestedVacancyIds: interestedIds,
        fullName: fullName.trim(),
        phone: phone.trim(),
        messengers,
        telegramUsername: telegramUsername.trim(),
        age: safeAge,
        currentCity: currentCity.trim(),
        categoryId: finalCategoryIds[0] || '',
        categoryIds: finalCategoryIds,
        customSphere: customSphereEnabled ? customSphere.trim() : '',
        applicantType,
        citizenship,
        citizenshipOther: citizenship === 'OTHER' ? citizenshipOther.trim().slice(0, 80) : '',
        relocationReadiness: finalRelocation,
        preferredCountries: finalCountries,
        currentLocation,
        startUrgency,
        nightShiftsOk,
        preferredHours,
        coldEnvironmentOk,
        experience: experience.trim(),
        documentStatus,
        documentFlags,
        isStudentUnder26: eligibleStudentFlag,
        studentStudyLocation: eligibleStudentLocation,
        polishLevel,
        sanepid,
        hasDriverLicense,
        driverCategories: hasDriverLicense ? driverCategories : [],
        hasOwnCar: hasDriverLicense ? hasOwnCar : false,
        needsHousing,
        comment: comment.trim(),
        rodoAccepted,
        leadSource: resolvedLeadSource,
        referredBy: cleanedReferredBy,
        offeredVacancyIds: [],
      });

      clearSavedDraft();
      if (isMultiFavoritesMode) {
        onClearFavorites?.();
      }
      setSubmittedApplicantName(fullName.trim());
      setReferralCopied(false);
      setSubmittedProfile(profileSnapshot);
      setSubmitted(true);
      resetForm();
    } finally {
      setSubmitting(false);
    }
  };

  const inputBase =
    'w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 px-3.5 py-2.5 text-sm font-medium text-[#2E1065] placeholder:text-[#6B4C8A]/85 transition-colors focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none focus:ring-2 focus:ring-[#E9D5FF]';

  const quickBtnClass = (active: boolean) =>
    `min-h-[36px] rounded-xl border px-3 py-1.5 text-xs font-bold transition-all ${
      active
        ? 'border-[#9333EA] bg-[#9333EA] text-white shadow-xs'
        : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:border-[#A855F7] hover:bg-[#F3E8FF]'
    }`;

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={directFormMode ? undefined : onClose}
            className="fixed inset-0 bg-[#2E1065]/45 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.97 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className={`glass-panel-strong relative z-10 flex w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl ${
              directFormMode ? 'max-h-[96vh]' : 'max-h-[92vh]'
            }`}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-purple-200/80 px-5 py-4 sm:px-6 sm:py-5">
              <div className="min-w-0">
                {directFormMode && (
                  <div className="mb-1 text-[11px] font-extrabold uppercase tracking-wider text-[#9333EA]">
                    Help Work ·{' '}
                    {lang === 'pl'
                      ? 'Szybka ankieta kandydata'
                      : lang === 'ua'
                        ? 'Швидка анкета кандидата'
                        : 'Быстрая анкета кандидата'}
                  </div>
                )}
                <h2 className="text-lg font-extrabold tracking-tight text-[#2E1065] sm:text-xl">
                  {vacancy
                    ? dict.form.titleApply
                    : isMultiFavoritesMode
                      ? lang === 'pl'
                        ? `Aplikacja na wybrane oferty (${favoriteVacancies.length})`
                        : lang === 'ua'
                          ? `Відгук на обрані вакансії (${favoriteVacancies.length})`
                          : `Отклик на избранные вакансии (${favoriteVacancies.length})`
                      : dict.form.titleReserve}
                </h2>
                {vacancy && (
                  <p className="mt-1 text-xs font-semibold text-[#9333EA]">
                    {dict.form.selectedVacancy}:{' '}
                    {vacancyNumber ? `№${vacancyNumber} · ` : ''}
                    {pickLocalized(vacancy.title, lang)}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {directFormMode && onChangeLang && (
                  <div className="inline-flex rounded-xl border border-amber-900/20 bg-[#FAF0D7]/90 p-0.5">
                    {(['ua', 'pl', 'ru'] as Language[]).map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => onChangeLang(code)}
                        className={`rounded-lg px-2 py-1 text-[11px] font-bold uppercase transition-colors ${
                          lang === code
                            ? 'bg-[#9333EA] text-white'
                            : 'text-[#6B4C8A] hover:text-[#2E1065]'
                        }`}
                      >
                        {code}
                      </button>
                    ))}
                  </div>
                )}
                {directFormMode ? (
                  <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 px-2.5 py-1.5 text-xs font-bold text-[#4A2B73] transition-colors hover:bg-[#F3E8FF] hover:text-[#2E1065]"
                  >
                    <span className="hidden sm:inline">
                      {lang === 'pl'
                        ? 'Wszystkie oferty'
                        : lang === 'ua'
                          ? 'Усі вакансії'
                          : 'Все вакансии'}
                    </span>
                    <X className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label={dict.vacancy.close}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-900/20 bg-[#FAF0D7]/90 text-[#4A2B73] transition-colors hover:bg-[#F3E8FF] hover:text-[#2E1065]"
                  >
                    <X className="h-5 w-5" />
                  </button>
                )}
              </div>
            </div>

            {submitted ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                className="flex flex-col items-center overflow-y-auto px-4 py-6 text-center sm:px-7 sm:py-7"
              >
                {/* Departure Boarding Pass Ticket ("Билет на выезд") */}
                {(() => {
                  const now = new Date();
                  const dateFormatted = new Intl.DateTimeFormat(
                    lang === 'pl' ? 'pl-PL' : lang === 'ua' ? 'uk-UA' : 'ru-RU',
                    { day: '2-digit', month: 'short', year: 'numeric' }
                  ).format(now);
                  const ticketNumber = `HW-${String(now.getMonth() + 1).padStart(2, '0')}${String(
                    now.getDate()
                  ).padStart(2, '0')}-${String((submittedApplicantName.length * 37 + now.getMinutes() * 13) % 900 + 100)}`;
                  const destinationLabel = vacancy
                    ? `${vacancyNumber !== undefined ? `№${vacancyNumber} · ` : ''}${pickLocalized(vacancy.title, lang)}`
                    : lang === 'pl'
                      ? 'Indywidualny dobór pracy w UE'
                      : lang === 'ua'
                        ? 'Індивідуальний підбір роботи в ЄС'
                        : 'Индивидуальный подбор работы в ЕС';

                  const waDigits = sanitizePhoneDigits(contacts?.whatsapp || '+380975089011');
                  const tgHref = contacts?.telegram || 'https://t.me/+380975089011';
                  const viberDigits = sanitizePhoneDigits(contacts?.viber || '+48451641095');
                  const ticketHello = encodeURIComponent(
                    lang === 'pl'
                      ? `Dzień dobry! Właśnie wysłałem(am) ankietę (${ticketNumber}), imię: ${submittedApplicantName || 'Kandydat'}.`
                      : lang === 'ua'
                        ? `Доброго дня! Щойно надіслав(ла) анкету (${ticketNumber}), ім'я: ${submittedApplicantName || 'Кандидат'}.`
                        : `Здравствуйте! Только что отправил(а) анкету (${ticketNumber}), имя: ${submittedApplicantName || 'Кандидат'}.`
                  );

                  return (
                    <div className="relative w-full overflow-hidden rounded-3xl border-2 border-[#4C1D95]/22 bg-[#FFFBF2] text-left shadow-xl shadow-[#4C1D95]/15">
                      {/* Airline Purple Top Strip */}
                      <div className="flex items-center justify-between gap-2 bg-[#4C1D95] px-4 py-3 text-white sm:px-5">
                        <div className="flex items-center gap-2">
                          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FF6B35] text-white shadow-xs">
                            <Plane className="h-4 w-4" />
                          </span>
                          <div>
                            <div className="text-[10px] font-black tracking-[0.14em] text-[#FFC837] uppercase">
                              HELP WORK · BOARDING PASS
                            </div>
                            <div className="text-xs font-extrabold text-white/95">
                              {lang === 'pl'
                                ? 'Bilet na wyjazd do pracy'
                                : lang === 'ua'
                                  ? 'Квиток на виїзд на роботу'
                                  : 'Билет на выезд на работу'}
                            </div>
                          </div>
                        </div>
                        <span className="rounded-lg bg-white/15 px-2.5 py-1 font-mono text-[11px] font-black tracking-wider text-[#FFC837] tabular-nums">
                          {ticketNumber}
                        </span>
                      </div>

                      {/* Ticket Main Body */}
                      <div className="passport-paper-grain relative px-4 py-4 sm:px-5 sm:py-5">
                        {/* Animated Ink Stamp "ПРИНЯТО В РАБОТУ" */}
                        <motion.div
                          initial={{ opacity: 0, scale: 1.6, rotate: -18 }}
                          animate={{ opacity: 1, scale: 1, rotate: -7 }}
                          transition={{ type: 'spring', stiffness: 360, damping: 18, delay: 0.12 }}
                          className="passport-stamp pointer-events-none absolute top-3 right-3 z-10 border-[#0F6B62] bg-[#2EC4B6]/15 text-[#0F6B62] sm:top-4 sm:right-5"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>
                            {lang === 'pl'
                              ? 'PRZYJĘTO DO REALIZACJI'
                              : lang === 'ua'
                                ? 'ПРИЙНЯТО В РОБОТУ'
                                : 'ПРИНЯТО В РАБОТУ'}
                          </span>
                        </motion.div>

                        <h3 className="pr-32 text-xl font-black tracking-tight text-[#2E1065] sm:text-2xl">
                          {dict.form.successTitle}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed font-semibold text-[#563C7A] sm:text-sm">
                          {dict.form.successSubtitle}
                        </p>

                        {/* Passenger / Destination / Date grid */}
                        <div className="mt-4 grid grid-cols-1 gap-3 rounded-2xl border border-[#4C1D95]/15 bg-white/95 p-3.5 sm:grid-cols-3">
                          <div>
                            <div className="text-[10px] font-black tracking-wider text-[#563C7A] uppercase">
                              {lang === 'pl' ? 'Kandydat' : lang === 'ua' ? 'Кандидат' : 'Кандидат'}
                            </div>
                            <div className="mt-0.5 truncate text-sm font-black text-[#2E1065]">
                              {submittedApplicantName ||
                                (lang === 'pl' ? 'Kandydat' : lang === 'ua' ? 'Кандидат' : 'Кандидат')}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] font-black tracking-wider text-[#563C7A] uppercase">
                              {lang === 'pl' ? 'Kierunek / oferta' : lang === 'ua' ? 'Напрямок / вакансія' : 'Направление / вакансия'}
                            </div>
                            <div className="mt-0.5 line-clamp-2 text-xs font-extrabold text-[#4C1D95]">
                              {destinationLabel}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] font-black tracking-wider text-[#563C7A] uppercase">
                              {lang === 'pl' ? 'Data zgłoszenia' : lang === 'ua' ? 'Дата заявки' : 'Дата заявки'}
                            </div>
                            <div className="mt-0.5 font-mono text-xs font-extrabold text-[#C84312] tabular-nums">
                              {dateFormatted}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Horizontal Perforated Tear Line with Side Semicircle Notches */}
                      <div className="relative flex items-center">
                        <span
                          aria-hidden="true"
                          className="h-5 w-2.5 rounded-r-full border-y border-r border-[#4C1D95]/20 bg-[#FAF0D7]"
                        />
                        <div className="h-0 flex-1 border-t-2 border-dashed border-[#4C1D95]/25" />
                        <span
                          aria-hidden="true"
                          className="h-5 w-2.5 rounded-l-full border-y border-l border-[#4C1D95]/20 bg-[#FAF0D7]"
                        />
                      </div>

                      {/* Tear-Off Stub: Handwritten Note + Instant Messenger Jump + Barcode */}
                      <div className="flex flex-col justify-between gap-3 bg-[#F5F0FF]/80 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5">
                        <div>
                          <div className="font-hand text-xl leading-none font-bold text-[#C84312]">
                            {lang === 'pl'
                              ? 'odpowiemy w ciągu 2 godzin ✍️'
                              : lang === 'ua'
                                ? 'відповімо протягом 2 годин ✍️'
                                : 'ответим в течение 2 часов ✍️'}
                          </div>
                          <p className="mt-1 text-[11px] font-bold text-[#563C7A]">
                            {lang === 'pl'
                              ? 'Chcesz szybciej? Napisz do nas od razu:'
                              : lang === 'ua'
                                ? 'Хочете швидше? Напишіть нам одразу:'
                                : 'Хотите ещё быстрее? Напишите нам прямо сейчас:'}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            <a
                              href={`https://wa.me/${waDigits}?text=${ticketHello}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn-sticker inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-extrabold text-white shadow-xs hover:bg-emerald-700"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              <span>WhatsApp</span>
                            </a>
                            <a
                              href={tgHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn-sticker inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-extrabold text-white shadow-xs hover:bg-sky-700"
                            >
                              <Send className="h-3.5 w-3.5" />
                              <span>Telegram</span>
                            </a>
                            <a
                              href={`viber://chat?number=%2B${viberDigits}`}
                              className="btn-sticker inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#4C1D95] px-3 py-1.5 text-xs font-extrabold text-white shadow-xs hover:bg-[#3B1578]"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              <span>Viber</span>
                            </a>
                          </div>
                        </div>

                        {/* Decorative Boarding Pass Barcode */}
                        <div className="hidden shrink-0 flex-col items-end sm:flex" aria-hidden="true">
                          <div className="flex h-10 items-end gap-[2px]">
                            {[3, 1, 2, 4, 1, 2, 1, 3, 2, 1, 4, 2, 1, 3, 1, 2, 3, 1].map((w, i) => (
                              <span
                                key={i}
                                className="h-full rounded-[1px] bg-[#2E1065]/75"
                                style={{ width: `${w}px` }}
                              />
                            ))}
                          </div>
                          <span className="mt-1 font-mono text-[9px] font-bold tracking-[0.2em] text-[#563C7A]">
                            {ticketNumber}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Instant Top Matching Active Vacancies (Public fields only) */}
                {instantMatches.length > 0 && (
                  <div className="mt-6 w-full rounded-2xl border border-purple-300/90 bg-[#F3E8FF]/70 p-4 text-left">
                    <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-[#7E22CE]">
                      <Sparkles className="h-4 w-4 shrink-0" />
                      <span>
                        {lang === 'pl'
                          ? 'Te aktualne oferty również pasują do Twoich odpowiedzi'
                          : lang === 'ua'
                            ? 'Вам також чудово підходять ці актуальні вакансії'
                            : 'Вам также отлично подходят эти актуальные вакансии'}
                      </span>
                    </div>
                    <div className="mt-3 space-y-2">
                      {instantMatches.map((mv) => {
                        const mCity = cities.find((c) => c.id === mv.cityId);
                        const mCountry = getCountryByCode(getCityCountryCode(mCity));
                        const mNum = activeNumberMap[mv.id];
                        const mArrival = [
                          mv.nextArrivalDate
                            ? `${lang === 'pl' ? 'Przyjazd' : lang === 'ua' ? 'Заїзд' : 'Заезд'} ${formatDayMonth(mv.nextArrivalDate, lang)}`
                            : '',
                          typeof mv.spotsLeft === 'number' && mv.spotsLeft > 0
                            ? formatSpotsLeft(mv.spotsLeft, lang)
                            : '',
                        ]
                          .filter(Boolean)
                          .join(' · ');

                        return (
                          <div
                            key={mv.id}
                            className="flex flex-col justify-between gap-2 rounded-xl border border-amber-900/15 bg-[#FAF0D7]/95 p-3 sm:flex-row sm:items-center"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {mNum !== undefined && (
                                  <span className="rounded-md border border-purple-300 bg-[#F3E8FF] px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-[#6B21A8]">
                                    №{mNum}
                                  </span>
                                )}
                                <span className="truncate text-xs font-extrabold text-[#2E1065]">
                                  {pickLocalized(mv.title, lang)}
                                </span>
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-[#5B3E82]">
                                <span className="inline-flex items-center gap-0.5 text-[#7E22CE]">
                                  <MapPin className="h-3 w-3" />
                                  {mCountry.flag}{' '}
                                  {mCity
                                    ? pickLocalized(mCity.name, lang)
                                    : pickLocalized(mCountry.name, lang)}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono font-extrabold text-[#9333EA] tabular-nums">
                                  {pickLocalized(mv.salary, lang)}
                                </span>
                                {mArrival && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="inline-flex items-center gap-0.5 font-bold text-amber-950">
                                      <Calendar className="h-3 w-3" />
                                      {mArrival}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>

                            {onOpenVacancyDetail && (
                              <button
                                type="button"
                                onClick={() => onOpenVacancyDetail(mv)}
                                className="inline-flex shrink-0 items-center justify-center gap-1 rounded-xl border border-purple-300 bg-[#F3E8FF] px-3 py-1.5 text-xs font-extrabold text-[#6B21A8] transition-colors hover:border-[#9333EA] hover:bg-[#E9D5FF] whitespace-nowrap"
                              >
                                <span>
                                  {lang === 'pl'
                                    ? 'Zobacz'
                                    : lang === 'ua'
                                      ? 'Детальніше'
                                      : 'Подробнее'}
                                </span>
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Documents to prepare next */}
                <div className="mt-5 w-full rounded-2xl border border-amber-900/20 bg-[#FAF0D7]/95 p-4 text-left">
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-[#7E22CE]">
                    <FileCheck2 className="h-4 w-4 shrink-0" />
                    <span>{dict.documentsChecklist.title}</span>
                  </div>
                  <ul className="mt-3 space-y-2 text-xs leading-relaxed font-semibold text-[#2E1065]">
                    {dict.documentsChecklist.items.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="font-mono font-extrabold text-[#9333EA]">
                          {idx + 1}.
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-700/25 bg-amber-100/80 px-3 py-2 text-xs font-bold text-[#2E1065]">
                    <Camera className="mt-0.5 h-4 w-4 shrink-0 text-[#9333EA]" />
                    <span>{dict.documentsChecklist.photoRule}</span>
                  </div>
                </div>

                {/* Referral Share Card — Bring a Friend */}
                {(() => {
                  const origin =
                    typeof window !== 'undefined' && window.location.origin !== 'null'
                      ? window.location.origin
                      : '';
                  const refUrl = origin
                    ? `${origin}/?src=referral${
                        submittedApplicantName
                          ? `&ref=${encodeURIComponent(submittedApplicantName.slice(0, 60))}`
                          : ''
                      }`
                    : '';
                  const shareMsg =
                    lang === 'pl'
                      ? `Cześć! Właśnie wysłałem(am) zgłoszenie do pracy przez Help Work. Zobacz aktualne oferty — możemy pojechać razem: ${refUrl}`
                      : lang === 'ua'
                        ? `Привіт! Я щойно залишив(ла) анкету на роботу в Help Work. Подивись актуальні вакансії — можемо поїхати разом: ${refUrl}`
                        : `Привет! Я только что оставил(а) анкету на работу в Help Work. Посмотри актуальные вакансии — можем поехать вместе: ${refUrl}`;

                  const handleCopyRef = async () => {
                    try {
                      await navigator.clipboard.writeText(shareMsg);
                    } catch {
                      const area = document.createElement('textarea');
                      area.value = shareMsg;
                      document.body.appendChild(area);
                      area.select();
                      document.execCommand('copy');
                      document.body.removeChild(area);
                    }
                    setReferralCopied(true);
                    window.setTimeout(() => setReferralCopied(false), 2400);
                  };

                  return (
                    <div className="mt-4 w-full rounded-2xl border border-emerald-300/90 bg-emerald-50/85 p-4 text-left">
                      <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-emerald-900">
                        <Users className="h-4 w-4 shrink-0 text-emerald-700" />
                        <span>
                          {lang === 'pl'
                            ? 'Jedziesz ze znajomym? Udostępnij link!'
                            : lang === 'ua'
                              ? 'Їдете з другом або знайомим? Поділіться посиланням!'
                              : 'Едете с другом или знакомым? Поделитесь ссылкой!'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-medium text-emerald-950/90">
                        {lang === 'pl'
                          ? 'Wyślij link znajomemu — od razu zobaczymy, że jesteście razem i dobierzemy ofertę dla dwóch osób.'
                          : lang === 'ua'
                            ? 'Надішліть посилання другу — ми одразу побачимо, що ви разом, і підберемо роботу з спільним житлом.'
                            : 'Отправьте ссылку другу — мы сразу увидим, что вы вместе, и подберём работу с общим жильём.'}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={handleCopyRef}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-400 bg-white px-3 py-1.5 text-xs font-extrabold text-emerald-900 hover:bg-emerald-100"
                        >
                          {referralCopied ? (
                            <Check className="h-3.5 w-3.5 text-emerald-700" />
                          ) : (
                            <Copy className="h-3.5 w-3.5 text-emerald-700" />
                          )}
                          <span>
                            {referralCopied
                              ? lang === 'pl'
                                ? 'Skopiowano!'
                                : lang === 'ua'
                                  ? 'Скопійовано!'
                                  : 'Скопировано!'
                              : lang === 'pl'
                                ? 'Kopiuj zaproszenie'
                                : lang === 'ua'
                                  ? 'Скопіювати посилання'
                                  : 'Скопировать ссылку'}
                          </span>
                        </button>
                        <a
                          href={`https://wa.me/?text=${encodeURIComponent(shareMsg)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-800"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span>WhatsApp</span>
                        </a>
                      </div>
                    </div>
                  );
                })()}

                <button
                  type="button"
                  onClick={onClose}
                  className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-6 py-2.5 text-sm font-bold text-white shadow-md shadow-purple-500/25 transition-all hover:from-[#7E22CE] hover:to-[#9333EA]"
                >
                  {dict.form.successClose}
                </button>
              </motion.div>
            ) : (
              <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
                <div
                  aria-hidden="true"
                  className="pointer-events-none fixed -left-[9999px] top-auto h-px w-px overflow-hidden opacity-0"
                >
                  <label htmlFor="hw-company-website">Website</label>
                  <input
                    id="hw-company-website"
                    name="website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={websiteHp}
                    onChange={(e) => setWebsiteHp(e.target.value)}
                  />
                </div>

                {/* Compact 2-Step Progress Bar */}
                <div className="border-b border-amber-900/15 bg-[#EFE1B8]/75 px-4 py-2.5 sm:px-6">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => goToStep(1)}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${
                        formStep === 1
                          ? 'border-[#9333EA] bg-[#9333EA] text-white shadow-xs'
                          : 'border-emerald-300 bg-emerald-50/90 text-emerald-950 hover:bg-emerald-100/80'
                      }`}
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-black ${
                          formStep === 1
                            ? 'bg-white/25 text-white'
                            : 'bg-emerald-600 text-white'
                        }`}
                      >
                        {formStep === 2 ? <Check className="h-3 w-3" /> : '1'}
                      </span>
                      <span className="min-w-0 leading-tight">
                        <span className="block truncate text-xs font-extrabold">
                          {lang === 'pl'
                            ? 'Kontakty i dokumenty'
                            : lang === 'ua'
                              ? 'Контакти і документи'
                              : 'Контакты и документы'}
                        </span>
                        <span
                          className={`block text-[10px] font-semibold ${
                            formStep === 1 ? 'text-purple-100' : 'text-emerald-800'
                          }`}
                        >
                          {lang === 'pl'
                            ? 'Krok 1 z 2 · ~20 sek'
                            : lang === 'ua'
                              ? 'Крок 1 з 2 · ~20 сек'
                              : 'Шаг 1 из 2 · ~20 сек'}
                        </span>
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => goToStep(2)}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${
                        formStep === 2
                          ? 'border-[#9333EA] bg-[#9333EA] text-white shadow-xs'
                          : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:border-[#A855F7] hover:bg-[#F3E8FF]'
                      }`}
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-black ${
                          formStep === 2
                            ? 'bg-white/25 text-white'
                            : 'bg-[#E9D5FF] text-[#6B21A8]'
                        }`}
                      >
                        2
                      </span>
                      <span className="min-w-0 leading-tight">
                        <span className="block truncate text-xs font-extrabold">
                          {lang === 'pl'
                            ? 'Warunki i wysyłka'
                            : lang === 'ua'
                              ? 'Умови та відправка'
                              : 'Условия и отправка'}
                        </span>
                        <span
                          className={`block text-[10px] font-semibold ${
                            formStep === 2 ? 'text-purple-100' : 'text-[#6B4C8A]'
                          }`}
                        >
                          {lang === 'pl'
                            ? 'Krok 2 z 2 · ~20 sek'
                            : lang === 'ua'
                              ? 'Крок 2 з 2 · ~20 сек'
                              : 'Шаг 2 из 2 · ~20 сек'}
                        </span>
                      </span>
                    </button>
                  </div>
                </div>

                <div ref={formScrollRef} className="space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
                  {/* Contextual Empty-Filter Reserve Target Banner */}
                  {reserveFilterPrefill?.summaryLabel && !vacancy && (
                    <div className="flex items-start gap-2.5 rounded-2xl border border-purple-300/90 bg-[#F3E8FF]/90 px-3.5 py-2.5 text-xs font-bold text-[#4C1D95]">
                      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#9333EA]" />
                      <div>
                        <span className="font-extrabold">
                          {lang === 'pl'
                            ? 'Zapis do rezerwy na kierunek: '
                            : lang === 'ua'
                              ? 'Заявка в резерв за напрямком: '
                              : 'Заявка в резерв по направлению: '}
                        </span>
                        <span>{reserveFilterPrefill.summaryLabel}</span>
                      </div>
                    </div>
                  )}

                  {/* Auto-saved Draft Restored Banner */}
                  {draftRestored && formStep === 1 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50/90 px-3.5 py-2 text-xs font-bold text-emerald-950">
                      <span>
                        {lang === 'pl'
                          ? 'Szkic formularza został przywrócony — możesz kontynuować'
                          : lang === 'ua'
                            ? 'Чернетку анкети відновлено — можна продовжити заповнення'
                            : 'Черновик анкеты восстановлен — можно продолжить заполнение'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          clearSavedDraft();
                          resetForm();
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/70 bg-white/80 px-2 py-0.5 text-[11px] font-extrabold text-emerald-900 hover:bg-emerald-100"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>
                          {lang === 'pl' ? 'Wyczyść' : lang === 'ua' ? 'Очистити' : 'Очистить'}
                        </span>
                      </button>
                    </div>
                  )}

                  {/* Selected Favorite Vacancies Chips (1 Application for Multiple Saved Vacancies) */}
                  {isMultiFavoritesMode && formStep === 1 && (
                    <div className="space-y-2 rounded-2xl border border-rose-300/80 bg-rose-50/70 p-3.5">
                      <div className="flex items-center gap-1.5 text-xs font-extrabold text-rose-950">
                        <Heart className="h-3.5 w-3.5 fill-rose-500 text-rose-600" />
                        <span>
                          {lang === 'pl'
                            ? 'Jedna ankieta na wszystkie wybrane oferty:'
                            : lang === 'ua'
                              ? 'Одна анкета одразу на всі обрані вакансії:'
                              : 'Одна анкета сразу на все выбранные вакансии:'}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {favoriteVacancies.map((fv) => {
                          const fNum = activeNumberMap[fv.id];
                          return (
                            <span
                              key={fv.id}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-purple-300 bg-[#FAF0D7] px-2.5 py-1 text-xs font-bold text-[#2E1065]"
                            >
                              {fNum !== undefined && (
                                <span className="font-mono text-[11px] font-extrabold text-[#7E22CE]">
                                  №{fNum}
                                </span>
                              )}
                              <span className="max-w-[200px] truncate">
                                {pickLocalized(fv.title, lang)}
                              </span>
                              {onRemoveFavoriteVacancy && (
                                <button
                                  type="button"
                                  onClick={() => onRemoveFavoriteVacancy(fv.id)}
                                  className="text-[#6B4C8A] hover:text-rose-700"
                                  aria-label="Remove"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {!vacancy && !isMultiFavoritesMode && formStep === 1 && (
                    <div className="rounded-2xl border border-purple-300/70 bg-[#F3E8FF]/85 px-4 py-3 text-xs leading-relaxed font-semibold text-[#3B1F60]">
                      {dict.form.reserveHint}
                    </div>
                  )}

                  {error && (
                    <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
                      {error}
                    </div>
                  )}

                  {/* ==================== STEP 1: CONTACTS, PROFILE & DOCUMENTS ==================== */}
                  {formStep === 1 && (
                    <div className="space-y-5">
                      {/* Name & Phone */}
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                            {dict.form.fullName} <span className="text-fuchsia-600">*</span>
                          </label>
                          <input
                            type="text"
                            required
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            placeholder={dict.form.fullNamePlaceholder}
                            className={inputBase}
                          />
                        </div>
                        <div>
                          <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                            {dict.form.phone} <span className="text-fuchsia-600">*</span>
                          </label>
                          <input
                            type="tel"
                            required
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder={dict.form.phonePlaceholder}
                            className={`${inputBase} font-mono`}
                          />
                        </div>
                      </div>

                      {/* Messengers */}
                      <div>
                        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                          <span className="text-xs font-bold text-[#2E1065]">
                            {dict.form.messengers}
                          </span>
                          <span className="text-[11px] font-medium text-[#6B4C8A]">
                            {lang === 'pl'
                              ? 'Zaznacz, gdzie wygodniej się skontaktować'
                              : lang === 'ua'
                                ? 'Позначте, де зручніше зв’язатися'
                                : 'Отметьте, где удобнее связаться'}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {(['telegram', 'whatsapp', 'viber'] as const).map((m) => {
                            const checked = messengers[m];
                            const label =
                              m === 'telegram' ? 'Telegram' : m === 'whatsapp' ? 'WhatsApp' : 'Viber';
                            return (
                              <label
                                key={m}
                                className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                                  checked
                                    ? 'border-[#9333EA] bg-[#F3E8FF] text-[#2E1065]'
                                    : 'border-amber-900/20 bg-[#FAF0D7]/90 text-[#4A2B73]'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) =>
                                    setMessengers((prev) => ({ ...prev, [m]: e.target.checked }))
                                  }
                                  className="h-3.5 w-3.5 accent-[#9333EA]"
                                />
                                {label}
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      {/* Target Countries Selector */}
                      <div className="rounded-2xl border border-purple-300/80 bg-[#F3E8FF]/60 p-3.5">
                        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                          <span className="text-xs font-extrabold text-[#2E1065]">
                            {lang === 'pl'
                              ? 'W jakich krajach szukasz pracy?'
                              : lang === 'ua'
                                ? 'У яких країнах шукаєте роботу?'
                                : 'В каких странах ищете работу?'}
                          </span>
                          <span className="text-[11px] font-medium text-[#6B4C8A]">
                            {lang === 'pl'
                              ? 'Można wybrać kilka'
                              : lang === 'ua'
                                ? 'Можна обрати кілька'
                                : 'Можно выбрать несколько'}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {EUROPEAN_COUNTRIES.map((country) => {
                            const active = preferredCountries.includes(country.code);
                            return (
                              <button
                                key={country.code}
                                type="button"
                                onClick={() => togglePreferredCountry(country.code)}
                                className={`min-h-[36px] rounded-xl border px-3 py-1.5 text-xs font-bold transition-all ${
                                  active
                                    ? 'border-[#9333EA] bg-[#9333EA] text-white shadow-xs'
                                    : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:border-[#A855F7] hover:bg-white'
                                }`}
                              >
                                {country.flag} {pickLocalized(country.name, lang)}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Who is looking for work */}
                      <div>
                        <span className="mb-2 block text-xs font-bold text-[#2E1065]">
                          {qc.applicantTypeLabel}
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {(['man', 'woman', 'couple', 'two_people'] as const).map((type) => (
                            <button
                              key={type}
                              type="button"
                              onClick={() => setApplicantType((prev) => (prev === type ? '' : type))}
                              className={quickBtnClass(applicantType === type)}
                            >
                              {qc.applicantTypes[type]}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Citizenship */}
                      <div>
                        <span className="mb-2 block text-xs font-bold text-[#2E1065]">
                          {lang === 'pl'
                            ? 'Obywatelstwo (kraj)'
                            : lang === 'ua'
                              ? 'Громадянство (країна)'
                              : 'Гражданство (страна)'}
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {CITIZENSHIP_OPTIONS.map((opt) => (
                            <button
                              key={opt.code}
                              type="button"
                              onClick={() =>
                                setCitizenship((prev) => (prev === opt.code ? '' : opt.code))
                              }
                              className={quickBtnClass(citizenship === opt.code)}
                            >
                              {opt.flag} {opt.label[lang]}
                            </button>
                          ))}
                        </div>
                        {citizenship === 'OTHER' && (
                          <div className="mt-2.5">
                            <input
                              type="text"
                              maxLength={80}
                              value={citizenshipOther}
                              onChange={(e) => setCitizenshipOther(e.target.value)}
                              placeholder={
                                lang === 'pl'
                                  ? 'Wpisz swój kraj / obywatelstwo...'
                                  : lang === 'ua'
                                    ? 'Вкажіть вашу країну / громадянство...'
                                    : 'Укажите вашу страну / гражданство...'
                              }
                              className={inputBase}
                            />
                          </div>
                        )}
                      </div>

                      {/* Age & Current City */}
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                            {dict.form.age}
                          </label>
                          <input
                            type="number"
                            min={18}
                            max={75}
                            value={age}
                            onChange={(e) => handleAgeInputChange(e.target.value)}
                            placeholder={dict.form.agePlaceholder}
                            className={`${inputBase} tabular-nums`}
                          />
                        </div>
                        <div>
                          <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                            {dict.form.currentCity}
                          </label>
                          <input
                            type="text"
                            value={currentCity}
                            onChange={(e) => setCurrentCity(e.target.value)}
                            placeholder={dict.form.currentCityPlaceholder}
                            className={inputBase}
                          />
                        </div>
                      </div>

                      {/* Lightweight Student under 26 selector (auto-hidden for 26+) */}
                      {!isOver25 && (
                        <div className="space-y-2.5 rounded-2xl border border-emerald-300/80 bg-emerald-50/70 p-3.5">
                          <div className="flex flex-wrap items-baseline justify-between gap-1.5">
                            <span className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-950">
                              <GraduationCap className="h-4 w-4 shrink-0 text-emerald-700" />
                              <span>
                                {lang === 'pl'
                                  ? 'Czy uczysz się teraz? (do 26 lat)'
                                  : lang === 'ua'
                                    ? 'Чи навчаєтесь зараз? (до 26 років)'
                                    : 'Учитесь ли вы сейчас? (до 26 лет)'}
                              </span>
                            </span>
                            <span className="text-[11px] font-semibold text-emerald-800">
                              {lang === 'pl'
                                ? 'Wyższa stawka netto'
                                : lang === 'ua'
                                  ? 'Ставка вища на руки'
                                  : 'Ставка выше на руки'}
                            </span>
                          </div>

                          <div className="grid grid-cols-3 gap-1.5">
                            {(
                              [
                                {
                                  code: 'none' as const,
                                  title:
                                    lang === 'pl'
                                      ? 'Nie'
                                      : lang === 'ua'
                                        ? 'Ні'
                                        : 'Нет',
                                },
                                {
                                  code: 'poland' as const,
                                  title:
                                    lang === 'pl'
                                      ? '🇵🇱 W Polsce'
                                      : lang === 'ua'
                                        ? '🇵🇱 У Польщі'
                                        : '🇵🇱 В Польше',
                                },
                                {
                                  code: 'abroad' as const,
                                  title:
                                    lang === 'pl'
                                      ? '🌍 W UA / in.'
                                      : lang === 'ua'
                                        ? '🌍 В Україні / ін.'
                                        : '🌍 В Украине / др.',
                                },
                              ] as const
                            ).map((option) => {
                              const active = studentStudyLocation === option.code;
                              return (
                                <button
                                  key={option.code}
                                  type="button"
                                  onClick={() => handleSelectStudentStudyLocation(option.code)}
                                  className={`rounded-xl border px-2.5 py-2 text-center text-xs font-extrabold transition-all ${
                                    active
                                      ? option.code === 'none'
                                        ? 'border-[#9333EA] bg-[#9333EA] text-white shadow-xs'
                                        : 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                                      : 'border-emerald-300/80 bg-white/90 text-emerald-950 hover:border-emerald-500 hover:bg-white'
                                  }`}
                                >
                                  {option.title}
                                </button>
                              );
                            })}
                          </div>

                          {studentStudyLocation === 'poland' && (
                            <p className="text-[11px] font-semibold text-emerald-900">
                              {lang === 'pl'
                                ? '✅ Status studenta przysługuje (potrzebna legitymacja lub zaświadczenie).'
                                : lang === 'ua'
                                  ? '✅ Статус студента підходить (потрібна legitymacja або довідка).'
                                  : '✅ Статус студента подходит (нужна legitymacja или справка).'}
                            </p>
                          )}

                          {studentStudyLocation === 'abroad' && (
                            <p className="text-[11px] font-semibold text-emerald-900">
                              {lang === 'pl'
                                ? '✅ Uczelnia w UA / innym kraju też daje ulgę (potrzebne zaświadczenie + tłumaczenie).'
                                : lang === 'ua'
                                  ? '✅ ВНЗ в Україні / іншій країні теж дає пільгу (потрібна довідка + переклад).'
                                  : '✅ ВУЗ в Украине / другой стране тоже даёт льготу (нужна справка + перевод).'}
                            </p>
                          )}
                        </div>
                      )}

                      {/* Extended Multi-select Documents Block */}
                      <div className="rounded-2xl border border-amber-900/15 bg-[#EFE1B8]/70 p-4">
                        <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
                          <span className="text-xs font-extrabold text-[#2E1065]">
                            {lang === 'pl'
                              ? 'Jakie dokumenty posiadasz?'
                              : lang === 'ua'
                                ? 'Які документи у вас є?'
                                : 'Какие документы у вас есть?'}
                          </span>
                          <span className="text-[11px] font-medium text-[#6B4C8A]">
                            {lang === 'pl'
                              ? 'Można zaznaczyć kilka'
                              : lang === 'ua'
                                ? 'Можна відмітити кілька'
                                : 'Можно отметить несколько'}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {CANDIDATE_DOCUMENT_OPTIONS.map((opt) => {
                            const active = documentFlags.includes(opt.code);
                            const isWarningFlag = opt.code === 'no_passport';
                            return (
                              <button
                                key={opt.code}
                                type="button"
                                onClick={() => toggleDocumentFlag(opt.code)}
                                className={`flex min-h-[40px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold transition-all ${
                                  active
                                    ? isWarningFlag
                                      ? 'border-amber-600 bg-amber-600 text-white shadow-xs'
                                      : 'border-[#9333EA] bg-[#9333EA] text-white shadow-xs'
                                    : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:border-[#A855F7] hover:bg-[#F3E8FF]'
                                }`}
                              >
                                <span className="flex items-center gap-2">
                                  <span>{opt.icon}</span>
                                  <span>{opt.label[lang]}</span>
                                </span>
                                <span
                                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                    active
                                      ? 'border-white/70 bg-white/20 text-white'
                                      : 'border-amber-900/30 bg-white/80'
                                  }`}
                                >
                                  {active && <Check className="h-3 w-3" />}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ==================== STEP 2: WORK CONDITIONS & SUBMIT ==================== */}
                  {formStep === 2 && (
                    <div className="space-y-5">
                      {/* Current location + Start urgency + Relocation */}
                      <div className="space-y-4 rounded-2xl border border-amber-900/15 bg-[#EFE1B8]/65 p-4">
                        <div>
                          <span className="mb-2 block text-xs font-bold text-[#2E1065]">
                            {qc.currentLocationLabel}
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {(['in_poland', 'in_eu', 'in_ukraine'] as CandidateLocation[]).map((loc) => (
                              <button
                                key={loc}
                                type="button"
                                onClick={() => setCurrentLocation(loc)}
                                className={quickBtnClass(currentLocation === loc)}
                              >
                                {qc.locations[loc]}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <span className="mb-2 block text-xs font-bold text-[#2E1065]">
                            {qc.startUrgencyLabel}
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {(['asap', '1_2_weeks', 'month', 'browsing'] as StartUrgency[]).map(
                              (urg) => (
                                <button
                                  key={urg}
                                  type="button"
                                  onClick={() => setStartUrgency(urg)}
                                  className={quickBtnClass(startUrgency === urg)}
                                >
                                  {qc.urgencies[urg]}
                                </button>
                              )
                            )}
                          </div>
                        </div>

                        <div>
                          <span className="mb-2 block text-xs font-bold text-[#2E1065]">
                            {qc.relocationLabel}
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {(['local_only', 'poland_wide', 'eu_wide'] as RelocationReadiness[]).map(
                              (rel) => (
                                <button
                                  key={rel}
                                  type="button"
                                  onClick={() => {
                                    setRelocationReadiness(rel);
                                    if (rel === 'eu_wide' && preferredCountries.every((c) => c === 'PL')) {
                                      setPreferredCountries(['PL', 'DE']);
                                    }
                                  }}
                                  className={quickBtnClass(relocationReadiness === rel)}
                                >
                                  {qc.relocations[rel]}
                                </button>
                              )
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Multi-select Spheres / Categories */}
                      <div>
                        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                          <span className="text-xs font-bold text-[#2E1065]">
                            {dict.form.sphere}
                          </span>
                          <span className="text-[11px] font-medium text-[#6B4C8A]">
                            {qc.multiSphereHint}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {categories.map((cat) => {
                            const active = selectedCategoryIds.includes(cat.id);
                            return (
                              <button
                                key={cat.id}
                                type="button"
                                onClick={() => toggleCategoryId(cat.id)}
                                className={quickBtnClass(active)}
                              >
                                {pickLocalized(cat.name, lang)}
                              </button>
                            );
                          })}
                          <button
                            type="button"
                            onClick={() => setCustomSphereEnabled((v) => !v)}
                            className={quickBtnClass(customSphereEnabled)}
                          >
                            + {dict.form.sphereCustomOption}
                          </button>
                        </div>
                        {customSphereEnabled && (
                          <div className="mt-2.5">
                            <input
                              type="text"
                              value={customSphere}
                              onChange={(e) => setCustomSphere(e.target.value)}
                              placeholder={dict.form.customSpherePlaceholder}
                              className={inputBase}
                            />
                          </div>
                        )}
                      </div>

                      {/* Work conditions: Night shifts, Preferred hours, Cool facility */}
                      <div className="space-y-3 rounded-2xl border border-amber-900/15 bg-[#EFE1B8]/65 p-4">
                        <span className="block text-xs font-extrabold uppercase tracking-wide text-[#5B3E82]">
                          {qc.workConditionsTitle}
                        </span>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <div>
                            <span className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                              {qc.nightShiftsLabel}
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => setNightShiftsOk(true)}
                                className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                                  nightShiftsOk
                                    ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                    : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60]'
                                }`}
                              >
                                {qc.nightYes}
                              </button>
                              <button
                                type="button"
                                onClick={() => setNightShiftsOk(false)}
                                className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                                  !nightShiftsOk
                                    ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                    : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60]'
                                }`}
                              >
                                {qc.nightNo}
                              </button>
                            </div>
                          </div>

                          <div>
                            <span className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                              {qc.hoursLabel}
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {(['any', '10_12h', '8h'] as PreferredHours[]).map((h) => (
                                <button
                                  key={h}
                                  type="button"
                                  onClick={() => setPreferredHours(h)}
                                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                                    preferredHours === h
                                      ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                      : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60]'
                                  }`}
                                >
                                  {qc.hoursOptions[h]}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div>
                            <span className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                              {qc.coldLabel}
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => setColdEnvironmentOk(true)}
                                className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                                  coldEnvironmentOk
                                    ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                    : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60]'
                                }`}
                              >
                                {qc.coldYes}
                              </button>
                              <button
                                type="button"
                                onClick={() => setColdEnvironmentOk(false)}
                                className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                                  !coldEnvironmentOk
                                    ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                    : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60]'
                                }`}
                              >
                                {qc.coldNo}
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Polish level & Sanepid */}
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                            {dict.form.polishLevel}
                          </label>
                          <select
                            value={polishLevel}
                            onChange={(e) => setPolishLevel(e.target.value as PolishLevel)}
                            className={inputBase}
                          >
                            {POLISH_LEVELS.map((pl) => (
                              <option key={pl} value={pl}>
                                {dict.polishLevels[pl]}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                            {dict.form.sanepid}
                          </label>
                          <select
                            value={sanepid}
                            onChange={(e) => setSanepid(e.target.value as SanepidStatus)}
                            className={inputBase}
                          >
                            {SANEPID_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {dict.sanepidStatuses[st]}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Driver License & Housing toggles */}
                      <div className="grid grid-cols-1 gap-4 rounded-2xl border border-amber-900/15 bg-[#EFE1B8]/70 p-4 sm:grid-cols-2">
                        <div>
                          <span className="mb-2 block text-xs font-bold text-[#2E1065]">
                            {dict.form.hasDriverLicense}
                          </span>
                          <div className="inline-flex rounded-xl border border-amber-900/20 bg-[#FAF0D7] p-1">
                            <button
                              type="button"
                              onClick={() => setHasDriverLicense(true)}
                              className={`rounded-lg px-4 py-1.5 text-xs font-bold transition-colors ${
                                hasDriverLicense
                                  ? 'bg-[#9333EA] text-white'
                                  : 'text-[#5B3E82] hover:text-[#2E1065]'
                              }`}
                            >
                              {dict.form.yes}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setHasDriverLicense(false);
                                setDriverCategories([]);
                                setHasOwnCar(false);
                              }}
                              className={`rounded-lg px-4 py-1.5 text-xs font-bold transition-colors ${
                                !hasDriverLicense
                                  ? 'bg-[#9333EA] text-white'
                                  : 'text-[#5B3E82] hover:text-[#2E1065]'
                              }`}
                            >
                              {dict.form.no}
                            </button>
                          </div>
                        </div>

                        <div>
                          <span className="mb-2 block text-xs font-bold text-[#2E1065]">
                            {dict.form.needsHousing}
                          </span>
                          <div className="inline-flex rounded-xl border border-amber-900/20 bg-[#FAF0D7] p-1">
                            <button
                              type="button"
                              onClick={() => setNeedsHousing(true)}
                              className={`rounded-lg px-4 py-1.5 text-xs font-bold transition-colors ${
                                needsHousing
                                  ? 'bg-[#9333EA] text-white'
                                  : 'text-[#5B3E82] hover:text-[#2E1065]'
                              }`}
                            >
                              {dict.form.yes}
                            </button>
                            <button
                              type="button"
                              onClick={() => setNeedsHousing(false)}
                              className={`rounded-lg px-4 py-1.5 text-xs font-bold transition-colors ${
                                !needsHousing
                                  ? 'bg-[#9333EA] text-white'
                                  : 'text-[#5B3E82] hover:text-[#2E1065]'
                              }`}
                            >
                              {dict.form.no}
                            </button>
                          </div>
                        </div>

                        {hasDriverLicense && (
                          <div className="border-t border-amber-900/15 pt-3 sm:col-span-2">
                            <span className="mb-2 block text-xs font-bold text-[#2E1065]">
                              {dict.form.driverCategories}
                            </span>
                            <div className="flex flex-wrap gap-2">
                              {DRIVER_CATEGORIES.map((dc) => {
                                const active = driverCategories.includes(dc);
                                return (
                                  <button
                                    key={dc}
                                    type="button"
                                    onClick={() => toggleDriverCategory(dc)}
                                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
                                      active
                                        ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                        : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:border-[#A855F7]'
                                    }`}
                                  >
                                    {dict.driverCategories[dc]}
                                  </button>
                                );
                              })}
                            </div>

                            <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#2E1065]">
                              <input
                                type="checkbox"
                                checked={hasOwnCar}
                                onChange={(e) => setHasOwnCar(e.target.checked)}
                                className="h-4 w-4 accent-[#9333EA]"
                              />
                              {dict.form.hasOwnCar}
                            </label>
                          </div>
                        )}
                      </div>

                      {/* Collapsible Optional Fields Block (Telegram @, Referral, Experience, Comment) */}
                      {(() => {
                        const filledOptionalCount = [
                          telegramUsername.trim(),
                          referredBy.trim(),
                          experience.trim(),
                          comment.trim(),
                        ].filter(Boolean).length;

                        return (
                          <div className="overflow-hidden rounded-2xl border border-amber-900/20 bg-[#FAF0D7]/70">
                            <button
                              type="button"
                              onClick={() => setShowOptionalFields((prev) => !prev)}
                              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#F3E8FF]/60"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-extrabold text-[#2E1065]">
                                  {lang === 'pl'
                                    ? 'Dodatkowo (opcjonalnie)'
                                    : lang === 'ua'
                                      ? 'Додатково (за бажанням)'
                                      : 'Дополнительно (по желанию)'}
                                </span>
                                <span className="text-[11px] font-medium text-[#6B4C8A]">
                                  {lang === 'pl'
                                    ? 'Telegram @, doświadczenie, polecenie, komentarz'
                                    : lang === 'ua'
                                      ? 'Telegram @, досвід, рекомендація, коментар'
                                      : 'Telegram @, опыт, рекомендация, комментарий'}
                                </span>
                                {filledOptionalCount > 0 && (
                                  <span className="rounded-md bg-[#9333EA] px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                                    {filledOptionalCount}
                                  </span>
                                )}
                              </div>
                              {showOptionalFields ? (
                                <ChevronUp className="h-4 w-4 shrink-0 text-[#6B4C8A]" />
                              ) : (
                                <ChevronDown className="h-4 w-4 shrink-0 text-[#6B4C8A]" />
                              )}
                            </button>

                            {showOptionalFields && (
                              <div className="space-y-4 border-t border-amber-900/15 bg-[#EFE1B8]/40 p-4">
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                  <div>
                                    <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                                      {dict.form.telegramUsername}
                                    </label>
                                    <input
                                      type="text"
                                      value={telegramUsername}
                                      onChange={(e) => setTelegramUsername(e.target.value)}
                                      placeholder={dict.form.telegramPlaceholder}
                                      className={inputBase}
                                    />
                                  </div>

                                  <div>
                                    <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                                      {lang === 'pl'
                                        ? 'Kto Cię polecił? (jeśli od znajomego)'
                                        : lang === 'ua'
                                          ? 'Хто вас порекомендував? (якщо від друга)'
                                          : 'Кто вас порекомендовал? (если от друга)'}
                                    </label>
                                    <input
                                      type="text"
                                      value={referredBy}
                                      onChange={(e) => setReferredBy(e.target.value)}
                                      maxLength={120}
                                      placeholder={
                                        lang === 'pl'
                                          ? 'Imię znajomego lub telefon...'
                                          : lang === 'ua'
                                            ? 'Ім’я знайомого або телефон...'
                                            : 'Имя знакомого или телефон...'
                                      }
                                      className={inputBase}
                                    />
                                  </div>
                                </div>

                                <div>
                                  <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                                    {dict.form.experience}
                                  </label>
                                  <textarea
                                    rows={2}
                                    value={experience}
                                    onChange={(e) => setExperience(e.target.value)}
                                    placeholder={dict.form.experiencePlaceholder}
                                    className={inputBase}
                                  />
                                </div>

                                <div>
                                  <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                                    {dict.form.comment}
                                  </label>
                                  <textarea
                                    rows={2}
                                    value={comment}
                                    onChange={(e) => setComment(e.target.value)}
                                    placeholder={dict.form.commentPlaceholder}
                                    className={inputBase}
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {/* RODO Consent */}
                      <div className="rounded-xl border border-amber-900/20 bg-[#FAF0D7]/85 p-3.5 text-xs leading-relaxed text-[#3B1F60]">
                        <label className="flex cursor-pointer items-start gap-3">
                          <input
                            type="checkbox"
                            checked={rodoAccepted}
                            onChange={(e) => setRodoAccepted(e.target.checked)}
                            className="mt-0.5 h-4 w-4 shrink-0 accent-[#9333EA]"
                          />
                          <span>
                            {dict.form.rodoText} <span className="font-bold text-fuchsia-600">*</span>
                          </span>
                        </label>
                        {onOpenRodo && (
                          <div className="mt-2 pl-7">
                            <button
                              type="button"
                              onClick={onOpenRodo}
                              className="font-bold text-[#7E22CE] underline decoration-purple-400 underline-offset-2 transition-colors hover:text-[#2E1065]"
                            >
                              {dict.form.readRodo}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Sticky Step / Submit Footer */}
                <div className="flex items-center justify-between gap-3 border-t border-amber-900/15 bg-[#EFE1B8]/70 px-5 py-4 sm:px-6">
                  {formStep === 1 ? (
                    <>
                      <button
                        type="button"
                        onClick={onClose}
                        className="min-h-[44px] rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-4 py-2 text-sm font-bold text-[#3B1F60] transition-colors hover:bg-[#F3E8FF]"
                      >
                        {dict.vacancy.close}
                      </button>
                      <button
                        type="button"
                        onClick={() => goToStep(2)}
                        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-6 py-2.5 text-sm font-bold text-white shadow-md shadow-purple-500/25 transition-all hover:from-[#7E22CE] hover:to-[#9333EA]"
                      >
                        <span>
                          {lang === 'pl'
                            ? 'Dalej: warunki pracy'
                            : lang === 'ua'
                              ? 'Далі: умови роботи'
                              : 'Далее: условия работы'}
                        </span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => goToStep(1)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-4 py-2 text-sm font-bold text-[#3B1F60] transition-colors hover:bg-[#F3E8FF]"
                      >
                        <ArrowLeft className="h-4 w-4" />
                        <span>
                          {lang === 'pl' ? 'Wstecz' : lang === 'ua' ? 'Назад' : 'Назад'}
                        </span>
                      </button>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-6 py-2.5 text-sm font-bold text-white shadow-md shadow-purple-500/25 transition-all hover:from-[#7E22CE] hover:to-[#9333EA] disabled:opacity-60"
                      >
                        <Send className="h-4 w-4" />
                        <span>{submitting ? dict.form.submitting : dict.form.submit}</span>
                      </button>
                    </>
                  )}
                </div>
              </form>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
