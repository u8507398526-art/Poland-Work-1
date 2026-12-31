import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Briefcase,
  Building2,
  CalendarClock,
  Car,
  Check,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Copy,
  Download,
  Eye,
  GraduationCap,
  History,
  Home,
  Kanban,
  List,
  Lock,
  MessageCircle,
  MessageSquareText,
  Phone,
  PhoneCall,
  Plus,
  RotateCcw,
  Save,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Trash2,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import { pickLocalized, translations } from '../../i18n/translations';
import {
  Candidate,
  CandidateDocumentFlag,
  CandidatePayout,
  CandidateReputationTag,
  CandidateStatus,
  Category,
  CitizenshipCode,
  City,
  ContactLogChannel,
  ContactLogEntry,
  DocumentExpiryType,
  DocumentStatus,
  DriverCategory,
  Language,
  PartnerAgency,
  PayoutCurrency,
  PayoutWorkStage,
  PolishLevel,
  RecruiterMessageTemplate,
  SanepidStatus,
  Vacancy,
  VacancyPrivateNote,
} from '../../types';
import { storageService } from '../../services/storageService';
import {
  CITIZENSHIP_OPTIONS,
  formatCandidateCitizenship,
} from '../../utils/citizenship';
import {
  CANDIDATE_DOCUMENT_OPTIONS,
  derivePrimaryDocumentStatus,
  formatCandidateDocuments,
  formatStudentStatusBadge,
  formatStudentStatusSummary,
  getEffectiveDocumentFlags,
  getEffectiveStudentStudyLocation,
  isEligibleStudentUnder26,
  StudentStudyLocation,
} from '../../utils/documents';
import { LEAD_CHANNELS, getLeadSourceLabel } from '../../utils/leadSource';
import { buildArrivalMemoText } from '../../utils/arrivalMemo';
import {
  buildCandidateDocsMessage,
  buildViberShareLink,
  buildWhatsAppTextLink,
  extractCompanyFromNote,
  findMatchingAgency,
} from '../../utils/handoverTemplates';
import { renderTemplateForCandidate } from '../../utils/messageTemplates';
import {
  buildTelegramLink,
  buildViberLink,
  buildWhatsAppLink,
  sanitizePhoneDigits,
  sanitizePhoneE164,
} from '../../services/telegramService';
import { addDaysToIsoDate, formatShortDate, getExpiryInfo } from '../../utils/dateUtils';
import { VacancyMatchModal } from './VacancyMatchModal';

interface CandidatesTabProps {
  lang: Language;
  candidates: Candidate[];
  vacancies: Vacancy[];
  vacancyNotes: Record<string, VacancyPrivateNote>;
  payouts: CandidatePayout[];
  agencies: PartnerAgency[];
  messageTemplates: RecruiterMessageTemplate[];
  handoverIntro?: string;
  cities: City[];
  categories: Category[];
  initialSelectedCandidateId: string | null;
  onClearInitialSelected: () => void;
  initialMatchCandidateId?: string | null;
  onClearInitialMatch?: () => void;
  onCreateCandidate: (candidate: Candidate) => Promise<void> | void;
  onUpdateCandidate: (candidate: Candidate) => Promise<void> | void;
  onDeleteCandidate: (candidateId: string) => void;
  onSavePayout: (payout: CandidatePayout) => Promise<void> | void;
  onDeletePayout: (payoutId: string) => Promise<void> | void;
  onDecrementVacancySpots?: (vacancyId: string) => Promise<void> | void;
  onShowToast: (msg: string) => void;
}

const STATUS_STYLES: Record<CandidateStatus, string> = {
  new: 'border-purple-300 bg-purple-100 text-purple-900',
  in_progress: 'border-fuchsia-300 bg-fuchsia-100 text-fuchsia-900',
  reserve: 'border-amber-300 bg-amber-100 text-amber-900',
  employed: 'border-emerald-300 bg-emerald-100 text-emerald-900',
  rejected: 'border-rose-300 bg-rose-100 text-rose-900',
};

const KANBAN_HEADER_STYLES: Record<CandidateStatus, string> = {
  new: 'bg-purple-100/90 text-purple-900 border-purple-200',
  in_progress: 'bg-fuchsia-100/90 text-fuchsia-900 border-fuchsia-200',
  reserve: 'bg-amber-100/90 text-amber-900 border-amber-200',
  employed: 'bg-emerald-100/90 text-emerald-900 border-emerald-200',
  rejected: 'bg-rose-100/90 text-rose-900 border-rose-200',
};

const DOC_STATUSES: DocumentStatus[] = [
  'pesel_ukr',
  'karta_pobytu',
  'work_visa',
  'biometrics',
  'eu_citizen',
  'other',
];
const DOC_EXPIRY_TYPES: DocumentExpiryType[] = [
  'work_visa',
  'karta_pobytu',
  'biometrics',
  'pesel_ukr',
  'work_permit',
  'other',
];
const POLISH_LEVELS: PolishLevel[] = ['none', 'basic', 'conversational', 'fluent'];
const SANEPID_LIST: SanepidStatus[] = ['has', 'no', 'willing'];
const DRIVER_LIST: DriverCategory[] = ['B', 'C', 'C+E', 'D', 'UDT'];
const CRM_STATUSES: CandidateStatus[] = ['new', 'in_progress', 'reserve', 'employed', 'rejected'];
const CONTACT_CHANNELS: ContactLogChannel[] = ['phone', 'telegram', 'whatsapp', 'viber', 'note'];

const PAYOUT_CURRENCIES: PayoutCurrency[] = ['PLN', 'EUR', 'USD', 'UAH'];
const PAYOUT_WORK_STAGES: PayoutWorkStage[] = ['departed', 'started', 'completed', 'left_early'];
const REPUTATION_TAGS: CandidateReputationTag[] = [
  'reliable',
  'vip',
  'no_answer',
  'no_show',
  'left_early',
];

const REPUTATION_TAG_STYLES: Record<CandidateReputationTag, { active: string; badge: string }> = {
  reliable: {
    active: 'border-emerald-700 bg-emerald-700 text-white',
    badge: 'border-emerald-300 bg-emerald-100 text-emerald-900',
  },
  vip: {
    active: 'border-[#7E22CE] bg-[#7E22CE] text-white',
    badge: 'border-purple-300 bg-[#F3E8FF] text-[#6B21A8]',
  },
  no_answer: {
    active: 'border-amber-600 bg-amber-600 text-white',
    badge: 'border-amber-400 bg-amber-100 text-amber-950',
  },
  no_show: {
    active: 'border-rose-700 bg-rose-700 text-white',
    badge: 'border-rose-300 bg-rose-100 text-rose-900',
  },
  left_early: {
    active: 'border-rose-700 bg-rose-700 text-white',
    badge: 'border-rose-300 bg-rose-100 text-rose-900',
  },
};

function getReputationLabel(tag: CandidateReputationTag, lang: Language): string {
  const map: Record<Language, Record<CandidateReputationTag, string>> = {
    ru: {
      reliable: 'Надёжный',
      vip: 'VIP / приоритет',
      no_answer: 'Не берёт трубку',
      no_show: 'Не доехал',
      left_early: 'Бросил смену',
    },
    ua: {
      reliable: 'Надійний',
      vip: 'VIP / пріоритет',
      no_answer: 'Не бере слухавку',
      no_show: 'Не доїхав',
      left_early: 'Кинув зміну',
    },
    pl: {
      reliable: 'Rzetelny',
      vip: 'VIP / priorytet',
      no_answer: 'Nie odbiera',
      no_show: 'Nie dojechał',
      left_early: 'Porzucił pracę',
    },
  };
  return map[lang][tag];
}

function normalizePhoneTail(phone: string): string {
  const digits = sanitizePhoneDigits(phone);
  if (digits.length < 7) return '';
  return digits.slice(-9);
}

