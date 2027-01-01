import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Archive,
  Building2,
  Calendar,
  Check,
  ClipboardList,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  Languages,
  Layers,
  Link2,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Share2,
  Sparkles,
  Stethoscope,
  Trash2,
  UserCheck,
  Wand2,
  X,
} from 'lucide-react';
import { auth } from '../../firebase';
import { pickLocalized, translations } from '../../i18n/translations';
import {
  Candidate,
  Category,
  CitizenshipCode,
  City,
  CountryCode,
  DriverCategory,
  Language,
  LocalizedText,
  PartnerAgency,
  Vacancy,
  VacancyLocationRequirement,
  VacancyPolishRequirement,
  VacancyPrivateNote,
  VacancyShiftType,
  VacancyStatus,
  VacancyTag,
  VacancyTemperatureType,
  VacancyWorkHours,
} from '../../types';
import {
  DEFAULT_CITIES,
  EUROPEAN_COUNTRIES,
  getCityCountryCode,
  getCountryByCode,
} from '../../services/storageService';
import { translateVacancyFields } from '../../services/translationService';
import {
  CITIZENSHIP_OPTIONS,
  formatAcceptedCitizenships,
} from '../../utils/citizenship';
import { formatDayMonth, formatSpotsLeft } from '../../utils/dateUtils';
import {
  CATALOG_COMPANY_PRESETS,
  extractCompanyFromNote,
  findMatchingAgency,
} from '../../utils/handoverTemplates';
import { getPublicSiteBaseUrl } from '../../utils/leadSource';
import { buildVacancyDirectUrl } from '../../utils/postGenerator';
import { matchCandidatesForVacancy, ReserveMatchModal } from './ReserveMatchModal';
import { SocialPostModal } from './SocialPostModal';
import {
  GOOGLE_SHEET_URL_STORAGE_KEY,
  VacancyBulkImportModal,
} from './VacancyBulkImportModal';
import { VacancyHandoverModal } from './VacancyHandoverModal';
import { VacancyPickBundleModal } from './VacancyPickBundleModal';
import { parseVacancyFromMessageText } from '../../utils/vacancyTableImporter';

interface VacanciesTabProps {
  lang: Language;
  vacancies: Vacancy[];
  candidates: Candidate[];
  vacancyNotes: Record<string, VacancyPrivateNote>;
  agencies: PartnerAgency[];
  handoverIntro?: string;
  cities: City[];
  categories: Category[];
  autoOpenCreate?: boolean;
  onConsumeAutoOpenCreate?: () => void;
  initialEditVacancyId?: string | null;
  onClearInitialEditVacancy?: () => void;
  onSaveVacancy: (
    vacancy: Vacancy,
    privateNote?: {
      factoryName: string;
      note: string;
      maxAgeLimit?: number | null;
      agencyName?: string;
    },
    options?: { silent?: boolean }
  ) => Promise<void> | void;
  onSaveVacancyNote: (
    vacancyId: string,
    factoryName: string,
    note: string,
    maxAgeLimit?: number | null,
    agencyName?: string
  ) => void;
  onSaveAgency: (agency: PartnerAgency) => Promise<void> | void;
  onSaveCities: (cities: City[]) => Promise<void> | void;
  onDuplicateVacancy: (vacancy: Vacancy) => void;
  onToggleArchive: (vacancyId: string) => void;
  onRefreshVacancy?: (vacancyId: string, nextArrivalDate?: string) => void;
  onDeleteVacancy: (vacancyId: string) => void;
  onOpenCandidate: (candidateId: string) => void;
  onShowToast: (msg: string) => void;
}

const ALL_TAGS: VacancyTag[] = [
  'housing',
  'noExperience',
  'forMen',
  'forWomen',
  'forCouples',
  'urgent',
];
const ALL_DRIVER_CATS: DriverCategory[] = ['B', 'C', 'C+E', 'D', 'UDT'];
const AGE_LIMIT_PRESETS = [45, 50, 55, 60];
const CRM_PICK_STORAGE_KEY = 'helpwork_crm_picked_vacancies_v1';

function emptyLocalized(): LocalizedText {
  return { ru: '', ua: '', pl: '' };
}