function buildAgencyCandidateSummary(
  c: Candidate,
  categories: Category[],
  targetLang: Language,
  includePhone: boolean
): string {
  const t = translations[targetLang];
  const spheres = formatCandidateSpheres(c, categories, targetLang);
  const applicant = formatApplicantTypeLabel(c.applicantType, targetLang);
  const citizenshipText = formatCandidateCitizenship(c.citizenship, c.citizenshipOther, targetLang, false);
  const location = formatCurrentLocationLabel(c.currentLocation, targetLang);
  const urgency = formatStartUrgencyLabel(c.startUrgency, targetLang);
  const relocation = formatRelocationLabel(c.relocationReadiness, c.preferredCountries, targetLang);
  const conditions = formatWorkConditionsSummary(c, targetLang);

  const driverValue = c.hasDriverLicense
    ? `${t.form.yes}${c.driverCategories.length > 0 ? ` (${c.driverCategories.join(', ')})` : ''}${
        c.hasOwnCar
          ? targetLang === 'pl'
            ? ' · własne auto'
            : targetLang === 'ua'
              ? ' · власне авто'
              : ' · своё авто'
          : ''
      }`
    : t.form.no;

  const ageValue =
    c.age !== null
      ? `${c.age} ${t.admin.candidatesTab.ageYears}${c.age < 26 ? ' (PIT-0)' : ''}`
      : '';

  const labels =
    targetLang === 'pl'
      ? {
          header: '📋 Karta kandydata — Help Work',
          name: 'Imię i nazwisko',
          phone: 'Telefon',
          age: 'Wiek',
          applicant: 'Kto szuka',
          citizenship: 'Obywatelstwo',
          location: 'Lokalizacja / start',
          city: 'Miasto obecnie',
          relocation: 'Relokacja',
          spheres: 'Branże',
          docs: 'Dokumenty',
          polish: 'Język polski',
          sanepid: 'Sanepid',
          driver: 'Prawo jazdy / UDT',
          housing: 'Zakwaterowanie',
          conditions: 'Warunki pracy',
          experience: 'Doświadczenie',
          housingYes: 'Potrzebne',
          housingNo: 'Własne',
        }
      : targetLang === 'ua'
        ? {
            header: '📋 Анкета кандидата — Help Work',
            name: 'ПІБ',
            phone: 'Телефон',
            age: 'Вік',
            applicant: 'Хто шукає',
            citizenship: 'Громадянство',
            location: 'Де зараз / вихід',
            city: 'Місто зараз',
            relocation: 'Переїзд',
            spheres: 'Сфери',
            docs: 'Документи',
            polish: 'Польська мова',
            sanepid: 'Санкнижка',
            driver: 'Права / UDT',
            housing: 'Житло',
            conditions: 'Умови роботи',
            experience: 'Досвід',
            housingYes: 'Потрібне',
            housingNo: 'Своє',
          }
        : {
            header: '📋 Анкета кандидата — Help Work',
            name: 'ФИО',
            phone: 'Телефон',
            age: 'Возраст',
            applicant: 'Кто ищет',
            citizenship: 'Гражданство',
            location: 'Где сейчас / выход',
            city: 'Город сейчас',
            relocation: 'Переезд',
            spheres: 'Сферы',
            docs: 'Документы',
            polish: 'Польский язык',
            sanepid: 'Санкнижка',
            driver: 'Права / UDT',
            housing: 'Жильё',
            conditions: 'Условия работы',
            experience: 'Опыт',
            housingYes: 'Нужно',
            housingNo: 'Своё',
          };

  // Strictly clean agency summary — NEVER includes private recruiterNotes, reputationTags, contactLogs, or payouts
  return [
    labels.header,
    `• ${labels.name}: ${c.fullName}`,
    includePhone ? `• ${labels.phone}: ${c.phone}` : '',
    ageValue ? `• ${labels.age}: ${ageValue}` : '',
    applicant ? `• ${labels.applicant}: ${applicant}` : '',
    citizenshipText ? `• ${labels.citizenship}: ${citizenshipText}` : '',
    location || urgency
      ? `• ${labels.location}: ${[location, urgency].filter(Boolean).join(' · ')}`
      : '',
    c.currentCity ? `• ${labels.city}: ${c.currentCity}` : '',
    relocation ? `• ${labels.relocation}: ${relocation}` : '',
    spheres !== '—' ? `• ${labels.spheres}: ${spheres}` : '',
    `• ${labels.docs}: ${formatCandidateDocuments(c, targetLang, t.documentStatuses)}`,
    formatStudentStatusSummary(c, targetLang)
      ? `• ${targetLang === 'pl' ? 'Status studenta (<26)' : targetLang === 'ua' ? 'Статус студента (<26)' : 'Статус студента (<26)'}: ${formatStudentStatusSummary(c, targetLang)}`
      : '',
    `• ${labels.polish}: ${t.polishLevels[c.polishLevel]}`,
    `• ${labels.sanepid}: ${t.sanepidStatuses[c.sanepid]}`,
    `• ${labels.driver}: ${driverValue}`,
    `• ${labels.housing}: ${c.needsHousing ? labels.housingYes : labels.housingNo}`,
    conditions ? `• ${labels.conditions}: ${conditions}` : '',
    c.experience ? `• ${labels.experience}: ${c.experience}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function getTodayIsoLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const COUNTRY_FLAGS: Record<string, string> = {
  PL: '🇵🇱',
  CZ: '🇨🇿',
  LT: '🇱🇹',
  BE: '🇧🇪',
  DE: '🇩🇪',
  ES: '🇪🇸',
  FR: '🇫🇷',
};

function getCandidateCategoryIds(c: Candidate): string[] {
  if (Array.isArray(c.categoryIds) && c.categoryIds.length > 0) {
    return c.categoryIds;
  }
  return c.categoryId ? [c.categoryId] : [];
}

function formatCandidateSpheres(c: Candidate, categories: Category[], lang: Language): string {
  const ids = getCandidateCategoryIds(c);
  const names = ids
    .map((id) => {
      const cat = categories.find((item) => item.id === id);
      return cat ? pickLocalized(cat.name, lang) : '';
    })
    .filter(Boolean);
  if (c.customSphere && !names.includes(c.customSphere)) {
    names.push(c.customSphere);
  }
  return names.length > 0 ? names.join(', ') : '—';
}

function formatApplicantTypeLabel(val: Candidate['applicantType'], lang: Language): string {
  if (!val) return '';
  const map =
    lang === 'ua'
      ? { man: 'Чоловік', woman: 'Жінка', couple: 'Сімейна пара', two_people: '2 особи разом' }
      : lang === 'pl'
        ? { man: 'Mężczyzna', woman: 'Kobieta', couple: 'Para', two_people: '2 osoby razem' }
        : { man: 'Мужчина', woman: 'Женщина', couple: 'Семейная пара', two_people: '2 чел. вместе' };
  return map[val] || '';
}

function formatCurrentLocationLabel(val: Candidate['currentLocation'], lang: Language): string {
  if (!val) return '';
  const map =
    lang === 'ua'
      ? { in_poland: 'Вже в Польщі', in_eu: 'В іншій країні ЄС', in_ukraine: 'В Україні' }
      : lang === 'pl'
        ? { in_poland: 'Już w Polsce', in_eu: 'W innym kraju UE', in_ukraine: 'Na Ukrainie' }
        : { in_poland: 'Уже в Польше', in_eu: 'В другой стране ЕС', in_ukraine: 'В Украине' };
  return map[val] || '';
}

function formatStartUrgencyLabel(val: Candidate['startUrgency'], lang: Language): string {
  if (!val) return '';
  const map =
    lang === 'ua'
      ? { asap: 'Терміново (1–3 дні)', '1_2_weeks': 'За 1–2 тижні', month: 'За місяць', browsing: 'Придивляється' }
      : lang === 'pl'
        ? { asap: 'Pilnie (1–3 dni)', '1_2_weeks': 'Za 1–2 tyg.', month: 'Za miesiąc', browsing: 'Rozgląda się' }
        : { asap: 'Срочно (1–3 дня)', '1_2_weeks': 'Через 1–2 нед.', month: 'Через месяц', browsing: 'Присматривается' };
  return map[val] || '';
}

function formatRelocationLabel(
  val: Candidate['relocationReadiness'],
  preferredCountries: Candidate['preferredCountries'],
  lang: Language
): string {
  const flags = (preferredCountries || []).map((cc) => COUNTRY_FLAGS[cc] || cc).join(' ');
  if (!val) return flags;
  if (val === 'local_only') {
    const base =
      lang === 'ua' ? 'Лише своє місто' : lang === 'pl' ? 'Tylko swoje miasto' : 'Только свой город';
    return flags ? `${base} (${flags})` : base;
  }
  if (val === 'poland_wide') {
    const base =
      lang === 'ua' ? 'Переїзд по Польщі' : lang === 'pl' ? 'Przeprowadzka w PL' : 'Переезд по Польше';
    return flags && (preferredCountries || []).some((cc) => cc !== 'PL') ? `${base} (${flags})` : base;
  }
  const base = lang === 'ua' ? 'Країни ЄС' : lang === 'pl' ? 'Kraje UE' : 'Страны ЕС';
  return flags ? `${base} (${flags})` : base;
}

function formatWorkConditionsSummary(c: Candidate, lang: Language): string {
  const parts: string[] = [];
  if (c.nightShiftsOk === false) {
    parts.push(lang === 'ua' ? 'Без нічних' : lang === 'pl' ? 'Bez nocek' : 'Без ночных');
  } else if (c.nightShiftsOk === true) {
    parts.push(lang === 'ua' ? 'Нічні ОК' : lang === 'pl' ? 'Nocki OK' : 'Ночные ОК');
  }
  if (c.preferredHours === '8h') {
    parts.push(lang === 'pl' ? '8 godz.' : '8 ч/день');
  } else if (c.preferredHours === '10_12h') {
    parts.push(lang === 'pl' ? '10–12 godz.' : '10–12 ч/день');
  } else if (c.preferredHours === 'any') {
    parts.push(lang === 'ua' ? 'Будь-який графік' : lang === 'pl' ? 'Dowolny grafik' : 'Любой график');
  }
  if (c.coldEnvironmentOk === false) {
    parts.push(lang === 'ua' ? 'Лише теплий цех' : lang === 'pl' ? 'Tylko ciepło' : 'Только тепло');
  } else if (c.coldEnvironmentOk === true) {
    parts.push(lang === 'ua' ? 'Прохолода ОК' : lang === 'pl' ? 'Chłodnia OK' : 'Прохлада ОК');
  }
  return parts.join(' · ');
}

export function CandidatesTab({
  lang,
  candidates,
  vacancies,
  vacancyNotes,
  payouts,
  agencies,
  messageTemplates,
  handoverIntro,
  cities,
  categories,
  initialSelectedCandidateId,
  onClearInitialSelected,
  initialMatchCandidateId,
  onClearInitialMatch,
  onCreateCandidate,
  onUpdateCandidate,
  onDeleteCandidate,
  onSavePayout,
  onDeletePayout,
  onDecrementVacancySpots,
  onShowToast,
}: CandidatesTabProps) {
  const dict = translations[lang];
  const ct = dict.admin.candidatesTab;

  // View mode: list vs kanban
  const [viewMode, setViewMode] = useState<'list' | 'kanban'>('list');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverStatus, setDragOverStatus] = useState<CandidateStatus | null>(null);

  // Filters & smart sorting
  const [search, setSearch] = useState('');
  const [sphereFilter, setSphereFilter] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [docFilter, setDocFilter] = useState('');
  const [polishFilter, setPolishFilter] = useState('');
  const [sanepidFilter, setSanepidFilter] = useState('');
  const [driverFilter, setDriverFilter] = useState('');
  const [housingFilter, setHousingFilter] = useState('');
  const [vacancyFilter, setVacancyFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [applicantTypeFilter, setApplicantTypeFilter] = useState('');
  const [citizenshipFilter, setCitizenshipFilter] = useState<'' | CitizenshipCode>('');
  const [locationFilter, setLocationFilter] = useState('');
  const [leadSourceFilter, setLeadSourceFilter] = useState('');
  const [expiringOnly, setExpiringOnly] = useState(false);
  const [followUpTodayOnly, setFollowUpTodayOnly] = useState(false);
  const [duplicatesOnly, setDuplicatesOnly] = useState(false);
  const [studentsOnly, setStudentsOnly] = useState(false);
  const [ageMinFilter, setAgeMinFilter] = useState('');
  const [ageMaxFilter, setAgeMaxFilter] = useState('');
  const [ageUnknownOnly, setAgeUnknownOnly] = useState(false);
  const [sortMode, setSortMode] = useState<'newest' | 'sanepid_first' | 'city_asc'>('newest');
  const CANDIDATES_PAGE_SIZE = 30;
  const [visibleLimit, setVisibleLimit] = useState(CANDIDATES_PAGE_SIZE);
  const [spotsDecrementedIds, setSpotsDecrementedIds] = useState<Record<string, boolean>>({});

  // Selected candidate drawer & Vacancy Matcher modal state
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [matchingCandidateId, setMatchingCandidateId] = useState<string | null>(null);
  const [draftStatus, setDraftStatus] = useState<CandidateStatus>('new');
  const [savingStatusId, setSavingStatusId] = useState<string | null>(null);
  const lastHydratedCandidateIdRef = useRef<string | null>(null);
  const [draftNotes, setDraftNotes] = useState('');
  const [draftReputationTags, setDraftReputationTags] = useState<CandidateReputationTag[]>([]);
  const [draftCitizenship, setDraftCitizenship] = useState<CitizenshipCode | ''>('');
  const [draftCitizenshipOther, setDraftCitizenshipOther] = useState('');
  const [draftDocumentFlags, setDraftDocumentFlags] = useState<CandidateDocumentFlag[]>([]);
  const [draftIsStudentUnder26, setDraftIsStudentUnder26] = useState(false);
  const [draftStudentStudyLocation, setDraftStudentStudyLocation] =
    useState<StudentStudyLocation>('none');
  const [draftExpiryDate, setDraftExpiryDate] = useState('');
  const [draftExpiryType, setDraftExpiryType] = useState<DocumentExpiryType>('work_visa');
  const [draftNextCallDate, setDraftNextCallDate] = useState('');
  const [draftContactLogs, setDraftContactLogs] = useState<ContactLogEntry[]>([]);
  const [newLogChannel, setNewLogChannel] = useState<ContactLogChannel>('phone');
  const [newLogText, setNewLogText] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  // 1-Click Agency Card state (RU / UA / PL)
  const [agencyCardLang, setAgencyCardLang] = useState<Language>('pl');
  const [agencyCardIncludePhone, setAgencyCardIncludePhone] = useState(true);
  const [agencyCardCopied, setAgencyCardCopied] = useState(false);
  const [showAgencyCardPreview, setShowAgencyCardPreview] = useState(false);

  // Candidate payout draft state (synced with /candidate_payouts)
  const [draftPayoutAgency, setDraftPayoutAgency] = useState('');
  const [draftPayoutAmount, setDraftPayoutAmount] = useState('');
  const [draftPayoutCurrency, setDraftPayoutCurrency] = useState<PayoutCurrency>('PLN');
  const [draftPayoutWorkStage, setDraftPayoutWorkStage] = useState<PayoutWorkStage>('departed');
  const [draftPayoutTermDays, setDraftPayoutTermDays] = useState('');
  const [draftPayoutDueDate, setDraftPayoutDueDate] = useState('');
  const [draftPayoutIsPaid, setDraftPayoutIsPaid] = useState(false);
  const [draftPayoutArrivalDate, setDraftPayoutArrivalDate] = useState('');
  const [draftPayoutEmploymentDate, setDraftPayoutEmploymentDate] = useState('');
  const [draftPayoutPaidDate, setDraftPayoutPaidDate] = useState('');
  const [draftPayoutFactory, setDraftPayoutFactory] = useState('');
  const [draftPayoutNote, setDraftPayoutNote] = useState('');

  // Manual candidate creation modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [manualTelegram, setManualTelegram] = useState('');
  const [manualCity, setManualCity] = useState('');
  const [manualCategoryId, setManualCategoryId] = useState(categories[0]?.id || 'other');
  const [manualVacancyId, setManualVacancyId] = useState('');
  const [manualDocStatus, setManualDocStatus] = useState<DocumentStatus>('pesel_ukr');
  const [manualPolish, setManualPolish] = useState<PolishLevel>('basic');
  const [manualNeedsHousing, setManualNeedsHousing] = useState(true);
  const [manualCitizenship, setManualCitizenship] = useState<CitizenshipCode | ''>('');
  const [manualCitizenshipOther, setManualCitizenshipOther] = useState('');
  const [manualNotes, setManualNotes] = useState('');
  const [creatingManual, setCreatingManual] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);

  const handleManualCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = manualName.trim();
    const trimmedPhone = manualPhone.trim();
    if (trimmedName.length < 2 || trimmedPhone.length < 7) {
      setManualError(dict.form.requiredError);
      return;
    }
    setManualError(null);
    setCreatingManual(true);
    try {
      const chosenVacancy = vacancies.find((v) => v.id === manualVacancyId) || null;
      const newCandidate: Candidate = {
        id: `cand-${Date.now()}`,
        createdAt: new Date().toISOString(),
        vacancyId: chosenVacancy ? chosenVacancy.id : null,
        vacancyTitleSnapshot: chosenVacancy ? pickLocalized(chosenVacancy.title, lang) : '',
        fullName: trimmedName,
        phone: trimmedPhone,
        messengers: {
          telegram: Boolean(manualTelegram.trim()),
          whatsapp: true,
          viber: true,
        },
        telegramUsername: manualTelegram.trim(),
        age: null,
        currentCity: manualCity.trim(),
        categoryId: manualCategoryId || categories[0]?.id || 'other',
        categoryIds: [manualCategoryId || categories[0]?.id || 'other'],
        customSphere: '',
        citizenship: manualCitizenship,
        citizenshipOther:
          manualCitizenship === 'OTHER' ? manualCitizenshipOther.trim().slice(0, 80) : '',
        experience: '',
        documentStatus: manualDocStatus,
        polishLevel: manualPolish,
        sanepid: 'willing',
        hasDriverLicense: false,
        driverCategories: [],
        hasOwnCar: false,
        needsHousing: manualNeedsHousing,
        comment: '',
        rodoAccepted: true,
        status: 'new',
        recruiterNotes: manualNotes.trim(),
        reputationTags: [],
        documentExpiryDate: '',
        documentExpiryType:
          manualDocStatus === 'karta_pobytu'
            ? 'karta_pobytu'
            : manualDocStatus === 'work_visa'
              ? 'work_visa'
              : manualDocStatus === 'biometrics'
                ? 'biometrics'
                : 'pesel_ukr',
        nextCallDate: '',
        contactLogs: [],
      };
      await onCreateCandidate(newCandidate);
      setCreateOpen(false);
      setManualName('');
      setManualPhone('');
      setManualTelegram('');
      setManualCity('');
      setManualVacancyId('');
      setManualCitizenship('');
      setManualCitizenshipOther('');
      setManualNotes('');
      setSelectedId(newCandidate.id);
    } finally {
      setCreatingManual(false);
    }
  };

  const buildQuickTemplates = (candidate: Candidate) => {
    const firstName = candidate.fullName.trim().split(/\s+/)[0] || candidate.fullName;
    const vacancyPart = candidate.vacancyTitleSnapshot ? ` (${candidate.vacancyTitleSnapshot})` : '';
    const formattedDocsList = [
      ...dict.documentsChecklist.items.map((item) => `📌 ${item}`),
      `📸 ${dict.documentsChecklist.photoRule}`,
    ].join('\n');

    if (lang === 'pl') {
      return [
        {
          id: 'call',
          label: 'Zaproszenie na rozmowę',
          text: `Dzień dobry, ${firstName}! Piszę z agencji Help Work w sprawie Twojego zgłoszenia${vacancyPart}. Kiedy możemy krótko porozmawiać telefonicznie o szczegółach oferty i terminie startu?`,
        },
        {
          id: 'docs',
          label: 'Lista dokumentów',
          text: `Cześć, ${firstName}! Abyśmy mogli przygotować umowę i dokumenty do startu${vacancyPart}, prześlij proszę:\n\n${formattedDocsList}`,
        },
        {
          id: 'arrival',
          label: 'Przyjazd i zakwaterowanie',
          text: `Dzień dobry, ${firstName}! Potwierdzamy Twoje przyjęcie do pracy w Help Work. Wkrótce wyślemy dokładny adres zakwaterowania oraz numer koordynatora na miejscu. Daj znać, o której godzinie planujesz przyjazd.`,
        },
      ];
    }
    if (lang === 'ua') {
      return [
        {
          id: 'call',
          label: 'Запрошення на дзвінок',
          text: `Доброго дня, ${firstName}! Пишемо з агентства Help Work щодо вашої анкети${vacancyPart}. Коли вам зручно коротко зідзвонитися, щоб обговорити ставку, житло та дату виходу?`,
        },
        {
          id: 'docs',
          label: 'Список документів',
          text: `Вітаємо, ${firstName}! Для оформлення на роботу${vacancyPart} надішліть, будь ласка:\n\n${formattedDocsList}`,
        },
        {
          id: 'arrival',
          label: 'Приїзд та житло',
          text: `Доброго дня, ${firstName}! Підтверджуємо ваш виїзд на роботу через Help Work. Надсилаємо деталі заселення та контакти координатора. Напишіть, будь ласка, о котрій годині ви плануєте приїхати.`,
        },
      ];
    }
    return [
      {
        id: 'call',
        label: 'Приглашение на созвон',
        text: `Здравствуйте, ${firstName}! Пишем из агентства Help Work по вашей анкете${vacancyPart}. Подскажите, когда вам удобно созвониться, чтобы обсудить ставку, жильё и дату выхода?`,
      },
      {
        id: 'docs',
        label: 'Список документов',
        text: `Здравствуйте, ${firstName}! Для оформления на работу${vacancyPart} пришлите, пожалуйста:\n\n${formattedDocsList}`,
      },
      {
        id: 'arrival',
        label: 'Приезд и заселение',
        text: `Здравствуйте, ${firstName}! Подтверждаем ваш выход на работу с Help Work. Сейчас пришлём точный адрес жилья и контакт координатора на месте. Напишите, во сколько вы ориентировочно приезжаете.`,
      },
    ];
  };

  const handleCopyTemplate = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
    }
    if (selectedCandidate) {
      const entry: ContactLogEntry = {
        id: `log-${Date.now()}`,
        date: new Date().toISOString(),
        channel: 'whatsapp',
        text: `${label}: ${text.slice(0, 120)}`,
      };
      const updatedLogs = [entry, ...draftContactLogs];
      setDraftContactLogs(updatedLogs);
      onUpdateCandidate({
        ...selectedCandidate,
        status: draftStatus,
        recruiterNotes: draftNotes.trim(),
        reputationTags: draftReputationTags,
        citizenship: draftCitizenship,
        citizenshipOther:
          draftCitizenship === 'OTHER' ? draftCitizenshipOther.trim().slice(0, 80) : '',
        documentExpiryDate: draftExpiryDate,
        documentExpiryType: draftExpiryType,
        nextCallDate: draftNextCallDate,
        contactLogs: updatedLogs,
      });
    }
    onShowToast(
      lang === 'pl'
        ? 'Szablon skopiowany'
        : lang === 'ua'
          ? 'Шаблон скопійовано'
          : 'Шаблон скопирован'
    );
  };

  useEffect(() => {
    if (initialSelectedCandidateId) {
      setSelectedId(initialSelectedCandidateId);
      onClearInitialSelected();
    }
  }, [initialSelectedCandidateId, onClearInitialSelected]);

  const payoutsByCandidateId = useMemo(() => {
    const map: Record<string, CandidatePayout> = {};
    payouts.forEach((p) => {
      if (p.candidateId && !map[p.candidateId]) {
        map[p.candidateId] = p;
      }
    });
    return map;
  }, [payouts]);

  const duplicatesByPhoneTail = useMemo(() => {
    const map: Record<string, Candidate[]> = {};
    candidates.forEach((c) => {
      const tail = normalizePhoneTail(c.phone);
      if (!tail) return;
      if (!map[tail]) map[tail] = [];
      map[tail].push(c);
    });
    Object.values(map).forEach((arr) =>
      arr.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    );
    return map;
  }, [candidates]);

  const getOtherDuplicates = (cand: Candidate): Candidate[] => {
    const tail = normalizePhoneTail(cand.phone);
    if (!tail) return [];
    return (duplicatesByPhoneTail[tail] || []).filter((item) => item.id !== cand.id);
  };

  const manualPhoneDuplicates = useMemo(() => {
    const tail = normalizePhoneTail(manualPhone);
    if (!tail) return [] as Candidate[];
    return duplicatesByPhoneTail[tail] || [];
  }, [manualPhone, duplicatesByPhoneTail]);

  const selectedCandidate = useMemo(
    () => candidates.find((c) => c.id === selectedId) || null,
    [candidates, selectedId]
  );

  const selectedCandidateDuplicates = useMemo(
    () => (selectedCandidate ? getOtherDuplicates(selectedCandidate) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedCandidate, duplicatesByPhoneTail]
  );

  const selectedCandidatePayout = useMemo(
    () => (selectedCandidate ? payoutsByCandidateId[selectedCandidate.id] || null : null),
    [selectedCandidate, payoutsByCandidateId]
  );

  const agenciesWithChecklists = useMemo(
    () => agencies.filter((a) => Boolean(a.candidateChecklist?.trim())),
    [agencies]
  );

  const [selectedHandoverAgencyId, setSelectedHandoverAgencyId] = useState<string>('');

  const existingAgencies = useMemo(() => {
    const set = new Set<string>();
    agencies.forEach((a) => {
      if (a.name.trim()) set.add(a.name.trim());
    });
    payouts.forEach((p) => {
      const name = (p.agencyName || '').trim();
      if (name) set.add(name);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [agencies, payouts]);

  const recalcCandidateDueDate = (empDate: string, arrDate: string, termStr: string): string => {
    const base = empDate || arrDate;
    const days = parseInt(termStr, 10);
    if (!base || !Number.isFinite(days) || days <= 0) return '';
    return addDaysToIsoDate(base, days);
  };

  const applyAgencyToCandidatePayout = (agency: PartnerAgency) => {
    setDraftPayoutAgency(agency.name);
    if (agency.defaultAmount > 0) {
      setDraftPayoutAmount(String(agency.defaultAmount));
    }
    setDraftPayoutCurrency(agency.defaultCurrency);
    const termStr = agency.defaultPaymentTermDays > 0 ? String(agency.defaultPaymentTermDays) : '14';
    setDraftPayoutTermDays(termStr);
    const computed = recalcCandidateDueDate(
      draftPayoutEmploymentDate,
      draftPayoutArrivalDate,
      termStr
    );
    if (computed) setDraftPayoutDueDate(computed);
  };

  useEffect(() => {
    if (!selectedCandidate) {
      lastHydratedCandidateIdRef.current = null;
      return;
    }

    // Only hydrate all draft fields when switching to a different candidate.
    // This prevents background Firestore snapshot updates (e.g. offeredVacancyIds or notes)
    // from silently wiping out an unsaved status/note edit in the open drawer.
    if (lastHydratedCandidateIdRef.current === selectedCandidate.id) {
      return;
    }
    lastHydratedCandidateIdRef.current = selectedCandidate.id;

    setDraftStatus(selectedCandidate.status);
    setDraftNotes(selectedCandidate.recruiterNotes);
    setDraftReputationTags(selectedCandidate.reputationTags || []);
    setDraftCitizenship(selectedCandidate.citizenship || '');
    setDraftCitizenshipOther(selectedCandidate.citizenshipOther || '');
    setDraftDocumentFlags(getEffectiveDocumentFlags(selectedCandidate));
    const effectiveStudyLoc = getEffectiveStudentStudyLocation(selectedCandidate);
    setDraftStudentStudyLocation(effectiveStudyLoc);
    setDraftIsStudentUnder26(effectiveStudyLoc !== 'none');
    setDraftExpiryDate(selectedCandidate.documentExpiryDate);
    setDraftExpiryType(selectedCandidate.documentExpiryType || 'work_visa');
    setDraftNextCallDate(selectedCandidate.nextCallDate || '');
    setDraftContactLogs(selectedCandidate.contactLogs || []);
    setNewLogText('');
    setConfirmDelete(false);
    setAgencyCardCopied(false);
    setShowAgencyCardPreview(false);

    const linkedPayout = payoutsByCandidateId[selectedCandidate.id] || null;
    const linkedNote = selectedCandidate.vacancyId
      ? vacancyNotes[selectedCandidate.vacancyId]
      : undefined;
    const defaultFactory = linkedNote?.factoryName || '';
    const linkedCompany = extractCompanyFromNote(linkedNote);
    const matchedHandoverAgency = linkedCompany
      ? findMatchingAgency(linkedCompany, agencies)
      : undefined;
    if (matchedHandoverAgency?.candidateChecklist?.trim()) {
      setSelectedHandoverAgencyId(matchedHandoverAgency.id);
    } else {
      setSelectedHandoverAgencyId(agenciesWithChecklists[0]?.id || '');
    }

    const arr = linkedPayout?.arrivalDate || '';
    const emp = linkedPayout?.employmentDate || '';
    const termNum = linkedPayout?.paymentTermDays || 0;
    const termStr = termNum > 0 ? String(termNum) : '';
    const computedDue =
      linkedPayout?.dueDate || (termNum > 0 ? addDaysToIsoDate(emp || arr, termNum) : '');

    setDraftPayoutAgency(linkedPayout?.agencyName || linkedCompany || '');
    setDraftPayoutAmount(linkedPayout && linkedPayout.amount > 0 ? String(linkedPayout.amount) : '');
    setDraftPayoutCurrency(linkedPayout?.currency || 'PLN');
    setDraftPayoutWorkStage(linkedPayout?.workStage || 'departed');
    setDraftPayoutTermDays(termStr);
    setDraftPayoutDueDate(computedDue);
    setDraftPayoutIsPaid(Boolean(linkedPayout?.isPaid));
    setDraftPayoutArrivalDate(arr);
    setDraftPayoutEmploymentDate(emp);
    setDraftPayoutPaidDate(linkedPayout?.paidDate || '');
    setDraftPayoutFactory(linkedPayout?.factoryName || defaultFactory);
    setDraftPayoutNote(linkedPayout?.note || '');
  }, [selectedCandidate, payoutsByCandidateId, vacancyNotes, agencies, agenciesWithChecklists]);

  // Keep draftStatus aligned when the saved candidate status changes externally (e.g. Kanban/list select)
  useEffect(() => {
    if (!selectedCandidate || savingStatusId === selectedCandidate.id) return;
    setDraftStatus(selectedCandidate.status);
  }, [selectedCandidate?.id, selectedCandidate?.status, savingStatusId]);

  useEffect(() => {
    if (initialMatchCandidateId) {
      setMatchingCandidateId(initialMatchCandidateId);
      onClearInitialMatch?.();
    }
  }, [initialMatchCandidateId, onClearInitialMatch]);

  const matchingCandidate = useMemo(
    () => candidates.find((c) => c.id === matchingCandidateId) || null,
    [candidates, matchingCandidateId]
  );

  const cityOptions = useMemo(() => {
    const unique = new Set<string>();
    cities.forEach((c) => unique.add(pickLocalized(c.name, lang)));
    candidates.forEach((c) => {
      if (c.currentCity.trim()) unique.add(c.currentCity.trim());
    });
    return Array.from(unique);
  }, [cities, candidates, lang]);

  const sphereCounts = useMemo(() => {
    const map: Record<string, number> = {};
    candidates.forEach((c) => {
      const ids = Array.from(new Set(getCandidateCategoryIds(c)));
      ids.forEach((id) => {
        map[id] = (map[id] || 0) + 1;
      });
    });
    return map;
  }, [candidates]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return candidates
      .filter((c) => {
        if (sphereFilter) {
          const ids = getCandidateCategoryIds(c);
          if (!ids.includes(sphereFilter)) return false;
        }
        if (applicantTypeFilter && (c.applicantType || '') !== applicantTypeFilter) return false;
        if (citizenshipFilter && (c.citizenship || '') !== citizenshipFilter) return false;
        if (locationFilter && (c.currentLocation || '') !== locationFilter) return false;
        if (cityFilter) {
          const matchCity =
            c.currentCity.toLowerCase().includes(cityFilter.toLowerCase()) ||
            cities.some(
              (cty) =>
                pickLocalized(cty.name, lang).toLowerCase() === cityFilter.toLowerCase() &&
                (c.currentCity.toLowerCase().includes(cty.name.ru.toLowerCase()) ||
                  c.currentCity.toLowerCase().includes(cty.name.ua.toLowerCase()) ||
                  c.currentCity.toLowerCase().includes(cty.name.pl.toLowerCase()))
            );
          if (!matchCity) return false;
        }
        if (docFilter && c.documentStatus !== docFilter) return false;
        if (polishFilter && c.polishLevel !== polishFilter) return false;
        if (sanepidFilter && c.sanepid !== sanepidFilter) return false;
        if (driverFilter) {
          if (driverFilter === 'own_car') {
            if (!c.hasOwnCar) return false;
          } else if (!c.driverCategories.includes(driverFilter as DriverCategory)) {
            return false;
          }
        }
        if (housingFilter === 'yes' && !c.needsHousing) return false;
        if (housingFilter === 'no' && c.needsHousing) return false;
        if (vacancyFilter === '__general__' && c.vacancyId !== null) return false;
        if (vacancyFilter && vacancyFilter !== '__general__' && c.vacancyId !== vacancyFilter) {
          return false;
        }
        if (statusFilter && c.status !== statusFilter) return false;
        if (leadSourceFilter && (c.leadSource || 'direct') !== leadSourceFilter) return false;
        if (expiringOnly && !getExpiryInfo(c.documentExpiryDate).needsAttention) return false;
        if (followUpTodayOnly) {
          if (!c.nextCallDate || c.status === 'rejected') return false;
          const dRem = getExpiryInfo(c.nextCallDate).daysRemaining;
          if (dRem === null || dRem > 0) return false;
        }
        if (duplicatesOnly && getOtherDuplicates(c).length === 0) return false;
        if (studentsOnly && !isEligibleStudentUnder26(c)) return false;

        const parsedMinAge = ageMinFilter.trim() ? Number(ageMinFilter) : null;
        const parsedMaxAge = ageMaxFilter.trim() ? Number(ageMaxFilter) : null;
        const hasMinAge = parsedMinAge !== null && Number.isFinite(parsedMinAge) && parsedMinAge > 0;
        const hasMaxAge = parsedMaxAge !== null && Number.isFinite(parsedMaxAge) && parsedMaxAge > 0;
        if (ageUnknownOnly) {
          if (c.age !== null && c.age !== undefined) return false;
        } else if (hasMinAge || hasMaxAge) {
          if (c.age === null || c.age === undefined) return false;
          if (hasMinAge && c.age < parsedMinAge) return false;
          if (hasMaxAge && c.age > parsedMaxAge) return false;
        }

        if (q) {
          const hay = [
            c.fullName,
            c.phone,
            c.telegramUsername,
            c.currentCity,
            c.experience,
            c.comment,
            c.recruiterNotes,
            c.customSphere,
            c.leadSource || '',
            c.referredBy || '',
            c.citizenshipOther || '',
            formatCandidateCitizenship(c.citizenship, c.citizenshipOther, lang, false),
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortMode === 'sanepid_first') {
          const rank = (s: SanepidStatus) => (s === 'has' ? 2 : s === 'willing' ? 1 : 0);
          const diff = rank(b.sanepid) - rank(a.sanepid);
          if (diff !== 0) return diff;
        } else if (sortMode === 'city_asc') {
          const cmp = (a.currentCity || 'яяя').localeCompare(b.currentCity || 'яяя');
          if (cmp !== 0) return cmp;
        }
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [
    candidates,
    search,
    sphereFilter,
    applicantTypeFilter,
    citizenshipFilter,
    locationFilter,
    cityFilter,
    docFilter,
    polishFilter,
    sanepidFilter,
    driverFilter,
    housingFilter,
    vacancyFilter,
    statusFilter,
    leadSourceFilter,
    expiringOnly,
    followUpTodayOnly,
    duplicatesOnly,
    studentsOnly,
    ageMinFilter,
    ageMaxFilter,
    ageUnknownOnly,
    duplicatesByPhoneTail,
    sortMode,
    cities,
    lang,
  ]);

  useEffect(() => {
    setVisibleLimit(CANDIDATES_PAGE_SIZE);
  }, [
    search,
    sphereFilter,
    applicantTypeFilter,
    citizenshipFilter,
    locationFilter,
    cityFilter,
    docFilter,
    polishFilter,
    sanepidFilter,
    driverFilter,
    housingFilter,
    vacancyFilter,
    statusFilter,
    leadSourceFilter,
    expiringOnly,
    followUpTodayOnly,
    duplicatesOnly,
    studentsOnly,
    ageMinFilter,
    ageMaxFilter,
    ageUnknownOnly,
    sortMode,
  ]);

  const visibleCandidates = useMemo(
    () => filtered.slice(0, visibleLimit),
    [filtered, visibleLimit]
  );
  const hiddenCandidatesCount = Math.max(0, filtered.length - visibleCandidates.length);

  const followUpTodayCount = useMemo(
    () =>
      candidates.filter((c) => {
        if (!c.nextCallDate || c.status === 'rejected') return false;
        const dRem = getExpiryInfo(c.nextCallDate).daysRemaining;
        return dRem !== null && dRem <= 0;
      }).length,
    [candidates]
  );

  const duplicateCandidatesCount = useMemo(
    () => candidates.filter((c) => getOtherDuplicates(c).length > 0).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [candidates, duplicatesByPhoneTail]
  );

  const studentsEligibleCount = useMemo(
    () => candidates.filter((c) => isEligibleStudentUnder26(c)).length,
    [candidates]
  );

  const ageRangeCounts = useMemo(() => {
    let under26 = 0;
    let r26_40 = 0;
    let r41_50 = 0;
    let r51_60 = 0;
    let over60 = 0;
    let unknown = 0;
    candidates.forEach((c) => {
      if (c.age === null || c.age === undefined) {
        unknown += 1;
      } else if (c.age < 26) {
        under26 += 1;
      } else if (c.age <= 40) {
        r26_40 += 1;
      } else if (c.age <= 50) {
        r41_50 += 1;
      } else if (c.age <= 60) {
        r51_60 += 1;
      } else {
        over60 += 1;
      }
    });
    return { under26, r26_40, r41_50, r51_60, over60, unknown };
  }, [candidates]);

  const resetAllFilters = () => {
    setSearch('');
    setSphereFilter('');
    setApplicantTypeFilter('');
    setCitizenshipFilter('');
    setLocationFilter('');
    setCityFilter('');
    setDocFilter('');
    setPolishFilter('');
    setSanepidFilter('');
    setDriverFilter('');
    setHousingFilter('');
    setVacancyFilter('');
    setStatusFilter('');
    setLeadSourceFilter('');
    setExpiringOnly(false);
    setFollowUpTodayOnly(false);
    setDuplicatesOnly(false);
    setStudentsOnly(false);
    setAgeMinFilter('');
    setAgeMaxFilter('');
    setAgeUnknownOnly(false);
    setSortMode('newest');
  };

  const handleExportCsv = () => {
    const csv = storageService.exportCandidatesCsv(filtered, categories, lang);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `helpwork_candidates_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleAddContactLog = () => {
    const text = newLogText.trim();
    if (!text) return;
    const entry: ContactLogEntry = {
      id: `log-${Date.now()}`,
      date: new Date().toISOString(),
      channel: newLogChannel,
      text: text.slice(0, 500),
    };
    const nextLogs = [entry, ...draftContactLogs].slice(0, 30);
    setDraftContactLogs(nextLogs);
    setNewLogText('');
    if (selectedCandidate) {
      onUpdateCandidate({
        ...selectedCandidate,
        status: draftStatus,
        recruiterNotes: draftNotes,
        reputationTags: draftReputationTags,
        citizenship: draftCitizenship,
        citizenshipOther:
          draftCitizenship === 'OTHER' ? draftCitizenshipOther.trim().slice(0, 80) : '',
        documentExpiryDate: draftExpiryDate,
        documentExpiryType: draftExpiryType,
        nextCallDate: draftNextCallDate,
        contactLogs: nextLogs,
      });
      onShowToast(ct.savedToast);
    }
  };

  const handleToggleReputationTag = (tag: CandidateReputationTag) => {
    if (!selectedCandidate) return;
    const nextTags = draftReputationTags.includes(tag)
      ? draftReputationTags.filter((t) => t !== tag)
      : [...draftReputationTags, tag];
    setDraftReputationTags(nextTags);
    onUpdateCandidate({
      ...selectedCandidate,
      status: draftStatus,
      recruiterNotes: draftNotes,
      reputationTags: nextTags,
      citizenship: draftCitizenship,
      citizenshipOther:
        draftCitizenship === 'OTHER' ? draftCitizenshipOther.trim().slice(0, 80) : '',
      documentExpiryDate: draftExpiryDate,
      documentExpiryType: draftExpiryType,
      nextCallDate: draftNextCallDate,
      contactLogs: draftContactLogs,
    });
  };

  const handleSelectDraftCitizenship = (code: CitizenshipCode) => {
    const nextCode: CitizenshipCode | '' = draftCitizenship === code ? '' : code;
    setDraftCitizenship(nextCode);
    const nextOther = nextCode === 'OTHER' ? draftCitizenshipOther : '';
    if (nextCode !== 'OTHER') {
      setDraftCitizenshipOther('');
    }
    if (selectedCandidate) {
      onUpdateCandidate({
        ...selectedCandidate,
        status: draftStatus,
        recruiterNotes: draftNotes,
        reputationTags: draftReputationTags,
        citizenship: nextCode,
        citizenshipOther: nextOther.trim().slice(0, 80),
        documentExpiryDate: draftExpiryDate,
        documentExpiryType: draftExpiryType,
        nextCallDate: draftNextCallDate,
        contactLogs: draftContactLogs,
      });
    }
  };

  const handleToggleDraftDocumentFlag = (flag: CandidateDocumentFlag) => {
    const nextFlags = draftDocumentFlags.includes(flag)
      ? draftDocumentFlags.filter((item) => item !== flag)
      : flag === 'no_passport'
        ? [...draftDocumentFlags.filter((item) => item !== 'biometric_passport'), 'no_passport' as const]
        : flag === 'biometric_passport'
          ? [...draftDocumentFlags.filter((item) => item !== 'no_passport'), 'biometric_passport' as const]
          : [...draftDocumentFlags, flag];
    setDraftDocumentFlags(nextFlags);
    if (selectedCandidate) {
      onUpdateCandidate({
        ...selectedCandidate,
        status: draftStatus,
        recruiterNotes: draftNotes,
        reputationTags: draftReputationTags,
        citizenship: draftCitizenship,
        citizenshipOther:
          draftCitizenship === 'OTHER' ? draftCitizenshipOther.trim().slice(0, 80) : '',
        documentFlags: nextFlags,
        documentStatus: derivePrimaryDocumentStatus(nextFlags),
        isStudentUnder26: draftIsStudentUnder26,
        studentStudyLocation: draftStudentStudyLocation,
        documentExpiryDate: draftExpiryDate,
        documentExpiryType: draftExpiryType,
        nextCallDate: draftNextCallDate,
        contactLogs: draftContactLogs,
      });
    }
  };

  const handleSelectDraftStudentLocation = (loc: StudentStudyLocation) => {
    const eligible = loc !== 'none';
    setDraftStudentStudyLocation(loc);
    setDraftIsStudentUnder26(eligible);
    if (selectedCandidate) {
      onUpdateCandidate({
        ...selectedCandidate,
        status: draftStatus,
        recruiterNotes: draftNotes,
        reputationTags: draftReputationTags,
        citizenship: draftCitizenship,
        citizenshipOther:
          draftCitizenship === 'OTHER' ? draftCitizenshipOther.trim().slice(0, 80) : '',
        documentFlags: draftDocumentFlags,
        documentStatus: derivePrimaryDocumentStatus(draftDocumentFlags),
        isStudentUnder26: eligible,
        studentStudyLocation: loc,
        documentExpiryDate: draftExpiryDate,
        documentExpiryType: draftExpiryType,
        nextCallDate: draftNextCallDate,
        contactLogs: draftContactLogs,
      });
    }
  };

  const handleCopyAgencyCard = async () => {
    if (!selectedCandidate) return;
    const text = buildAgencyCandidateSummary(
      {
        ...selectedCandidate,
        citizenship: draftCitizenship,
        citizenshipOther: draftCitizenship === 'OTHER' ? draftCitizenshipOther.trim() : '',
        documentFlags: draftDocumentFlags,
        documentStatus: derivePrimaryDocumentStatus(draftDocumentFlags),
        isStudentUnder26: draftIsStudentUnder26,
        studentStudyLocation: draftStudentStudyLocation,
      },
      categories,
      agencyCardLang,
      agencyCardIncludePhone
    );
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
    }
    setAgencyCardCopied(true);
    const langTag = agencyCardLang.toUpperCase();
    onShowToast(
      lang === 'pl'
        ? `Karta kandydata (${langTag}) skopiowana`
        : lang === 'ua'
          ? `Анкету для агентства (${langTag}) скопійовано`
          : `Анкета для агентства (${langTag}) скопирована`
    );
    window.setTimeout(() => setAgencyCardCopied(false), 2200);
  };

  const persistCandidatePayoutIfFilled = async (
    candidate: Candidate,
    nextStatus: CandidateStatus
  ) => {
    const parsedAmount = parseFloat(draftPayoutAmount.replace(',', '.'));
    const hasAmount = Number.isFinite(parsedAmount) && parsedAmount > 0;
    const parsedTerm = parseInt(draftPayoutTermDays, 10);
    const paymentTermDays =
      Number.isFinite(parsedTerm) && parsedTerm > 0 ? Math.min(365, parsedTerm) : 0;
    const resolvedDueDate =
      draftPayoutDueDate ||
      (paymentTermDays > 0
        ? addDaysToIsoDate(draftPayoutEmploymentDate || draftPayoutArrivalDate, paymentTermDays)
        : '');

    // Never auto-create a payout record until the candidate is actually marked "employed"
    // and never trigger creation purely from an auto-prefilled company/agency name.
    if (!selectedCandidatePayout) {
      if (nextStatus !== 'employed') {
        return;
      }
      const hasExplicitPayoutDetails = Boolean(
        hasAmount ||
          draftPayoutArrivalDate ||
          draftPayoutEmploymentDate ||
          draftPayoutDueDate ||
          draftPayoutPaidDate ||
          draftPayoutNote.trim() ||
          draftPayoutIsPaid ||
          paymentTermDays > 0
      );
      if (!hasExplicitPayoutDetails) {
        return;
      }
    }

    const nowIso = new Date().toISOString();
    const payload: CandidatePayout = {
      id: selectedCandidatePayout?.id || `pay-${candidate.id}`,
      candidateId: candidate.id,
      candidateName: candidate.fullName,
      vacancyId: selectedCandidatePayout?.vacancyId ?? candidate.vacancyId ?? null,
      agencyName: draftPayoutAgency.trim(),
      factoryName: draftPayoutFactory.trim(),
      amount: hasAmount ? Math.round(parsedAmount * 100) / 100 : 0,
      currency: draftPayoutCurrency,
      paymentTermDays,
      dueDate: resolvedDueDate,
      workStage: draftPayoutWorkStage,
      isPaid: draftPayoutIsPaid,
      arrivalDate: draftPayoutArrivalDate,
      employmentDate: draftPayoutEmploymentDate,
      paidDate: draftPayoutIsPaid ? draftPayoutPaidDate || getTodayIsoLocal() : '',
      note: draftPayoutNote.trim(),
      createdAt: selectedCandidatePayout?.createdAt || nowIso,
      updatedAt: nowIso,
    };
    await onSavePayout(payload);
  };

  const formatCandidateError = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : String(err || '');
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed?.error) return parsed.error.slice(0, 120);
    } catch {
      // plain text error
    }
    return raw.slice(0, 120) || 'unknown error';
  };

  const handleQuickStatusChange = async (target: Candidate, nextStatus: CandidateStatus) => {
    if (savingStatusId === target.id) return;
    if (target.status === nextStatus && selectedCandidate?.id !== target.id) return;
    const prevStatus = target.status;
    if (selectedCandidate?.id === target.id) {
      setDraftStatus(nextStatus);
    }
    setSavingStatusId(target.id);
    try {
      await onUpdateCandidate({ ...target, status: nextStatus });
      onShowToast(`${target.fullName} → ${dict.candidateStatuses[nextStatus]}`);
    } catch (err) {
      if (selectedCandidate?.id === target.id) {
        setDraftStatus(prevStatus);
      }
      const msg = formatCandidateError(err);
      onShowToast(
        lang === 'pl'
          ? `Nie udało się zapisać statusu: ${msg}`
          : lang === 'ua'
            ? `Не вдалося зберегти статус: ${msg}`
            : `Не удалось сохранить статус: ${msg}`
      );
    } finally {
      setSavingStatusId((curr) => (curr === target.id ? null : curr));
    }
  };

  const handleSaveSelected = async () => {
    if (!selectedCandidate) return;
    try {
      await onUpdateCandidate({
        ...selectedCandidate,
        status: draftStatus,
        recruiterNotes: draftNotes,
        reputationTags: draftReputationTags,
        citizenship: draftCitizenship,
        citizenshipOther:
          draftCitizenship === 'OTHER' ? draftCitizenshipOther.trim().slice(0, 80) : '',
        documentFlags: draftDocumentFlags,
        documentStatus: derivePrimaryDocumentStatus(draftDocumentFlags),
        isStudentUnder26: draftIsStudentUnder26,
        studentStudyLocation: draftStudentStudyLocation,
        documentExpiryDate: draftExpiryDate,
        documentExpiryType: draftExpiryType,
        nextCallDate: draftNextCallDate,
        contactLogs: draftContactLogs,
      });
      await persistCandidatePayoutIfFilled(selectedCandidate, draftStatus);
      onShowToast(ct.savedToast);
    } catch (err) {
      const msg = formatCandidateError(err);
      onShowToast(
        lang === 'pl'
          ? `Błąd zapisu: ${msg}`
          : lang === 'ua'
            ? `Помилка збереження: ${msg}`
            : `Ошибка сохранения: ${msg}`
      );
    }
  };

  const handleKanbanDrop = async (targetStatus: CandidateStatus, e: React.DragEvent) => {
    e.preventDefault();
    const candId = e.dataTransfer.getData('text/plain') || draggingId;
    setDraggingId(null);
    setDragOverStatus(null);
    if (!candId) return;
    const target = candidates.find((c) => c.id === candId);
    if (!target || target.status === targetStatus) return;
    await handleQuickStatusChange(target, targetStatus);
  };

  const renderExpiryBadge = (isoDate: string) => {
    const info = getExpiryInfo(isoDate);
    if (!info.needsAttention || info.daysRemaining === null) return null;

    if (info.severity === 'expired') {
      return (
        <span className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-100 px-2 py-0.5 font-mono text-[11px] font-bold text-rose-800 tabular-nums">
          <AlertTriangle className="h-3 w-3 shrink-0" />
          {ct.expiredLabel.replace('{n}', String(Math.abs(info.daysRemaining)))}
        </span>
      );
    }

    if (info.severity === 'critical') {
      return (
        <span className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-100 px-2 py-0.5 font-mono text-[11px] font-bold text-rose-800 tabular-nums">
          <AlertTriangle className="h-3 w-3 shrink-0" />
          {info.daysRemaining === 0
            ? dict.admin.dashboard.expiresToday
            : ct.urgentExpiry.replace('{n}', String(info.daysRemaining))}
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-100 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-900 tabular-nums">
        <CalendarClock className="h-3 w-3 shrink-0" />
        {ct.renewalSoon.replace('{n}', String(info.daysRemaining))}
      </span>
    );
  };

  const selectClass =
    'rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 px-3 py-2 text-xs font-semibold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none';

  return (
    <div className="space-y-5">
      {/* Multi-facet CRM Filter Bar + View Mode Switch */}
      <div className="glass-panel space-y-3 rounded-2xl p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6B4C8A]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={ct.searchPlaceholder}
              className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 py-2.5 pr-3.5 pl-10 text-sm text-[#2E1065] placeholder:text-[#6B4C8A]/85 focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* List vs Kanban segmented toggle */}
            <div className="inline-flex rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                  viewMode === 'list'
                    ? 'bg-[#9333EA] text-white'
                    : 'text-[#5B3E82] hover:text-[#2E1065]'
                }`}
              >
                <List className="h-3.5 w-3.5" />
                <span>{ct.viewList}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('kanban')}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                  viewMode === 'kanban'
                    ? 'bg-[#9333EA] text-white'
                    : 'text-[#5B3E82] hover:text-[#2E1065]'
                }`}
              >
                <Kanban className="h-3.5 w-3.5" />
                <span>{ct.viewKanban}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setFollowUpTodayOnly((prev) => !prev)}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-extrabold transition-colors whitespace-nowrap ${
                followUpTodayOnly
                  ? 'border-[#9333EA] bg-[#9333EA] text-white shadow-sm'
                  : followUpTodayCount > 0
                    ? 'border-purple-400 bg-purple-100 text-[#6B21A8] hover:bg-purple-200/80'
                    : 'border-purple-200 bg-[#F8F4FF] text-[#5B3E82] hover:bg-[#F3E8FF]'
              }`}
            >
              <PhoneCall className="h-4 w-4" />
              <span>
                {lang === 'pl'
                  ? 'Napisać dziś'
                  : lang === 'ua'
                    ? 'Написати сьогодні'
                    : 'Написать сегодня'}
              </span>
              {followUpTodayCount > 0 && (
                <span
                  className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                    followUpTodayOnly ? 'bg-white/25 text-white' : 'bg-[#9333EA] text-white'
                  }`}
                >
                  {followUpTodayCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setExpiringOnly((prev) => !prev)}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                expiringOnly
                  ? 'border-rose-400 bg-rose-600 text-white shadow-sm'
                  : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
              }`}
            >
              <CalendarClock className="h-4 w-4" />
              <span>{ct.expiringOnly}</span>
            </button>

            {(duplicateCandidatesCount > 0 || duplicatesOnly) && (
              <button
                type="button"
                onClick={() => setDuplicatesOnly((prev) => !prev)}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-extrabold transition-colors whitespace-nowrap ${
                  duplicatesOnly
                    ? 'border-amber-600 bg-amber-600 text-white shadow-sm'
                    : 'border-amber-500/80 bg-amber-100/90 text-amber-950 hover:bg-amber-200/80'
                }`}
              >
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  {lang === 'pl'
                    ? 'Ponowne'
                    : lang === 'ua'
                      ? 'Повторні'
                      : 'Повторные'}
                </span>
                <span
                  className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                    duplicatesOnly ? 'bg-white/25 text-white' : 'bg-amber-700 text-white'
                  }`}
                >
                  {duplicateCandidatesCount}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setManualError(null);
                setCreateOpen(true);
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-purple-400/50 bg-[#F3E8FF] px-3.5 py-2 text-xs font-bold text-[#6B21A8] transition-colors hover:border-[#9333EA] hover:bg-[#E9D5FF] whitespace-nowrap"
            >
              <UserPlus className="h-4 w-4" />
              <span>
                {lang === 'pl'
                  ? 'Dodaj kandydata'
                  : lang === 'ua'
                    ? 'Додати кандидата'
                    : 'Добавить кандидата'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-4 py-2 text-xs font-bold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#9333EA] whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              <span>{ct.exportCsv}</span>
            </button>
          </div>
        </div>

        {/* Fast 1-click Sphere Buttons & Sanepid/City Priority Sort */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-amber-900/15 pt-3">
          <button
            type="button"
            onClick={() => setSphereFilter('')}
            className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
              sphereFilter === ''
                ? 'border-[#9333EA] bg-[#9333EA] text-white'
                : 'border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82] hover:bg-[#F3E8FF]'
            }`}
          >
            {ct.allSpheres}
          </button>

          {categories.map((cat) => {
            const active = sphereFilter === cat.id;
            const count = sphereCounts[cat.id] || 0;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSphereFilter(active ? '' : cat.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#9333EA] bg-[#9333EA] text-white'
                    : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:border-[#C084FC] hover:bg-[#F3E8FF]'
                }`}
              >
                <span>{pickLocalized(cat.name, lang)}</span>
                <span
                  className={`rounded-md px-1.5 font-mono text-[10px] tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-purple-100 text-[#6B21A8]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}

          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                setSortMode((prev) => (prev === 'sanepid_first' ? 'newest' : 'sanepid_first'))
              }
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition-colors whitespace-nowrap ${
                sortMode === 'sanepid_first'
                  ? 'border-emerald-700 bg-emerald-700 text-white shadow-xs'
                  : 'border-emerald-400/70 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
              }`}
            >
              <Stethoscope className="h-3.5 w-3.5" />
              <span>
                {lang === 'pl'
                  ? 'Najpierw z sanepidem'
                  : lang === 'ua'
                    ? 'Спочатку з санпіном'
                    : 'Сначала с санпином'}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                setSortMode((prev) => (prev === 'city_asc' ? 'newest' : 'city_asc'))
              }
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                sortMode === 'city_asc'
                  ? 'border-[#9333EA] bg-[#9333EA] text-white shadow-xs'
                  : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:bg-[#F3E8FF]'
              }`}
            >
              <span>
                {lang === 'pl'
                  ? '📍 Miasto A–Z'
                  : lang === 'ua'
                    ? '📍 Місто А–Я'
                    : '📍 Город А–Я'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setStudentsOnly((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                studentsOnly
                  ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                  : 'border-emerald-400/70 bg-emerald-50/90 text-emerald-900 hover:bg-emerald-100'
              }`}
            >
              <GraduationCap className="h-3.5 w-3.5" />
              <span>
                {lang === 'pl' ? 'Studenci <26' : lang === 'ua' ? 'Студенти <26' : 'Студенты <26'}
              </span>
              {studentsEligibleCount > 0 && (
                <span
                  className={`rounded px-1.5 font-mono text-[10px] tabular-nums ${
                    studentsOnly ? 'bg-white/25 text-white' : 'bg-emerald-600/15 text-emerald-900'
                  }`}
                >
                  {studentsEligibleCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Fast 1-click Citizenship Filter Row */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-amber-900/10 pt-2.5">
          <span className="mr-1 text-[11px] font-extrabold text-[#5B3E82]">
            {lang === 'pl'
              ? 'Obywatelstwo:'
              : lang === 'ua'
                ? 'Громадянство:'
                : 'Гражданство:'}
          </span>
          <button
            type="button"
            onClick={() => setCitizenshipFilter('')}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
              citizenshipFilter === ''
                ? 'border-[#9333EA] bg-[#9333EA] text-white'
                : 'border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82] hover:bg-[#F3E8FF]'
            }`}
          >
            {lang === 'pl' ? 'Wszystkie' : lang === 'ua' ? 'Усі країни' : 'Все страны'}
          </button>
          {CITIZENSHIP_OPTIONS.map((opt) => {
            const active = citizenshipFilter === opt.code;
            const count = candidates.filter((cand) => cand.citizenship === opt.code).length;
            return (
              <button
                key={opt.code}
                type="button"
                onClick={() => setCitizenshipFilter(active ? '' : opt.code)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#9333EA] bg-[#9333EA] text-white'
                    : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:border-[#C084FC] hover:bg-[#F3E8FF]'
                }`}
              >
                <span>
                  {opt.flag} {opt.label[lang]}
                </span>
                {count > 0 && (
                  <span
                    className={`rounded px-1 font-mono text-[10px] tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-purple-100 text-[#6B21A8]'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Fast Age Filter Row (exact range + 1-click presets) */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-amber-900/10 pt-2.5">
          <span className="mr-1 text-[11px] font-extrabold text-[#5B3E82]">
            {lang === 'pl' ? 'Wiek:' : lang === 'ua' ? 'Вік:' : 'Возраст:'}
          </span>

          <button
            type="button"
            onClick={() => {
              setAgeMinFilter('');
              setAgeMaxFilter('');
              setAgeUnknownOnly(false);
            }}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
              !ageMinFilter && !ageMaxFilter && !ageUnknownOnly
                ? 'border-[#9333EA] bg-[#9333EA] text-white'
                : 'border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82] hover:bg-[#F3E8FF]'
            }`}
          >
            {lang === 'pl' ? 'Dowolny' : lang === 'ua' ? 'Будь-який' : 'Любой'}
          </button>

          {[
            { id: 'u26', min: '', max: '25', label: lang === 'pl' ? 'do 26' : lang === 'ua' ? 'до 26' : 'до 26', count: ageRangeCounts.under26 },
            { id: '26_40', min: '26', max: '40', label: '26–40', count: ageRangeCounts.r26_40 },
            { id: '41_50', min: '41', max: '50', label: '41–50', count: ageRangeCounts.r41_50 },
            { id: '51_60', min: '51', max: '60', label: '51–60', count: ageRangeCounts.r51_60 },
            { id: '60p', min: '61', max: '', label: '60+', count: ageRangeCounts.over60 },
          ].map((preset) => {
            const active =
              !ageUnknownOnly && ageMinFilter === preset.min && ageMaxFilter === preset.max;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setAgeUnknownOnly(false);
                  if (active) {
                    setAgeMinFilter('');
                    setAgeMaxFilter('');
                  } else {
                    setAgeMinFilter(preset.min);
                    setAgeMaxFilter(preset.max);
                  }
                }}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#9333EA] bg-[#9333EA] text-white'
                    : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:border-[#C084FC] hover:bg-[#F3E8FF]'
                }`}
              >
                <span>{preset.label}</span>
                {preset.count > 0 && (
                  <span
                    className={`rounded px-1 font-mono text-[10px] tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-purple-100 text-[#6B21A8]'
                    }`}
                  >
                    {preset.count}
                  </span>
                )}
              </button>
            );
          })}

          {ageRangeCounts.unknown > 0 && (
            <button
              type="button"
              onClick={() => {
                const next = !ageUnknownOnly;
                setAgeUnknownOnly(next);
                if (next) {
                  setAgeMinFilter('');
                  setAgeMaxFilter('');
                }
              }}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                ageUnknownOnly
                  ? 'border-amber-700 bg-amber-700 text-white'
                  : 'border-amber-400/70 bg-amber-50/90 text-amber-950 hover:bg-amber-100'
              }`}
            >
              <span>
                {lang === 'pl' ? 'Bez wieku' : lang === 'ua' ? 'Без віку' : 'Не указан'}
              </span>
              <span
                className={`rounded px-1 font-mono text-[10px] tabular-nums ${
                  ageUnknownOnly ? 'bg-white/20 text-white' : 'bg-amber-200/80 text-amber-950'
                }`}
              >
                {ageRangeCounts.unknown}
              </span>
            </button>
          )}

          <div className="flex items-center gap-1 sm:ml-auto">
            <input
              type="number"
              min={16}
              max={90}
              inputMode="numeric"
              value={ageMinFilter}
              onChange={(e) => {
                setAgeUnknownOnly(false);
                setAgeMinFilter(e.target.value);
              }}
              placeholder={lang === 'pl' ? 'Od' : lang === 'ua' ? 'Від' : 'От'}
              aria-label={lang === 'pl' ? 'Wiek od' : lang === 'ua' ? 'Вік від' : 'Возраст от'}
              className="w-16 rounded-lg border border-amber-900/20 bg-[#FAF0D7] px-2 py-1 text-[11px] font-bold text-[#2E1065] placeholder:text-[#6B4C8A]/70 focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none tabular-nums"
            />
            <span className="text-[11px] font-bold text-[#6B4C8A]">–</span>
            <input
              type="number"
              min={16}
              max={90}
              inputMode="numeric"
              value={ageMaxFilter}
              onChange={(e) => {
                setAgeUnknownOnly(false);
                setAgeMaxFilter(e.target.value);
              }}
              placeholder={lang === 'pl' ? 'Do' : lang === 'ua' ? 'До' : 'До'}
              aria-label={lang === 'pl' ? 'Wiek do' : lang === 'ua' ? 'Вік до' : 'Возраст до'}
              className="w-16 rounded-lg border border-amber-900/20 bg-[#FAF0D7] px-2 py-1 text-[11px] font-bold text-[#2E1065] placeholder:text-[#6B4C8A]/70 focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none tabular-nums"
            />
            {(ageMinFilter || ageMaxFilter || ageUnknownOnly) && (
              <button
                type="button"
                onClick={() => {
                  setAgeMinFilter('');
                  setAgeMaxFilter('');
                  setAgeUnknownOnly(false);
                }}
                aria-label={lang === 'pl' ? 'Wyczyść wiek' : lang === 'ua' ? 'Скинути вік' : 'Сбросить возраст'}
                className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-purple-200 bg-white/80 text-[#7E22CE] hover:bg-[#F3E8FF]"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        {/* Select Grid */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={selectClass}>
            <option value="">{ct.allStatuses}</option>
            {CRM_STATUSES.map((s) => (
              <option key={s} value={s}>
                {dict.candidateStatuses[s]}
              </option>
            ))}
          </select>

          <select value={sphereFilter} onChange={(e) => setSphereFilter(e.target.value)} className={selectClass}>
            <option value="">{ct.allSpheres}</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {pickLocalized(cat.name, lang)}
              </option>
            ))}
          </select>

          <select value={cityFilter} onChange={(e) => setCityFilter(e.target.value)} className={selectClass}>
            <option value="">{ct.allCities}</option>
            {cityOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select value={docFilter} onChange={(e) => setDocFilter(e.target.value)} className={selectClass}>
            <option value="">{ct.allDocs}</option>
            {DOC_STATUSES.map((ds) => (
              <option key={ds} value={ds}>
                {dict.documentStatuses[ds]}
              </option>
            ))}
          </select>

          <select value={polishFilter} onChange={(e) => setPolishFilter(e.target.value)} className={selectClass}>
            <option value="">{ct.allPolish}</option>
            {POLISH_LEVELS.map((pl) => (
              <option key={pl} value={pl}>
                {dict.polishLevels[pl]}
              </option>
            ))}
          </select>

          <select value={sanepidFilter} onChange={(e) => setSanepidFilter(e.target.value)} className={selectClass}>
            <option value="">{ct.allSanepid}</option>
            {SANEPID_LIST.map((sn) => (
              <option key={sn} value={sn}>
                {dict.sanepidStatuses[sn]}
              </option>
            ))}
          </select>

          <select value={driverFilter} onChange={(e) => setDriverFilter(e.target.value)} className={selectClass}>
            <option value="">{ct.allDrivers}</option>
            {DRIVER_LIST.map((dr) => (
              <option key={dr} value={dr}>
                {dict.driverCategories[dr]}
              </option>
            ))}
            <option value="own_car">{ct.ownCarYes}</option>
          </select>

          <select value={housingFilter} onChange={(e) => setHousingFilter(e.target.value)} className={selectClass}>
            <option value="">{ct.allHousing}</option>
            <option value="yes">{ct.housingNeeded}</option>
            <option value="no">{ct.housingNotNeeded}</option>
          </select>

          <select value={vacancyFilter} onChange={(e) => setVacancyFilter(e.target.value)} className={selectClass}>
            <option value="">{ct.allVacancies}</option>
            <option value="__general__">{ct.generalBase}</option>
            {vacancies.map((v) => (
              <option key={v.id} value={v.id}>
                {pickLocalized(v.title, lang)}
              </option>
            ))}
          </select>

          <select
            value={applicantTypeFilter}
            onChange={(e) => setApplicantTypeFilter(e.target.value)}
            className={selectClass}
          >
            <option value="">
              {lang === 'pl'
                ? 'Kto szuka: wszyscy'
                : lang === 'ua'
                  ? 'Хто шукає: всі'
                  : 'Кто ищет: все'}
            </option>
            <option value="man">{formatApplicantTypeLabel('man', lang)}</option>
            <option value="woman">{formatApplicantTypeLabel('woman', lang)}</option>
            <option value="couple">{formatApplicantTypeLabel('couple', lang)}</option>
            <option value="two_people">{formatApplicantTypeLabel('two_people', lang)}</option>
          </select>

          <select
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            className={selectClass}
          >
            <option value="">
              {lang === 'pl'
                ? 'Lokalizacja: wszystkie'
                : lang === 'ua'
                  ? 'Де зараз: скрізь'
                  : 'Где сейчас: везде'}
            </option>
            <option value="in_poland">{formatCurrentLocationLabel('in_poland', lang)}</option>
            <option value="in_eu">{formatCurrentLocationLabel('in_eu', lang)}</option>
            <option value="in_ukraine">{formatCurrentLocationLabel('in_ukraine', lang)}</option>
          </select>

          <select
            value={leadSourceFilter}
            onChange={(e) => setLeadSourceFilter(e.target.value)}
            className={selectClass}
          >
            <option value="">
              {lang === 'pl'
                ? 'Źródło: wszystkie'
                : lang === 'ua'
                  ? 'Джерело: усі'
                  : 'Источник: все'}
            </option>
            {LEAD_CHANNELS.map((ch) => (
              <option key={ch.code} value={ch.code}>
                {ch.emoji} {ch.label[lang]}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={resetAllFilters}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-purple-200 bg-[#F8F4FF] px-3 py-2 text-xs font-bold text-[#7E22CE] hover:bg-[#F3E8FF]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{ct.resetFilters}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs font-semibold text-[#6B4C8A]">
          <span>
            {ct.countLabel}:{' '}
            <strong className="font-mono text-[#2E1065] tabular-nums">{filtered.length}</strong> /{' '}
            <span className="font-mono tabular-nums">{candidates.length}</span>
          </span>
          {viewMode === 'kanban' && <span className="text-[11px] text-[#7E22CE]">{ct.dragHint}</span>}
        </div>
      </div>

      {/* Kanban Pipeline View */}
      {viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
          {CRM_STATUSES.map((colStatus) => {
            const colItems = filtered.filter((c) => c.status === colStatus);
            const isOver = dragOverStatus === colStatus;

            return (
              <div
                key={colStatus}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverStatus(colStatus);
                }}
                onDragLeave={() => setDragOverStatus((prev) => (prev === colStatus ? null : prev))}
                onDrop={(e) => handleKanbanDrop(colStatus, e)}
                className={`glass-panel flex min-h-[340px] flex-col rounded-2xl p-3 transition-all ${
                  isOver ? 'border-[#9333EA] ring-2 ring-[#E9D5FF] bg-[#FFF8E6]/95' : ''
                }`}
              >
                <div
                  className={`mb-3 flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-extrabold ${KANBAN_HEADER_STYLES[colStatus]}`}
                >
                  <span className="truncate">{dict.candidateStatuses[colStatus]}</span>
                  <span className="font-mono tabular-nums">{colItems.length}</span>
                </div>

                <div className="flex-1 space-y-2.5">
                  {colItems.map((c) => {
                    const sphere = formatCandidateSpheres(c, categories, lang);
                    const applicantLabel = formatApplicantTypeLabel(c.applicantType, lang);
                    const locationLabel = formatCurrentLocationLabel(c.currentLocation, lang);
                    return (
                      <div
                        key={c.id}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('text/plain', c.id);
                          setDraggingId(c.id);
                        }}
                        onDragEnd={() => {
                          setDraggingId(null);
                          setDragOverStatus(null);
                        }}
                        onClick={() => setSelectedId(c.id)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedId(c.id);
                          }
                        }}
                        className={`cursor-grab rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 p-3 shadow-xs transition-colors hover:border-[#C084FC] active:cursor-grabbing ${
                          draggingId === c.id ? 'opacity-50' : ''
                        }`}
                      >
                        <div className="text-sm font-extrabold text-[#2E1065]">{c.fullName}</div>
                        <div className="mt-0.5 text-[11px] font-semibold text-[#7E22CE]">
                          {sphere}
                        </div>
                        <div className="mt-1 font-mono text-[11px] text-[#6B4C8A] tabular-nums">
                          {c.currentCity || '—'} · {c.phone}
                        </div>

                        <div className="mt-2 flex flex-wrap gap-1">
                          {getOtherDuplicates(c).length > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/70 bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-950">
                              <AlertTriangle className="h-3 w-3 shrink-0" />
                              {lang === 'pl'
                                ? `Duplikat ×${getOtherDuplicates(c).length + 1}`
                                : lang === 'ua'
                                  ? `Повтор ×${getOtherDuplicates(c).length + 1}`
                                  : `Повтор ×${getOtherDuplicates(c).length + 1}`}
                            </span>
                          )}
                          {(c.reputationTags || []).map((tag) => (
                            <span
                              key={tag}
                              className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold ${REPUTATION_TAG_STYLES[tag].badge}`}
                            >
                              {getReputationLabel(tag, lang)}
                            </span>
                          ))}
                          {applicantLabel && (
                            <span className="inline-flex items-center rounded-md border border-purple-200 bg-[#F3E8FF] px-1.5 py-0.5 text-[10px] font-bold text-[#6B21A8]">
                              {applicantLabel}
                            </span>
                          )}
                          {c.citizenship && (
                            <span className="inline-flex items-center rounded-md border border-purple-300/80 bg-[#F3E8FF] px-1.5 py-0.5 text-[10px] font-bold text-[#6B21A8]">
                              {formatCandidateCitizenship(c.citizenship, c.citizenshipOther, lang)}
                            </span>
                          )}
                          {locationLabel && (
                            <span
                              className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${
                                c.currentLocation === 'in_poland'
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                  : 'border-amber-300 bg-amber-50 text-amber-900'
                              }`}
                            >
                              {locationLabel}
                            </span>
                          )}
                          {renderExpiryBadge(c.documentExpiryDate)}
                          {payoutsByCandidateId[c.id] && (
                            <span
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                                payoutsByCandidateId[c.id].isPaid
                                  ? 'border-emerald-300 bg-emerald-100 text-emerald-900'
                                  : 'border-amber-400 bg-amber-100 text-amber-950'
                              }`}
                            >
                              {payoutsByCandidateId[c.id].isPaid ? (
                                <CheckCircle2 className="h-3 w-3" />
                              ) : (
                                <Clock className="h-3 w-3" />
                              )}
                              {payoutsByCandidateId[c.id].amount}{' '}
                              {payoutsByCandidateId[c.id].currency}
                            </span>
                          )}
                          {c.nextCallDate && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-purple-200 bg-[#F8F4FF] px-2 py-0.5 font-mono text-[10px] font-bold text-[#7E22CE] tabular-nums">
                              <PhoneCall className="h-3 w-3" />
                              {formatShortDate(c.nextCallDate, lang)}
                            </span>
                          )}
                        </div>

                        {/* Mobile/quick status switcher & Vacancy Picker button */}
                        <div className="mt-2.5 space-y-1.5 border-t border-purple-100 pt-2" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => setMatchingCandidateId(c.id)}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-purple-300 bg-[#F3E8FF] px-2 py-1 text-[11px] font-extrabold text-[#6B21A8] transition-colors hover:border-[#9333EA] hover:bg-[#E9D5FF]"
                          >
                            <Briefcase className="h-3 w-3" />
                            <span>
                              {lang === 'pl'
                                ? 'Dobierz ofertę'
                                : lang === 'ua'
                                  ? 'Підібрати вакансію'
                                  : 'Подобрать вакансию'}
                            </span>
                          </button>
                          <select
                            aria-label="Status"
                            disabled={savingStatusId === c.id}
                            value={c.status}
                            onChange={(e) => {
                              const next = e.target.value as CandidateStatus;
                              void handleQuickStatusChange(c, next);
                            }}
                            className="w-full rounded-lg border border-purple-200 bg-[#F8F4FF] px-2 py-1 text-[11px] font-semibold text-[#2E1065] disabled:opacity-60"
                          >
                            {CRM_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {dict.candidateStatuses[s]}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : filtered.length === 0 ? (
        <div className="glass-panel rounded-2xl p-10 text-center text-sm font-medium text-[#5B3E82]">
          {ct.emptyState}
        </div>
      ) : (
        <div className="space-y-3">
          {visibleCandidates.map((c) => {
            const sphere = formatCandidateSpheres(c, categories, lang);
            const applicantLabel = formatApplicantTypeLabel(c.applicantType, lang);
            const locationLabel = formatCurrentLocationLabel(c.currentLocation, lang);
            const urgencyLabel = formatStartUrgencyLabel(c.startUrgency, lang);
            const relocationLabel = formatRelocationLabel(
              c.relocationReadiness,
              c.preferredCountries,
              lang
            );
            const telHref = `tel:${sanitizePhoneE164(c.phone)}`;
            const waHref = buildWhatsAppLink(c.phone);
            const tgHref = buildTelegramLink(c.telegramUsername, c.phone);
            const viberHref = buildViberLink(c.phone);
            const otherDups = getOtherDuplicates(c);
            const pastRiskTags = Array.from(
              new Set(
                otherDups.flatMap((d) =>
                  (d.reputationTags || []).filter((t) =>
                    ['no_show', 'left_early', 'no_answer'].includes(t)
                  )
                )
              )
            );
            const pastNotePreview = otherDups.find((d) => d.recruiterNotes?.trim())?.recruiterNotes?.trim() || '';

            return (
              <div
                key={c.id}
                onClick={() => setSelectedId(c.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedId(c.id);
                  }
                }}
                className={`glass-panel cv-auto group cursor-pointer rounded-2xl p-5 transition-colors hover:border-[#C084FC] ${
                  pastRiskTags.length > 0
                    ? 'border-rose-400/80 ring-1 ring-rose-300/60'
                    : otherDups.length > 0
                      ? 'border-amber-400/75'
                      : ''
                }`}
              >
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-extrabold text-[#2E1065] group-hover:text-[#7E22CE]">
                        {c.fullName}
                      </h3>
                      {c.age && (
                        <span className="font-mono text-xs text-[#6B4C8A] tabular-nums">
                          {c.age} {ct.ageYears}
                        </span>
                      )}
                      {applicantLabel && (
                        <span className="rounded-md border border-purple-200 bg-[#F3E8FF] px-2 py-0.5 text-[11px] font-bold text-[#6B21A8]">
                          {applicantLabel}
                        </span>
                      )}
                      <select
                        aria-label={lang === 'pl' ? 'Status kandydata' : lang === 'ua' ? 'Статус кандидата' : 'Статус кандидата'}
                        disabled={savingStatusId === c.id}
                        value={c.status}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => {
                          e.stopPropagation();
                          const next = e.target.value as CandidateStatus;
                          void handleQuickStatusChange(c, next);
                        }}
                        className={`cursor-pointer rounded-md border px-2 py-0.5 text-[11px] font-bold transition-colors focus:border-[#9333EA] focus:outline-none disabled:opacity-60 ${
                          STATUS_STYLES[c.status]
                        }`}
                      >
                        {CRM_STATUSES.map((s) => (
                          <option key={s} value={s} className="bg-white text-[#2E1065]">
                            {dict.candidateStatuses[s]}
                          </option>
                        ))}
                      </select>
                      {otherDups.length > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/80 bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-950">
                          <AlertTriangle className="h-3 w-3 shrink-0" />
                          {lang === 'pl'
                            ? `Numer już w bazie (×${otherDups.length + 1})`
                            : lang === 'ua'
                              ? `Номер вже є в базі (×${otherDups.length + 1})`
                              : `Номер уже есть в базе (×${otherDups.length + 1})`}
                        </span>
                      )}
                      {pastRiskTags.map((riskTag) => (
                        <span
                          key={`past-${riskTag}`}
                          className="inline-flex items-center gap-1 rounded-md border border-rose-500 bg-rose-600 px-2 py-0.5 text-[11px] font-extrabold text-white shadow-xs"
                        >
                          {lang === 'pl' ? 'Wcześniej:' : lang === 'ua' ? 'Раніше:' : 'Ранее:'}{' '}
                          {getReputationLabel(riskTag, lang)}
                        </span>
                      ))}
                      {(c.reputationTags || []).map((tag) => (
                        <span
                          key={tag}
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-extrabold ${REPUTATION_TAG_STYLES[tag].badge}`}
                        >
                          {getReputationLabel(tag, lang)}
                        </span>
                      ))}
                      {c.citizenship && (
                        <span className="inline-flex items-center rounded-md border border-purple-300/80 bg-[#F3E8FF] px-2 py-0.5 text-[11px] font-bold text-[#6B21A8]">
                          {formatCandidateCitizenship(c.citizenship, c.citizenshipOther, lang)}
                        </span>
                      )}
                      {locationLabel && (
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                            c.currentLocation === 'in_poland'
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                              : 'border-amber-300 bg-amber-50 text-amber-900'
                          }`}
                        >
                          {locationLabel}
                        </span>
                      )}
                      {urgencyLabel && (
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                            c.startUrgency === 'asap'
                              ? 'border-rose-300 bg-rose-50 text-rose-800'
                              : 'border-amber-900/15 bg-[#FAF0D7] text-[#5B3E82]'
                          }`}
                        >
                          {urgencyLabel}
                        </span>
                      )}
                      {payoutsByCandidateId[c.id] && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                            payoutsByCandidateId[c.id].isPaid
                              ? 'border-emerald-300 bg-emerald-100 text-emerald-900'
                              : 'border-amber-400 bg-amber-100 text-amber-950'
                          }`}
                        >
                          <Wallet className="h-3 w-3" />
                          {payoutsByCandidateId[c.id].amount} {payoutsByCandidateId[c.id].currency} ·{' '}
                          {payoutsByCandidateId[c.id].isPaid
                            ? lang === 'pl'
                              ? 'Opłacone'
                              : lang === 'ua'
                                ? 'Оплачено'
                                : 'Оплачено'
                            : lang === 'pl'
                              ? 'Nieopłacone'
                              : lang === 'ua'
                                ? 'Не оплачено'
                                : 'Не оплачено'}
                        </span>
                      )}
                      {renderExpiryBadge(c.documentExpiryDate)}
                      {c.nextCallDate && (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-purple-200 bg-[#F3E8FF] px-2 py-0.5 font-mono text-[11px] font-bold text-[#7E22CE] tabular-nums">
                          <PhoneCall className="h-3 w-3" />
                          {formatShortDate(c.nextCallDate, lang)}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#5B3E82]">
                      <span className="font-semibold text-[#7E22CE]">{sphere}</span>
                      <span aria-hidden="true">·</span>
                      <span>{c.currentCity || '—'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatCandidateDocuments(c, lang, dict.documentStatuses, true)}</span>
                      {isEligibleStudentUnder26(c) && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
                            <GraduationCap className="h-3 w-3" />
                            {formatStudentStatusBadge(c, lang)}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>PL: {dict.polishLevels[c.polishLevel]}</span>
                      <span aria-hidden="true">·</span>
                      <span>Sanepid: {dict.sanepidStatuses[c.sanepid]}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6B4C8A]">
                      <span>
                        {ct.appliedFor}:{' '}
                        <strong className="font-semibold text-[#2E1065]">
                          {c.vacancyTitleSnapshot || ct.generalBase}
                        </strong>
                      </span>
                      {relocationLabel && (
                        <span className="font-semibold text-[#6B21A8]">{relocationLabel}</span>
                      )}
                      {c.nightShiftsOk === false && (
                        <span className="rounded-md border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[11px] font-bold text-amber-900">
                          {lang === 'ua' ? 'Без нічних' : lang === 'pl' ? 'Bez nocek' : 'Без ночных'}
                        </span>
                      )}
                      {c.coldEnvironmentOk === false && (
                        <span className="rounded-md border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[11px] font-bold text-amber-900">
                          {lang === 'ua' ? 'Лише тепло' : lang === 'pl' ? 'Tylko ciepło' : 'Только тепло'}
                        </span>
                      )}
                      {c.hasDriverLicense && (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#7E22CE]">
                          <Car className="h-3.5 w-3.5" />
                          {c.driverCategories.join(', ') || dict.form.yes}
                          {c.hasOwnCar ? ` (${ct.ownCarYes})` : ''}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <Home className="h-3.5 w-3.5" />
                        {c.needsHousing ? ct.housingNeeded : ct.housingNotNeeded}
                      </span>
                    </div>

                    {c.recruiterNotes && (
                      <p className="line-clamp-1 rounded-lg bg-[#F8F4FF] px-3 py-1.5 text-xs text-[#5B3E82]">
                        <strong className="text-[#7E22CE]">Note:</strong> {c.recruiterNotes}
                      </p>
                    )}

                    {otherDups.length > 0 && (pastNotePreview || otherDups[0]) && (
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg border border-amber-400/70 bg-amber-50/90 px-3 py-1.5 text-[11px] text-amber-950">
                        <strong className="font-extrabold">
                          {lang === 'pl'
                            ? 'Historia numeru:'
                            : lang === 'ua'
                              ? 'З минулої заявки:'
                              : 'Из прошлой заявки:'}
                        </strong>
                        <span>
                          {formatShortDate(otherDups[0].createdAt, lang)} ·{' '}
                          {dict.candidateStatuses[otherDups[0].status]}
                          {otherDups[0].vacancyTitleSnapshot
                            ? ` (${otherDups[0].vacancyTitleSnapshot})`
                            : ''}
                        </span>
                        {pastNotePreview && (
                          <span className="line-clamp-1 font-semibold text-[#5B3E82]">
                            — «{pastNotePreview}»
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div
                    className="flex flex-col items-start gap-2.5 lg:items-end shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="font-mono text-xs text-[#6B4C8A] tabular-nums">
                      {c.phone} · {formatShortDate(c.createdAt, lang)}
                    </span>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setMatchingCandidateId(c.id)}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-3 py-1 text-xs font-extrabold text-white shadow-xs transition-all hover:from-[#7E22CE] hover:to-[#9333EA] whitespace-nowrap"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>
                          {lang === 'pl'
                            ? 'Dobierz ofertę'
                            : lang === 'ua'
                              ? 'Підібрати вакансію'
                              : 'Подобрать вакансию'}
                        </span>
                      </button>
                      <a
                        href={telHref}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#4C1D95] px-2.5 py-1 text-xs font-bold text-white transition-opacity hover:opacity-90 whitespace-nowrap"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        <span>{ct.call}</span>
                      </a>
                      {waHref && (
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#166534] px-2.5 py-1 text-xs font-bold text-white transition-opacity hover:opacity-90 whitespace-nowrap"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span>WhatsApp</span>
                        </a>
                      )}
                      {tgHref && (
                        <a
                          href={tgHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#7E22CE] px-2.5 py-1 text-xs font-bold text-white transition-opacity hover:opacity-90 whitespace-nowrap"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>Telegram</span>
                        </a>
                      )}
                      {viberHref && (
                        <a
                          href={viberHref}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#9333EA] px-2.5 py-1 text-xs font-bold text-white transition-opacity hover:opacity-90 whitespace-nowrap"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span>Viber</span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

          {filtered.length > CANDIDATES_PAGE_SIZE && (
            <div className="flex flex-col items-center justify-center gap-2.5 pt-4">
              <p className="font-mono text-xs font-bold text-[#4A2B73] tabular-nums">
                {lang === 'pl'
                  ? `Pokazano ${visibleCandidates.length} z ${filtered.length}`
                  : lang === 'ua'
                    ? `Показано ${visibleCandidates.length} із ${filtered.length}`
                    : `Показано ${visibleCandidates.length} из ${filtered.length}`}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {hiddenCandidatesCount > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setVisibleLimit((prev) => prev + CANDIDATES_PAGE_SIZE)}
                      className="inline-flex min-h-[42px] items-center rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-5 py-2 text-xs font-extrabold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#9333EA]"
                    >
                      {lang === 'pl'
                        ? `Pokaż kolejne ${Math.min(CANDIDATES_PAGE_SIZE, hiddenCandidatesCount)} (zostało ${hiddenCandidatesCount})`
                        : lang === 'ua'
                          ? `Показати ще ${Math.min(CANDIDATES_PAGE_SIZE, hiddenCandidatesCount)} (залишилось ${hiddenCandidatesCount})`
                          : `Показать ещё ${Math.min(CANDIDATES_PAGE_SIZE, hiddenCandidatesCount)} (осталось ${hiddenCandidatesCount})`}
                    </button>
                    {hiddenCandidatesCount > CANDIDATES_PAGE_SIZE && (
                      <button
                        type="button"
                        onClick={() => setVisibleLimit(filtered.length)}
                        className="inline-flex min-h-[42px] items-center rounded-xl border border-purple-300 bg-[#F3E8FF] px-4 py-2 text-xs font-extrabold text-[#6B21A8] hover:border-[#9333EA]"
                      >
                        {lang === 'pl'
                          ? `Pokaż wszystkich (${filtered.length})`
                          : lang === 'ua'
                            ? `Показати всіх (${filtered.length})`
                            : `Показать всех (${filtered.length})`}
                      </button>
                    )}
                  </>
                )}
                {visibleLimit > CANDIDATES_PAGE_SIZE && (
                  <button
                    type="button"
                    onClick={() => setVisibleLimit(CANDIDATES_PAGE_SIZE)}
                    className="inline-flex min-h-[42px] items-center rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-4 py-2 text-xs font-bold text-[#3B1F60] hover:bg-[#F3E8FF]"
                  >
                    {lang === 'pl' ? 'Zwiń' : lang === 'ua' ? 'Згорнути' : 'Свернуть'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Candidate Detail & CRM Editor Drawer */}
      <AnimatePresence>
        {selectedCandidate && (
          <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedId(null)}
              className="fixed inset-0 bg-[#2E1065]/40 backdrop-blur-sm"
            />

            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="glass-panel-strong relative z-10 flex h-full w-full max-w-xl flex-col overflow-hidden sm:rounded-l-3xl"
            >
              {/* Drawer Header */}
              <div className="flex items-start justify-between gap-4 border-b border-purple-200/80 px-6 py-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-xl font-extrabold text-[#2E1065]">
                      {selectedCandidate.fullName}
                    </h2>
                    {selectedCandidate.age && (
                      <span className="font-mono text-sm text-[#6B4C8A] tabular-nums">
                        ({selectedCandidate.age} {ct.ageYears})
                      </span>
                    )}
                  </div>
                  <p className="mt-1 font-mono text-xs text-[#6B4C8A] tabular-nums">
                    {selectedCandidate.phone}
                    {selectedCandidate.telegramUsername
                      ? ` · ${selectedCandidate.telegramUsername}`
                      : ''}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82] hover:bg-[#F3E8FF]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Drawer Body */}
              <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
                {/* Duplicate Phone Warning Banner */}
                {selectedCandidateDuplicates.length > 0 && (
                  <div className="space-y-2 rounded-2xl border-2 border-amber-500/80 bg-amber-50/95 p-3.5 shadow-xs">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-amber-950">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
                      <span>
                        {lang === 'pl'
                          ? `Uwaga: ten numer jest już w bazie (${selectedCandidateDuplicates.length} inne zgłoszenia)`
                          : lang === 'ua'
                            ? `Повторна заявка: цей номер вже є в базі (ще ${selectedCandidateDuplicates.length})`
                            : `Повторная заявка: этот номер уже есть в базе (ещё ${selectedCandidateDuplicates.length})`}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {selectedCandidateDuplicates.map((dup) => {
                        const latestLog = dup.contactLogs?.[0];
                        return (
                          <div
                            key={dup.id}
                            className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-amber-300/90 bg-[#FAF0D7]/90 px-3 py-2.5 text-xs"
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-extrabold text-[#2E1065]">{dup.fullName}</span>
                                <span className="font-mono text-[11px] text-[#6B4C8A] tabular-nums">
                                  {formatShortDate(dup.createdAt, lang)}
                                </span>
                                <span
                                  className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${STATUS_STYLES[dup.status]}`}
                                >
                                  {dict.candidateStatuses[dup.status]}
                                </span>
                                {(dup.reputationTags || []).map((tag) => (
                                  <span
                                    key={tag}
                                    className={`rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold ${REPUTATION_TAG_STYLES[tag].badge}`}
                                  >
                                    {getReputationLabel(tag, lang)}
                                  </span>
                                ))}
                              </div>
                              {dup.vacancyTitleSnapshot && (
                                <p className="text-[11px] font-semibold text-[#4A2B73]">
                                  {dup.vacancyTitleSnapshot}
                                </p>
                              )}
                              {dup.recruiterNotes && (
                                <p className="line-clamp-3 rounded-lg bg-white/80 px-2 py-1 text-[11px] text-[#2E1065]">
                                  <strong className="text-[#7E22CE]">
                                    {lang === 'pl' ? 'Notatka:' : lang === 'ua' ? 'Нотатка:' : 'Заметка:'}
                                  </strong>{' '}
                                  {dup.recruiterNotes}
                                </p>
                              )}
                              {latestLog && (
                                <p className="line-clamp-2 text-[11px] text-[#5B3E82]">
                                  <span className="font-mono text-[10px] text-[#6B4C8A]">
                                    [{formatShortDate(latestLog.date, lang)}]
                                  </span>{' '}
                                  {latestLog.text}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => setSelectedId(dup.id)}
                              className="shrink-0 rounded-lg border border-purple-300 bg-[#F3E8FF] px-2.5 py-1 text-[11px] font-extrabold text-[#6B21A8] hover:bg-[#E9D5FF]"
                            >
                              {lang === 'pl' ? 'Otwórz' : lang === 'ua' ? 'Відкрити' : 'Открыть'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 1-Click Smart Vacancy Picker CTA */}
                <button
                  type="button"
                  onClick={() => setMatchingCandidateId(selectedCandidate.id)}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-4 py-3 text-left text-white shadow-md shadow-purple-500/20 transition-all hover:from-[#7E22CE] hover:to-[#9333EA]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Sparkles className="h-5 w-5 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold">
                        {lang === 'pl'
                          ? 'Dobierz pasującą ofertę pracy'
                          : lang === 'ua'
                            ? 'Підібрати підходящу вакансію'
                            : 'Подобрать подходящую вакансию'}
                      </div>
                      <div className="truncate text-[11px] font-medium text-purple-100">
                        {lang === 'pl'
                          ? 'Filtruj wg branży, sanepidu (najpierw z sanepidem) i miasta'
                          : lang === 'ua'
                            ? 'Фільтр за сферою, санпіном (спочатку з санпіном) та містом'
                            : 'Фильтр по сфере, санпину (сначала с санпином) и городу'}
                      </div>
                    </div>
                  </div>
                  <Briefcase className="h-4 w-4 shrink-0" />
                </button>

                {/* Quick Contact Panel */}
                <div>
                  <span className="mb-2 block text-xs font-bold text-[#6B4C8A]">
                    {ct.quickContact}
                  </span>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <a
                      href={`tel:${sanitizePhoneE164(selectedCandidate.phone)}`}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#4C1D95] px-3 py-2 text-xs font-bold text-white hover:opacity-90"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      {ct.call}
                    </a>
                    <a
                      href={buildWhatsAppLink(selectedCandidate.phone)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#166534] px-3 py-2 text-xs font-bold text-white hover:opacity-90"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      WhatsApp
                    </a>
                    <a
                      href={buildTelegramLink(
                        selectedCandidate.telegramUsername,
                        selectedCandidate.phone
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#7E22CE] px-3 py-2 text-xs font-bold text-white hover:opacity-90"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Telegram
                    </a>
                    <a
                      href={buildViberLink(selectedCandidate.phone)}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#9333EA] px-3 py-2 text-xs font-bold text-white hover:opacity-90"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      Viber
                    </a>
                  </div>
                </div>

                {/* 1-Click Agency Candidate Card (RU / UA / PL — without private notes) */}
                <div className="space-y-2.5 rounded-2xl border border-purple-300/90 bg-[#F3E8FF]/65 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-[#2E1065]">
                      <ClipboardCheck className="h-4 w-4 text-[#7E22CE]" />
                      <span>
                        {lang === 'pl'
                          ? 'Karta dla agencji w 1 klik'
                          : lang === 'ua'
                            ? 'Анкета для агентства в 1 клік'
                            : 'Анкета для агентства в 1 клик'}
                      </span>
                    </div>
                    <span className="rounded-md border border-purple-300 bg-[#FAF0D7] px-2 py-0.5 text-[10px] font-bold text-[#6B21A8]">
                      {lang === 'pl'
                        ? 'Bez prywatnych notatek'
                        : lang === 'ua'
                          ? 'Без особистих нотаток'
                          : 'Без личных заметок'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex rounded-xl border border-amber-900/20 bg-[#FAF0D7] p-0.5">
                      {(
                        [
                          { code: 'ru', label: '🇷🇺 RU' },
                          { code: 'ua', label: '🇺🇦 UA' },
                          { code: 'pl', label: '🇵🇱 PL' },
                        ] as { code: Language; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.code}
                          type="button"
                          onClick={() => setAgencyCardLang(opt.code)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition-colors ${
                            agencyCardLang === opt.code
                              ? 'bg-[#7E22CE] text-white shadow-xs'
                              : 'text-[#5B3E82] hover:text-[#2E1065]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setAgencyCardIncludePhone((v) => !v)}
                        className={`rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors ${
                          agencyCardIncludePhone
                            ? 'border-emerald-500/70 bg-emerald-50 text-emerald-900'
                            : 'border-amber-900/20 bg-[#FAF0D7] text-[#6B4C8A]'
                        }`}
                      >
                        📞 {agencyCardIncludePhone
                          ? lang === 'pl'
                            ? 'Z telefonem'
                            : lang === 'ua'
                              ? 'З телефоном'
                              : 'С телефоном'
                          : lang === 'pl'
                            ? 'Bez telefonu'
                            : lang === 'ua'
                              ? 'Без телефону'
                              : 'Без телефона'}
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowAgencyCardPreview((v) => !v)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-900/20 bg-[#FAF0D7] px-2 py-1 text-[11px] font-bold text-[#5B3E82] hover:bg-[#FFF8E6]"
                      >
                        <Eye className="h-3 w-3" />
                        <span>
                          {lang === 'pl' ? 'Podgląd' : lang === 'ua' ? 'Текст' : 'Текст'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={handleCopyAgencyCard}
                        className="inline-flex min-h-[32px] items-center gap-1.5 rounded-xl bg-[#2E1065] px-3 py-1 text-xs font-extrabold text-white shadow-xs hover:bg-[#4C1D95]"
                      >
                        {agencyCardCopied ? (
                          <Check className="h-3.5 w-3.5 text-emerald-300" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {lang === 'pl'
                            ? `Kopiuj (${agencyCardLang.toUpperCase()})`
                            : lang === 'ua'
                              ? `Копіювати (${agencyCardLang.toUpperCase()})`
                              : `Копировать (${agencyCardLang.toUpperCase()})`}
                        </span>
                      </button>
                    </div>
                  </div>

                  {showAgencyCardPreview && (
                    <pre className="max-h-44 overflow-y-auto whitespace-pre-wrap rounded-xl border border-amber-900/20 bg-[#FAF0D7] p-3 font-mono text-[11px] leading-relaxed text-[#2E1065]">
                      {buildAgencyCandidateSummary(
                        {
                          ...selectedCandidate,
                          citizenship: draftCitizenship,
                          citizenshipOther:
                            draftCitizenship === 'OTHER' ? draftCitizenshipOther.trim() : '',
                        },
                        categories,
                        agencyCardLang,
                        agencyCardIncludePhone
                      )}
                    </pre>
                  )}
                </div>

                {/* Lead Source & Referral info banner inside drawer */}
                {(selectedCandidate.leadSource && selectedCandidate.leadSource !== 'direct') ||
                selectedCandidate.referredBy ? (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-purple-200/90 bg-[#F3E8FF]/65 px-3.5 py-2 text-xs font-bold text-[#2E1065]">
                    {selectedCandidate.leadSource && selectedCandidate.leadSource !== 'direct' && (
                      <span>
                        📣 Источник: {getLeadSourceLabel(selectedCandidate.leadSource, lang)}
                      </span>
                    )}
                    {selectedCandidate.referredBy && (
                      <span className="rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-emerald-900">
                        🤝 По рекомендации: {selectedCandidate.referredBy}
                      </span>
                    )}
                  </div>
                ) : null}

                {/* Per-Company Handover Documents Quick-Send ("Передача кандидатов") */}
                {agenciesWithChecklists.length > 0 && (() => {
                  const activeHandoverAgency =
                    agenciesWithChecklists.find((a) => a.id === selectedHandoverAgencyId) ||
                    agenciesWithChecklists[0];
                  const linkedVac = selectedCandidate.vacancyId
                    ? vacancies.find((v) => v.id === selectedCandidate.vacancyId)
                    : undefined;
                  const linkedVacCity = linkedVac
                    ? cities.find((c) => c.id === linkedVac.cityId)
                    : undefined;
                  const docsMessage = buildCandidateDocsMessage({
                    checklist: activeHandoverAgency.candidateChecklist || '',
                    vacancyTitle: linkedVac
                      ? pickLocalized(linkedVac.title, lang)
                      : selectedCandidate.vacancyTitleSnapshot || undefined,
                    cityName: linkedVacCity ? pickLocalized(linkedVacCity.name, lang) : undefined,
                    candidateName: selectedCandidate.fullName,
                    customIntro: handoverIntro,
                    lang,
                  });
                  const waHref = buildWhatsAppTextLink(selectedCandidate.phone, docsMessage);
                  const viberHref = buildViberShareLink(docsMessage);
                  const tgHref = buildTelegramLink(
                    selectedCandidate.telegramUsername,
                    selectedCandidate.phone
                  );

                  return (
                    <div className="space-y-2.5 rounded-2xl border border-emerald-500/50 bg-emerald-50/75 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-950">
                          <ClipboardList className="h-4 w-4 text-emerald-700" />
                          <span>
                            {lang === 'pl'
                              ? 'Wyślij listę dokumentów (Przekazanie kandydata)'
                              : lang === 'ua'
                                ? 'Надіслати список документів (Передача кандидата)'
                                : 'Отправить список документов (Передача кандидата)'}
                          </span>
                        </div>
                        <span className="rounded-md border border-emerald-400/70 bg-white/90 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
                          {activeHandoverAgency.name}
                        </span>
                      </div>

                      {agenciesWithChecklists.length > 1 && (
                        <div className="flex flex-wrap gap-1.5">
                          {agenciesWithChecklists.map((ag) => {
                            const active = ag.id === activeHandoverAgency.id;
                            return (
                              <button
                                key={ag.id}
                                type="button"
                                onClick={() => setSelectedHandoverAgencyId(ag.id)}
                                className={`rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors ${
                                  active
                                    ? 'border-emerald-700 bg-emerald-700 text-white'
                                    : 'border-emerald-300 bg-white/90 text-emerald-950 hover:border-emerald-600'
                                }`}
                              >
                                {ag.name}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      <div className="max-h-28 overflow-y-auto rounded-xl border border-emerald-300/80 bg-[#FFF8E6]/95 p-2.5 text-[11px] leading-relaxed whitespace-pre-line text-[#2E1065]">
                        {activeHandoverAgency.candidateChecklist}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyTemplate(
                              `Документы (${activeHandoverAgency.name})`,
                              docsMessage
                            )
                          }
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#2E1065] px-3 py-1 text-[11px] font-extrabold text-white hover:bg-[#4C1D95]"
                        >
                          <Copy className="h-3 w-3" />
                          <span>
                            {lang === 'pl'
                              ? 'Kopiuj'
                              : lang === 'ua'
                                ? 'Скопіювати'
                                : 'Скопировать'}
                          </span>
                        </button>
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#166534] px-3 py-1 text-[11px] font-bold text-white hover:opacity-90"
                        >
                          <MessageCircle className="h-3 w-3" />
                          <span>WhatsApp</span>
                        </a>
                        <a
                          href={viberHref}
                          onClick={() =>
                            handleCopyTemplate(
                              `Документы (${activeHandoverAgency.name})`,
                              docsMessage
                            )
                          }
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#9333EA] px-3 py-1 text-[11px] font-bold text-white hover:opacity-90"
                        >
                          <MessageCircle className="h-3 w-3" />
                          <span>Viber</span>
                        </a>
                        {tgHref && (
                          <a
                            href={tgHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() =>
                              handleCopyTemplate(
                                `Документы (${activeHandoverAgency.name})`,
                                docsMessage
                              )
                            }
                            title="Скопировать текст и открыть Telegram кандидата"
                            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#7E22CE] px-3 py-1 text-[11px] font-bold text-white hover:opacity-90"
                          >
                            <Send className="h-3 w-3" />
                            <span>Telegram</span>
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Quick Personalized Message Templates (Editable Library + Docs + Arrival Memo) */}
                <div className="space-y-2.5 rounded-2xl border border-amber-900/20 bg-[#F3E4BE]/85 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-[#2E1065]">
                      <MessageSquareText className="h-4 w-4 text-[#9333EA]" />
                      <span>
                        {lang === 'pl'
                          ? 'Szybkie szablony wiadomości'
                          : lang === 'ua'
                            ? 'Швидкі шаблони повідомлень'
                            : 'Быстрые шаблоны сообщений'}
                      </span>
                    </div>
                    <span className="text-[10px] font-bold text-[#6B4C8A]">
                      Настройка в «Настройки»
                    </span>
                  </div>
                  <div className="space-y-2">
                    {[
                      ...messageTemplates.map((tpl) => ({
                        id: tpl.id,
                        label: tpl.title,
                        text: renderTemplateForCandidate(tpl.body, selectedCandidate, lang),
                      })),
                      {
                        id: '__arrival_memo__',
                        label: '🧳 Памятка: что взять на заезд',
                        text: buildArrivalMemoText(lang),
                      },
                      ...buildQuickTemplates(selectedCandidate).filter((q) => q.id === 'docs'),
                    ].map((tpl) => {
                      const waTemplateHref = `${buildWhatsAppLink(selectedCandidate.phone)}?text=${encodeURIComponent(tpl.text)}`;
                      const tgHref = buildTelegramLink(
                        selectedCandidate.telegramUsername,
                        selectedCandidate.phone
                      );
                      return (
                        <div
                          key={tpl.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-900/15 bg-[#FAF0D7]/90 px-3 py-2"
                        >
                          <span className="text-xs font-bold text-[#2E1065]">{tpl.label}</span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <a
                              href={waTemplateHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg bg-[#166534] px-2.5 py-1 text-[11px] font-bold text-white hover:opacity-90"
                            >
                              <MessageCircle className="h-3 w-3" />
                              <span>WA</span>
                            </a>
                            {tgHref && (
                              <a
                                href={tgHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => handleCopyTemplate(tpl.label, tpl.text)}
                                title="Скопировать текст и открыть Telegram"
                                className="inline-flex items-center gap-1 rounded-lg bg-[#7E22CE] px-2.5 py-1 text-[11px] font-bold text-white hover:opacity-90"
                              >
                                <Send className="h-3 w-3" />
                                <span>TG</span>
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => handleCopyTemplate(tpl.label, tpl.text)}
                              className="inline-flex items-center gap-1 rounded-lg border border-purple-300 bg-[#F3E8FF] px-2.5 py-1 text-[11px] font-bold text-[#6B21A8] hover:bg-[#E9D5FF]"
                            >
                              <Copy className="h-3 w-3" />
                              <span>
                                {lang === 'pl'
                                  ? 'Kopiuj'
                                  : lang === 'ua'
                                    ? 'Копіювати'
                                    : 'Копировать'}
                              </span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* CRM Status Selector — saves immediately to Firestore on click */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label className="block text-xs font-bold text-[#2E1065]">
                      Status CRM
                    </label>
                    <span className="text-[11px] font-semibold text-[#7E22CE]">
                      {savingStatusId === selectedCandidate.id
                        ? lang === 'pl'
                          ? 'Zapisywanie...'
                          : lang === 'ua'
                            ? 'Збереження...'
                            : 'Сохраняем...'
                        : lang === 'pl'
                          ? 'Zapisuje się od razu'
                          : lang === 'ua'
                            ? 'Зберігається одразу'
                            : 'Сохраняется сразу'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {CRM_STATUSES.map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={savingStatusId === selectedCandidate.id}
                        onClick={() => void handleQuickStatusChange(selectedCandidate, st)}
                        className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-all disabled:opacity-60 ${
                          draftStatus === st
                            ? 'border-[#9333EA] bg-[#9333EA] text-white shadow-sm'
                            : 'border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82] hover:bg-[#F3E8FF]'
                        }`}
                      >
                        {dict.candidateStatuses[st]}
                      </button>
                    ))}
                  </div>

                  {/* Auto-decrement vacancy spots (-1) inline prompt when employed */}
                  {draftStatus === 'employed' &&
                    selectedCandidate.vacancyId &&
                    onDecrementVacancySpots &&
                    !spotsDecrementedIds[selectedCandidate.id] &&
                    (() => {
                      const linkedVac = vacancies.find((v) => v.id === selectedCandidate.vacancyId);
                      if (!linkedVac || typeof linkedVac.spotsLeft !== 'number' || linkedVac.spotsLeft <= 0) {
                        return null;
                      }
                      return (
                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-400/80 bg-emerald-50/90 px-3 py-2 text-xs font-bold text-emerald-950">
                          <span>
                            По вакансии «{pickLocalized(linkedVac.title, lang)}» осталось{' '}
                            <strong className="font-mono">{linkedVac.spotsLeft}</strong> мест. Списать 1 место?
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              await onDecrementVacancySpots(linkedVac.id);
                              setSpotsDecrementedIds((prev) => ({
                                ...prev,
                                [selectedCandidate.id]: true,
                              }));
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1 text-[11px] font-extrabold text-white hover:bg-emerald-800 whitespace-nowrap"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Списать -1 место</span>
                          </button>
                        </div>
                      );
                    })()}
                </div>

                {/* Candidate Citizenship Selector (Editable right inside CRM card) */}
                <div className="space-y-2 rounded-2xl border border-purple-200/90 bg-[#F3E8FF]/65 p-3.5">
                  <span className="block text-xs font-extrabold text-[#2E1065]">
                    {lang === 'pl'
                      ? 'Obywatelstwo (kraj)'
                      : lang === 'ua'
                        ? 'Громадянство (країна)'
                        : 'Гражданство (страна)'}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {CITIZENSHIP_OPTIONS.map((opt) => {
                      const active = draftCitizenship === opt.code;
                      return (
                        <button
                          key={opt.code}
                          type="button"
                          onClick={() => handleSelectDraftCitizenship(opt.code)}
                          className={`rounded-xl border px-2.5 py-1 text-xs font-bold transition-all ${
                            active
                              ? 'border-[#9333EA] bg-[#9333EA] text-white shadow-xs'
                              : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:border-[#9333EA]'
                          }`}
                        >
                          {opt.flag} {opt.label[lang]}
                        </button>
                      );
                    })}
                  </div>
                  {draftCitizenship === 'OTHER' && (
                    <input
                      type="text"
                      maxLength={80}
                      value={draftCitizenshipOther}
                      onChange={(e) => setDraftCitizenshipOther(e.target.value)}
                      placeholder={
                        lang === 'pl'
                          ? 'Wpisz kraj kandydata...'
                          : lang === 'ua'
                            ? 'Вкажіть країну кандидата...'
                            : 'Укажите страну кандидата...'
                      }
                      className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 text-xs font-medium text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                    />
                  )}
                </div>

                {/* Editable Candidate Documents & Student <26 status */}
                <div className="space-y-3 rounded-2xl border border-amber-900/20 bg-[#FAF0D7]/90 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#2E1065]">
                      {lang === 'pl'
                        ? 'Dokumenty kandydata'
                        : lang === 'ua'
                          ? 'Документи кандидата'
                          : 'Документы кандидата'}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-900">
                        <GraduationCap className="h-3.5 w-3.5 text-emerald-700" />
                        {lang === 'pl' ? 'Student <26:' : 'Студент <26:'}
                      </span>
                      {selectedCandidate.age !== null && selectedCandidate.age >= 26 ? (
                        <span className="rounded-lg border border-amber-900/15 bg-white/80 px-2 py-0.5 text-[11px] font-semibold text-[#6B4C8A]">
                          {lang === 'pl'
                            ? `Wiek ${selectedCandidate.age} (ulga nie przysługuje)`
                            : lang === 'ua'
                              ? `Вік ${selectedCandidate.age} (пільга не діє)`
                              : `Возраст ${selectedCandidate.age} (льгота не действует)`}
                        </span>
                      ) : (
                        <div className="inline-flex flex-wrap items-center gap-1">
                          {(
                            [
                              {
                                code: 'none' as const,
                                label: lang === 'pl' ? 'Nie' : lang === 'ua' ? 'Ні' : 'Нет',
                              },
                              {
                                code: 'poland' as const,
                                label: lang === 'pl' ? '🇵🇱 PL' : '🇵🇱 Польша',
                              },
                              {
                                code: 'abroad' as const,
                                label:
                                  lang === 'pl'
                                    ? '🌍 UA / zagr.'
                                    : lang === 'ua'
                                      ? '🌍 UA / загр.'
                                      : '🌍 UA / загр.',
                              },
                            ] as const
                          ).map((opt) => {
                            const active = draftStudentStudyLocation === opt.code;
                            return (
                              <button
                                key={opt.code}
                                type="button"
                                onClick={() => handleSelectDraftStudentLocation(opt.code)}
                                className={`rounded-lg border px-2 py-0.5 text-[11px] font-extrabold transition-colors ${
                                  active
                                    ? opt.code === 'none'
                                      ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                      : 'border-emerald-600 bg-emerald-600 text-white'
                                    : 'border-amber-900/20 bg-white text-[#5B3E82] hover:border-emerald-400'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                  {draftStudentStudyLocation === 'abroad' &&
                    (selectedCandidate.age === null || selectedCandidate.age < 26) && (
                      <p className="rounded-xl border border-emerald-300/80 bg-emerald-50/90 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-900">
                        {lang === 'pl'
                          ? '📄 Potrzebne zaświadczenie z uczelni + tłumaczenie (0% ZUS + PIT-0).'
                          : lang === 'ua'
                            ? '📄 Потрібна довідка з ВНЗ + переклад (0% ZUS + PIT-0).'
                            : '📄 Нужна справка из ВУЗа + перевод (0% ZUS + PIT-0).'}
                      </p>
                    )}
                  <div className="flex flex-wrap gap-1.5">
                    {CANDIDATE_DOCUMENT_OPTIONS.map((opt) => {
                      const active = draftDocumentFlags.includes(opt.code);
                      return (
                        <button
                          key={opt.code}
                          type="button"
                          onClick={() => handleToggleDraftDocumentFlag(opt.code)}
                          className={`rounded-xl border px-2.5 py-1 text-xs font-bold transition-colors ${
                            active
                              ? opt.code === 'no_passport'
                                ? 'border-amber-600 bg-amber-600 text-white'
                                : 'border-[#9333EA] bg-[#9333EA] text-white'
                              : 'border-amber-900/20 bg-white text-[#3B1F60] hover:border-[#9333EA]'
                          }`}
                        >
                          {opt.icon} {opt.shortLabel[lang]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Private Admin-Only Reputation / Reliability Tags */}
                <div className="space-y-2 rounded-2xl border border-amber-900/20 bg-[#FAF0D7]/90 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#2E1065]">
                      <ShieldAlert className="h-4 w-4 text-[#7E22CE]" />
                      <span>
                        {lang === 'pl'
                          ? 'Reputacja kandydata (tylko w CRM)'
                          : lang === 'ua'
                            ? 'Репутація кандидата (тільки в CRM)'
                            : 'Репутация кандидата (только в CRM)'}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/70 bg-amber-100/90 px-2 py-0.5 text-[10px] font-bold text-amber-950">
                      <Lock className="h-2.5 w-2.5" />
                      CRM
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {REPUTATION_TAGS.map((tag) => {
                      const active = draftReputationTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => handleToggleReputationTag(tag)}
                          className={`rounded-xl border px-2.5 py-1 text-xs font-extrabold transition-all ${
                            active
                              ? `${REPUTATION_TAG_STYLES[tag].active} shadow-xs`
                              : 'border-amber-900/20 bg-[#FFF8E6] text-[#5B3E82] hover:border-[#9333EA]'
                          }`}
                        >
                          {active ? '✓ ' : ''}
                          {getReputationLabel(tag, lang)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Private Commission / Payout & Employment Dates Editor */}
                <div className="space-y-3 rounded-2xl border border-amber-400/80 bg-amber-50/75 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-950">
                      <Wallet className="h-4 w-4 text-amber-700" />
                      <span>
                        {lang === 'ua'
                          ? 'Облік виплати та дат (тільки для вас)'
                          : lang === 'pl'
                            ? 'Rozliczenie i daty (tylko dla Ciebie)'
                            : 'Учёт выплаты и дат (только для вас)'}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/70 bg-amber-100/90 px-2 py-0.5 text-[10px] font-bold text-amber-950">
                      <Lock className="h-2.5 w-2.5" />
                      CRM
                    </span>
                  </div>

                  {!selectedCandidatePayout && draftStatus !== 'employed' ? (
                    <p className="rounded-xl border border-amber-300/70 bg-[#FAF0D7]/80 px-3 py-2.5 text-xs font-medium leading-relaxed text-[#4A2B73]">
                      {lang === 'pl'
                        ? 'Rozliczenie otworzy się po zmianie statusu kandydata na «Zatrudniony». Przy statusie «W trakcie», «Nowy» lub «Rezerwa» kandydat nie trafia do rozliczeń.'
                        : lang === 'ua'
                          ? 'Облік виплати відкриється після переведення кандидата в статус «Працевлаштований». Поки статус «У роботі», «Новий» або «Резерв», кандидат у «Виплати» не потрапляє.'
                          : 'Учёт выплаты откроется после перевода кандидата в статус «Трудоустроен». Пока статус «В работе», «Новый» или «Резерв», кандидат в «Выплаты» не попадает.'}
                    </p>
                  ) : (
                    <>
                      {selectedCandidatePayout && draftStatus !== 'employed' && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50/90 px-3 py-2 text-xs font-semibold text-rose-900">
                          <span>
                            {lang === 'pl'
                              ? 'Ten kandydat nie ma statusu «Zatrudniony», ale ma zapis rozliczenia.'
                              : lang === 'ua'
                                ? 'Кандидат ще не в статусі «Працевлаштований», але для нього вже створено запис у «Виплатах».'
                                : 'Кандидат ещё не в статусе «Трудоустроен», но для него уже есть запись в «Выплатах».'}
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeletePayout(selectedCandidatePayout.id);
                              onShowToast(
                                lang === 'pl'
                                  ? 'Rozliczenie usunięte'
                                  : lang === 'ua'
                                    ? 'Запис виплати видалено'
                                    : 'Запись выплаты удалена'
                              );
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-700 whitespace-nowrap"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>
                              {lang === 'pl'
                                ? 'Usuń z rozliczeń'
                                : lang === 'ua'
                                  ? 'Прибрати з виплат'
                                  : 'Убрать из выплат'}
                            </span>
                          </button>
                        </div>
                      )}

                  {/* Partner Recruiting Agency + Auto-Fill Directory Chips */}
                  <div className="space-y-1.5">
                    <label className="mb-1 flex items-center gap-1.5 text-[11px] font-bold text-amber-950">
                      <Building2 className="h-3.5 w-3.5 text-[#7E22CE]" />
                      <span>
                        {lang === 'ua'
                          ? 'Рекрутингове агентство (партнер)'
                          : lang === 'pl'
                            ? 'Agencja rekrutacyjna (partner)'
                            : 'Рекрутинговое агентство (партнёр)'}
                      </span>
                    </label>
                    <input
                      type="text"
                      list="candidate-payout-agencies"
                      maxLength={200}
                      value={draftPayoutAgency}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraftPayoutAgency(val);
                        const match = agencies.find(
                          (a) => a.name.trim().toLowerCase() === val.trim().toLowerCase()
                        );
                        if (match) applyAgencyToCandidatePayout(match);
                      }}
                      placeholder={
                        lang === 'pl'
                          ? 'Np. WorkService, Randstad...'
                          : 'Напр.: название партнёрского агентства...'
                      }
                      className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-1.5 text-xs font-semibold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                    />
                    <datalist id="candidate-payout-agencies">
                      {existingAgencies.map((ag) => (
                        <option key={ag} value={ag} />
                      ))}
                    </datalist>
                    {agencies.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {agencies.map((ag) => {
                          const active =
                            draftPayoutAgency.trim().toLowerCase() === ag.name.trim().toLowerCase();
                          return (
                            <button
                              key={ag.id}
                              type="button"
                              onClick={() => applyAgencyToCandidatePayout(ag)}
                              className={`rounded-lg border px-2 py-0.5 text-[10px] font-bold transition-colors ${
                                active
                                  ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                  : 'border-purple-300/80 bg-[#F3E8FF]/80 text-[#6B21A8] hover:border-[#9333EA]'
                              }`}
                            >
                              {ag.name}
                              {ag.defaultAmount > 0 ? ` · ${ag.defaultAmount}` : ''}
                              {ag.defaultPaymentTermDays > 0 ? `/${ag.defaultPaymentTermDays}д` : ''}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Guarantee / Work Stage Control */}
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-amber-950">
                      {lang === 'ua'
                        ? 'Контроль відпрацювання (гарантійний строк)'
                        : lang === 'pl'
                          ? 'Etap okresu gwarancyjnego'
                          : 'Контроль отработки (гарантийный срок)'}
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                      {PAYOUT_WORK_STAGES.map((st) => {
                        const active = draftPayoutWorkStage === st;
                        const label =
                          lang === 'ua'
                            ? {
                                departed: 'Виїхав',
                                started: 'На зміні',
                                completed: 'Відпрацював',
                                left_early: 'Поїхав раніше',
                              }[st]
                            : lang === 'pl'
                              ? {
                                  departed: 'Wyjechał',
                                  started: 'Na zmianie',
                                  completed: 'Przepracował',
                                  left_early: 'Wyjechał wcześnie',
                                }[st]
                              : {
                                  departed: 'Выехал',
                                  started: 'На смене',
                                  completed: 'Отработал',
                                  left_early: 'Уехал раньше',
                                }[st];
                        const activeStyle =
                          st === 'completed'
                            ? 'border-emerald-700 bg-emerald-700 text-white'
                            : st === 'left_early'
                              ? 'border-rose-600 bg-rose-600 text-white'
                              : st === 'started'
                                ? 'border-amber-600 bg-amber-600 text-white'
                                : 'border-[#9333EA] bg-[#9333EA] text-white';
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setDraftPayoutWorkStage(st)}
                            className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold transition-all ${
                              active
                                ? activeStyle
                                : 'border-amber-900/20 bg-[#FAF0D7] text-[#4A2B73] hover:border-[#9333EA]'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Amount + Currency + 400/500 presets */}
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="col-span-2">
                        <label className="mb-1 block text-[11px] font-bold text-amber-950">
                          {lang === 'ua'
                            ? 'Сума до виплати'
                            : lang === 'pl'
                              ? 'Kwota prowizji'
                              : 'Сумма к выплате'}
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          max="1000000"
                          value={draftPayoutAmount}
                          onChange={(e) => setDraftPayoutAmount(e.target.value)}
                          placeholder="400 / 500"
                          className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 font-mono text-xs font-bold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-bold text-amber-950">
                          {lang === 'ua' ? 'Валюта' : lang === 'pl' ? 'Waluta' : 'Валюта'}
                        </label>
                        <select
                          value={draftPayoutCurrency}
                          onChange={(e) => setDraftPayoutCurrency(e.target.value as PayoutCurrency)}
                          className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-2.5 py-2 font-mono text-xs font-bold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                        >
                          {PAYOUT_CURRENCIES.map((cur) => (
                            <option key={cur} value={cur}>
                              {cur}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[300, 400, 500, 600].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setDraftPayoutAmount(String(preset))}
                          className={`rounded-lg border px-2 py-0.5 font-mono text-[11px] font-bold transition-colors ${
                            draftPayoutAmount === String(preset)
                              ? 'border-[#9333EA] bg-[#9333EA] text-white'
                              : 'border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82] hover:border-[#9333EA]'
                          }`}
                        >
                          {preset} {draftPayoutCurrency}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Arrival & Employment Dates */}
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-amber-950">
                        {lang === 'ua'
                          ? 'Дата передачі / приходу'
                          : lang === 'pl'
                            ? 'Data przekazania / przyjazdu'
                            : 'Дата передачи / прихода'}
                      </label>
                      <input
                        type="date"
                        value={draftPayoutArrivalDate}
                        onChange={(e) => {
                          const nextArr = e.target.value;
                          setDraftPayoutArrivalDate(nextArr);
                          const computed = recalcCandidateDueDate(
                            draftPayoutEmploymentDate,
                            nextArr,
                            draftPayoutTermDays
                          );
                          if (computed) setDraftPayoutDueDate(computed);
                        }}
                        className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-1.5 font-mono text-xs font-semibold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-amber-950">
                        {lang === 'ua'
                          ? 'Дата виходу на роботу'
                          : lang === 'pl'
                            ? 'Data rozpoczęcia pracy'
                            : 'Дата выхода на работу'}
                      </label>
                      <input
                        type="date"
                        value={draftPayoutEmploymentDate}
                        onChange={(e) => {
                          const nextEmp = e.target.value;
                          setDraftPayoutEmploymentDate(nextEmp);
                          const computed = recalcCandidateDueDate(
                            nextEmp,
                            draftPayoutArrivalDate,
                            draftPayoutTermDays
                          );
                          if (computed) setDraftPayoutDueDate(computed);
                        }}
                        className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-1.5 font-mono text-xs font-semibold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Payment Term (14 / 30 days) & Auto-calculated Due Date */}
                  <div className="space-y-2 rounded-xl border border-purple-200/80 bg-[#F3E8FF]/45 p-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[11px] font-extrabold text-[#2E1065]">
                        {lang === 'ua'
                          ? 'Термін оплати від агентства'
                          : lang === 'pl'
                            ? 'Termin płatności od agencji'
                            : 'Срок оплаты от агентства'}
                      </span>
                      <div className="flex flex-wrap items-center gap-1">
                        {[7, 14, 30, 45].map((days) => (
                          <button
                            key={days}
                            type="button"
                            onClick={() => {
                              const nextTerm = String(days);
                              setDraftPayoutTermDays(nextTerm);
                              const computed = recalcCandidateDueDate(
                                draftPayoutEmploymentDate,
                                draftPayoutArrivalDate,
                                nextTerm
                              );
                              if (computed) setDraftPayoutDueDate(computed);
                            }}
                            className={`rounded-lg border px-2 py-0.5 font-mono text-[11px] font-bold transition-colors ${
                              draftPayoutTermDays === String(days)
                                ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                : 'border-purple-300/80 bg-[#FAF0D7] text-[#5B3E82] hover:border-[#9333EA]'
                            }`}
                          >
                            {days} {lang === 'pl' ? 'dni' : 'дн.'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[10px] font-bold text-[#6B4C8A]">
                          {lang === 'ua'
                            ? 'Через скільки днів'
                            : lang === 'pl'
                              ? 'Liczba dni'
                              : 'Через сколько дней'}
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="365"
                          value={draftPayoutTermDays}
                          onChange={(e) => {
                            const nextTerm = e.target.value;
                            setDraftPayoutTermDays(nextTerm);
                            const computed = recalcCandidateDueDate(
                              draftPayoutEmploymentDate,
                              draftPayoutArrivalDate,
                              nextTerm
                            );
                            if (computed) setDraftPayoutDueDate(computed);
                          }}
                          placeholder="14 / 30"
                          className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-1.5 font-mono text-xs font-bold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 flex items-center justify-between text-[10px] font-bold text-[#6B4C8A]">
                          <span>
                            {lang === 'ua'
                              ? 'Очікувана дата оплати'
                              : lang === 'pl'
                                ? 'Termin płatności'
                                : 'Ожидаемая дата оплаты'}
                          </span>
                          {!draftPayoutIsPaid && draftPayoutDueDate && (() => {
                            const daysLeft = getExpiryInfo(draftPayoutDueDate).daysRemaining;
                            if (daysLeft === null) return null;
                            const badgeStyle =
                              daysLeft < 0
                                ? 'text-rose-700'
                                : daysLeft === 0
                                  ? 'text-amber-800'
                                  : 'text-[#7E22CE]';
                            const label =
                              daysLeft < 0
                                ? lang === 'pl'
                                  ? `-${Math.abs(daysLeft)}d`
                                  : `просроч. ${Math.abs(daysLeft)}д`
                                : daysLeft === 0
                                  ? lang === 'pl'
                                    ? 'dziś!'
                                    : 'сегодня!'
                                  : `${daysLeft}д`;
                            return <span className={`font-mono font-extrabold ${badgeStyle}`}>{label}</span>;
                          })()}
                        </label>
                        <input
                          type="date"
                          value={draftPayoutDueDate}
                          onChange={(e) => setDraftPayoutDueDate(e.target.value)}
                          className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-1.5 font-mono text-xs font-bold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Paid / Unpaid toggle */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setDraftPayoutIsPaid(false)}
                      className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all ${
                        !draftPayoutIsPaid
                          ? 'border-amber-500 bg-amber-200/90 text-amber-950'
                          : 'border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82]'
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      <span>
                        {lang === 'ua'
                          ? 'Не оплачено'
                          : lang === 'pl'
                            ? 'Nieopłacone'
                            : 'Не оплачено'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftPayoutIsPaid(true);
                        if (!draftPayoutPaidDate) setDraftPayoutPaidDate(getTodayIsoLocal());
                      }}
                      className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all ${
                        draftPayoutIsPaid
                          ? 'border-emerald-500 bg-emerald-100 text-emerald-950'
                          : 'border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82]'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>
                        {lang === 'ua'
                          ? 'Оплачено'
                          : lang === 'pl'
                            ? 'Opłacone'
                            : 'Оплачено'}
                      </span>
                    </button>
                  </div>

                  {draftPayoutIsPaid && (
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-emerald-900">
                        {lang === 'ua'
                          ? 'Дата фактичної оплати'
                          : lang === 'pl'
                            ? 'Data faktycznej wpłaty'
                            : 'Дата фактической оплаты'}
                      </label>
                      <input
                        type="date"
                        value={draftPayoutPaidDate}
                        onChange={(e) => setDraftPayoutPaidDate(e.target.value)}
                        className="w-full rounded-xl border border-emerald-400/70 bg-emerald-50 px-3 py-1.5 font-mono text-xs font-semibold text-emerald-950 focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-amber-950">
                        {lang === 'ua'
                          ? 'Завод / обʼєкт'
                          : lang === 'pl'
                            ? 'Zakład / obiekt'
                            : 'Завод / объект'}
                      </label>
                      <input
                        type="text"
                        maxLength={200}
                        value={draftPayoutFactory}
                        onChange={(e) => setDraftPayoutFactory(e.target.value)}
                        placeholder={lang === 'pl' ? 'Nazwa zakładu...' : 'Название завода...'}
                        className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-1.5 text-xs font-semibold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-amber-950">
                        {lang === 'ua'
                          ? 'Коментар по оплаті'
                          : lang === 'pl'
                            ? 'Uwagi do płatności'
                            : 'Комментарий по оплате'}
                      </label>
                      <input
                        type="text"
                        maxLength={1000}
                        value={draftPayoutNote}
                        onChange={(e) => setDraftPayoutNote(e.target.value)}
                        placeholder={
                          lang === 'pl' ? 'Np. po 14 dniach pracy...' : 'Напр.: после отработки 14 дней...'
                        }
                        className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-1.5 text-xs text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                      />
                    </div>
                  </div>

                  {selectedCandidatePayout && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={async () => {
                          await onDeletePayout(selectedCandidatePayout.id);
                          onShowToast(
                            lang === 'pl'
                              ? 'Rozliczenie usunięte'
                              : lang === 'ua'
                                ? 'Запис виплати видалено'
                                : 'Запись выплаты удалена'
                          );
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 hover:underline"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>
                          {lang === 'pl'
                            ? 'Usuń wpis rozliczenia'
                            : lang === 'ua'
                              ? 'Видалити запис виплати'
                              : 'Удалить запись выплаты'}
                        </span>
                      </button>
                    </div>
                  )}
                    </>
                  )}
                </div>

                {/* Next Call / Follow-Up Reminder Scheduling */}
                <div className="rounded-2xl border border-purple-200/90 bg-[#F8F4FF] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-[#2E1065]">
                    <span className="inline-flex items-center gap-2">
                      <PhoneCall className="h-4 w-4 text-[#9333EA]" />
                      <span>{ct.nextCallSection}</span>
                    </span>
                    {draftNextCallDate && (
                      <span className="rounded-md bg-purple-100 px-2 py-0.5 font-mono text-[11px] font-bold text-[#6B21A8]">
                        {formatShortDate(draftNextCallDate, lang)}
                      </span>
                    )}
                  </div>

                  {/* Quick 1-click follow-up date presets (instant save) */}
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {[
                      {
                        days: 0,
                        label: lang === 'pl' ? 'Dziś' : lang === 'ua' ? 'Сьогодні' : 'Сегодня',
                      },
                      {
                        days: 1,
                        label: lang === 'pl' ? 'Jutro' : lang === 'ua' ? 'Завтра' : 'Завтра',
                      },
                      {
                        days: 3,
                        label: lang === 'pl' ? '+3 dni' : lang === 'ua' ? '+3 дні' : '+3 дня',
                      },
                      {
                        days: 7,
                        label: lang === 'pl' ? '+7 dni' : lang === 'ua' ? '+7 днів' : '+7 дней',
                      },
                      {
                        days: 14,
                        label: lang === 'pl' ? '+14 dni' : lang === 'ua' ? '+14 днів' : '+14 дней',
                      },
                    ].map((preset) => {
                      const todayIso = new Date().toISOString().slice(0, 10);
                      const targetDate = addDaysToIsoDate(todayIso, preset.days);
                      const isActive = draftNextCallDate === targetDate;
                      return (
                        <button
                          key={preset.days}
                          type="button"
                          onClick={() => {
                            setDraftNextCallDate(targetDate);
                            if (selectedCandidate) {
                              onUpdateCandidate({
                                ...selectedCandidate,
                                status: draftStatus,
                                recruiterNotes: draftNotes,
                                reputationTags: draftReputationTags,
                                citizenship: draftCitizenship,
                                citizenshipOther:
                                  draftCitizenship === 'OTHER'
                                    ? draftCitizenshipOther.trim().slice(0, 80)
                                    : '',
                                documentExpiryDate: draftExpiryDate,
                                documentExpiryType: draftExpiryType,
                                nextCallDate: targetDate,
                                contactLogs: draftContactLogs,
                              });
                              onShowToast(
                                lang === 'pl'
                                  ? `Przypomnienie ustawione na ${formatShortDate(targetDate, lang)}`
                                  : lang === 'ua'
                                    ? `Нагадування поставлено на ${formatShortDate(targetDate, lang)}`
                                    : `Напоминание поставлено на ${formatShortDate(targetDate, lang)}`
                              );
                            }
                          }}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                            isActive
                              ? 'border-[#9333EA] bg-[#9333EA] text-white'
                              : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:border-[#9333EA] hover:bg-[#F3E8FF]'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-2.5 flex items-center gap-2">
                    <input
                      type="date"
                      aria-label={ct.nextCallDate}
                      value={draftNextCallDate}
                      onChange={(e) => setDraftNextCallDate(e.target.value)}
                      className="flex-1 rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 font-mono text-xs font-semibold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                    />
                    {draftNextCallDate && (
                      <button
                        type="button"
                        onClick={() => {
                          setDraftNextCallDate('');
                          if (selectedCandidate) {
                            onUpdateCandidate({
                              ...selectedCandidate,
                              status: draftStatus,
                              recruiterNotes: draftNotes,
                              reputationTags: draftReputationTags,
                              citizenship: draftCitizenship,
                              citizenshipOther:
                                draftCitizenship === 'OTHER'
                                  ? draftCitizenshipOther.trim().slice(0, 80)
                                  : '',
                              documentExpiryDate: draftExpiryDate,
                              documentExpiryType: draftExpiryType,
                              nextCallDate: '',
                              contactLogs: draftContactLogs,
                            });
                          }
                        }}
                        title={lang === 'pl' ? 'Wyczyść datę' : lang === 'ua' ? 'Очистити дату' : 'Очистить дату'}
                        className="rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 text-xs font-semibold text-[#6B4C8A] hover:bg-[#F3E8FF]"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>

                {/* Document Expiry Reminder Editor */}
                <div className="space-y-3 rounded-2xl border border-purple-200/90 bg-[#F8F4FF] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#2E1065]">
                      {ct.docExpirySection}
                    </span>
                    {renderExpiryBadge(draftExpiryDate)}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#5B3E82]">
                        {ct.docExpiryType}
                      </label>
                      <select
                        value={draftExpiryType}
                        onChange={(e) => setDraftExpiryType(e.target.value as DocumentExpiryType)}
                        className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 text-xs font-semibold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                      >
                        {DOC_EXPIRY_TYPES.map((dt) => (
                          <option key={dt} value={dt}>
                            {dict.documentExpiryTypes[dt]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#5B3E82]">
                        {ct.docExpiryDate}
                      </label>
                      <input
                        type="date"
                        value={draftExpiryDate}
                        onChange={(e) => setDraftExpiryDate(e.target.value)}
                        className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 font-mono text-xs font-semibold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Contact History Timeline */}
                <div className="space-y-3 rounded-2xl border border-amber-900/20 bg-[#F3E4BE]/85 p-4">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-[#2E1065]">
                    <History className="h-4 w-4 text-[#9333EA]" />
                    <span>{ct.contactHistoryTitle}</span>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <select
                      value={newLogChannel}
                      onChange={(e) => setNewLogChannel(e.target.value as ContactLogChannel)}
                      className="rounded-xl border border-purple-200 bg-[#F8F4FF] px-3 py-2 text-xs font-bold text-[#2E1065] focus:border-[#9333EA] focus:outline-none"
                    >
                      {CONTACT_CHANNELS.map((ch) => (
                        <option key={ch} value={ch}>
                          {dict.contactChannels[ch]}
                        </option>
                      ))}
                    </select>

                    <input
                      type="text"
                      maxLength={500}
                      value={newLogText}
                      onChange={(e) => setNewLogText(e.target.value)}
                      placeholder={ct.addLogPlaceholder}
                      className="flex-1 rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 text-xs text-[#2E1065] placeholder:text-[#8E73B0] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                    />

                    <button
                      type="button"
                      onClick={handleAddContactLog}
                      className="inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1 rounded-xl bg-[#9333EA] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#7E22CE]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{ct.addLogButton}</span>
                    </button>
                  </div>

                  {draftContactLogs.length === 0 ? (
                    <p className="text-xs text-[#8E73B0]">{ct.contactHistoryEmpty}</p>
                  ) : (
                    <div className="max-h-48 space-y-2 overflow-y-auto pt-1">
                      {draftContactLogs.map((entry) => (
                        <div
                          key={entry.id}
                          className="rounded-xl border border-purple-100 bg-[#F8F4FF]/80 px-3 py-2 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#7E22CE]">
                            <span>{dict.contactChannels[entry.channel]}</span>
                            <span className="font-mono text-[#8E73B0] tabular-nums">
                              {formatShortDate(entry.date, lang)}
                            </span>
                          </div>
                          <p className="mt-1 leading-relaxed text-[#2E1065]">{entry.text}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Recruiter Private Notes */}
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                    {ct.recruiterNotes}
                  </label>
                  <textarea
                    rows={3}
                    maxLength={3000}
                    value={draftNotes}
                    onChange={(e) => setDraftNotes(e.target.value)}
                    placeholder={ct.recruiterNotesPlaceholder}
                    className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3.5 py-2.5 text-sm text-[#2E1065] placeholder:text-[#8E73B0] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none focus:ring-2 focus:ring-[#E9D5FF]"
                  />
                </div>

                {/* Full Candidate Dossier */}
                <div className="space-y-3 border-t border-purple-200/80 pt-4 text-sm">
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-[#6B4C8A]">{ct.appliedFor}</span>
                      <p className="mt-0.5 font-bold text-[#2E1065]">
                        {selectedCandidate.vacancyTitleSnapshot || ct.generalBase}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#6B4C8A]">{dict.form.currentCity}</span>
                      <p className="mt-0.5 font-bold text-[#2E1065]">
                        {selectedCandidate.currentCity || '—'}
                      </p>
                    </div>
                    <div className="col-span-2">
                      <span className="text-[#6B4C8A]">{dict.form.sphere}</span>
                      <p className="mt-0.5 font-bold text-[#7E22CE]">
                        {formatCandidateSpheres(selectedCandidate, categories, lang)}
                      </p>
                    </div>
                    {selectedCandidate.applicantType && (
                      <div>
                        <span className="text-[#6B4C8A]">
                          {lang === 'ua' ? 'Хто шукає' : lang === 'pl' ? 'Kto szuka' : 'Кто ищет'}
                        </span>
                        <p className="mt-0.5 font-bold text-[#2E1065]">
                          {formatApplicantTypeLabel(selectedCandidate.applicantType, lang)}
                        </p>
                      </div>
                    )}
                    {(selectedCandidate.currentLocation || selectedCandidate.startUrgency) && (
                      <div>
                        <span className="text-[#6B4C8A]">
                          {lang === 'ua'
                            ? 'Локація та вихід'
                            : lang === 'pl'
                              ? 'Lokalizacja i start'
                              : 'Где сейчас и выход'}
                        </span>
                        <p className="mt-0.5 font-bold text-[#2E1065]">
                          {[
                            formatCurrentLocationLabel(selectedCandidate.currentLocation, lang),
                            formatStartUrgencyLabel(selectedCandidate.startUrgency, lang),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                    )}
                    {selectedCandidate.relocationReadiness && (
                      <div>
                        <span className="text-[#6B4C8A]">
                          {lang === 'ua' ? 'Переїзд' : lang === 'pl' ? 'Przeprowadzka' : 'Переезд'}
                        </span>
                        <p className="mt-0.5 font-bold text-[#2E1065]">
                          {formatRelocationLabel(
                            selectedCandidate.relocationReadiness,
                            selectedCandidate.preferredCountries,
                            lang
                          )}
                        </p>
                      </div>
                    )}
                    {formatWorkConditionsSummary(selectedCandidate, lang) && (
                      <div>
                        <span className="text-[#6B4C8A]">
                          {lang === 'ua'
                            ? 'Зміни, години, цех'
                            : lang === 'pl'
                              ? 'Zmiany, godziny, warunki'
                              : 'Смены, часы, цех'}
                        </span>
                        <p className="mt-0.5 font-bold text-[#2E1065]">
                          {formatWorkConditionsSummary(selectedCandidate, lang)}
                        </p>
                      </div>
                    )}
                    <div>
                      <span className="text-[#6B4C8A]">{dict.form.documentStatus}</span>
                      <p className="mt-0.5 font-bold text-[#2E1065]">
                        {formatCandidateDocuments(
                          {
                            ...selectedCandidate,
                            documentFlags: draftDocumentFlags,
                            documentStatus: derivePrimaryDocumentStatus(draftDocumentFlags),
                          },
                          lang,
                          dict.documentStatuses
                        )}
                      </p>
                      {draftIsStudentUnder26 &&
                        (selectedCandidate.age === null || selectedCandidate.age < 26) && (
                          <span className="mt-1 inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-emerald-800">
                            <GraduationCap className="h-3 w-3" />
                            {formatStudentStatusBadge(
                              {
                                age: selectedCandidate.age,
                                isStudentUnder26: draftIsStudentUnder26,
                                studentStudyLocation: draftStudentStudyLocation,
                              },
                              lang
                            )}{' '}
                            (0% ZUS + PIT-0)
                          </span>
                        )}
                    </div>
                    <div>
                      <span className="text-[#6B4C8A]">{dict.form.polishLevel}</span>
                      <p className="mt-0.5 font-bold text-[#2E1065]">
                        {dict.polishLevels[selectedCandidate.polishLevel]}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#6B4C8A]">{dict.form.sanepid}</span>
                      <p className="mt-0.5 font-bold text-[#2E1065]">
                        {dict.sanepidStatuses[selectedCandidate.sanepid]}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#6B4C8A]">{dict.form.needsHousing}</span>
                      <p className="mt-0.5 font-bold text-[#2E1065]">
                        {selectedCandidate.needsHousing ? dict.form.yes : dict.form.no}
                      </p>
                    </div>
                    <div className="col-span-2">
                      <span className="text-[#6B4C8A]">{dict.form.hasDriverLicense}</span>
                      <p className="mt-0.5 font-bold text-[#2E1065]">
                        {selectedCandidate.hasDriverLicense
                          ? `${selectedCandidate.driverCategories.join(', ') || dict.form.yes}${
                              selectedCandidate.hasOwnCar ? ` · ${ct.ownCarYes}` : ''
                            }`
                          : dict.form.no}
                      </p>
                    </div>
                  </div>

                  {selectedCandidate.experience && (
                    <div className="rounded-xl bg-[#F8F4FF] p-3.5 text-xs">
                      <span className="font-bold text-[#6B4C8A]">{ct.experienceLabel}</span>
                      <p className="mt-1 leading-relaxed text-[#2E1065]">
                        {selectedCandidate.experience}
                      </p>
                    </div>
                  )}

                  {selectedCandidate.comment && (
                    <div className="rounded-xl bg-[#F8F4FF] p-3.5 text-xs">
                      <span className="font-bold text-[#6B4C8A]">{ct.commentLabel}</span>
                      <p className="mt-1 leading-relaxed text-[#2E1065]">
                        {selectedCandidate.comment}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Drawer Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-amber-900/20 bg-[#EFE1B8]/90 px-6 py-4">
                {confirmDelete ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteCandidate(selectedCandidate.id);
                        setSelectedId(null);
                      }}
                      className="rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white"
                    >
                      {ct.deleteCandidate}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="rounded-xl border border-purple-200 px-3 py-2 text-xs font-semibold text-[#5B3E82]"
                    >
                      {dict.admin.vacanciesTab.cancel}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{ct.deleteCandidate}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleSaveSelected}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-5 py-2 text-sm font-bold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#9333EA]"
                >
                  <Save className="h-4 w-4" />
                  <span>{ct.saveChanges}</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Manual Candidate Creation Modal */}
      <AnimatePresence>
        {createOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setCreateOpen(false)}
              className="fixed inset-0 bg-[#2E1065]/45 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 14 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="glass-panel-strong relative z-10 flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl"
            >
              <div className="flex items-center justify-between border-b border-amber-900/15 px-6 py-4">
                <div className="flex items-center gap-2">
                  <UserPlus className="h-5 w-5 text-[#9333EA]" />
                  <h2 className="font-sans text-lg font-extrabold text-[#2E1065]">
                    {lang === 'pl'
                      ? 'Dodaj kandydata ręcznie'
                      : lang === 'ua'
                        ? 'Додати кандидата вручну'
                        : 'Добавить кандидата вручную'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82] hover:bg-[#F3E8FF]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleManualCreateSubmit} className="flex flex-1 flex-col overflow-hidden">
                <div className="space-y-3.5 overflow-y-auto p-6">
                  {manualError && (
                    <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">
                      {manualError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                        {dict.form.fullName} *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={150}
                        value={manualName}
                        onChange={(e) => setManualName(e.target.value)}
                        placeholder={dict.form.fullNamePlaceholder}
                        className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 text-sm text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                        {dict.form.phone} *
                      </label>
                      <input
                        type="tel"
                        required
                        maxLength={40}
                        value={manualPhone}
                        onChange={(e) => setManualPhone(e.target.value)}
                        placeholder="+48 500 000 000"
                        className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 font-mono text-sm text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                      />
                    </div>
                  </div>

                  {manualPhoneDuplicates.length > 0 && (
                    <div className="space-y-1.5 rounded-xl border border-amber-500/80 bg-amber-50 p-3 text-xs">
                      <div className="flex items-center gap-1.5 font-extrabold text-amber-950">
                        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
                        <span>
                          {lang === 'pl'
                            ? 'Ten numer telefonu już istnieje w bazie!'
                            : lang === 'ua'
                              ? 'Цей номер телефону вже є в базі!'
                              : 'Этот номер телефона уже есть в базе!'}
                        </span>
                      </div>
                      {manualPhoneDuplicates.slice(0, 3).map((dup) => (
                        <div
                          key={dup.id}
                          className="flex items-start justify-between gap-2 rounded-lg border border-amber-300 bg-[#FAF0D7] px-2.5 py-2"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[#2E1065]">
                              <span>{dup.fullName}</span>
                              <span>· {dict.candidateStatuses[dup.status]} ·</span>
                              <span className="font-mono text-[11px] text-[#6B4C8A]">
                                {formatShortDate(dup.createdAt, lang)}
                              </span>
                              {(dup.reputationTags || []).map((tag) => (
                                <span
                                  key={tag}
                                  className={`rounded border px-1.5 py-0.2 text-[10px] font-extrabold ${REPUTATION_TAG_STYLES[tag].badge}`}
                                >
                                  {getReputationLabel(tag, lang)}
                                </span>
                              ))}
                            </div>
                            {dup.recruiterNotes && (
                              <p className="line-clamp-2 text-[11px] text-[#5B3E82]">
                                {dup.recruiterNotes}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setCreateOpen(false);
                              setSelectedId(dup.id);
                            }}
                            className="shrink-0 rounded-lg bg-[#7E22CE] px-2 py-0.5 text-[11px] font-bold text-white hover:bg-[#6B21A8]"
                          >
                            {lang === 'pl' ? 'Otwórz' : lang === 'ua' ? 'Відкрити' : 'Открыть'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                        Telegram (@username)
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={manualTelegram}
                        onChange={(e) => setManualTelegram(e.target.value)}
                        placeholder="@username"
                        className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 text-sm text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                        {dict.form.currentCity}
                      </label>
                      <input
                        type="text"
                        maxLength={100}
                        value={manualCity}
                        onChange={(e) => setManualCity(e.target.value)}
                        placeholder="Warszawa / Kraków"
                        className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 text-sm text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                        {dict.form.sphere}
                      </label>
                      <select
                        value={manualCategoryId}
                        onChange={(e) => setManualCategoryId(e.target.value)}
                        className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 text-xs font-semibold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                      >
                        {categories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {pickLocalized(cat.name, lang)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                        {ct.appliedFor}
                      </label>
                      <select
                        value={manualVacancyId}
                        onChange={(e) => setManualVacancyId(e.target.value)}
                        className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 text-xs font-semibold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                      >
                        <option value="">{ct.generalBase}</option>
                        {vacancies.map((v) => (
                          <option key={v.id} value={v.id}>
                            {pickLocalized(v.title, lang)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                        {dict.form.documentStatus}
                      </label>
                      <select
                        value={manualDocStatus}
                        onChange={(e) => setManualDocStatus(e.target.value as DocumentStatus)}
                        className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 text-xs font-semibold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                      >
                        {DOC_STATUSES.map((ds) => (
                          <option key={ds} value={ds}>
                            {dict.documentStatuses[ds]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                        {dict.form.polishLevel}
                      </label>
                      <select
                        value={manualPolish}
                        onChange={(e) => setManualPolish(e.target.value as PolishLevel)}
                        className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 text-xs font-semibold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                      >
                        {POLISH_LEVELS.map((pl) => (
                          <option key={pl} value={pl}>
                            {dict.polishLevels[pl]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <span className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                      {lang === 'pl'
                        ? 'Obywatelstwo (kraj)'
                        : lang === 'ua'
                          ? 'Громадянство (країна)'
                          : 'Гражданство (страна)'}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {CITIZENSHIP_OPTIONS.map((opt) => {
                        const active = manualCitizenship === opt.code;
                        return (
                          <button
                            key={opt.code}
                            type="button"
                            onClick={() =>
                              setManualCitizenship((prev) => (prev === opt.code ? '' : opt.code))
                            }
                            className={`rounded-xl border px-2.5 py-1 text-xs font-bold transition-colors ${
                              active
                                ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:border-[#9333EA]'
                            }`}
                          >
                            {opt.flag} {opt.label[lang]}
                          </button>
                        );
                      })}
                    </div>
                    {manualCitizenship === 'OTHER' && (
                      <input
                        type="text"
                        maxLength={80}
                        value={manualCitizenshipOther}
                        onChange={(e) => setManualCitizenshipOther(e.target.value)}
                        placeholder={
                          lang === 'pl'
                            ? 'Wpisz kraj...'
                            : lang === 'ua'
                              ? 'Вкажіть країну...'
                              : 'Укажите страну...'
                        }
                        className="mt-2 w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 text-sm text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                      />
                    )}
                  </div>

                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#2E1065]">
                    <input
                      type="checkbox"
                      checked={manualNeedsHousing}
                      onChange={(e) => setManualNeedsHousing(e.target.checked)}
                      className="h-4 w-4 accent-[#9333EA]"
                    />
                    <span>{dict.form.needsHousing}</span>
                  </label>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                      {ct.recruiterNotes}
                    </label>
                    <textarea
                      rows={2}
                      maxLength={3000}
                      value={manualNotes}
                      onChange={(e) => setManualNotes(e.target.value)}
                      placeholder={ct.recruiterNotesPlaceholder}
                      className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 text-sm text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 border-t border-amber-900/15 bg-[#EFE1B8]/90 px-6 py-4">
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    className="min-h-[40px] rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-4 py-2 text-xs font-bold text-[#5B3E82]"
                  >
                    {dict.admin.vacanciesTab.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={creatingManual}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-5 py-2 text-xs font-bold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#9333EA] disabled:opacity-60"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{dict.admin.vacanciesTab.save}</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Smart Vacancy Picker Modal for Incoming Candidate */}
      <VacancyMatchModal
        candidate={matchingCandidate}
        vacancies={vacancies}
        vacancyNotes={vacancyNotes}
        cities={cities}
        categories={categories}
        lang={lang}
        onClose={() => setMatchingCandidateId(null)}
        onShowToast={onShowToast}
        onUpdateCandidate={onUpdateCandidate}
      />
    </div>
  );
}