function renderNoteWithSafeLinks(text: string): React.ReactNode {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return parts.map((part, idx) => {
    if (/^https?:\/\/[^\s]+$/i.test(part)) {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-0.5 font-bold text-[#7E22CE] underline decoration-purple-400 underline-offset-2 hover:text-[#2E1065]"
        >
          <span>{part}</span>
          <ExternalLink className="h-3 w-3 shrink-0" />
        </a>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function VacanciesTab({
  lang,
  vacancies,
  candidates,
  vacancyNotes,
  agencies,
  handoverIntro,
  cities,
  categories,
  autoOpenCreate,
  onConsumeAutoOpenCreate,
  initialEditVacancyId,
  onClearInitialEditVacancy,
  onSaveVacancy,
  onSaveVacancyNote,
  onSaveAgency,
  onSaveCities,
  onDuplicateVacancy,
  onToggleArchive,
  onRefreshVacancy,
  onDeleteVacancy,
  onOpenCandidate,
  onShowToast,
}: VacanciesTabProps) {
  const dict = translations[lang];
  const vt = dict.admin.vacanciesTab;

  const [search, setSearch] = useState('');
  const [countryFilter, setCountryFilter] = useState<'' | CountryCode>('');
  const [cityFilter, setCityFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [audienceFilter, setAudienceFilter] = useState<'' | 'forWomen' | 'forMen' | 'forCouples'>('');
  const [onlyPickedFilter, setOnlyPickedFilter] = useState(false);
  const [citizenshipFilter, setCitizenshipFilter] = useState<'' | CitizenshipCode | 'UNSPECIFIED'>('');
  const [statusFilter, setStatusFilter] = useState<'all' | VacancyStatus>('all');
  const [factoryFilter, setFactoryFilter] = useState('');
  const [candidateAgeFilter, setCandidateAgeFilter] = useState('');
  const [withAgeLimitOnly, setWithAgeLimitOnly] = useState(false);
  const [sortMode, setSortMode] = useState<'newest' | 'sanepid_first' | 'no_sanepid_first' | 'city_asc'>('newest');
  const CRM_PAGE_SIZE = 25;
  const [visibleLimit, setVisibleLimit] = useState(CRM_PAGE_SIZE);
  const [postVacancy, setPostVacancy] = useState<Vacancy | null>(null);
  const [matchVacancy, setMatchVacancy] = useState<Vacancy | null>(null);
  const [handoverVacancy, setHandoverVacancy] = useState<Vacancy | null>(null);
  const [bulkImportOpen, setBulkImportOpen] = useState(false);
  const [bulkAutoSyncGoogle, setBulkAutoSyncGoogle] = useState(false);
  const [savedGoogleSheetUrl, setSavedGoogleSheetUrl] = useState<string>(() => {
    try {
      return (window.localStorage.getItem(GOOGLE_SHEET_URL_STORAGE_KEY) || '').trim();
    } catch {
      return '';
    }
  });
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);

  // Quick inline private note editor state (right on a CRM vacancy row)
  const [inlineNoteVacancyId, setInlineNoteVacancyId] = useState<string | null>(null);
  const [inlineFactoryDraft, setInlineFactoryDraft] = useState('');
  const [inlineAgencyDraft, setInlineAgencyDraft] = useState('');
  const [inlineNoteDraft, setInlineNoteDraft] = useState('');
  const [inlineMaxAgeDraft, setInlineMaxAgeDraft] = useState('');

  // Cumulative vacancy collection builder state (persisted in localStorage so filter changes never wipe picks)
  const [pickedVacancyIds, setPickedVacancyIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(CRM_PICK_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.ids)) {
        return parsed.ids.filter((x: unknown): x is string => typeof x === 'string').slice(0, 15);
      }
      return [];
    } catch {
      return [];
    }
  });
  const [pickedForName, setPickedForName] = useState(() => {
    try {
      const raw = window.localStorage.getItem(CRM_PICK_STORAGE_KEY);
      if (!raw) return '';
      const parsed = JSON.parse(raw);
      return typeof parsed?.name === 'string' ? parsed.name.slice(0, 40) : '';
    } catch {
      return '';
    }
  });
  const [pickModalOpen, setPickModalOpen] = useState(false);
  const [copiedPickLink, setCopiedPickLink] = useState(false);
  const [copiedPickMsg, setCopiedPickMsg] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        CRM_PICK_STORAGE_KEY,
        JSON.stringify({ ids: pickedVacancyIds, name: pickedForName })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [pickedVacancyIds, pickedForName]);

  // Editor modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [multiLang, setMultiLang] = useState(false);
  const [editorLangTab, setEditorLangTab] = useState<Language>(lang);
  const [autoTranslateOnSave, setAutoTranslateOnSave] = useState(true);
  const [translating, setTranslating] = useState(false);
  const [translateError, setTranslateError] = useState<string | null>(null);

  // Bulk translation state for untranslated active vacancies
  const [bulkTranslating, setBulkTranslating] = useState(false);
  const [bulkTranslateProgress, setBulkTranslateProgress] = useState<{
    done: number;
    total: number;
    succeeded: number;
    failed: number;
    currentTitle: string;
  } | null>(null);
  const bulkTranslateStopRef = useRef(false);
  const [syncingAgeLimits, setSyncingAgeLimits] = useState(false);

  const unsyncedAgeLimitVacancies = useMemo(() => {
    return vacancies.filter((v) => {
      const rawNoteAge = vacancyNotes[v.id]?.maxAgeLimit;
      if (typeof rawNoteAge !== 'number' || !Number.isFinite(rawNoteAge)) return false;
      const clampedNoteAge = Math.round(rawNoteAge);
      if (clampedNoteAge < 18 || clampedNoteAge > 80) return false;
      const publicAge =
        typeof v.maxAgeLimit === 'number' && Number.isFinite(v.maxAgeLimit)
          ? Math.round(v.maxAgeLimit)
          : null;
      return publicAge !== clampedNoteAge;
    });
  }, [vacancies, vacancyNotes]);

  const handleSyncAgeLimitsToPublic = async () => {
    if (syncingAgeLimits || unsyncedAgeLimitVacancies.length === 0) return;
    setSyncingAgeLimits(true);
    let synced = 0;
    try {
      for (const v of unsyncedAgeLimitVacancies) {
        const noteAge = Math.round(vacancyNotes[v.id].maxAgeLimit as number);
        await onSaveVacancy(
          { ...v, maxAgeLimit: noteAge, updatedAt: new Date().toISOString() },
          undefined,
          { silent: true }
        );
        synced += 1;
      }
      onShowToast(
        lang === 'pl'
          ? `Opublikowano limit wieku dla ${synced} ofert`
          : lang === 'ua'
            ? `Опубліковано вік на сайті для ${synced} вакансій`
            : `Выгружен возраст на сайт для ${synced} вакансий`
      );
    } catch {
      onShowToast(
        lang === 'pl'
          ? `Błąd synchronizacji (zaktualizowano: ${synced})`
          : lang === 'ua'
            ? `Помилка синхронізації (оновлено: ${synced})`
            : `Ошибка синхронизации (обновлено: ${synced})`
      );
    } finally {
      setSyncingAgeLimits(false);
    }
  };

  const untranslatedActiveVacancies = useMemo(() => {
    const hasCyrillic = (str: string) => /[а-яёА-ЯЁ]/.test(str);
    return vacancies.filter((v) => {
      if (v.status !== 'active') return false;
      const ruTitle = v.title.ru?.trim() || '';
      const plTitle = v.title.pl?.trim() || '';
      const uaTitle = v.title.ua?.trim() || '';
      const ruDesc = v.fullDescription.ru?.trim() || '';
      const plDesc = v.fullDescription.pl?.trim() || '';
      const uaDesc = v.fullDescription.ua?.trim() || '';
      const plUntranslated =
        (Boolean(ruTitle) && (!plTitle || plTitle === ruTitle) && hasCyrillic(ruTitle)) ||
        (Boolean(ruDesc) && (!plDesc || plDesc === ruDesc) && hasCyrillic(ruDesc));
      const uaUntranslated =
        (Boolean(ruTitle) && (!uaTitle || uaTitle === ruTitle)) ||
        (Boolean(ruDesc) && ruDesc.length > 40 && (!uaDesc || uaDesc === ruDesc));
      return plUntranslated || uaUntranslated;
    });
  }, [vacancies]);

  const handleBulkTranslateUntranslated = async () => {
    if (bulkTranslating || untranslatedActiveVacancies.length === 0) return;
    const queue = [...untranslatedActiveVacancies];
    bulkTranslateStopRef.current = false;
    setBulkTranslating(true);
    let succeeded = 0;
    let failed = 0;
    setBulkTranslateProgress({
      done: 0,
      total: queue.length,
      succeeded: 0,
      failed: 0,
      currentTitle: pickLocalized(queue[0].title, lang),
    });

    for (let i = 0; i < queue.length; i += 1) {
      if (bulkTranslateStopRef.current) break;
      const vac = queue[i];
      const srcTitle = vac.title.ru?.trim() || vac.title.ua?.trim() || vac.title.pl?.trim() || '';
      const srcSalary = vac.salary.ru?.trim() || vac.salary.ua?.trim() || vac.salary.pl?.trim() || '';
      const srcShort =
        vac.shortDescription.ru?.trim() ||
        vac.shortDescription.ua?.trim() ||
        vac.shortDescription.pl?.trim() ||
        '';
      const srcFull =
        vac.fullDescription.ru?.trim() ||
        vac.fullDescription.ua?.trim() ||
        vac.fullDescription.pl?.trim() ||
        '';

      setBulkTranslateProgress({
        done: i,
        total: queue.length,
        succeeded,
        failed,
        currentTitle: srcTitle,
      });

      try {
        const translated = await translateVacancyFields({
          title: srcTitle,
          salary: srcSalary,
          shortDescription: srcShort,
          fullDescription: srcFull,
          sourceLang: 'ru',
        });
        await onSaveVacancy(
          {
            ...vac,
            title: translated.title,
            salary: translated.salary,
            shortDescription: translated.shortDescription,
            fullDescription: translated.fullDescription,
          },
          undefined,
          { silent: true }
        );
        succeeded += 1;
      } catch {
        failed += 1;
      }

      setBulkTranslateProgress({
        done: i + 1,
        total: queue.length,
        succeeded,
        failed,
        currentTitle: srcTitle,
      });

      if (i + 1 < queue.length && !bulkTranslateStopRef.current) {
        await new Promise((resolve) => setTimeout(resolve, 650));
      }
    }

    setBulkTranslating(false);
    const stopped = bulkTranslateStopRef.current;
    onShowToast(
      stopped
        ? lang === 'pl'
          ? `Zatrzymano tłumaczenie: przetłumaczono ${succeeded} z ${queue.length}`
          : lang === 'ua'
            ? `Переклад зупинено: перекладено ${succeeded} з ${queue.length}`
            : `Перевод остановлен: переведено ${succeeded} из ${queue.length}`
        : lang === 'pl'
          ? `Gotowe! Przetłumaczono ${succeeded} ofert${failed > 0 ? ` (błędy: ${failed})` : ''}`
          : lang === 'ua'
            ? `Готово! Перекладено ${succeeded} вакансій${failed > 0 ? ` (помилок: ${failed})` : ''}`
            : `Готово! Переведено ${succeeded} вакансий${failed > 0 ? ` (ошибок: ${failed})` : ''}`
    );
  };

  // Quick Message Parser state (paste raw text from coordinator Telegram/WhatsApp/Viber)
  const [showAiParser, setShowAiParser] = useState(false);
  const [rawAgencyText, setRawAgencyText] = useState('');
  const [parsingAgencyText, setParsingAgencyText] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsedDetectedBadges, setParsedDetectedBadges] = useState<string[]>([]);
  const messageParserTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [title, setTitle] = useState<LocalizedText>(emptyLocalized());
  const [salary, setSalary] = useState<LocalizedText>(emptyLocalized());
  const [shortDesc, setShortDesc] = useState<LocalizedText>(emptyLocalized());
  const [fullDesc, setFullDesc] = useState<LocalizedText>(emptyLocalized());
  const [editorCountryCode, setEditorCountryCode] = useState<CountryCode>('PL');
  const [cityId, setCityId] = useState(cities[0]?.id || '');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || '');
  const [tags, setTags] = useState<VacancyTag[]>(['housing']);
  const [status, setStatus] = useState<VacancyStatus>('active');
  const [nextArrivalDate, setNextArrivalDate] = useState('');
  const [spotsLeft, setSpotsLeft] = useState('');
  const [requiresSanepid, setRequiresSanepid] = useState(false);
  const [locationRequirement, setLocationRequirement] =
    useState<VacancyLocationRequirement>('accepts_abroad');
  const [shiftType, setShiftType] = useState<VacancyShiftType>('day_and_night');
  const [workHours, setWorkHours] = useState<VacancyWorkHours>('10_12h');
  const [temperatureType, setTemperatureType] = useState<VacancyTemperatureType>('warm');
  const [polishRequirement, setPolishRequirement] = useState<VacancyPolishRequirement>('none');
  const [requiredDriverCategories, setRequiredDriverCategories] = useState<DriverCategory[]>([]);
  const [hasPit0Bonus, setHasPit0Bonus] = useState(false);
  const [acceptedCitizenships, setAcceptedCitizenships] = useState<CitizenshipCode[]>([]);
  const [acceptedCitizenshipOther, setAcceptedCitizenshipOther] = useState('');
  const [privateFactoryName, setPrivateFactoryName] = useState('');
  const [privateAgencyName, setPrivateAgencyName] = useState('');
  const [privateNote, setPrivateNote] = useState('');
  const [privateMaxAgeLimit, setPrivateMaxAgeLimit] = useState('');

  const companySuggestions = useMemo(() => {
    const map = new Map<string, string>();
    agencies.forEach((a) => {
      const clean = a.name.trim();
      if (clean) map.set(clean.toLowerCase(), clean);
    });
    CATALOG_COMPANY_PRESETS.forEach((p) => {
      if (!map.has(p.toLowerCase())) map.set(p.toLowerCase(), p);
    });
    return Array.from(map.values()).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true })
    );
  }, [agencies]);

  const cityById = useMemo(() => {
    const map = new Map<string, City>();
    cities.forEach((c) => map.set(c.id, c));
    return map;
  }, [cities]);

  const categoryById = useMemo(() => {
    const map = new Map<string, Category>();
    categories.forEach((c) => map.set(c.id, c));
    return map;
  }, [categories]);

  const pickedVacancyIdSet = useMemo(() => new Set(pickedVacancyIds), [pickedVacancyIds]);

  const activeVacancyNumberMap = useMemo(() => {
    const map: Record<string, number> = {};
    let counter = 1;
    vacancies.forEach((v) => {
      if (v.status === 'active') {
        map[v.id] = counter++;
      }
    });
    return map;
  }, [vacancies]);

  const pickedVacancies = useMemo(
    () =>
      pickedVacancyIds
        .map((id) => vacancies.find((v) => v.id === id && v.status === 'active'))
        .filter((v): v is Vacancy => Boolean(v)),
    [pickedVacancyIds, vacancies]
  );

  const togglePickVacancy = (vacancyId: string) => {
    setPickedVacancyIds((prev) => {
      if (prev.includes(vacancyId)) {
        const next = prev.filter((id) => id !== vacancyId);
        if (next.length === 0) {
          setOnlyPickedFilter(false);
        }
        return next;
      }
      if (prev.length >= 15) {
        onShowToast(
          lang === 'pl'
            ? 'Maksymalnie 15 ofert w jednym podbiorze'
            : lang === 'ua'
              ? 'Максимум 15 вакансій в одному підборі'
              : 'Максимум 15 вакансий в одном подборе'
        );
        return prev;
      }
      return [...prev, vacancyId];
    });
  };

  const movePickVacancy = (vacancyId: string, dir: 'up' | 'down') => {
    setPickedVacancyIds((prev) => {
      const idx = prev.indexOf(vacancyId);
      if (idx < 0) return prev;
      const targetIdx = dir === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(targetIdx, 0, item);
      return next;
    });
  };

  const clearAllPickedVacancies = () => {
    setPickedVacancyIds([]);
    setPickedForName('');
    setOnlyPickedFilter(false);
  };

  const buildPersonalPickUrl = () => {
    const ids = pickedVacancies.map((v) => v.id);
    const url = new URL(getPublicSiteBaseUrl());
    url.searchParams.set('pick', ids.join(','));
    const cleanName = pickedForName.trim().slice(0, 40);
    if (cleanName) {
      url.searchParams.set('for', cleanName);
    }
    url.hash = '';
    return url.toString();
  };

  const handleCopyPersonalPickLink = async () => {
    if (pickedVacancies.length === 0) return;
    const url = buildPersonalPickUrl();
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedPickLink(true);
    setTimeout(() => setCopiedPickLink(false), 2000);
    onShowToast(
      lang === 'pl'
        ? `Skopiowano link do listy (${pickedVacancies.length} ofert)`
        : lang === 'ua'
          ? `Посилання підбірки скопійовано (${pickedVacancies.length} вакансій)`
          : `Ссылка подборки скопирована (${pickedVacancies.length} вакансий)`
    );
  };

  const handleCopyPersonalPickMessage = async () => {
    if (pickedVacancies.length === 0) return;
    const url = buildPersonalPickUrl();
    const cleanName = pickedForName.trim().slice(0, 40);
    const greeting =
      lang === 'pl'
        ? cleanName
          ? `Dzień dobry, ${cleanName}! Przygotowałam dla Ciebie spersonalizowaną listę aktualnych ofert (${pickedVacancies.length}):`
          : `Dzień dobry! Przygotowałam spersonalizowaną listę aktualnych ofert pracy (${pickedVacancies.length}):`
        : lang === 'ua'
          ? cleanName
            ? `Добрий день, ${cleanName}! Підготувала для вас персональну підбірку актуальних вакансій (${pickedVacancies.length}):`
            : `Добрий день! Підготувала для вас персональну підбірку актуальних вакансій (${pickedVacancies.length}):`
          : cleanName
            ? `Здравствуйте, ${cleanName}! Подготовила для вас персональную подборку актуальных вакансий (${pickedVacancies.length}):`
            : `Здравствуйте! Подготовила для вас персональную подборку актуальных вакансий (${pickedVacancies.length}):`;

    const lines = pickedVacancies.map((v, idx) => {
      const city = cities.find((c) => c.id === v.cityId);
      const cInfo = getCountryByCode(getCityCountryCode(city));
      const loc = city ? pickLocalized(city.name, lang) : pickLocalized(cInfo.name, lang);
      return `${idx + 1}. ${pickLocalized(v.title, lang)} — ${cInfo.flag} ${loc} · ${pickLocalized(v.salary, lang)}`;
    });

    const footer =
      lang === 'pl'
        ? `Szczegóły, porównanie warunków i szybka aplikacja pod jednym linkiem:\n${url}`
        : lang === 'ua'
          ? `Деталі, порівняння умов і швидкий відгук за одним посиланням:\n${url}`
          : `Посмотреть подробности, сравнить условия и откликнуться можно по одной ссылке:\n${url}`;

    const fullMsg = [greeting, '', ...lines, '', footer].join('\n');
    try {
      await navigator.clipboard.writeText(fullMsg);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = fullMsg;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedPickMsg(true);
    setTimeout(() => setCopiedPickMsg(false), 2000);
    onShowToast(
      lang === 'pl'
        ? 'Skopiowano wiadomość z listą i linkiem!'
        : lang === 'ua'
          ? 'Повідомлення з підбіркою і посиланням скопійовано!'
          : 'Сообщение с подборкой и ссылкой скопировано!'
    );
  };

  const factoryOptions = useMemo(() => {
    const counts = new Map<string, number>();
    vacancies.forEach((v) => {
      const fName = vacancyNotes[v.id]?.factoryName?.trim();
      if (fName) {
        counts.set(fName, (counts.get(fName) || 0) + 1);
      }
    });
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [vacancies, vacancyNotes]);

  const categoryCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    vacancies.forEach((v) => {
      if (statusFilter !== 'all' && v.status !== statusFilter) return;
      map[v.categoryId] = (map[v.categoryId] || 0) + 1;
    });
    return map;
  }, [vacancies, statusFilter]);

  const cityFilterOptions = useMemo(() => {
    const usedCityIds = new Set(vacancies.map((v) => v.cityId));
    return cities
      .filter((c) => {
        if (countryFilter && getCityCountryCode(c) !== countryFilter) return false;
        return usedCityIds.has(c.id);
      })
      .sort((a, b) => pickLocalized(a.name, lang).localeCompare(pickLocalized(b.name, lang)));
  }, [vacancies, cities, countryFilter, lang]);

  const citizenshipCountMap = useMemo(() => {
    const map: Record<CitizenshipCode, number> = {
      UA: 0,
      MD: 0,
      BY: 0,
      GE: 0,
      PL: 0,
      OTHER: 0,
    };
    let totalInScope = 0;
    let unspecifiedCount = 0;
    vacancies.forEach((v) => {
      if (statusFilter !== 'all' && v.status !== statusFilter) return;
      if (countryFilter) {
        const city = cities.find((c) => c.id === v.cityId);
        if (getCityCountryCode(city) !== countryFilter) return;
      }
      totalInScope += 1;
      const acc = v.acceptedCitizenships || [];
      if (acc.length === 0) {
        unspecifiedCount += 1;
        return;
      }
      CITIZENSHIP_OPTIONS.forEach((opt) => {
        if (acc.includes(opt.code)) {
          map[opt.code] += 1;
        }
      });
    });
    return { map, totalInScope, unspecifiedCount };
  }, [vacancies, cities, statusFilter, countryFilter]);

  const audienceCountMap = useMemo(() => {
    let totalInScope = 0;
    let forWomen = 0;
    let forMen = 0;
    let forCouples = 0;
    vacancies.forEach((v) => {
      if (statusFilter !== 'all' && v.status !== statusFilter) return;
      if (countryFilter) {
        const city = cityById.get(v.cityId);
        if (getCityCountryCode(city) !== countryFilter) return;
      }
      totalInScope += 1;
      if (v.tags.includes('forWomen') || v.tags.includes('forCouples')) forWomen += 1;
      if (v.tags.includes('forMen') || v.tags.includes('forCouples')) forMen += 1;
      if (v.tags.includes('forCouples')) forCouples += 1;
    });
    return { totalInScope, forWomen, forMen, forCouples };
  }, [vacancies, cityById, statusFilter, countryFilter]);

  const filteredVacancies = useMemo(() => {
    const q = search.trim().toLowerCase();
    const numericQuery = q.replace(/^[#№\s]+/, '');
    const isPureNumber = /^\d+$/.test(numericQuery);

    const matched = vacancies.filter((v) => {
      if (onlyPickedFilter && !pickedVacancyIdSet.has(v.id)) return false;
      if (statusFilter !== 'all' && v.status !== statusFilter) return false;
      if (categoryFilter && v.categoryId !== categoryFilter) return false;
      if (audienceFilter === 'forWomen') {
        if (!v.tags.includes('forWomen') && !v.tags.includes('forCouples')) return false;
      } else if (audienceFilter === 'forMen') {
        if (!v.tags.includes('forMen') && !v.tags.includes('forCouples')) return false;
      } else if (audienceFilter === 'forCouples') {
        if (!v.tags.includes('forCouples')) return false;
      }
      if (citizenshipFilter) {
        const acc = v.acceptedCitizenships || [];
        if (citizenshipFilter === 'UNSPECIFIED') {
          if (acc.length > 0) return false;
        } else if (!acc.includes(citizenshipFilter)) {
          return false;
        }
      }
      if (cityFilter && v.cityId !== cityFilter) return false;
      const city = cityById.get(v.cityId);
      const cCode = getCityCountryCode(city);
      if (countryFilter && cCode !== countryFilter) return false;
      const pNote = vacancyNotes[v.id];
      const linkedCompany = extractCompanyFromNote(pNote);
      if (
        factoryFilter &&
        (pNote?.factoryName?.trim() || '') !== factoryFilter &&
        linkedCompany.toLowerCase() !== factoryFilter.toLowerCase()
      ) {
        return false;
      }
      const noteMaxAge =
        typeof pNote?.maxAgeLimit === 'number' && pNote.maxAgeLimit > 0
          ? pNote.maxAgeLimit
          : null;
      if (withAgeLimitOnly && noteMaxAge === null) {
        return false;
      }
      const parsedCandidateAge = candidateAgeFilter.trim() ? Number(candidateAgeFilter) : null;
      if (
        parsedCandidateAge !== null &&
        Number.isFinite(parsedCandidateAge) &&
        parsedCandidateAge > 0 &&
        noteMaxAge !== null &&
        parsedCandidateAge > noteMaxAge
      ) {
        return false;
      }
      if (!q) return true;
      const num = activeVacancyNumberMap[v.id];
      if (isPureNumber && num !== undefined && String(num) === numericQuery) {
        return true;
      }
      const country = getCountryByCode(cCode);
      const haystack = [
        num !== undefined ? `№${num} #${num} № ${num}` : '',
        v.title.ru,
        v.title.ua,
        v.title.pl,
        v.salary.ru,
        v.shortDescription.ru,
        country.name.ru,
        country.name.ua,
        country.name.pl,
        city?.name.ru || '',
        city?.name.ua || '',
        city?.name.pl || '',
        pNote?.factoryName || '',
        pNote?.agencyName || '',
        linkedCompany,
        pNote?.note || '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });

    if (sortMode === 'sanepid_first') {
      return [...matched].sort((a, b) => {
        const diff = Number(Boolean(b.requiresSanepid)) - Number(Boolean(a.requiresSanepid));
        if (diff !== 0) return diff;
        return b.createdAt.localeCompare(a.createdAt);
      });
    }
    if (sortMode === 'no_sanepid_first') {
      return [...matched].sort((a, b) => {
        const diff = Number(Boolean(a.requiresSanepid)) - Number(Boolean(b.requiresSanepid));
        if (diff !== 0) return diff;
        return b.createdAt.localeCompare(a.createdAt);
      });
    }
    if (sortMode === 'city_asc') {
      return [...matched].sort((a, b) => {
        const cityA = cityById.get(a.cityId);
        const cityB = cityById.get(b.cityId);
        const nameA = cityA ? pickLocalized(cityA.name, lang) : '';
        const nameB = cityB ? pickLocalized(cityB.name, lang) : '';
        const cmp = nameA.localeCompare(nameB);
        if (cmp !== 0) return cmp;
        return Number(Boolean(b.requiresSanepid)) - Number(Boolean(a.requiresSanepid));
      });
    }
    return matched;
  }, [
    vacancies,
    cityById,
    vacancyNotes,
    activeVacancyNumberMap,
    pickedVacancyIdSet,
    onlyPickedFilter,
    search,
    countryFilter,
    cityFilter,
    categoryFilter,
    audienceFilter,
    citizenshipFilter,
    statusFilter,
    factoryFilter,
    candidateAgeFilter,
    withAgeLimitOnly,
    sortMode,
    lang,
  ]);

  const ageLimitedInScopeCount = useMemo(() => {
    return vacancies.filter((v) => {
      if (statusFilter !== 'all' && v.status !== statusFilter) return false;
      const limit = vacancyNotes[v.id]?.maxAgeLimit;
      return typeof limit === 'number' && limit > 0;
    }).length;
  }, [vacancies, vacancyNotes, statusFilter]);

  // Reset pagination whenever filters/search/sorting change
  useEffect(() => {
    setVisibleLimit(CRM_PAGE_SIZE);
  }, [
    search,
    countryFilter,
    cityFilter,
    categoryFilter,
    audienceFilter,
    onlyPickedFilter,
    citizenshipFilter,
    statusFilter,
    factoryFilter,
    candidateAgeFilter,
    withAgeLimitOnly,
    sortMode,
  ]);

  const visibleVacancies = useMemo(
    () => filteredVacancies.slice(0, visibleLimit),
    [filteredVacancies, visibleLimit]
  );
  const hiddenVacanciesCount = Math.max(0, filteredVacancies.length - visibleVacancies.length);

  // Only compute candidate matches for the currently visible slice (25 rows instead of 280+)
  const matchCountByVacancy = useMemo(() => {
    const map: Record<string, number> = {};
    if (candidates.length === 0) return map;
    visibleVacancies.forEach((v) => {
      if (v.status === 'active') {
        map[v.id] = matchCandidatesForVacancy(
          v,
          candidates,
          cities,
          categories,
          lang,
          vacancyNotes[v.id]
        ).length;
      }
    });
    return map;
  }, [visibleVacancies, candidates, cities, categories, lang, vacancyNotes]);

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const editorCitiesForCountry = useMemo(() => {
    const list = cities.filter((c) => getCityCountryCode(c) === editorCountryCode);
    if (list.length > 0) return list;
    const fallbackDefaults = DEFAULT_CITIES.filter((c) => c.countryCode === editorCountryCode);
    return fallbackDefaults.length > 0 ? fallbackDefaults : cities;
  }, [cities, editorCountryCode]);

  const handleEditorCountryChange = (nextCountry: CountryCode) => {
    setEditorCountryCode(nextCountry);
    const matchingCities = cities.filter((c) => getCityCountryCode(c) === nextCountry);
    if (matchingCities.length > 0) {
      setCityId(matchingCities[0].id);
    } else {
      const fallbackDefaults = DEFAULT_CITIES.filter((c) => c.countryCode === nextCountry);
      if (fallbackDefaults.length > 0) {
        setCityId(fallbackDefaults[0].id);
      }
    }
  };

  const openInlineNote = (vId: string) => {
    const existing = vacancyNotes[vId];
    setInlineNoteVacancyId(vId);
    setInlineFactoryDraft(existing?.factoryName || '');
    setInlineAgencyDraft(extractCompanyFromNote(existing));
    setInlineNoteDraft(existing?.note || '');
    setInlineMaxAgeDraft(
      typeof existing?.maxAgeLimit === 'number' && existing.maxAgeLimit > 0
        ? String(existing.maxAgeLimit)
        : ''
    );
  };

  const parseAgeLimitInput = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const n = parseInt(trimmed, 10);
    if (!Number.isFinite(n) || n < 18 || n > 80) return null;
    return n;
  };

  const handleSaveInlineNote = (vId: string) => {
    onSaveVacancyNote(
      vId,
      inlineFactoryDraft.trim(),
      inlineNoteDraft.trim(),
      parseAgeLimitInput(inlineMaxAgeDraft),
      inlineAgencyDraft.trim()
    );
    setInlineNoteVacancyId(null);
  };

  const handleCopyDirectLink = async (vacancyId: string) => {
    const url = buildVacancyDirectUrl(vacancyId);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const area = document.createElement('textarea');
      area.value = url;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
    }
    setCopiedLinkId(vacancyId);
    onShowToast(vt.linkCopied);
    window.setTimeout(() => setCopiedLinkId((prev) => (prev === vacancyId ? null : prev)), 2000);
  };

  const openCreate = () => {
    setEditingId(null);
    setMultiLang(false);
    setAutoTranslateOnSave(true);
    setTranslateError(null);
    setEditorLangTab(lang);
    setTitle(emptyLocalized());
    setSalary(emptyLocalized());
    setShortDesc(emptyLocalized());
    setFullDesc(emptyLocalized());
    const defaultCountry: CountryCode = countryFilter || getCityCountryCode(cities[0]);
    const matchingCities = cities.filter((c) => getCityCountryCode(c) === defaultCountry);
    setEditorCountryCode(defaultCountry);
    setCityId(matchingCities[0]?.id || cities[0]?.id || '');
    setCategoryId(categories[0]?.id || '');
    setTags(['housing']);
    setStatus('active');
    setNextArrivalDate('');
    setSpotsLeft('');
    setRequiresSanepid(false);
    setLocationRequirement('accepts_abroad');
    setShiftType('day_and_night');
    setWorkHours('10_12h');
    setTemperatureType('warm');
    setPolishRequirement('none');
    setRequiredDriverCategories([]);
    setHasPit0Bonus(false);
    setAcceptedCitizenships([]);
    setAcceptedCitizenshipOther('');
    setPrivateFactoryName('');
    setPrivateAgencyName('');
    setPrivateNote('');
    setPrivateMaxAgeLimit('');
    setShowAiParser(true);
    setRawAgencyText('');
    setParseError(null);
    setParsedDetectedBadges([]);
    setEditorOpen(true);
  };

  const openCreateFromMessage = () => {
    openCreate();
    setShowAiParser(true);
    window.setTimeout(() => {
      messageParserTextareaRef.current?.focus();
    }, 120);
  };

  useEffect(() => {
    if (autoOpenCreate) {
      openCreate();
      onConsumeAutoOpenCreate?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenCreate]);

  useEffect(() => {
    if (initialEditVacancyId) {
      const target = vacancies.find((v) => v.id === initialEditVacancyId);
      if (target) {
        openEdit(target);
      }
      onClearInitialEditVacancy?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialEditVacancyId]);

  const openEdit = (v: Vacancy) => {
    setEditingId(v.id);
    const hasDistinctTranslations =
      v.title.ru !== v.title.ua || v.title.ru !== v.title.pl;
    setMultiLang(hasDistinctTranslations);
    setAutoTranslateOnSave(!hasDistinctTranslations);
    setTranslateError(null);
    setEditorLangTab(lang);
    setTitle({ ...v.title });
    setSalary({ ...v.salary });
    setShortDesc({ ...v.shortDescription });
    setFullDesc({ ...v.fullDescription });
    const matchedCity = cities.find((c) => c.id === v.cityId);
    setEditorCountryCode(getCityCountryCode(matchedCity));
    setCityId(v.cityId);
    setCategoryId(v.categoryId);
    setTags([...v.tags]);
    setStatus(v.status);
    setNextArrivalDate(v.nextArrivalDate || '');
    setSpotsLeft(
      typeof v.spotsLeft === 'number' && v.spotsLeft > 0 ? String(v.spotsLeft) : ''
    );
    setRequiresSanepid(Boolean(v.requiresSanepid));
    setLocationRequirement(v.locationRequirement || 'accepts_abroad');
    setShiftType(v.shiftType || 'day_and_night');
    setWorkHours(v.workHours || '10_12h');
    setTemperatureType(v.temperatureType || 'warm');
    setPolishRequirement(v.polishRequirement || 'none');
    setRequiredDriverCategories([...(v.requiredDriverCategories || [])]);
    setHasPit0Bonus(Boolean(v.hasPit0Bonus));
    setAcceptedCitizenships([...(v.acceptedCitizenships || [])]);
    setAcceptedCitizenshipOther(v.acceptedCitizenshipOther || '');
    setPrivateFactoryName(vacancyNotes[v.id]?.factoryName || '');
    setPrivateAgencyName(extractCompanyFromNote(vacancyNotes[v.id]));
    setPrivateNote(vacancyNotes[v.id]?.note || '');
    const savedLimit = vacancyNotes[v.id]?.maxAgeLimit;
    setPrivateMaxAgeLimit(typeof savedLimit === 'number' && savedLimit > 0 ? String(savedLimit) : '');
    setShowAiParser(false);
    setRawAgencyText('');
    setParseError(null);
    setEditorOpen(true);
  };

  const updateLocalizedField = (
    setter: React.Dispatch<React.SetStateAction<LocalizedText>>,
    value: string
  ) => {
    if (!multiLang) {
      setter({ ru: value, ua: value, pl: value });
    } else {
      setter((prev) => ({ ...prev, [editorLangTab]: value }));
    }
  };

  const currentFieldValue = (obj: LocalizedText): string => {
    return multiLang ? obj[editorLangTab] : obj[lang] || obj.ru || obj.ua || obj.pl;
  };

  const toggleTag = (tag: VacancyTag) => {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  };

  const toggleRequiredDriver = (cat: DriverCategory) => {
    setRequiredDriverCategories((prev) =>
      prev.includes(cat) ? prev.filter((item) => item !== cat) : [...prev, cat]
    );
  };

  const toggleAcceptedCitizenship = (code: CitizenshipCode) => {
    setAcceptedCitizenships((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code]
    );
  };

  const handleTranslateNow = async () => {
    const srcTitle = currentFieldValue(title).trim();
    const srcSalary = currentFieldValue(salary).trim();
    const srcShort = currentFieldValue(shortDesc).trim();
    const srcFull = currentFieldValue(fullDesc).trim();

    if (!srcTitle && !srcShort && !srcFull) {
      setTranslateError(
        lang === 'pl'
          ? 'Wpisz najpierw tytuł lub opis oferty, aby przetłumaczyć.'
          : lang === 'ua'
            ? 'Спочатку введіть назву або опис вакансії для перекладу.'
            : 'Сначала введите название или описание вакансии для перевода.'
      );
      return;
    }

    setTranslateError(null);
    setTranslating(true);
    try {
      const translated = await translateVacancyFields({
        title: srcTitle,
        salary: srcSalary,
        shortDescription: srcShort,
        fullDescription: srcFull,
        sourceLang: multiLang ? editorLangTab : undefined,
      });
      setTitle(translated.title);
      setSalary(translated.salary);
      setShortDesc(translated.shortDescription);
      setFullDesc(translated.fullDescription);
      setMultiLang(true);
      setAutoTranslateOnSave(false);
      onShowToast(
        lang === 'pl'
          ? 'Przetłumaczono na UA / PL / RU'
          : lang === 'ua'
            ? 'Перекладено на UA / PL / RU'
            : 'Переведено на UA / PL / RU'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Translation error';
      setTranslateError(
        lang === 'pl'
          ? `Błąd automatycznego tłumaczenia: ${msg}`
          : lang === 'ua'
            ? `Помилка автоперекладу: ${msg}`
            : `Ошибка автоперевода: ${msg}`
      );
    } finally {
      setTranslating(false);
    }
  };

  const applyInstantParsedMessage = (trimmed: string) => {
    const parsed = parseVacancyFromMessageText(trimmed, cities, categories);
    setTitle(parsed.title);
    setSalary(parsed.salary);
    setShortDesc(parsed.shortDescription);
    setFullDesc(parsed.fullDescription);
    setMultiLang(false);
    setAutoTranslateOnSave(true);

    setEditorCountryCode(parsed.countryCode);
    if (parsed.matchedCityId && cities.some((c) => c.id === parsed.matchedCityId)) {
      setCityId(parsed.matchedCityId);
    }
    if (parsed.matchedCategoryId && categories.some((c) => c.id === parsed.matchedCategoryId)) {
      setCategoryId(parsed.matchedCategoryId);
    }
    if (parsed.tags.length > 0) {
      setTags(parsed.tags);
    }
    setNextArrivalDate(parsed.nextArrivalDate || '');
    setSpotsLeft(parsed.spotsLeft !== null ? String(parsed.spotsLeft) : '');
    setRequiresSanepid(parsed.requiresSanepid);
    setLocationRequirement(parsed.locationRequirement);
    setShiftType(parsed.shiftType);
    setWorkHours(parsed.workHours);
    setTemperatureType(parsed.temperatureType);
    setPolishRequirement(parsed.polishRequirement);
    setRequiredDriverCategories(parsed.requiredDriverCategories);
    setHasPit0Bonus(parsed.hasPit0Bonus);
    setAcceptedCitizenships(parsed.acceptedCitizenships);
    setAcceptedCitizenshipOther(parsed.acceptedCitizenshipOther);
    if (parsed.factoryName) {
      setPrivateFactoryName(parsed.factoryName);
    }
    if (parsed.maxAgeLimit !== null) {
      setPrivateMaxAgeLimit(String(parsed.maxAgeLimit));
    }
    setParsedDetectedBadges(parsed.detectedBadges);
    return parsed;
  };

  const handleInstantParseMessage = () => {
    const trimmed = rawAgencyText.trim();
    if (trimmed.length < 10) {
      setParseError(
        lang === 'pl'
          ? 'Wklej wiadomość z ofertą (minimum 10 znaków).'
          : lang === 'ua'
            ? 'Вставте текст повідомлення з вакансією (мінімум 10 символів).'
            : 'Вставьте текст сообщения с вакансией (минимум 10 символов).'
      );
      return;
    }
    setParseError(null);
    applyInstantParsedMessage(trimmed);
    onShowToast(
      lang === 'pl'
        ? 'Gotowe! Pola wypełnione z tekstu wiadomości — sprawdź i zapisz.'
        : lang === 'ua'
          ? 'Готово! Поля заповнені з тексту повідомлення — перевірте й збережіть.'
          : 'Готово! Поля заполнены из текста сообщения — проверьте и сохраните.'
    );
  };

  const handleParseAgencyText = async () => {
    const trimmed = rawAgencyText.trim();
    if (trimmed.length < 15) {
      setParseError('Вставьте текст вакансии от агентства (минимум 15 символов).');
      return;
    }
    setParseError(null);
    setParsingAgencyText(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        throw new Error('Нужна авторизация администратора.');
      }

      const res = await fetch('/api/parse-vacancy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          rawText: trimmed.slice(0, 6000),
          cities: cities.map((c) => ({
            id: c.id,
            name: `${c.name.ru} / ${c.name.pl} / ${c.name.ua}`,
          })),
          categories: categories.map((cat) => ({
            id: cat.id,
            name: `${cat.name.ru} / ${cat.name.pl}`,
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }

      if (data.title) setTitle(data.title);
      if (data.salary) setSalary(data.salary);
      if (data.shortDescription) setShortDesc(data.shortDescription);
      if (data.fullDescription) setFullDesc(data.fullDescription);
      setMultiLang(true);
      setAutoTranslateOnSave(false);

      if (data.matchedCityId) {
        const matchedCity = cities.find((c) => c.id === data.matchedCityId);
        if (matchedCity) {
          setEditorCountryCode(getCityCountryCode(matchedCity));
          setCityId(matchedCity.id);
        }
      }
      if (data.matchedCategoryId && categories.some((c) => c.id === data.matchedCategoryId)) {
        setCategoryId(data.matchedCategoryId);
      }
      if (Array.isArray(data.tags) && data.tags.length > 0) {
        setTags(data.tags);
      }
      if (typeof data.nextArrivalDate === 'string' && data.nextArrivalDate) {
        setNextArrivalDate(data.nextArrivalDate);
      }
      if (typeof data.spotsLeft === 'number' && data.spotsLeft >= 0) {
        setSpotsLeft(String(data.spotsLeft));
      }
      if (typeof data.requiresSanepid === 'boolean') {
        setRequiresSanepid(data.requiresSanepid);
      }
      if (data.locationRequirement) setLocationRequirement(data.locationRequirement);
      if (data.shiftType) setShiftType(data.shiftType);
      if (data.workHours) setWorkHours(data.workHours);
      if (data.temperatureType) setTemperatureType(data.temperatureType);
      if (data.polishRequirement) setPolishRequirement(data.polishRequirement);
      if (Array.isArray(data.requiredDriverCategories)) {
        setRequiredDriverCategories(data.requiredDriverCategories);
      }
      if (typeof data.hasPit0Bonus === 'boolean') {
        setHasPit0Bonus(data.hasPit0Bonus);
      }
      if (Array.isArray(data.acceptedCitizenships)) {
        setAcceptedCitizenships(data.acceptedCitizenships);
      }
      if (typeof data.acceptedCitizenshipOther === 'string') {
        setAcceptedCitizenshipOther(data.acceptedCitizenshipOther);
      }
      if (typeof data.factoryName === 'string' && data.factoryName) {
        setPrivateFactoryName(data.factoryName);
      }
      if (typeof data.maxAgeLimit === 'number' && data.maxAgeLimit >= 18) {
        setPrivateMaxAgeLimit(String(data.maxAgeLimit));
      }

      setShowAiParser(false);
      onShowToast('Вакансия разобрана и переведена на RU / UA / PL! Проверьте поля и сохраните.');
    } catch {
      // Seamless local instant fallback if server AI parser is unavailable
      applyInstantParsedMessage(trimmed);
      onShowToast(
        lang === 'pl'
          ? 'Pola wypełnione błyskawicznie z tekstu wiadomości (tryb lokalny)!'
          : lang === 'ua'
            ? 'Поля миттєво заповнені з тексту повідомлення!'
            : 'Поля мгновенно заполнены из текста сообщения!'
      );
    } finally {
      setParsingAgencyText(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const fallbackTitle = title.ru || title.ua || title.pl;
    if (!fallbackTitle.trim() || translating) return;

    const normalize = (loc: LocalizedText): LocalizedText => {
      const fb = loc[lang]?.trim() || loc.ru.trim() || loc.ua.trim() || loc.pl.trim();
      return {
        ru: loc.ru.trim() || fb,
        ua: loc.ua.trim() || fb,
        pl: loc.pl.trim() || fb,
      };
    };

    let finalTitle = normalize(title);
    let finalSalary = normalize(salary);
    let finalShort = normalize(shortDesc);
    let finalFull = normalize(fullDesc);

    // Auto-translate to UA / PL / RU when saving in single-language mode
    if (!multiLang && autoTranslateOnSave) {
      setTranslateError(null);
      setTranslating(true);
      try {
        const translated = await translateVacancyFields({
          title: currentFieldValue(title).trim(),
          salary: currentFieldValue(salary).trim(),
          shortDescription: currentFieldValue(shortDesc).trim(),
          fullDescription: currentFieldValue(fullDesc).trim(),
        });
        finalTitle = translated.title;
        finalSalary = translated.salary;
        finalShort = translated.shortDescription;
        finalFull = translated.fullDescription;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Translation error';
        setTranslateError(
          lang === 'pl'
            ? `Nie udało się przetłumaczyć (${msg}). Możesz spróbować ponownie lub kliknąć «Zapisz» jeszcze raz bez tłumaczenia.`
            : lang === 'ua'
              ? `Не вдалося перекласти (${msg}). Спробуйте ще раз або натисніть «Зберегти» повторно без перекладу.`
              : `Не удалось перевести (${msg}). Попробуйте ещё раз или нажмите «Сохранить» повторно без перевода.`
        );
        setAutoTranslateOnSave(false);
        setTranslating(false);
        return;
      } finally {
        setTranslating(false);
      }
    }

    const existing = editingId ? vacancies.find((v) => v.id === editingId) : undefined;

    const parsedSpots = spotsLeft.trim() ? parseInt(spotsLeft.trim(), 10) : null;
    const resolvedSpots =
      parsedSpots !== null && Number.isFinite(parsedSpots) && parsedSpots >= 0
        ? Math.min(500, parsedSpots)
        : null;

    if (cityId && !cities.some((c) => c.id === cityId)) {
      const fallbackCity = DEFAULT_CITIES.find((c) => c.id === cityId);
      if (fallbackCity) {
        await onSaveCities([...cities, fallbackCity]);
      }
    }

    onSaveVacancy(
      {
        id: editingId || `vac-${Date.now()}`,
        title: finalTitle,
        cityId,
        categoryId,
        salary: finalSalary,
        tags,
        shortDescription: finalShort,
        fullDescription: finalFull,
        status,
        nextArrivalDate: nextArrivalDate.trim() || '',
        spotsLeft: resolvedSpots,
        requiresSanepid,
        locationRequirement,
        shiftType,
        workHours,
        temperatureType,
        polishRequirement,
        requiredDriverCategories,
        hasPit0Bonus,
        acceptedCitizenships,
        acceptedCitizenshipOther: acceptedCitizenships.includes('OTHER')
          ? acceptedCitizenshipOther.trim().slice(0, 120)
          : '',
        maxAgeLimit: parseAgeLimitInput(privateMaxAgeLimit),
        createdAt: existing?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        factoryName: privateFactoryName.trim(),
        agencyName: privateAgencyName.trim(),
        note: privateNote.trim(),
        maxAgeLimit: parseAgeLimitInput(privateMaxAgeLimit),
      }
    );
    setEditorOpen(false);
  };

  const inputBase =
    'w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 px-3.5 py-2.5 text-sm font-medium text-[#2E1065] placeholder:text-[#6B4C8A]/85 focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none focus:ring-2 focus:ring-[#E9D5FF]';

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="glass-panel space-y-3 rounded-2xl p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6B4C8A]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  lang === 'pl'
                    ? 'Szukaj po numerze (np. 2), ofercie lub zakładzie...'
                    : lang === 'ua'
                      ? 'Пошук за номером (напр. 2), вакансією або заводом...'
                      : 'Поиск по номеру (напр. 2), вакансии или заводу...'
                }
                className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 py-2 pr-3.5 pl-10 text-sm text-[#2E1065] placeholder:text-[#6B4C8A]/85 focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
              />
            </div>

            {factoryOptions.length > 0 && (
              <select
                value={factoryFilter}
                onChange={(e) => setFactoryFilter(e.target.value)}
                className="rounded-xl border border-purple-300/80 bg-[#F3E8FF]/95 px-3 py-2 text-xs font-bold text-[#6B21A8] focus:border-[#9333EA] focus:outline-none"
              >
                <option value="">
                  {lang === 'pl'
                    ? '🔒 Wszystkie zakłady'
                    : lang === 'ua'
                      ? '🔒 Усі заводи'
                      : '🔒 Все заводы'}
                </option>
                {factoryOptions.map(([name, count]) => (
                  <option key={name} value={name}>
                    {name} ({count})
                  </option>
                ))}
              </select>
            )}

            <select
              value={countryFilter}
              onChange={(e) => {
                setCountryFilter(e.target.value as '' | CountryCode);
                setCityFilter('');
              }}
              className="rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 px-3 py-2 text-xs font-semibold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
            >
              <option value="">🌍 {dict.filters.allCountries}</option>
              {EUROPEAN_COUNTRIES.map((country) => (
                <option key={country.code} value={country.code}>
                  {country.flag} {pickLocalized(country.name, lang)}
                </option>
              ))}
            </select>

            <select
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              className="rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 px-3 py-2 text-xs font-semibold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
            >
              <option value="">
                📍 {lang === 'pl' ? 'Wszystkie miasta' : lang === 'ua' ? 'Усі міста' : 'Все города'}
              </option>
              {cityFilterOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {pickLocalized(c.name, lang)}
                </option>
              ))}
            </select>

            <select
              value={sortMode}
              onChange={(e) =>
                setSortMode(
                  e.target.value as 'newest' | 'sanepid_first' | 'no_sanepid_first' | 'city_asc'
                )
              }
              className="rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 px-3 py-2 text-xs font-bold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
            >
              <option value="newest">
                {lang === 'pl' ? 'Sort: najnowsze' : lang === 'ua' ? 'Сорт.: нові спочатку' : 'Сорт.: новые сначала'}
              </option>
              <option value="sanepid_first">
                🩺 {lang === 'pl' ? 'Najpierw z sanepidem (wszystkie)' : lang === 'ua' ? 'Спочатку з санпіном (показати всі)' : 'Сначала с санпином (показать все)'}
              </option>
              <option value="no_sanepid_first">
                {lang === 'pl' ? 'Najpierw bez sanepidu (wszystkie)' : lang === 'ua' ? 'Спочатку без санпіну (показати всі)' : 'Сначала без санпина (показать все)'}
              </option>
              <option value="city_asc">
                📍 {lang === 'pl' ? 'Sortuj według miasta (A–Z)' : lang === 'ua' ? 'Сортувати за містом (А–Я)' : 'Сортировать по городу (А–Я)'}
              </option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | VacancyStatus)}
              className="rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 px-3 py-2 text-xs font-semibold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
            >
              <option value="all">{vt.allStatuses}</option>
              <option value="active">{dict.vacancy.active}</option>
              <option value="archived">{dict.vacancy.archived}</option>
            </select>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {savedGoogleSheetUrl && (
              <button
                type="button"
                onClick={() => {
                  setBulkAutoSyncGoogle(true);
                  setBulkImportOpen(true);
                }}
                className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-3.5 py-2 text-sm font-bold text-white shadow-sm transition-colors hover:from-emerald-700 hover:to-teal-700 whitespace-nowrap"
                title={
                  lang === 'pl'
                    ? 'Pobierz aktualną tabelę prosto z Google Sheets'
                    : lang === 'ua'
                      ? 'Підтягнути свіжі вакансії та громадянства з Google Таблиці'
                      : 'Подтянуть свежие вакансии и гражданства из Google Таблицы'
                }
              >
                <RefreshCw className="h-4 w-4" />
                <span>
                  {lang === 'pl'
                    ? 'Odśwież z Google Sheets'
                    : lang === 'ua'
                      ? 'Оновити з Google Таблиці'
                      : 'Обновить из Google Таблицы'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setBulkAutoSyncGoogle(false);
                setBulkImportOpen(true);
              }}
              className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl border border-emerald-500/60 bg-emerald-50 px-3.5 py-2 text-sm font-bold text-emerald-900 shadow-xs transition-colors hover:bg-emerald-100 whitespace-nowrap"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
              <span>
                {lang === 'pl'
                  ? 'Google Sheets / Excel'
                  : lang === 'ua'
                    ? 'Google Таблиця / Excel'
                    : 'Google Таблица / Excel'}
              </span>
            </button>

            {untranslatedActiveVacancies.length > 0 && (
              <button
                type="button"
                disabled={bulkTranslating}
                onClick={handleBulkTranslateUntranslated}
                className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl border border-purple-400/70 bg-[#F3E8FF] px-3.5 py-2 text-sm font-bold text-[#6B21A8] shadow-xs transition-colors hover:bg-[#E9D5FF] disabled:opacity-60 whitespace-nowrap"
                title={
                  lang === 'pl'
                    ? 'Automatycznie przetłumacz wszystkie oferty bez wersji PL/UA'
                    : lang === 'ua'
                      ? 'Автоматично перекласти всі вакансії без версії UA/PL'
                      : 'Автоматически перевести все активные вакансии без перевода на UA и PL'
                }
              >
                {bulkTranslating ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#7E22CE]" />
                ) : (
                  <Languages className="h-4 w-4 text-[#7E22CE]" />
                )}
                <span>
                  {lang === 'pl'
                    ? `Przetłumacz brakujące (${untranslatedActiveVacancies.length})`
                    : lang === 'ua'
                      ? `Перекласти без перекладу (${untranslatedActiveVacancies.length})`
                      : `Перевести без перевода (${untranslatedActiveVacancies.length})`}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={openCreateFromMessage}
              className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl border border-purple-400/75 bg-[#F3E8FF] px-3.5 py-2 text-sm font-bold text-[#581C87] shadow-xs transition-colors hover:border-[#9333EA] hover:bg-[#E9D5FF] whitespace-nowrap"
            >
              <Wand2 className="h-4 w-4 text-[#9333EA]" />
              <span>
                {lang === 'pl'
                  ? 'Z tekstu wiadomości'
                  : lang === 'ua'
                    ? 'З тексту повідомлення'
                    : 'Из текста сообщения'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setPickModalOpen(true)}
              className={`inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-extrabold shadow-xs transition-colors whitespace-nowrap ${
                pickedVacancies.length > 0
                  ? 'border-[#9333EA] bg-[#9333EA] text-white shadow-sm shadow-purple-500/25 hover:bg-[#7E22CE]'
                  : 'border-purple-400/75 bg-[#F3E8FF] text-[#581C87] hover:border-[#9333EA] hover:bg-[#E9D5FF]'
              }`}
              title={
                lang === 'pl'
                  ? 'Otwórz zbiorczy podbiór wybranych ofert do wysłania jednym linkiem'
                  : lang === 'ua'
                    ? 'Відкрити накопичувальний підбір вакансій для відправки одним посиланням'
                    : 'Открыть накопительный подбор вакансий для отправки одной ссылкой'
              }
            >
              <Layers className="h-4 w-4 shrink-0" />
              <span>
                {lang === 'pl' ? 'Podbiór' : lang === 'ua' ? 'Підбір' : 'Подбор'}
              </span>
              <span
                className={`rounded-md px-1.5 py-0.5 font-mono text-xs font-extrabold tabular-nums ${
                  pickedVacancies.length > 0
                    ? 'bg-white/25 text-white'
                    : 'bg-purple-200/80 text-[#581C87]'
                }`}
              >
                {pickedVacancies.length}
              </span>
            </button>

            <button
              type="button"
              onClick={openCreate}
              className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-4 py-2 text-sm font-bold text-white shadow-sm shadow-purple-500/25 hover:from-[#7E22CE] hover:to-[#9333EA] whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>{vt.addNew}</span>
            </button>
          </div>
        </div>

        {bulkTranslateProgress && (bulkTranslating || bulkTranslateProgress.done > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-purple-300/80 bg-[#F3E8FF]/90 px-4 py-3 text-xs font-bold text-[#2E1065]">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                {bulkTranslating && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#7E22CE]" />}
                <span>
                  {bulkTranslating
                    ? lang === 'pl'
                      ? `Tłumaczenie: ${bulkTranslateProgress.done}/${bulkTranslateProgress.total}`
                      : lang === 'ua'
                        ? `Переклад: ${bulkTranslateProgress.done}/${bulkTranslateProgress.total}`
                        : `Перевод: ${bulkTranslateProgress.done}/${bulkTranslateProgress.total}`
                    : lang === 'pl'
                      ? `Zakończono: ${bulkTranslateProgress.succeeded}/${bulkTranslateProgress.total}`
                      : lang === 'ua'
                        ? `Завершено: ${bulkTranslateProgress.succeeded}/${bulkTranslateProgress.total}`
                        : `Завершено: ${bulkTranslateProgress.succeeded}/${bulkTranslateProgress.total}`}
                </span>
                {bulkTranslateProgress.failed > 0 && (
                  <span className="text-rose-700">
                    ({lang === 'pl' ? 'błędy' : lang === 'ua' ? 'помилок' : 'ошибок'}:{' '}
                    {bulkTranslateProgress.failed})
                  </span>
                )}
              </div>
              {bulkTranslating && bulkTranslateProgress.currentTitle && (
                <p className="mt-0.5 truncate text-[11px] font-medium text-[#5B3E82]">
                  {bulkTranslateProgress.currentTitle}
                </p>
              )}
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-purple-200">
                <div
                  className="h-full rounded-full bg-[#9333EA] transition-all duration-300"
                  style={{
                    width: `${Math.round(
                      (bulkTranslateProgress.done / Math.max(1, bulkTranslateProgress.total)) * 100
                    )}%`,
                  }}
                />
              </div>
            </div>

            {bulkTranslating ? (
              <button
                type="button"
                onClick={() => {
                  bulkTranslateStopRef.current = true;
                }}
                className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-extrabold text-rose-800 hover:bg-rose-100"
              >
                {lang === 'pl' ? 'Zatrzymaj' : lang === 'ua' ? 'Зупинити' : 'Остановить'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setBulkTranslateProgress(null)}
                className="rounded-xl border border-purple-300 bg-white/80 px-2.5 py-1 text-xs font-bold text-[#6B21A8] hover:bg-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Fast 1-click Sphere & Sanepid priority filter chips */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-amber-900/15 pt-3">
          <button
            type="button"
            onClick={() => setCategoryFilter('')}
            className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
              categoryFilter === ''
                ? 'border-[#9333EA] bg-[#9333EA] text-white'
                : 'border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82] hover:bg-[#F3E8FF]'
            }`}
          >
            {lang === 'pl' ? 'Wszystkie branże' : lang === 'ua' ? 'Усі сфери' : 'Все сферы'}
          </button>

          {categories.map((cat) => {
            const count = categoryCountMap[cat.id] || 0;
            const active = categoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(active ? '' : cat.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#9333EA] bg-[#9333EA] text-white'
                    : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:border-[#C084FC] hover:bg-[#F3E8FF]'
                }`}
              >
                <span>{pickLocalized(cat.name, lang)}</span>
                <span
                  className={`rounded-md px-1.5 py-0.2 font-mono text-[10px] tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-purple-100 text-[#6B21A8]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() =>
              setSortMode((prev) => (prev === 'sanepid_first' ? 'newest' : 'sanepid_first'))
            }
            className={`ml-auto inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition-colors whitespace-nowrap ${
              sortMode === 'sanepid_first'
                ? 'border-emerald-700 bg-emerald-700 text-white shadow-xs'
                : 'border-emerald-400/70 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
            }`}
          >
            <Stethoscope className="h-3.5 w-3.5 shrink-0" />
            <span>
              {lang === 'pl'
                ? 'Najpierw z sanepidem'
                : lang === 'ua'
                  ? 'Спочатку з санпіном'
                  : 'Сначала с санпином'}
            </span>
          </button>

          {(categoryFilter || audienceFilter || onlyPickedFilter || citizenshipFilter || cityFilter || countryFilter || factoryFilter || candidateAgeFilter || withAgeLimitOnly || search || sortMode !== 'newest') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategoryFilter('');
                setAudienceFilter('');
                setOnlyPickedFilter(false);
                setCitizenshipFilter('');
                setCityFilter('');
                setCountryFilter('');
                setFactoryFilter('');
                setCandidateAgeFilter('');
                setWithAgeLimitOnly(false);
                setSortMode('newest');
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-purple-200 bg-[#F8F4FF] px-2.5 py-1.5 text-xs font-bold text-[#7E22CE] hover:bg-[#F3E8FF]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{lang === 'pl' ? 'Reset' : lang === 'ua' ? 'Скинути' : 'Сброс'}</span>
            </button>
          )}
        </div>

        {/* Audience / Gender Quick-Filter Bar (Women / Men / Couples + Picked view) */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-amber-900/15 pt-3">
          <span className="mr-1 text-xs font-extrabold text-[#4A2B73]">
            {lang === 'pl'
              ? '👥 Dla kogo:'
              : lang === 'ua'
                ? '👥 Для кого:'
                : '👥 Для кого:'}
          </span>

          <button
            type="button"
            onClick={() => setAudienceFilter('')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
              audienceFilter === ''
                ? 'border-[#9333EA] bg-[#9333EA] text-white shadow-xs'
                : 'border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82] hover:bg-[#F3E8FF]'
            }`}
          >
            <span>{lang === 'pl' ? 'Wszyscy' : lang === 'ua' ? 'Усі' : 'Все'}</span>
            <span
              className={`rounded-md px-1.5 py-0.2 font-mono text-[10px] tabular-nums ${
                audienceFilter === '' ? 'bg-white/20 text-white' : 'bg-purple-100 text-[#6B21A8]'
              }`}
            >
              {audienceCountMap.totalInScope}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              setAudienceFilter(audienceFilter === 'forWomen' ? '' : 'forWomen')
            }
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition-colors whitespace-nowrap ${
              audienceFilter === 'forWomen'
                ? 'border-rose-600 bg-rose-600 text-white shadow-xs'
                : 'border-rose-300/80 bg-rose-50/95 text-rose-900 hover:bg-rose-100'
            }`}
          >
            <span>
              👩 {lang === 'pl' ? 'Kobiety' : lang === 'ua' ? 'Жінки' : 'Женщины'}
            </span>
            <span
              className={`rounded-md px-1.5 py-0.2 font-mono text-[10px] tabular-nums ${
                audienceFilter === 'forWomen'
                  ? 'bg-white/20 text-white'
                  : 'bg-rose-200/75 text-rose-900'
              }`}
            >
              {audienceCountMap.forWomen}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              setAudienceFilter(audienceFilter === 'forMen' ? '' : 'forMen')
            }
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition-colors whitespace-nowrap ${
              audienceFilter === 'forMen'
                ? 'border-amber-700 bg-amber-700 text-white shadow-xs'
                : 'border-amber-400/75 bg-amber-50/95 text-amber-950 hover:bg-amber-100'
            }`}
          >
            <span>
              👨 {lang === 'pl' ? 'Mężczyźni' : lang === 'ua' ? 'Чоловіки' : 'Мужчины'}
            </span>
            <span
              className={`rounded-md px-1.5 py-0.2 font-mono text-[10px] tabular-nums ${
                audienceFilter === 'forMen'
                  ? 'bg-white/20 text-white'
                  : 'bg-amber-200/80 text-amber-950'
              }`}
            >
              {audienceCountMap.forMen}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              setAudienceFilter(audienceFilter === 'forCouples' ? '' : 'forCouples')
            }
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition-colors whitespace-nowrap ${
              audienceFilter === 'forCouples'
                ? 'border-fuchsia-700 bg-fuchsia-700 text-white shadow-xs'
                : 'border-fuchsia-300/80 bg-fuchsia-50/95 text-fuchsia-900 hover:bg-fuchsia-100'
            }`}
          >
            <span>
              👫 {lang === 'pl' ? 'Pary' : lang === 'ua' ? 'Пари' : 'Пары'}
            </span>
            <span
              className={`rounded-md px-1.5 py-0.2 font-mono text-[10px] tabular-nums ${
                audienceFilter === 'forCouples'
                  ? 'bg-white/20 text-white'
                  : 'bg-fuchsia-200/75 text-fuchsia-900'
              }`}
            >
              {audienceCountMap.forCouples}
            </span>
          </button>

          {pickedVacancies.length > 0 && (
            <button
              type="button"
              onClick={() => setOnlyPickedFilter((prev) => !prev)}
              className={`ml-auto inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition-colors whitespace-nowrap ${
                onlyPickedFilter
                  ? 'border-[#7E22CE] bg-[#7E22CE] text-white shadow-xs'
                  : 'border-purple-400/80 bg-[#F3E8FF] text-[#581C87] hover:bg-[#E9D5FF]'
              }`}
            >
              <Layers className="h-3.5 w-3.5 shrink-0" />
              <span>
                {lang === 'pl'
                  ? `Tylko w podbiorze (${pickedVacancies.length})`
                  : lang === 'ua'
                    ? `Лише в підборі (${pickedVacancies.length})`
                    : `Только в подборе (${pickedVacancies.length})`}
              </span>
            </button>
          )}
        </div>

        {/* Prominent Accepted Citizenship Quick-Filter Bar */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-amber-900/15 pt-3">
          <span className="mr-1 text-xs font-extrabold text-[#4A2B73]">
            {lang === 'pl'
              ? '🛂 Przyjmowane obywatelstwa:'
              : lang === 'ua'
                ? '🛂 Приймають громадян:'
                : '🛂 Принимаемые гражданства:'}
          </span>
          <button
            type="button"
            onClick={() => setCitizenshipFilter('')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
              citizenshipFilter === ''
                ? 'border-[#9333EA] bg-[#9333EA] text-white shadow-xs'
                : 'border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82] hover:bg-[#F3E8FF]'
            }`}
          >
            <span>{lang === 'pl' ? 'Wszystkie' : lang === 'ua' ? 'Усі країни' : 'Все страны'}</span>
            <span
              className={`rounded-md px-1.5 py-0.2 font-mono text-[10px] tabular-nums ${
                citizenshipFilter === '' ? 'bg-white/20 text-white' : 'bg-purple-100 text-[#6B21A8]'
              }`}
            >
              {citizenshipCountMap.totalInScope}
            </span>
          </button>
          {CITIZENSHIP_OPTIONS.map((opt) => {
            const active = citizenshipFilter === opt.code;
            const count = citizenshipCountMap.map[opt.code] || 0;
            return (
              <button
                key={opt.code}
                type="button"
                onClick={() => setCitizenshipFilter(active ? '' : opt.code)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#9333EA] bg-[#9333EA] text-white shadow-xs'
                    : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:border-[#C084FC] hover:bg-[#F3E8FF]'
                }`}
              >
                <span>
                  {opt.flag} {opt.label[lang]}
                </span>
                <span
                  className={`rounded-md px-1.5 py-0.2 font-mono text-[10px] tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-purple-100 text-[#6B21A8]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}

          {citizenshipCountMap.unspecifiedCount > 0 && (
            <button
              type="button"
              onClick={() =>
                setCitizenshipFilter(citizenshipFilter === 'UNSPECIFIED' ? '' : 'UNSPECIFIED')
              }
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                citizenshipFilter === 'UNSPECIFIED'
                  ? 'border-amber-700 bg-amber-700 text-white shadow-xs'
                  : 'border-amber-400/70 bg-amber-50/90 text-amber-950 hover:bg-amber-100'
              }`}
              title={
                lang === 'pl'
                  ? 'Oferty, w których kolumna obywatelstwa w tabeli była pusta'
                  : lang === 'ua'
                    ? 'Вакансії, де колонка «Приймають громадян» була порожньою'
                    : 'Вакансии, где колонка «Принимаемые гражданства» в таблице была пустой'
              }
            >
              <span>
                ❓ {lang === 'pl' ? 'Nie podano' : lang === 'ua' ? 'Не вказано' : 'Не указано'}
              </span>
              <span
                className={`rounded-md px-1.5 py-0.2 font-mono text-[10px] tabular-nums ${
                  citizenshipFilter === 'UNSPECIFIED'
                    ? 'bg-white/20 text-white'
                    : 'bg-amber-200/80 text-amber-950'
                }`}
              >
                {citizenshipCountMap.unspecifiedCount}
              </span>
            </button>
          )}
        </div>

        {/* Private CRM Candidate Age Filter Bar (checks VacancyPrivateNote.maxAgeLimit) */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-amber-900/15 pt-3">
          <span className="mr-1 inline-flex items-center gap-1 text-xs font-extrabold text-[#4A2B73]">
            <Lock className="h-3.5 w-3.5 text-[#7E22CE]" />
            <span>
              {lang === 'pl'
                ? 'Wiek kandydata (limit CRM):'
                : lang === 'ua'
                  ? 'Вік кандидата (ліміт CRM):'
                  : 'Возраст кандидата (лимит CRM):'}
            </span>
          </span>

          <button
            type="button"
            onClick={() => {
              setCandidateAgeFilter('');
              setWithAgeLimitOnly(false);
            }}
            className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
              !candidateAgeFilter && !withAgeLimitOnly
                ? 'border-[#9333EA] bg-[#9333EA] text-white shadow-xs'
                : 'border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82] hover:bg-[#F3E8FF]'
            }`}
          >
            {lang === 'pl' ? 'Dowolny' : lang === 'ua' ? 'Будь-який' : 'Любой'}
          </button>

          {['35', '40', '45', '50', '55', '60'].map((agePreset) => {
            const active = candidateAgeFilter === agePreset;
            return (
              <button
                key={agePreset}
                type="button"
                onClick={() => setCandidateAgeFilter(active ? '' : agePreset)}
                title={
                  lang === 'pl'
                    ? `Pokaż oferty, które przyjmują kandydata w wieku ${agePreset} lat`
                    : lang === 'ua'
                      ? `Показати вакансії, куди підійде кандидат ${agePreset} років`
                      : `Показать вакансии, куда подойдёт кандидат ${agePreset} лет (без лимита или лимит ≥ ${agePreset})`
                }
                className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap tabular-nums ${
                  active
                    ? 'border-[#9333EA] bg-[#9333EA] text-white shadow-xs'
                    : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:border-[#C084FC] hover:bg-[#F3E8FF]'
                }`}
              >
                {agePreset}{' '}
                {lang === 'pl' ? 'lat' : lang === 'ua' ? 'р.' : 'лет'}
              </button>
            );
          })}

          <div className="flex items-center gap-1">
            <input
              type="number"
              min={18}
              max={80}
              inputMode="numeric"
              value={candidateAgeFilter}
              onChange={(e) => setCandidateAgeFilter(e.target.value)}
              placeholder={lang === 'pl' ? 'Inny wiek' : lang === 'ua' ? 'Свій вік' : 'Свой возраст'}
              aria-label={lang === 'pl' ? 'Wiek kandydata' : lang === 'ua' ? 'Вік кандидата' : 'Возраст кандидата'}
              className="w-24 rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-2.5 py-1.5 text-xs font-bold text-[#2E1065] placeholder:text-[#6B4C8A]/75 focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none tabular-nums"
            />
            {candidateAgeFilter && (
              <button
                type="button"
                onClick={() => setCandidateAgeFilter('')}
                aria-label={lang === 'pl' ? 'Wyczyść wiek' : lang === 'ua' ? 'Скинути вік' : 'Сбросить возраст'}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-purple-200 bg-white/80 text-[#7E22CE] hover:bg-[#F3E8FF]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {(ageLimitedInScopeCount > 0 || unsyncedAgeLimitVacancies.length > 0) && (
            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              {ageLimitedInScopeCount > 0 && (
                <button
                  type="button"
                  onClick={() => setWithAgeLimitOnly((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                    withAgeLimitOnly
                      ? 'border-amber-700 bg-amber-700 text-white shadow-xs'
                      : 'border-amber-400/70 bg-amber-50/90 text-amber-950 hover:bg-amber-100'
                  }`}
                >
                  <span>
                    {lang === 'pl'
                      ? 'Tylko z limitem'
                      : lang === 'ua'
                        ? 'Лише з лімітом'
                        : 'Только с лимитом'}
                  </span>
                  <span
                    className={`rounded-md px-1.5 py-0.2 font-mono text-[10px] tabular-nums ${
                      withAgeLimitOnly ? 'bg-white/20 text-white' : 'bg-amber-200/80 text-amber-950'
                    }`}
                  >
                    {ageLimitedInScopeCount}
                  </span>
                </button>
              )}

              {unsyncedAgeLimitVacancies.length > 0 && (
                <button
                  type="button"
                  disabled={syncingAgeLimits}
                  onClick={handleSyncAgeLimitsToPublic}
                  title={
                    lang === 'pl'
                      ? 'Zsynchronizuj zapisane limity wieku z prywatnych notatek na stronę publiczną'
                      : lang === 'ua'
                        ? 'Вивантажити збережені вікові ліміти з приватних нотаток у фільтр на сайті'
                        : 'Выгрузить сохранённые возрастные лимиты из закрытых заметок в фильтр на сайте'
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/80 bg-emerald-50 px-3 py-1.5 text-xs font-extrabold text-emerald-900 transition-colors hover:bg-emerald-100 disabled:opacity-60 whitespace-nowrap"
                >
                  {syncingAgeLimits ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-700" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5 text-emerald-700" />
                  )}
                  <span>
                    {lang === 'pl'
                      ? `Na stronę (${unsyncedAgeLimitVacancies.length})`
                      : lang === 'ua'
                        ? `На сайт (${unsyncedAgeLimitVacancies.length})`
                        : `На сайт (${unsyncedAgeLimitVacancies.length})`}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Sticky Cumulative Collection Builder Bar */}
      {pickedVacancies.length > 0 && (
        <div className="sticky top-16 z-30 space-y-2.5 rounded-2xl border-2 border-[#9333EA] bg-[#F3E8FF]/95 p-3.5 shadow-lg shadow-purple-900/15 backdrop-blur-md sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#9333EA] text-white">
                <Layers className="h-3.5 w-3.5" />
              </span>
              <div className="text-xs sm:text-sm">
                <span className="font-extrabold text-[#2E1065]">
                  {lang === 'pl'
                    ? `Podbiór ofert: ${pickedVacancies.length}`
                    : lang === 'ua'
                      ? `Підбір вакансій: ${pickedVacancies.length}`
                      : `Подбор вакансий: ${pickedVacancies.length}`}
                </span>
                <span className="ml-2 hidden text-xs font-medium text-[#5B3E82] md:inline">
                  {lang === 'pl'
                    ? 'Zbiorczy — zmieniaj filtry, wybrane zostaną i wyślesz je 1 wspólnym linkiem'
                    : lang === 'ua'
                      ? 'Накопичувальний — можна змінювати фільтри та скинути всі разом за 1 посиланням'
                      : 'Накопительный — можно менять фильтры и скинуть все сразу одной ссылкой'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPickModalOpen(true)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-3 py-1 text-xs font-extrabold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#9333EA] whitespace-nowrap"
              >
                <Send className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {lang === 'pl'
                    ? `Otwórz podbiór (${pickedVacancies.length})`
                    : lang === 'ua'
                      ? `Відкрити підбір (${pickedVacancies.length})`
                      : `Открыть подбор (${pickedVacancies.length})`}
                </span>
              </button>

              <button
                type="button"
                onClick={clearAllPickedVacancies}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-purple-300 bg-white/90 px-2.5 py-1 text-[11px] font-bold text-[#6B21A8] hover:bg-rose-50 hover:text-rose-700"
              >
                <X className="h-3 w-3" />
                <span>{lang === 'pl' ? 'Wyczyść' : lang === 'ua' ? 'Очистити' : 'Сбросить'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {pickedVacancies.map((pv, idx) => (
              <span
                key={pv.id}
                className="inline-flex max-w-[260px] items-center gap-1.5 rounded-lg border border-purple-300 bg-white/95 px-2.5 py-1 text-[11px] font-bold text-[#2E1065]"
              >
                <span className="font-mono text-[10px] font-extrabold text-[#7E22CE]">
                  {idx + 1}.
                </span>
                <span className="truncate">{pickLocalized(pv.title, lang)}</span>
                <button
                  type="button"
                  onClick={() => togglePickVacancy(pv.id)}
                  aria-label="Remove from selection"
                  className="shrink-0 text-[#7E22CE] hover:text-rose-700"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              type="text"
              maxLength={40}
              value={pickedForName}
              onChange={(e) => setPickedForName(e.target.value)}
              placeholder={
                lang === 'pl'
                  ? 'Imię (opcjonalnie, np. Olena — lub zostaw puste)'
                  : lang === 'ua'
                    ? 'Ім’я (необов’язково, напр. Олена — або порожньо)'
                    : 'Имя (необязательно, напр. Елена — или оставьте пустым)'
              }
              className="min-h-[38px] flex-1 rounded-xl border border-purple-300 bg-[#FAF0D7] px-3 py-1.5 text-xs font-semibold text-[#2E1065] placeholder:text-[#6B4C8A]/80 focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
            />

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyPersonalPickLink}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-purple-400/75 bg-white px-3 py-1.5 text-xs font-extrabold text-[#581C87] shadow-2xs hover:bg-[#FAF0D7] whitespace-nowrap"
              >
                {copiedPickLink ? (
                  <Check className="h-3.5 w-3.5 shrink-0 text-[#7E22CE]" />
                ) : (
                  <Link2 className="h-3.5 w-3.5 shrink-0 text-[#7E22CE]" />
                )}
                <span>
                  {lang === 'pl'
                    ? '1 wspólny link'
                    : lang === 'ua'
                      ? '1 спільне посилання'
                      : '1 общая ссылка'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleCopyPersonalPickMessage}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-500/70 bg-emerald-50 px-3 py-1.5 text-xs font-extrabold text-emerald-900 hover:bg-emerald-100 whitespace-nowrap"
              >
                {copiedPickMsg ? (
                  <Check className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <Copy className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>
                  {lang === 'pl'
                    ? 'Wiadomość + link'
                    : lang === 'ua'
                      ? 'Текст + посилання'
                      : 'Текст + ссылка'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Vacancy List (paginated for instant rendering with 250+ vacancies) */}
      <div className="space-y-3">
        {visibleVacancies.map((v) => {
          const city = cityById.get(v.cityId);
          const category = categoryById.get(v.categoryId);
          const pNote = vacancyNotes[v.id];
          const linkedCompany = extractCompanyFromNote(pNote);
          const linkedAgency = linkedCompany ? findMatchingAgency(linkedCompany, agencies) : undefined;
          const hasHandoverChecklist = Boolean(linkedAgency?.candidateChecklist?.trim());
          const isEditingInlineNote = inlineNoteVacancyId === v.id;
          const activeNumber = activeVacancyNumberMap[v.id];
          const isPickedForClient = pickedVacancyIdSet.has(v.id);

          return (
            <div
              key={v.id}
              className={`glass-panel cv-auto rounded-2xl p-4 sm:px-5 sm:py-4 transition-colors ${
                v.status === 'archived' ? 'opacity-75' : ''
              } ${
                isPickedForClient ? 'border-[#9333EA] ring-2 ring-purple-400/40' : ''
              }`}
            >
              <div className="flex flex-col gap-2.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B4C8A]">
                    {v.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => togglePickVacancy(v.id)}
                        title={
                          lang === 'pl'
                            ? 'Dodaj do spersonalizowanej listy dla kandydata'
                            : lang === 'ua'
                              ? 'Додати в персональну підбірку для кандидата'
                              : 'Добавить в персональную подборку для кандидата'
                        }
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-extrabold transition-colors whitespace-nowrap ${
                          isPickedForClient
                            ? 'border-[#9333EA] bg-[#9333EA] text-white shadow-xs'
                            : 'border-purple-300/80 bg-white/95 text-[#6B21A8] hover:border-[#9333EA] hover:bg-[#F3E8FF]'
                        }`}
                      >
                        {isPickedForClient ? (
                          <Check className="h-3 w-3 shrink-0" />
                        ) : (
                          <Plus className="h-3 w-3 shrink-0" />
                        )}
                        <span>
                          {isPickedForClient
                            ? lang === 'pl'
                              ? 'Na liście'
                              : lang === 'ua'
                                ? 'У підбірці'
                                : 'В подборке'
                            : lang === 'pl'
                              ? 'Do listy'
                              : lang === 'ua'
                                ? 'У підбірку'
                                : 'В подборку'}
                        </span>
                      </button>
                    )}
                    {v.status === 'active' && activeNumber !== undefined && (
                      <span className="rounded-md border border-purple-300/90 bg-[#F3E8FF] px-2 py-0.5 font-mono text-[11px] font-extrabold text-[#6B21A8] tabular-nums">
                        № {activeNumber}
                      </span>
                    )}
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                        v.status === 'active'
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                          : 'border-purple-200 bg-purple-50 text-[#6B4C8A]'
                      }`}
                    >
                      {v.status === 'active' ? dict.vacancy.active : dict.vacancy.archived}
                    </span>

                    {/* Confidential Admin-Only Factory Badge right next to Active/Archived */}
                    {pNote?.factoryName ? (
                      <button
                        type="button"
                        onClick={() =>
                          setFactoryFilter((prev) =>
                            prev === pNote.factoryName ? '' : pNote.factoryName
                          )
                        }
                        title={
                          lang === 'pl'
                            ? 'Tylko w CRM (niewidoczne na stronie) — kliknij, aby filtrować zakład'
                            : lang === 'ua'
                              ? 'Тільки в CRM (не видно на сайті) — натисніть, щоб показати всі вакансії цього заводу'
                              : 'Только в CRM (не видно на сайте) — нажмите, чтобы показать все вакансии этого завода'
                        }
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-extrabold transition-colors ${
                          factoryFilter === pNote.factoryName
                            ? 'border-[#9333EA] bg-[#9333EA] text-white'
                            : 'border-amber-600/40 bg-amber-100/90 text-amber-950 hover:border-[#9333EA] hover:bg-[#F3E8FF] hover:text-[#6B21A8]'
                        }`}
                      >
                        <Lock className="h-3 w-3 shrink-0" />
                        <span>{pNote.factoryName}</span>
                      </button>
                    ) : null}

                    {/* Dedicated Partner Company Badge if explicit agencyName differs from factoryName */}
                    {linkedCompany &&
                    linkedCompany.toLowerCase() !== (pNote?.factoryName || '').trim().toLowerCase() &&
                    !(pNote?.factoryName || '').toLowerCase().includes(linkedCompany.toLowerCase()) ? (
                      <button
                        type="button"
                        onClick={() =>
                          setFactoryFilter((prev) =>
                            prev.toLowerCase() === linkedCompany.toLowerCase() ? '' : linkedCompany
                          )
                        }
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-extrabold transition-colors ${
                          factoryFilter.toLowerCase() === linkedCompany.toLowerCase()
                            ? 'border-[#9333EA] bg-[#9333EA] text-white'
                            : 'border-purple-400/70 bg-[#F3E8FF] text-[#6B21A8] hover:border-[#9333EA]'
                        }`}
                      >
                        <Building2 className="h-3 w-3 shrink-0" />
                        <span>{linkedCompany}</span>
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={() =>
                        isEditingInlineNote ? setInlineNoteVacancyId(null) : openInlineNote(v.id)
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-purple-300/70 bg-[#FAF0D7]/90 px-2 py-0.5 text-[11px] font-bold text-[#6B21A8] transition-colors hover:border-[#9333EA] hover:bg-[#F3E8FF]"
                    >
                      <Building2 className="h-3 w-3 shrink-0" />
                      <span>
                        {pNote?.factoryName || pNote?.agencyName || pNote?.note
                          ? lang === 'pl'
                            ? 'Edytuj notatkę'
                            : lang === 'ua'
                              ? 'Змінити нотатку'
                              : 'Изм. заметку'
                          : lang === 'pl'
                            ? '+ Zakład / firma'
                            : lang === 'ua'
                              ? '+ Завод / компанія'
                              : '+ Завод / компания'}
                      </span>
                    </button>

                    <span className="font-semibold text-[#7E22CE]">
                      {(() => {
                        const cInfo = getCountryByCode(getCityCountryCode(city));
                        return `${cInfo.flag} ${city ? pickLocalized(city.name, lang) : pickLocalized(cInfo.name, lang)}`;
                      })()}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{category ? pickLocalized(category.name, lang) : '—'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono font-bold text-[#9333EA] tabular-nums">
                      {pickLocalized(v.salary, lang)}
                    </span>

                    {v.requiresSanepid ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-400/70 bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-emerald-900">
                        <Stethoscope className="h-3 w-3 shrink-0" />
                        <span>
                          {lang === 'pl'
                            ? 'Wymagany sanepid'
                            : lang === 'ua'
                              ? 'Потрібен санпін'
                              : 'Нужен санпин'}
                        </span>
                      </span>
                    ) : (sortMode === 'sanepid_first' || sortMode === 'no_sanepid_first') ? (
                      <span className="inline-flex items-center rounded-md border border-amber-900/15 bg-[#FAF0D7] px-2 py-0.5 text-[11px] font-semibold text-[#6B4C8A]">
                        {lang === 'pl' ? 'Bez sanepidu' : lang === 'ua' ? 'Без санпіну' : 'Без санпина'}
                      </span>
                    ) : null}

                    {(v.nextArrivalDate || (typeof v.spotsLeft === 'number' && v.spotsLeft > 0)) && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/45 bg-amber-100/85 px-2 py-0.5 text-[11px] font-extrabold text-amber-950">
                        <Calendar className="h-3 w-3 shrink-0" />
                        <span>
                          {[
                            v.nextArrivalDate
                              ? `${lang === 'pl' ? 'Przyjazd' : lang === 'ua' ? 'Заїзд' : 'Заезд'} ${formatDayMonth(v.nextArrivalDate, lang)}`
                              : '',
                            typeof v.spotsLeft === 'number' && v.spotsLeft > 0
                              ? formatSpotsLeft(v.spotsLeft, lang)
                              : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </span>
                    )}

                    {/* Paired matching badges */}
                    {v.locationRequirement === 'in_poland_only' && (
                      <span className="rounded-md border border-amber-600/35 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-950">
                        🇵🇱 {lang === 'pl' ? 'Tylko w Polsce' : lang === 'ua' ? 'Тільки в Польщі' : 'Только в Польше'}
                      </span>
                    )}
                    {v.temperatureType === 'cool' && (
                      <span className="rounded-md border border-purple-300/70 bg-[#F3E8FF] px-2 py-0.5 text-[11px] font-bold text-[#6B21A8]">
                        ❄️ {lang === 'pl' ? 'Chłodna hala' : lang === 'ua' ? 'Прохолодний цех' : 'Прохладный цех'}
                      </span>
                    )}
                    {v.shiftType === 'day_only' && (
                      <span className="rounded-md border border-amber-400/60 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                        ☀️ {lang === 'pl' ? 'Tylko dzienne' : lang === 'ua' ? 'Тільки денні' : 'Только дневные'}
                      </span>
                    )}
                    {v.polishRequirement && v.polishRequirement !== 'none' && (
                      <span className="rounded-md border border-purple-300/70 bg-white/80 px-2 py-0.5 text-[11px] font-bold text-[#6B21A8]">
                        🗣️ PL: {dict.polishLevels[v.polishRequirement]}
                      </span>
                    )}
                    {v.requiredDriverCategories && v.requiredDriverCategories.length > 0 && (
                      <span className="rounded-md border border-purple-300/70 bg-[#F3E8FF] px-2 py-0.5 text-[11px] font-extrabold text-[#6B21A8]">
                        🚗 {v.requiredDriverCategories.join(', ')}
                      </span>
                    )}
                    {v.hasPit0Bonus && (
                      <span className="rounded-md border border-emerald-400/70 bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-emerald-900">
                        ✨ PIT-0 (&lt;26)
                      </span>
                    )}
                    {v.acceptedCitizenships && v.acceptedCitizenships.length > 0 && (
                      <span className="rounded-md border border-purple-300/80 bg-[#F3E8FF] px-2 py-0.5 text-[11px] font-extrabold text-[#6B21A8]">
                        🛂{' '}
                        {formatAcceptedCitizenships(
                          v.acceptedCitizenships,
                          v.acceptedCitizenshipOther,
                          lang
                        )}
                      </span>
                    )}
                    {typeof pNote?.maxAgeLimit === 'number' && pNote.maxAgeLimit > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-rose-50 px-2 py-0.5 text-[11px] font-extrabold text-rose-900">
                        <Lock className="h-3 w-3 shrink-0" />
                        <span>
                          {lang === 'pl'
                            ? `Do ${pNote.maxAgeLimit} lat`
                            : lang === 'ua'
                              ? `До ${pNote.maxAgeLimit} років`
                              : `До ${pNote.maxAgeLimit} лет`}
                        </span>
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => openEdit(v)}
                    className="mt-1.5 block text-left text-base font-extrabold text-[#2E1065] transition-colors hover:text-[#7E22CE]"
                  >
                    {pickLocalized(v.title, lang)}
                  </button>

                  <p className="mt-1 line-clamp-1 text-xs text-[#5B3E82]">
                    {pickLocalized(v.shortDescription, lang)}
                  </p>

                  {/* Compact Full-Width Private Recruiter Note Strip (never visible on public site) */}
                  {pNote?.note && !isEditingInlineNote && (
                    <div className="mt-2 flex items-start gap-2 rounded-xl border border-amber-700/25 bg-amber-100/65 px-3 py-1.5 text-xs leading-snug font-medium text-[#2E1065]">
                      <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7E22CE]" />
                      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 break-words">
                        {pNote.note
                          .split(/\r?\n/)
                          .map((line) => line.trim())
                          .filter(Boolean)
                          .map((line, idx, arr) => (
                            <React.Fragment key={idx}>
                              <span>{renderNoteWithSafeLinks(line)}</span>
                              {idx < arr.length - 1 && (
                                <span aria-hidden="true" className="text-amber-700/60">
                                  ·
                                </span>
                              )}
                            </React.Fragment>
                          ))}
                      </div>
                    </div>
                  )}

                  {/* Quick Inline Factory / Private Note Editor */}
                  {isEditingInlineNote && (
                    <div className="mt-3 space-y-2.5 rounded-2xl border border-purple-400/50 bg-[#F3E8FF]/75 p-3.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold text-[#6B21A8]">
                        <span className="inline-flex items-center gap-1.5">
                          <Lock className="h-3.5 w-3.5" />
                          <span>
                            {lang === 'pl'
                              ? 'Tylko dla Ciebie w CRM — nie publikuje się na stronie'
                              : lang === 'ua'
                                ? 'Тільки для вас у CRM — не публікується на сайті'
                                : 'Только для вас в CRM — не публикуется на сайте'}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setInlineNoteVacancyId(null)}
                          className="text-[#5B3E82] hover:text-[#2E1065]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          list="vacancy-company-suggestions"
                          maxLength={200}
                          value={inlineAgencyDraft}
                          onChange={(e) => setInlineAgencyDraft(e.target.value)}
                          placeholder={
                            lang === 'pl'
                              ? 'Firma (np. Компания 5) — dla ankiety dokumentów'
                              : lang === 'ua'
                                ? 'Компанія (напр. Компания 5) — для списку документів'
                                : 'Компания (напр. Компания 5) — для анкеты документов'
                          }
                          className="w-full rounded-xl border border-purple-300 bg-[#FFF8E6] px-3 py-2 text-xs font-bold text-[#2E1065] placeholder:font-normal placeholder:text-[#6B4C8A]/80 focus:border-[#9333EA] focus:outline-none"
                        />
                        <input
                          type="text"
                          maxLength={200}
                          value={inlineFactoryDraft}
                          onChange={(e) => setInlineFactoryDraft(e.target.value)}
                          placeholder={
                            lang === 'pl'
                              ? 'Nazwa zakładu / pracodawcy (np. LG Energy Solution)'
                              : lang === 'ua'
                                ? 'Назва заводу / роботодавця (напр. LG Energy Solution)'
                                : 'Название завода / работодателя (напр. LG Energy Solution)'
                          }
                          className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 text-xs font-bold text-[#2E1065] placeholder:font-normal placeholder:text-[#6B4C8A]/80 focus:border-[#9333EA] focus:outline-none"
                        />
                      </div>

                      <textarea
                        rows={2}
                        maxLength={1500}
                        value={inlineNoteDraft}
                        onChange={(e) => setInlineNoteDraft(e.target.value)}
                        placeholder={
                          lang === 'pl'
                            ? 'Komentarz lub link dla siebie (np. koordynator, stawka partnera, https://...)'
                            : lang === 'ua'
                              ? 'Коментар або посилання для себе (напр. координатор, умови, https://...)'
                              : 'Комментарий или ссылка для себя (напр. координатор, условия партнёра, https://...)'
                        }
                        className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 text-xs font-medium text-[#2E1065] placeholder:text-[#6B4C8A]/80 focus:border-[#9333EA] focus:outline-none"
                      />

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-bold text-[#6B21A8]">
                          {lang === 'pl'
                            ? 'Limit wieku (tylko CRM):'
                            : lang === 'ua'
                              ? 'Ліміт віку (тільки CRM):'
                              : 'Лимит возраста (только CRM):'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setInlineMaxAgeDraft('')}
                          className={`rounded-lg border px-2 py-1 text-[11px] font-bold ${
                            inlineMaxAgeDraft === ''
                              ? 'border-[#9333EA] bg-[#9333EA] text-white'
                              : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60]'
                          }`}
                        >
                          {lang === 'pl' ? 'Bez limitu' : lang === 'ua' ? 'Без ліміту' : 'Без лимита'}
                        </button>
                        {AGE_LIMIT_PRESETS.map((ageNum) => (
                          <button
                            key={ageNum}
                            type="button"
                            onClick={() => setInlineMaxAgeDraft(String(ageNum))}
                            className={`rounded-lg border px-2 py-1 text-[11px] font-bold tabular-nums ${
                              inlineMaxAgeDraft === String(ageNum)
                                ? 'border-rose-700 bg-rose-700 text-white'
                                : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60]'
                            }`}
                          >
                            ≤{ageNum}
                          </button>
                        ))}
                      </div>

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setInlineNoteVacancyId(null)}
                          className="rounded-lg border border-amber-900/20 bg-[#FAF0D7] px-3 py-1.5 text-xs font-semibold text-[#5B3E82]"
                        >
                          {vt.cancel}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveInlineNote(v.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#9333EA] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#7E22CE]"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>{vt.save}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Actions — clean full-width bottom bar so card text never gets squeezed */}
                <div className="flex flex-wrap items-center gap-2 border-t border-amber-900/10 pt-2.5">
                  {v.status === 'active' &&
                    onRefreshVacancy &&
                    (() => {
                      const lastRef = v.updatedAt || v.createdAt;
                      const ageDays = lastRef
                        ? Math.floor((Date.now() - new Date(lastRef).getTime()) / (1000 * 60 * 60 * 24))
                        : 0;
                      const isExpiredArrival = Boolean(v.nextArrivalDate && v.nextArrivalDate < todayIso);
                      const isStale = ageDays >= 14 || isExpiredArrival;
                      if (!isStale) return null;
                      return (
                        <button
                          type="button"
                          onClick={() => onRefreshVacancy(v.id)}
                          title="Подтвердить актуальность вакансии на сегодня"
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-500/70 bg-amber-100/95 px-3 py-1.5 text-xs font-extrabold text-amber-950 transition-colors hover:bg-amber-200 whitespace-nowrap"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>{isExpiredArrival ? 'Заезд прошёл' : `Обновить (${ageDays}д)`}</span>
                        </button>
                      );
                    })()}

                  <button
                    type="button"
                    onClick={() => openEdit(v)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-purple-300 bg-[#F3E8FF] px-3 py-1.5 text-xs font-bold text-[#6B21A8] transition-colors hover:border-[#9333EA] hover:bg-[#E9D5FF] hover:text-[#2E1065] whitespace-nowrap"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>{lang === 'ua' ? 'Редагувати' : lang === 'pl' ? 'Edytuj' : 'Редактировать'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setHandoverVacancy(v)}
                    title={
                      lang === 'pl'
                        ? 'Otwórz listę wymaganych dokumentów / ankietę dla tej firmy i wyślij kandydatowi'
                        : lang === 'ua'
                          ? 'Відкрити список документів / анкету для цієї компанії та надіслати кандидату'
                          : 'Открыть список документов / анкету этой компании и отправить кандидату в WhatsApp / Viber'
                    }
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition-colors whitespace-nowrap ${
                      hasHandoverChecklist
                        ? 'border-emerald-500/80 bg-emerald-50 text-emerald-950 hover:bg-emerald-100'
                        : linkedCompany
                          ? 'border-purple-400/80 bg-[#F3E8FF] text-[#6B21A8] hover:bg-[#E9D5FF]'
                          : 'border-amber-600/35 bg-[#FAF0D7] text-[#3B1F60] hover:border-[#9333EA] hover:bg-[#F3E8FF]'
                    }`}
                  >
                    <ClipboardList className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {linkedCompany
                        ? lang === 'pl'
                          ? `Dokumenty (${linkedCompany})`
                          : lang === 'ua'
                            ? `Документи (${linkedCompany})`
                            : `Документы (${linkedCompany})`
                        : lang === 'pl'
                          ? 'Dokumenty / Firma'
                          : lang === 'ua'
                            ? 'Документи / Компанія'
                            : 'Документы / Компания'}
                    </span>
                    {hasHandoverChecklist && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopyDirectLink(v.id)}
                    title={vt.copyDirectLink}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-purple-200 bg-white/95 px-3 py-1.5 text-xs font-bold text-[#7E22CE] hover:border-[#C084FC] hover:bg-[#F3E8FF] whitespace-nowrap"
                  >
                    {copiedLinkId === v.id ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Link2 className="h-3.5 w-3.5" />
                    )}
                    <span>{vt.copyDirectLink}</span>
                  </button>

                  {v.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => togglePickVacancy(v.id)}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition-colors whitespace-nowrap ${
                        isPickedForClient
                          ? 'border-[#9333EA] bg-[#9333EA] text-white shadow-xs hover:bg-[#7E22CE]'
                          : 'border-purple-400/75 bg-[#F3E8FF] text-[#581C87] hover:border-[#9333EA] hover:bg-[#E9D5FF]'
                      }`}
                    >
                      {isPickedForClient ? (
                        <Check className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <Plus className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>
                        {isPickedForClient
                          ? lang === 'pl'
                            ? `W podbiorze (#${pickedVacancyIds.indexOf(v.id) + 1})`
                            : lang === 'ua'
                              ? `У підборі (#${pickedVacancyIds.indexOf(v.id) + 1})`
                              : `В подборе (#${pickedVacancyIds.indexOf(v.id) + 1})`
                          : lang === 'pl'
                            ? 'W podbiór'
                            : lang === 'ua'
                              ? 'У підбір'
                              : 'В подбор'}
                      </span>
                    </button>
                  )}

                  {v.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => setMatchVacancy(v)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-400/60 bg-emerald-50/95 px-3 py-1.5 text-xs font-extrabold text-emerald-900 transition-colors hover:border-emerald-600 hover:bg-emerald-100 whitespace-nowrap"
                    >
                      <UserCheck className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {lang === 'pl'
                          ? 'Dobierz z bazy'
                          : lang === 'ua'
                            ? 'Підбір із бази'
                            : 'Подбор из базы'}
                      </span>
                      {(matchCountByVacancy[v.id] || 0) > 0 && (
                        <span className="rounded-md bg-emerald-700 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-white tabular-nums">
                          {matchCountByVacancy[v.id]}
                        </span>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setPostVacancy(v)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#C084FC] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#A855F7] whitespace-nowrap"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{vt.createPost}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDuplicateVacancy(v)}
                    title={vt.duplicate}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-purple-200 bg-white/90 text-[#5B3E82] hover:border-[#C084FC] hover:bg-[#F3E8FF] hover:text-[#2E1065]"
                  >
                    <Copy className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleArchive(v.id)}
                    title={v.status === 'active' ? vt.archive : vt.restore}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-purple-200 bg-white/90 text-[#5B3E82] hover:border-[#C084FC] hover:bg-[#F3E8FF] hover:text-[#2E1065]"
                  >
                    {v.status === 'active' ? (
                      <Archive className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>

                  {confirmDeleteId === v.id ? (
                    <div className="flex items-center gap-1 rounded-xl border border-rose-300 bg-rose-50 px-2 py-1">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteVacancy(v.id);
                          setConfirmDeleteId(null);
                        }}
                        className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-bold text-white"
                      >
                        {vt.delete}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-lg px-2 py-1 text-xs font-semibold text-rose-800"
                      >
                        ✕
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(v.id)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-200 bg-white/95 px-3 py-1.5 text-xs font-bold text-rose-700 hover:border-rose-300 hover:bg-rose-50 whitespace-nowrap"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{vt.delete}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {filteredVacancies.length > CRM_PAGE_SIZE && (
          <div className="flex flex-col items-center justify-center gap-2.5 pt-4">
            <p className="font-mono text-xs font-bold text-[#4A2B73] tabular-nums">
              {lang === 'pl'
                ? `Pokazano ${visibleVacancies.length} z ${filteredVacancies.length}`
                : lang === 'ua'
                  ? `Показано ${visibleVacancies.length} із ${filteredVacancies.length}`
                  : `Показано ${visibleVacancies.length} из ${filteredVacancies.length}`}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {hiddenVacanciesCount > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((prev) => prev + CRM_PAGE_SIZE)}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-5 py-2 text-xs font-extrabold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#9333EA]"
                  >
                    {lang === 'pl'
                      ? `Pokaż kolejne ${Math.min(CRM_PAGE_SIZE, hiddenVacanciesCount)} (zostało ${hiddenVacanciesCount})`
                      : lang === 'ua'
                        ? `Показати ще ${Math.min(CRM_PAGE_SIZE, hiddenVacanciesCount)} (залишилось ${hiddenVacanciesCount})`
                        : `Показать ещё ${Math.min(CRM_PAGE_SIZE, hiddenVacanciesCount)} (осталось ${hiddenVacanciesCount})`}
                  </button>
                  {hiddenVacanciesCount > CRM_PAGE_SIZE && (
                    <button
                      type="button"
                      onClick={() => setVisibleLimit(filteredVacancies.length)}
                      className="inline-flex min-h-[42px] items-center rounded-xl border border-purple-300 bg-[#F3E8FF] px-4 py-2 text-xs font-extrabold text-[#6B21A8] hover:border-[#9333EA]"
                    >
                      {lang === 'pl'
                        ? `Pokaż wszystkie (${filteredVacancies.length})`
                        : lang === 'ua'
                          ? `Показати всі (${filteredVacancies.length})`
                          : `Показать все (${filteredVacancies.length})`}
                    </button>
                  )}
                </>
              )}
              {visibleLimit > CRM_PAGE_SIZE && (
                <button
                  type="button"
                  onClick={() => setVisibleLimit(CRM_PAGE_SIZE)}
                  className="inline-flex min-h-[42px] items-center rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-4 py-2 text-xs font-bold text-[#3B1F60] hover:bg-[#F3E8FF]"
                >
                  {lang === 'pl' ? 'Zwiń' : lang === 'ua' ? 'Згорнути' : 'Свернуть'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Create / Edit Vacancy Modal */}
      <AnimatePresence>
        {editorOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setEditorOpen(false)}
              className="fixed inset-0 bg-[#2E1065]/45 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.97 }}
              className="glass-panel-strong relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl"
            >
              <div className="flex items-center justify-between border-b border-purple-200/80 px-6 py-4">
                <h2 className="text-lg font-extrabold text-[#2E1065]">
                  {editingId ? vt.editVacancy : vt.createVacancy}
                </h2>
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSave} className="flex flex-1 flex-col overflow-hidden">
                <div className="space-y-4 overflow-y-auto p-6">
                  {/* Fast Vacancy Parser from raw coordinator Telegram / WhatsApp / Viber message */}
                  <div className="rounded-2xl border-2 border-purple-400/70 bg-gradient-to-br from-[#F3E8FF]/90 to-[#FAF0D7]/90 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAiParser((prev) => !prev)}
                        className="inline-flex items-center gap-2 text-left text-xs font-extrabold text-[#581C87]"
                      >
                        <Wand2 className="h-4 w-4 shrink-0 text-[#9333EA]" />
                        <span>
                          {lang === 'pl'
                            ? '⚡ Wklej wiadomość z Telegrama / WhatsAppa — system sam wypełni pola'
                            : lang === 'ua'
                              ? '⚡ Вставте повідомлення з Telegram / WhatsApp — система сама заповнить поля'
                              : '⚡ Вставьте сообщение из Telegram / WhatsApp — система сама заполнит поля'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAiParser((prev) => !prev)}
                        className="rounded-lg border border-purple-300 bg-white/90 px-2.5 py-1 text-[11px] font-bold text-[#6B21A8] hover:bg-[#F3E8FF]"
                      >
                        {showAiParser
                          ? lang === 'pl'
                            ? 'Zwiń'
                            : lang === 'ua'
                              ? 'Згорнути'
                              : 'Свернуть'
                          : lang === 'pl'
                            ? 'Otwórz'
                            : lang === 'ua'
                              ? 'Відкрити'
                              : 'Открыть'}
                      </button>
                    </div>

                    {showAiParser && (
                      <div className="mt-3 space-y-2.5">
                        <textarea
                          ref={messageParserTextareaRef}
                          rows={4}
                          maxLength={6000}
                          value={rawAgencyText}
                          onChange={(e) => setRawAgencyText(e.target.value)}
                          placeholder={
                            lang === 'pl'
                              ? 'Wklej zwykłą wiadomość od koordynatora (miasto, stawka, zakwaterowanie, pary, data przyjazdu, wiek, zakład)...'
                              : lang === 'ua'
                                ? 'Вставте звичайне повідомлення від координатора (місто, ставка, житло, пари, дата заїзду, вік, завод)...'
                                : 'Вставьте обычное сообщение от координатора (город, ставка, жильё, пол/пары, дата заезда, возраст, завод)...'
                          }
                          className="w-full rounded-xl border border-purple-300/80 bg-white/95 px-3 py-2 text-xs font-medium text-[#2E1065] placeholder:text-[#6B4C8A]/75 focus:border-[#9333EA] focus:outline-none"
                        />
                        {parseError && (
                          <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                            {parseError}
                          </div>
                        )}
                        {parsedDetectedBadges.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-emerald-300/80 bg-emerald-50/90 px-3 py-2">
                            <span className="text-[11px] font-extrabold text-emerald-900">
                              {lang === 'pl' ? 'Wykryto:' : lang === 'ua' ? 'Розпізнано:' : 'Найдено:'}
                            </span>
                            {parsedDetectedBadges.map((badge, idx) => (
                              <span
                                key={`${badge}-${idx}`}
                                className="rounded-lg border border-emerald-300 bg-white px-2 py-0.5 text-[11px] font-bold text-emerald-950"
                              >
                                {badge}
                              </span>
                            ))}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-[#5B3E82]">
                            {lang === 'pl'
                              ? 'Kontakty koordynatora zostaną usunięte, a zakład i wiek trafią tylko do CRM.'
                              : lang === 'ua'
                                ? 'Контакти координатора прибираються, а завод і вік потраплять лише в CRM.'
                                : 'Телефоны координатора убираются, а завод и возраст попадут только в CRM.'}
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={rawAgencyText.trim().length < 10}
                              onClick={handleInstantParseMessage}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-4 py-1.5 text-xs font-extrabold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#9333EA] disabled:opacity-55"
                            >
                              <Wand2 className="h-3.5 w-3.5" />
                              <span>
                                {lang === 'pl'
                                  ? 'Wypełnij błyskawicznie'
                                  : lang === 'ua'
                                    ? 'Розібрати миттєво'
                                    : 'Разобрать мгновенно'}
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={parsingAgencyText || rawAgencyText.trim().length < 15}
                              onClick={handleParseAgencyText}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-purple-400/80 bg-white/95 px-3 py-1.5 text-xs font-extrabold text-[#6B21A8] hover:bg-[#F3E8FF] disabled:opacity-55"
                            >
                              {parsingAgencyText ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Sparkles className="h-3.5 w-3.5" />
                              )}
                              <span>
                                {parsingAgencyText
                                  ? lang === 'pl'
                                    ? 'Tłumaczę...'
                                    : lang === 'ua'
                                      ? 'Перекладаю...'
                                      : 'Перевожу...'
                                  : lang === 'pl'
                                    ? '+ Przetłumacz RU/UA/PL'
                                    : lang === 'ua'
                                      ? '+ Переклад RU/UA/PL'
                                      : '+ Перевод RU/UA/PL'}
                              </span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="space-y-3 rounded-2xl border border-amber-900/20 bg-[#F3E4BE]/90 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex rounded-xl border border-amber-900/20 bg-[#FAF0D7] p-1">
                        <button
                          type="button"
                          onClick={() => setMultiLang(false)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                            !multiLang ? 'bg-[#9333EA] text-white' : 'text-[#5B3E82]'
                          }`}
                        >
                          {vt.singleLangMode}
                        </button>
                        <button
                          type="button"
                          onClick={() => setMultiLang(true)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                            multiLang ? 'bg-[#9333EA] text-white' : 'text-[#5B3E82]'
                          }`}
                        >
                          {vt.multiLangMode}
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {multiLang && (
                          <div className="inline-flex rounded-xl border border-amber-900/20 bg-[#FAF0D7] p-1">
                            {(['ua', 'pl', 'ru'] as Language[]).map((l) => (
                              <button
                                key={l}
                                type="button"
                                onClick={() => setEditorLangTab(l)}
                                className={`rounded-lg px-3 py-1 text-xs font-bold uppercase ${
                                  editorLangTab === l
                                    ? 'bg-[#9333EA] text-white'
                                    : 'text-[#5B3E82]'
                                }`}
                              >
                                {l}
                              </button>
                            ))}
                          </div>
                        )}

                        <button
                          type="button"
                          disabled={translating}
                          onClick={handleTranslateNow}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-purple-400/60 bg-[#F3E8FF] px-3 py-1.5 text-xs font-bold text-[#6B21A8] transition-colors hover:border-[#9333EA] hover:bg-[#E9D5FF] disabled:opacity-60 whitespace-nowrap"
                        >
                          {translating ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Languages className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {translating
                              ? lang === 'pl'
                                ? 'Tłumaczenie...'
                                : lang === 'ua'
                                  ? 'Перекладаємо...'
                                  : 'Переводим...'
                              : lang === 'pl'
                                ? 'Przetłumacz UA/PL/RU'
                                : lang === 'ua'
                                  ? 'Перекласти UA/PL/RU'
                                  : 'Перевести UA/PL/RU'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {!multiLang && (
                      <label className="flex cursor-pointer items-center gap-2.5 border-t border-amber-900/15 pt-2.5 text-xs font-bold text-[#2E1065]">
                        <input
                          type="checkbox"
                          checked={autoTranslateOnSave}
                          onChange={(e) => setAutoTranslateOnSave(e.target.checked)}
                          className="h-4 w-4 shrink-0 accent-[#9333EA]"
                        />
                        <span>
                          {lang === 'pl'
                            ? 'Automatycznie przetłumacz na UA, PL i RU przy zapisie'
                            : lang === 'ua'
                              ? 'Автоматично перекладати на UA, PL та RU під час збереження'
                              : 'Автоматически переводить на UA, PL и RU при сохранении'}
                        </span>
                      </label>
                    )}

                    {translateError && (
                      <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                        {translateError}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                      {vt.titleLabel} {multiLang ? `(${editorLangTab.toUpperCase()})` : ''} *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={200}
                      value={currentFieldValue(title)}
                      onChange={(e) => updateLocalizedField(setTitle, e.target.value)}
                      className={inputBase}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                        {dict.filters.countryLabel}
                      </label>
                      <select
                        value={editorCountryCode}
                        onChange={(e) => handleEditorCountryChange(e.target.value as CountryCode)}
                        className={inputBase}
                      >
                        {EUROPEAN_COUNTRIES.map((country) => (
                          <option key={country.code} value={country.code}>
                            {country.flag} {pickLocalized(country.name, lang)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                        {vt.cityLabel}
                      </label>
                      <select
                        value={cityId}
                        onChange={(e) => setCityId(e.target.value)}
                        className={inputBase}
                      >
                        {editorCitiesForCountry.map((c) => (
                          <option key={c.id} value={c.id}>
                            {pickLocalized(c.name, lang)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Quick 1-click Sphere (Category) Buttons */}
                  <div>
                    <span className="mb-2 block text-xs font-bold text-[#2E1065]">
                      {vt.categoryLabel}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {categories.map((cat) => {
                        const active = categoryId === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setCategoryId(cat.id)}
                            className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                              active
                                ? 'border-[#9333EA] bg-[#9333EA] text-white shadow-xs'
                                : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:border-[#C084FC] hover:bg-[#F3E8FF]'
                            }`}
                          >
                            {pickLocalized(cat.name, lang)}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Quick 1-click Sanepid Buttons */}
                  <div className="rounded-2xl border border-emerald-400/45 bg-emerald-50/55 p-3.5">
                    <span className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-[#2E1065]">
                      <Stethoscope className="h-3.5 w-3.5 text-emerald-700" />
                      <span>
                        {lang === 'pl'
                          ? 'Książeczka sanepidowska (Sanepid)'
                          : lang === 'ua'
                            ? 'Санкнижка (Санпін)'
                            : 'Санкнижка (Санпин)'}
                      </span>
                    </span>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => setRequiresSanepid(false)}
                        className={`rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                          !requiresSanepid
                            ? 'border-[#9333EA] bg-[#9333EA] text-white shadow-xs'
                            : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:bg-[#F3E8FF]'
                        }`}
                      >
                        {lang === 'pl'
                          ? 'Bez sanepidu (nie jest wymagany)'
                          : lang === 'ua'
                            ? 'Без санпіну (не потрібен)'
                            : 'Без санпина (не требуется)'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRequiresSanepid(true)}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                          requiresSanepid
                            ? 'border-emerald-700 bg-emerald-700 text-white shadow-xs'
                            : 'border-emerald-400/60 bg-white/90 text-emerald-900 hover:bg-emerald-100/70'
                        }`}
                      >
                        <Stethoscope className="h-3.5 w-3.5" />
                        <span>
                          {lang === 'pl'
                            ? 'Wymagany sanepid (można wyrobić)'
                            : lang === 'ua'
                              ? 'Потрібен санпін (можна оформити)'
                              : 'Нужен санпин (можно оформить)'}
                        </span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                        {vt.salaryLabel} {multiLang ? `(${editorLangTab.toUpperCase()})` : ''}
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={120}
                        value={currentFieldValue(salary)}
                        onChange={(e) => updateLocalizedField(setSalary, e.target.value)}
                        className={inputBase}
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                        {vt.statusLabel}
                      </label>
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value as VacancyStatus)}
                        className={inputBase}
                      >
                        <option value="active">{dict.vacancy.active}</option>
                        <option value="archived">{dict.vacancy.archived}</option>
                      </select>
                    </div>
                  </div>

                  {/* Next arrival date & remaining spots (shown publicly on cards) */}
                  <div className="grid grid-cols-1 gap-4 rounded-2xl border border-amber-500/35 bg-amber-100/50 p-3.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#2E1065]">
                        <Calendar className="h-3.5 w-3.5 text-[#7E22CE]" />
                        <span>
                          {lang === 'pl'
                            ? 'Data najbliższego przyjazdu (opcjonalnie)'
                            : lang === 'ua'
                              ? 'Дата найближчого заїзду (необов’язково)'
                              : 'Дата ближайшего заезда (необязательно)'}
                        </span>
                      </label>
                      <input
                        type="date"
                        value={nextArrivalDate}
                        onChange={(e) => setNextArrivalDate(e.target.value)}
                        className={inputBase}
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                        {lang === 'pl'
                          ? 'Ile wolnych miejsc zostało (opcjonalnie)'
                          : lang === 'ua'
                            ? 'Скільки вільних місць залишилось'
                            : 'Сколько мест осталось (необязательно)'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={500}
                        value={spotsLeft}
                        onChange={(e) => setSpotsLeft(e.target.value)}
                        placeholder={lang === 'pl' ? 'Np. 3' : lang === 'ua' ? 'Напр. 3' : 'Напр. 3'}
                        className={inputBase}
                      />
                    </div>
                  </div>

                  <div>
                    <span className="mb-2 block text-xs font-bold text-[#2E1065]">
                      {vt.tagsLabel}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {ALL_TAGS.map((t) => {
                        const active = tags.includes(t);
                        return (
                          <button
                            key={t}
                            type="button"
                            onClick={() => toggleTag(t)}
                            className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                              active
                                ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                : 'border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82]'
                            }`}
                          >
                            {dict.tags[t]}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Paired Smart-Matching Vacancy Conditions (1-tap buttons) */}
                  <div className="space-y-3.5 rounded-2xl border border-amber-900/20 bg-[#EFE1B8]/70 p-4">
                    <div className="text-xs font-extrabold uppercase tracking-wide text-[#6B21A8]">
                      {lang === 'pl'
                        ? 'Parametry do szybkiego doboru kandydatów'
                        : lang === 'ua'
                          ? 'Параметри для швидкого підбору кандидатів'
                          : 'Параметры для быстрого автоподбора кандидатов'}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {/* Location requirement */}
                      <div>
                        <span className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                          {lang === 'pl'
                            ? 'Skąd bierzemy kandydatów'
                            : lang === 'ua'
                              ? 'Звідки беремо кандидатів'
                              : 'Откуда берём кандидатов'}
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => setLocationRequirement('accepts_abroad')}
                            className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                              locationRequirement === 'accepts_abroad'
                                ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60]'
                            }`}
                          >
                            {lang === 'pl'
                              ? 'Bierzemy z przyjazdem'
                              : lang === 'ua'
                                ? 'Беремо з приїздом'
                                : 'Берём с приездом'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setLocationRequirement('in_poland_only')}
                            className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                              locationRequirement === 'in_poland_only'
                                ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60]'
                            }`}
                          >
                            🇵🇱{' '}
                            {lang === 'pl'
                              ? 'Tylko już w Polsce'
                              : lang === 'ua'
                                ? 'Тільки вже в Польщі'
                                : 'Только уже в Польше'}
                          </button>
                        </div>
                      </div>

                      {/* Temperature */}
                      <div>
                        <span className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                          {lang === 'pl'
                            ? 'Temperatura na obiekcie'
                            : lang === 'ua'
                              ? 'Температура на об’єкті'
                              : 'Температура на объекте'}
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => setTemperatureType('warm')}
                            className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                              temperatureType === 'warm'
                                ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60]'
                            }`}
                          >
                            {lang === 'pl'
                              ? 'Ciepłe pomieszczenie'
                              : lang === 'ua'
                                ? 'Тепле приміщення'
                                : 'Тёплое помещение'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setTemperatureType('cool')}
                            className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                              temperatureType === 'cool'
                                ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60]'
                            }`}
                          >
                            ❄️{' '}
                            {lang === 'pl'
                              ? 'Chłodna hala (+2…+8°C)'
                              : lang === 'ua'
                                ? 'Прохолодний цех (+2…+8°C)'
                                : 'Прохладный цех (+2…+8°C)'}
                          </button>
                        </div>
                      </div>

                      {/* Shift type */}
                      <div>
                        <span className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                          {lang === 'pl' ? 'Zmiany' : lang === 'ua' ? 'Зміни' : 'Смены'}
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => setShiftType('day_and_night')}
                            className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                              shiftType === 'day_and_night'
                                ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60]'
                            }`}
                          >
                            {lang === 'pl'
                              ? 'Dzienne i nocne'
                              : lang === 'ua'
                                ? 'Денні та нічні'
                                : 'Дневные и ночные'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setShiftType('day_only')}
                            className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                              shiftType === 'day_only'
                                ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60]'
                            }`}
                          >
                            ☀️{' '}
                            {lang === 'pl'
                              ? 'Tylko dzienne'
                              : lang === 'ua'
                                ? 'Тільки денні'
                                : 'Только дневные'}
                          </button>
                        </div>
                      </div>

                      {/* Work hours */}
                      <div>
                        <span className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                          {lang === 'pl'
                            ? 'Godziny pracy'
                            : lang === 'ua'
                              ? 'Графік годин'
                              : 'График часов'}
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {(
                            [
                              {
                                id: '10_12h' as VacancyWorkHours,
                                label: lang === 'pl' ? '10–12 godz.' : lang === 'ua' ? '10–12 год' : '10–12 часов',
                              },
                              {
                                id: '8h' as VacancyWorkHours,
                                label: lang === 'pl' ? '8 godz.' : lang === 'ua' ? '8 год' : '8 часов',
                              },
                              {
                                id: 'flexible' as VacancyWorkHours,
                                label: lang === 'pl' ? 'Elastyczny' : lang === 'ua' ? 'Гнучкий' : 'Гибкий',
                              },
                            ]
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setWorkHours(opt.id)}
                              className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                                workHours === opt.id
                                  ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                  : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Polish requirement */}
                      <div>
                        <span className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                          {lang === 'pl'
                            ? 'Wymagany język polski'
                            : lang === 'ua'
                              ? 'Польська мова'
                              : 'Польский язык'}
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {(['none', 'basic', 'conversational'] as VacancyPolishRequirement[]).map(
                            (plReq) => (
                              <button
                                key={plReq}
                                type="button"
                                onClick={() => setPolishRequirement(plReq)}
                                className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                                  polishRequirement === plReq
                                    ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                    : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60]'
                                }`}
                              >
                                {dict.polishLevels[plReq]}
                              </button>
                            )
                          )}
                        </div>
                      </div>

                      {/* PIT-0 bonus under 26 */}
                      <div>
                        <span className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                          {lang === 'pl'
                            ? 'Dodatek do 26 lat (PIT-0)'
                            : lang === 'ua'
                              ? 'Надбавка до 26 років (PIT-0)'
                              : 'Надбавка до 26 лет (PIT-0)'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setHasPit0Bonus((v) => !v)}
                          className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                            hasPit0Bonus
                              ? 'border-emerald-700 bg-emerald-700 text-white'
                              : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:border-emerald-500'
                          }`}
                        >
                          ✨{' '}
                          {lang === 'pl'
                            ? 'Wyższa stawka do 26 lat (PIT-0)'
                            : lang === 'ua'
                              ? 'Ставка вища до 26 років (PIT-0)'
                              : 'Ставка выше до 26 лет (PIT-0)'}
                        </button>
                      </div>
                    </div>

                    {/* Required Driver License / UDT */}
                    <div className="border-t border-amber-900/15 pt-3">
                      <span className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                        {lang === 'pl'
                          ? 'Wymagane prawo jazdy / UDT'
                          : lang === 'ua'
                            ? 'Потрібні права / UDT'
                            : 'Нужны права / UDT'}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setRequiredDriverCategories([])}
                          className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                            requiredDriverCategories.length === 0
                              ? 'border-[#9333EA] bg-[#9333EA] text-white'
                              : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60]'
                          }`}
                        >
                          {lang === 'pl'
                            ? 'Nie wymagane'
                            : lang === 'ua'
                              ? 'Не потрібні'
                              : 'Не нужны'}
                        </button>
                        {ALL_DRIVER_CATS.map((cat) => {
                          const active = requiredDriverCategories.includes(cat);
                          return (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => toggleRequiredDriver(cat)}
                              className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                                active
                                  ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                  : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60]'
                              }`}
                            >
                              {dict.driverCategories[cat]}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Accepted Citizenships / Countries */}
                    <div className="border-t border-amber-900/15 pt-3">
                      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-xs font-bold text-[#2E1065]">
                          {lang === 'pl'
                            ? 'Przyjmowane obywatelstwo (kraje)'
                            : lang === 'ua'
                              ? 'Кого приймають (громадянство / країни)'
                              : 'Кого принимают (гражданство / страны)'}
                        </span>
                        <span className="text-[11px] font-medium text-[#6B4C8A]">
                          {lang === 'pl'
                            ? 'Puste = wszystkie kraje · można wybrać 1 lub kilka'
                            : lang === 'ua'
                              ? 'Не обрано = усі країни · можна обрати 1 або кілька'
                              : 'Не выбрано = все страны · можно выбрать 1 или несколько'}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setAcceptedCitizenships([]);
                            setAcceptedCitizenshipOther('');
                          }}
                          className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                            acceptedCitizenships.length === 0
                              ? 'border-[#9333EA] bg-[#9333EA] text-white'
                              : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60]'
                          }`}
                        >
                          🌍{' '}
                          {lang === 'pl'
                            ? 'Wszystkie kraje'
                            : lang === 'ua'
                              ? 'Усі країни'
                              : 'Все страны'}
                        </button>
                        {CITIZENSHIP_OPTIONS.map((opt) => {
                          const active = acceptedCitizenships.includes(opt.code);
                          return (
                            <button
                              key={opt.code}
                              type="button"
                              onClick={() => toggleAcceptedCitizenship(opt.code)}
                              className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                                active
                                  ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                  : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:border-[#A855F7]'
                              }`}
                            >
                              {opt.flag} {opt.label[lang]}
                            </button>
                          );
                        })}
                      </div>
                      {acceptedCitizenships.includes('OTHER') && (
                        <div className="mt-2">
                          <input
                            type="text"
                            maxLength={120}
                            value={acceptedCitizenshipOther}
                            onChange={(e) => setAcceptedCitizenshipOther(e.target.value)}
                            placeholder={
                              lang === 'pl'
                                ? 'Jakie inne kraje są akceptowane? Np.: Armenia, Uzbekistan...'
                                : lang === 'ua'
                                  ? 'Які ще країни приймають? Напр.: Вірменія, Узбекистан...'
                                  : 'Какие ещё страны принимают? Напр.: Армения, Узбекистан, Колумбия...'
                            }
                            className={inputBase}
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                      {vt.shortDescLabel} {multiLang ? `(${editorLangTab.toUpperCase()})` : ''}
                    </label>
                    <textarea
                      rows={2}
                      maxLength={600}
                      value={currentFieldValue(shortDesc)}
                      onChange={(e) => updateLocalizedField(setShortDesc, e.target.value)}
                      className={inputBase}
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                      {vt.fullDescLabel} {multiLang ? `(${editorLangTab.toUpperCase()})` : ''}
                    </label>
                    <textarea
                      rows={5}
                      maxLength={4000}
                      value={currentFieldValue(fullDesc)}
                      onChange={(e) => updateLocalizedField(setFullDesc, e.target.value)}
                      className={inputBase}
                    />
                  </div>

                  {/* Strictly Private Admin-Only Factory & Note Box */}
                  <div className="space-y-3 rounded-2xl border border-purple-400/50 bg-[#F3E8FF]/70 p-4">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-[#6B21A8]">
                      <Lock className="h-4 w-4 shrink-0" />
                      <span>
                        {lang === 'pl'
                          ? 'Tylko dla Ciebie w CRM (NIE publikuje się na stronie)'
                          : lang === 'ua'
                            ? 'Тільки для вас у CRM (НЕ публікується на сайті)'
                            : 'Только для вас в CRM (НЕ публикуется на сайте)'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                          {lang === 'pl'
                            ? 'Firma partnerska / Przekazanie (np. Компания 5)'
                            : lang === 'ua'
                              ? 'Компанія-партнер / Передача (напр. Компания 5)'
                              : 'Компания-партнёр / Передача (напр. Компания 5)'}
                        </label>
                        <input
                          type="text"
                          list="vacancy-company-suggestions"
                          maxLength={200}
                          value={privateAgencyName}
                          onChange={(e) => setPrivateAgencyName(e.target.value)}
                          placeholder="Компания 5"
                          className={inputBase}
                        />
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                          {lang === 'pl'
                            ? 'Nazwa zakładu / pracodawcy (wewnętrzna)'
                            : lang === 'ua'
                              ? 'Назва заводу / роботодавця (внутрішня)'
                              : 'Название завода / работодателя (внутреннее)'}
                        </label>
                        <input
                          type="text"
                          maxLength={200}
                          value={privateFactoryName}
                          onChange={(e) => setPrivateFactoryName(e.target.value)}
                          placeholder={
                            lang === 'pl'
                              ? 'Np. LG Energy Solution, Biskupice'
                              : lang === 'ua'
                                ? 'Напр. LG Energy Solution, Biskupice'
                                : 'Напр. LG Energy Solution, Biskupice'
                          }
                          className={inputBase}
                        />
                      </div>
                    </div>

                    {/* Strictly Private Agency Age Limit (never published on site) */}
                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                        {lang === 'pl'
                          ? 'Wewnętrzny limit wieku agencji (tylko CRM — nie widać na stronie)'
                          : lang === 'ua'
                            ? 'Вікове обмеження агентства (тільки CRM — не видно на сайті)'
                            : 'Возрастное ограничение агентства (только CRM — не видно на сайте)'}
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPrivateMaxAgeLimit('')}
                          className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                            privateMaxAgeLimit === ''
                              ? 'border-[#9333EA] bg-[#9333EA] text-white'
                              : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60]'
                          }`}
                        >
                          {lang === 'pl'
                            ? 'Bez ograniczeń'
                            : lang === 'ua'
                              ? 'Без обмежень'
                              : 'Без ограничений'}
                        </button>
                        {AGE_LIMIT_PRESETS.map((ageNum) => (
                          <button
                            key={ageNum}
                            type="button"
                            onClick={() => setPrivateMaxAgeLimit(String(ageNum))}
                            className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold tabular-nums transition-colors ${
                              privateMaxAgeLimit === String(ageNum)
                                ? 'border-rose-700 bg-rose-700 text-white'
                                : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60]'
                            }`}
                          >
                            {lang === 'pl'
                              ? `Do ${ageNum}`
                              : lang === 'ua'
                                ? `До ${ageNum}`
                                : `До ${ageNum}`}
                          </button>
                        ))}
                        <input
                          type="number"
                          min={18}
                          max={80}
                          value={privateMaxAgeLimit}
                          onChange={(e) => setPrivateMaxAgeLimit(e.target.value)}
                          placeholder={lang === 'pl' ? 'Inny' : lang === 'ua' ? 'Інший' : 'Другой'}
                          className="w-24 rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-2.5 py-1.5 text-xs font-bold text-[#2E1065] tabular-nums focus:border-[#9333EA] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                        {lang === 'pl'
                          ? 'Prywatny komentarz / link dla rekrutera'
                          : lang === 'ua'
                            ? 'Особистий коментар / посилання для рекрутера'
                            : 'Личный комментарий / ссылка для рекрутера'}
                      </label>
                      <textarea
                        rows={3}
                        maxLength={1500}
                        value={privateNote}
                        onChange={(e) => setPrivateNote(e.target.value)}
                        placeholder={
                          lang === 'pl'
                            ? 'Koordynator, stawka partnera, link do tabeli (https://...) — widoczne wyłącznie w CRM'
                            : lang === 'ua'
                              ? 'Координатор, умови партнера, посилання на таблицю (https://...) — видно лише в CRM'
                              : 'Координатор, условия партнёра, ссылка на таблицу (https://...) — видно только в CRM'
                        }
                        className={inputBase}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 border-t border-amber-900/20 bg-[#EFE1B8]/90 px-6 py-4">
                  <button
                    type="button"
                    disabled={translating}
                    onClick={() => setEditorOpen(false)}
                    className="min-h-[42px] rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-4 py-2 text-sm font-semibold text-[#5B3E82] disabled:opacity-60"
                  >
                    {vt.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={translating}
                    className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-6 py-2 text-sm font-bold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#9333EA] disabled:opacity-70"
                  >
                    {translating && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>
                      {translating
                        ? lang === 'pl'
                          ? 'Tłumaczenie i zapis...'
                          : lang === 'ua'
                            ? 'Перекладаємо й зберігаємо...'
                            : 'Переводим и сохраняем...'
                        : vt.save}
                    </span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Social Media Post Generator Modal */}
      <SocialPostModal
        vacancy={postVacancy}
        cities={cities}
        categories={categories}
        uiLang={lang}
        onClose={() => setPostVacancy(null)}
      />

      {/* Smart Candidate Matching from Reserve Modal */}
      <ReserveMatchModal
        vacancy={matchVacancy}
        privateNote={matchVacancy ? vacancyNotes[matchVacancy.id] : undefined}
        candidates={candidates}
        cities={cities}
        categories={categories}
        lang={lang}
        onClose={() => setMatchVacancy(null)}
        onOpenCandidate={onOpenCandidate}
        onShowToast={onShowToast}
      />

      {/* Shared Datalist for Partner Companies (Компания 1..31 + saved agencies) */}
      <datalist id="vacancy-company-suggestions">
        {companySuggestions.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      {/* Candidate Handover Documents / Questionnaire Modal */}
      <VacancyHandoverModal
        vacancy={handoverVacancy}
        privateNote={handoverVacancy ? vacancyNotes[handoverVacancy.id] : undefined}
        agencies={agencies}
        candidates={candidates}
        cities={cities}
        handoverIntro={handoverIntro}
        lang={lang}
        onClose={() => setHandoverVacancy(null)}
        onSaveVacancyNote={onSaveVacancyNote}
        onSaveAgency={onSaveAgency}
        onShowToast={onShowToast}
      />

      {/* Cumulative Candidate-Free Vacancy Pick & Share Modal */}
      <VacancyPickBundleModal
        isOpen={pickModalOpen}
        pickedVacancies={pickedVacancies}
        cities={cities}
        activeVacancyNumberMap={activeVacancyNumberMap}
        lang={lang}
        recipientName={pickedForName}
        onRecipientNameChange={setPickedForName}
        onRemoveVacancy={togglePickVacancy}
        onMoveVacancy={movePickVacancy}
        onClearAll={clearAllPickedVacancies}
        onClose={() => setPickModalOpen(false)}
        onShowToast={onShowToast}
      />

      {/* Bulk Google Sheets / Excel (.xlsx) / CSV Vacancy Importer Modal */}
      <VacancyBulkImportModal
        isOpen={bulkImportOpen}
        lang={lang}
        cities={cities}
        categories={categories}
        existingVacancies={vacancies}
        vacancyNotes={vacancyNotes}
        autoSyncSavedSheet={bulkAutoSyncGoogle}
        onSavedSheetUrlChange={(url) => setSavedGoogleSheetUrl(url)}
        onClose={() => {
          setBulkImportOpen(false);
          setBulkAutoSyncGoogle(false);
        }}
        onSaveCities={onSaveCities}
        onSaveVacancy={onSaveVacancy}
        onArchiveVacancy={onToggleArchive}
        onShowToast={onShowToast}
      />
    </div>
  );
}
