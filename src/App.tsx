import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  ArrowDown,
  ArrowUpRight,
  ArrowUpDown,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  FileCheck2,
  Heart,
  Layers,
  LayoutGrid,
  Lock,
  Luggage,
  MessageCircle,
  Phone,
  RotateCcw,
  Scale,
  Search,
  Send,
  SlidersHorizontal,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import { auth } from './firebase';
import { AuroraBackground } from './components/AuroraBackground';
import { FloatingVacancyCard } from './components/FloatingVacancyCard';
import { VacancyCompareModal } from './components/VacancyCompareModal';
import { VacancyDetailModal } from './components/VacancyDetailModal';
import { ApplicationModal, type ReserveFilterPrefill } from './components/ApplicationModal';
import { QuickJobQuizModal, type QuizPrefill } from './components/QuickJobQuizModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { AdminLoginModal } from './components/AdminLoginModal';
import { CurrencyRates, SalaryCalculatorAndFaq } from './components/SalaryCalculatorAndFaq';
import { FloatingContactWidget } from './components/FloatingContactWidget';
import { AnimatedCounter } from './components/AnimatedCounter';
import {
  HandwrittenFilterPointer,
  HandwrittenStartArrow,
  HeroPaperPlaneRoute,
  ScrollPaperPlaneTrack,
} from './components/PaperPlaneRoute';
import { MobileBottomNav } from './components/MobileBottomNav';
import { TravelMarqueeTape } from './components/TravelMarqueeTape';
import { EuropeVacancyMap } from './components/EuropeVacancyMap';
import { PassportStampBook, type PassportStampsState } from './components/PassportStampBook';
import { VacancySwipeDeck } from './components/VacancySwipeDeck';
import { TrustPolaroidsSection } from './components/TrustPolaroidsSection';

const AdminPanel = lazy(() =>
  import('./components/admin/AdminPanel').then((mod) => ({ default: mod.AdminPanel }))
);
import { RodoPrivacyModal } from './components/RodoPrivacyModal';
import {
  CalculatorVacancyPreset,
  extractVacancyCalculatorPreset,
} from './utils/vacancySalaryParser';
import { CITIZENSHIP_OPTIONS } from './utils/citizenship';
import { resolveVacancyMaxAge } from './utils/vacancyAge';
import { buildArrivalMemoText, getArrivalMemoSections } from './utils/arrivalMemo';
import { captureLeadTrackingFromUrl } from './utils/leadSource';
import { getDefaultMessageTemplates } from './utils/messageTemplates';
import { pickLocalized, translations } from './i18n/translations';
import {
  createSeedDatabase,
  DEFAULT_CONTACTS,
  ensureEuropeanCities,
  EUROPEAN_COUNTRIES,
  getCityCountryCode,
  getCountryByCode,
} from './services/storageService';
import {
  type AdminVerifyResult,
  createCandidateInCloud,
  deleteCandidateFromCloud,
  deleteCandidatePayoutFromCloud,
  deletePartnerAgencyFromCloud,
  deleteVacancyFromCloud,
  deleteVacancyNoteFromCloud,
  fetchActiveVacanciesOnce,
  fetchPublicConfigOnce,
  replaceCloudDatabase,
  saveCandidatePayoutToCloud,
  savePartnerAgencyToCloud,
  savePrivateMessageTemplatesToCloud,
  savePrivateTelegramToCloud,
  savePublicConfigToCloud,
  saveVacancyNoteToCloud,
  saveVacancyToCloud,
  seedCloudDatabaseIfEmpty,
  subscribeCandidatePayouts,
  subscribeCandidates,
  subscribePartnerAgencies,
  subscribePrivateMessageTemplates,
  subscribePrivateTelegram,
  subscribePublicConfig,
  subscribeVacancies,
  subscribeVacancyNotes,
  updateCandidateInCloud,
  updateVacancyAgeLimitInCloud,
  verifyAdminAccess,
} from './services/firebaseService';
import {
  buildTelegramLink,
  buildViberLink,
  buildWhatsAppLink,
  sanitizePhoneE164,
  sendTelegramNotification,
  syncTelegramConfigToServer,
} from './services/telegramService';
import {
  AgencyContacts,
  AppDatabase,
  Candidate,
  CandidatePayout,
  Category,
  CitizenshipCode,
  City,
  CountryCode,
  Language,
  PartnerAgency,
  RecruiterMessageTemplate,
  TelegramSettings,
  Vacancy,
  VacancyPrivateNote,
  VacancyTag,
} from './types';

const CONDITION_TAGS: VacancyTag[] = ['housing', 'noExperience', 'urgent'];
type AudienceFilter = '' | 'forMen' | 'forWomen' | 'forCouples';
type VacancySortMode = 'newest' | 'highest_rate' | 'nearest_arrival';

function syncVacancyUrlParam(vacancyId: string | null) {
  try {
    const url = new URL(window.location.href);
    if (vacancyId) {
      url.searchParams.set('vacancy', vacancyId);
    } else {
      url.searchParams.delete('vacancy');
    }
    window.history.replaceState({}, '', url.toString());
  } catch {
    // Ignore history API errors in restricted iframe environments
  }
}

const PUBLIC_VACANCIES_CACHE_KEY = 'helpwork_cached_vacancies_v1';
const PUBLIC_CITIES_CACHE_KEY = 'helpwork_cached_cities_v1';
const PUBLIC_CATEGORIES_CACHE_KEY = 'helpwork_cached_categories_v1';
const PUBLIC_CONTACTS_CACHE_KEY = 'helpwork_cached_contacts_v1';
const PUBLIC_VACANCIES_TS_KEY = 'helpwork_cached_vacancies_ts_v1';
const PUBLIC_CONFIG_TS_KEY = 'helpwork_cached_config_ts_v1';
const PUBLIC_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes — avoids burning Firestore quota on refreshes

function isCacheFresh(tsKey: string): boolean {
  try {
    const raw = localStorage.getItem(tsKey);
    if (!raw) return false;
    const ts = Number(raw);
    return Number.isFinite(ts) && Date.now() - ts < PUBLIC_CACHE_TTL_MS;
  } catch {
    return false;
  }
}

function loadCachedPublicVacancies(): Vacancy[] {
  try {
    const raw = localStorage.getItem(PUBLIC_VACANCIES_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is Vacancy =>
        Boolean(item && typeof item === 'object' && typeof item.id === 'string' && item.title && item.status === 'active')
    );
  } catch {
    return [];
  }
}

function loadCachedPublicCities(): City[] {
  try {
    const raw = localStorage.getItem(PUBLIC_CITIES_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return [];
    return ensureEuropeanCities(parsed as City[]);
  } catch {
    return [];
  }
}

function loadCachedPublicCategories(): Category[] {
  try {
    const raw = localStorage.getItem(PUBLIC_CATEGORIES_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return [];
    return parsed as Category[];
  } catch {
    return [];
  }
}

function loadCachedPublicContacts(): AgencyContacts | null {
  try {
    const raw = localStorage.getItem(PUBLIC_CONTACTS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AgencyContacts;
    if (!parsed || typeof parsed.phone !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

export default function App() {
  const [db, setDb] = useState<AppDatabase>(() => {
    const seed = createSeedDatabase();
    const cachedVacancies = loadCachedPublicVacancies();
    const cachedCities = loadCachedPublicCities();
    const cachedCategories = loadCachedPublicCategories();
    const cachedContacts = loadCachedPublicContacts();
    return {
      ...seed,
      cities: cachedCities.length > 0 ? cachedCities : seed.cities,
      categories: cachedCategories.length > 0 ? cachedCategories : seed.categories,
      contacts: cachedContacts || seed.contacts,
      vacancies: cachedVacancies,
    };
  });
  const [vacanciesLoaded, setVacanciesLoaded] = useState<boolean>(
    () => loadCachedPublicVacancies().length > 0
  );
  const [lang, setLang] = useState<Language>(() => {
    const saved = localStorage.getItem('polandwork_lang');
    return saved === 'ua' || saved === 'pl' || saved === 'ru' ? saved : 'ru';
  });

  // Firebase auth & admin state
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [checkingAdmin, setCheckingAdmin] = useState(false);
  const [adminAuthError, setAdminAuthError] = useState('');
  const [adminAuthReason, setAdminAuthReason] = useState<AdminVerifyResult['reason'] | null>(null);
  const [vacancyNotes, setVacancyNotes] = useState<Record<string, VacancyPrivateNote>>({});
  const [agencies, setAgencies] = useState<PartnerAgency[]>([]);
  const [payouts, setPayouts] = useState<CandidatePayout[]>([]);
  const [messageTemplates, setMessageTemplates] = useState<RecruiterMessageTemplate[]>(() =>
    getDefaultMessageTemplates(lang)
  );
  const [handoverIntro, setHandoverIntro] = useState<string>(() => {
    try {
      return localStorage.getItem('helpwork_handover_intro_v1') || '';
    } catch {
      return '';
    }
  });
  const [leadTracking] = useState<{ leadSource: string; referredBy: string }>(() =>
    captureLeadTrackingFromUrl()
  );
  const hasCloudConfigRef = useRef(false);
  const seedAttemptedRef = useRef(false);

  // Public filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCountry, setSelectedCountry] = useState<'' | CountryCode>('');
  const [showReserveCountries, setShowReserveCountries] = useState(false);
  const [selectedCityId, setSelectedCityId] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [selectedAudience, setSelectedAudience] = useState<AudienceFilter>('');
  const [selectedCitizenship, setSelectedCitizenship] = useState<'' | CitizenshipCode>('');
  const [onlyDayShifts, setOnlyDayShifts] = useState(false);
  const [onlyWarm, setOnlyWarm] = useState(false);
  const [noPolishRequired, setNoPolishRequired] = useState(false);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [selectedAge, setSelectedAge] = useState('');
  const [sortBy, setSortBy] = useState<VacancySortMode>('newest');
  const [selectedTags, setSelectedTags] = useState<VacancyTag[]>([]);
  const [visibleLimit, setVisibleLimit] = useState(12);
  const [checklistTab, setChecklistTab] = useState<'docs' | 'arrival_memo'>('docs');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [contactsWidgetOpen, setContactsWidgetOpen] = useState(false);
  const [vacancyViewMode, setVacancyViewMode] = useState<'grid' | 'swipe'>('grid');
  const [passportStamps, setPassportStamps] = useState<PassportStampsState>(() => {
    try {
      const raw = localStorage.getItem('helpwork_passport_stamps_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PassportStampsState>;
        return {
          routeChosen: Boolean(parsed.routeChosen),
          savedFavorite: Boolean(parsed.savedFavorite),
          salaryCalculated: Boolean(parsed.salaryCalculated),
          readyToDepart: Boolean(parsed.readyToDepart),
        };
      }
    } catch {
      // ignore storage errors
    }
    return {
      routeChosen: false,
      savedFavorite: false,
      salaryCalculated: false,
      readyToDepart: false,
    };
  });

  const earnPassportStamp = useCallback((key: keyof PassportStampsState) => {
    setPassportStamps((prev) => {
      if (prev[key]) return prev;
      const next = { ...prev, [key]: true };
      try {
        localStorage.setItem('helpwork_passport_stamps_v1', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  // Public modals state
  const [detailVacancy, setDetailVacancy] = useState<Vacancy | null>(null);
  const [quizModalOpen, setQuizModalOpen] = useState(false);
  const [applyQuizPrefill, setApplyQuizPrefill] = useState<QuizPrefill | null>(null);
  const [applyReservePrefill, setApplyReservePrefill] = useState<ReserveFilterPrefill | null>(null);
  const [initialFormCountries, setInitialFormCountries] = useState<CountryCode[]>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const raw = params.get('country') || '';
      if (!raw.trim()) return [];
      const allowed = new Set<string>(EUROPEAN_COUNTRIES.map((c) => c.code));
      return Array.from(
        new Set(
          raw
            .toUpperCase()
            .split(',')
            .map((s) => s.trim())
            .filter((s): s is CountryCode => allowed.has(s))
        )
      );
    } catch {
      return [];
    }
  });
  const [directFormMode, setDirectFormMode] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const flag = params.get('apply') || params.get('form') || params.get('anketa');
      const hash = (window.location.hash || '').toLowerCase();
      return (
        flag === '1' ||
        flag === 'true' ||
        flag === 'yes' ||
        hash === '#apply' ||
        hash === '#anketa' ||
        hash === '#form'
      );
    } catch {
      return false;
    }
  });
  const [applyModalOpen, setApplyModalOpen] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const flag = params.get('apply') || params.get('form') || params.get('anketa');
      const hash = (window.location.hash || '').toLowerCase();
      return (
        flag === '1' ||
        flag === 'true' ||
        flag === 'yes' ||
        hash === '#apply' ||
        hash === '#anketa' ||
        hash === '#form'
      );
    } catch {
      return false;
    }
  });
  const [applyVacancy, setApplyVacancy] = useState<Vacancy | null>(null);
  const [applyFavoritesMode, setApplyFavoritesMode] = useState(false);
  const [applyPickMode, setApplyPickMode] = useState(false);
  const [compareSource, setCompareSource] = useState<'favorites' | 'pick' | null>(null);
  const [personalPickIds, setPersonalPickIds] = useState<string[]>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const raw = params.get('pick') || '';
      if (!raw.trim()) return [];
      return Array.from(
        new Set(
          raw
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        )
      ).slice(0, 15);
    } catch {
      return [];
    }
  });
  const [personalPickFor, setPersonalPickFor] = useState<string>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return (params.get('for') || '').trim().slice(0, 40);
    } catch {
      return '';
    }
  });
  const pickScrollHandledRef = useRef(false);
  const [favoriteVacancyIds, setFavoriteVacancyIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('helpwork_favorite_vacancies');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter((x): x is string => typeof x === 'string').slice(0, 10);
        }
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });
  const [rodoModalOpen, setRodoModalOpen] = useState(false);
  const [calculatorPreset, setCalculatorPreset] = useState<CalculatorVacancyPreset | null>(null);
  const [currencyRates, setCurrencyRates] = useState<CurrencyRates>(() => {
    try {
      const raw = localStorage.getItem('polandwork_currency_rates');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.plnToEur > 0 && parsed?.plnToUah > 0) {
          return { plnToEur: Number(parsed.plnToEur), plnToUah: Number(parsed.plnToUah) };
        }
      }
      const cachedPublic = localStorage.getItem('helpwork_public_nbp_rates_v1');
      if (cachedPublic) {
        const parsed = JSON.parse(cachedPublic) as {
          plnToEur?: number;
          plnToUah?: number;
        };
        if (parsed?.plnToEur && parsed.plnToEur > 0 && parsed?.plnToUah && parsed.plnToUah > 0) {
          return { plnToEur: Number(parsed.plnToEur), plnToUah: Number(parsed.plnToUah) };
        }
      }
    } catch {
      // ignore storage errors
    }
    return { plnToEur: 0.2247, plnToUah: 10.89 };
  });

  // Automatically refresh public EUR/UAH rates from official NBP Table A (24h browser cache)
  useEffect(() => {
    let cancelled = false;
    const CACHE_KEY = 'helpwork_public_nbp_rates_v1';
    const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
    try {
      if (localStorage.getItem('polandwork_currency_rates')) {
        return;
      }
      const cachedRaw = localStorage.getItem(CACHE_KEY);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw) as { fetchedAt?: number };
        if (parsed?.fetchedAt && Date.now() - parsed.fetchedAt < CACHE_TTL_MS) {
          return;
        }
      }
    } catch {
      // ignore storage read error
    }

    fetch('https://api.nbp.pl/api/exchangerates/tables/A/?format=json')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !Array.isArray(data) || !data[0]?.rates) return;
        const rates = data[0].rates as Array<{ code?: string; mid?: number }>;
        const eurMid = rates.find((r) => r.code === 'EUR')?.mid;
        const uahMid = rates.find((r) => r.code === 'UAH')?.mid;
        if (eurMid && eurMid > 0 && uahMid && uahMid > 0) {
          const next: CurrencyRates = {
            plnToEur: Number((1 / eurMid).toFixed(4)),
            plnToUah: Number((1 / uahMid).toFixed(2)),
          };
          setCurrencyRates(next);
          try {
            localStorage.setItem(CACHE_KEY, JSON.stringify({ ...next, fetchedAt: Date.now() }));
          } catch {
            // ignore storage write error
          }
        }
      })
      .catch(() => {
        // Keep up-to-date NBP defaults silently on offline/network errors
      });

    return () => {
      cancelled = true;
    };
  }, []);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const deepLinkHandledRef = useRef<string | null>(null);

  // Admin modal & view mode
  const [adminLoginOpen, setAdminLoginOpen] = useState(false);
  const [isAdminView, setIsAdminView] = useState(false);
  const [pendingMatchCandidateId, setPendingMatchCandidateId] = useState<string | null>(null);
  const matchLinkHandledRef = useRef<string | null>(null);

  // Toast
  const [toast, setToast] = useState<string | null>(null);

  const dict = translations[lang];

  useEffect(() => {
    localStorage.setItem('polandwork_lang', lang);
    document.documentElement.lang = lang === 'ua' ? 'uk' : lang;
  }, [lang]);

  const runAdminVerification = async (user: User | null): Promise<boolean> => {
    if (!user) {
      setIsAdmin(false);
      setAdminAuthError('');
      setAdminAuthReason(null);
      setCheckingAdmin(false);
      return false;
    }
    setCheckingAdmin(true);
    setAdminAuthError('');
    const result = await verifyAdminAccess(user);
    setIsAdmin(result.isAdmin);
    setAdminAuthReason(result.reason);
    if (!result.isAdmin) {
      if (result.reason === 'quota') {
        setAdminAuthError(
          lang === 'pl'
            ? 'Przekroczono dzienny limit zapytań bazy Firestore. Limit odnawia się codziennie o 09:00.'
            : lang === 'ua'
              ? 'Перевищено денний ліміт запитів бази Firestore. Ліміт оновлюється щодня о 10:00.'
              : 'Превышен дневной лимит запросов базы Firestore. Лимит обновляется ежедневно в 09:00 по Польше / 10:00 по Украине.'
        );
      } else if (result.reason === 'network') {
        setAdminAuthError(
          lang === 'pl'
            ? 'Błąd połączenia z bazą danych. Sprawdź internet i kliknij «Sprawdź dostęp ponownie».'
            : lang === 'ua'
              ? 'Помилка зʼєднання з базою даних. Перевірте інтернет і натисніть «Перевірити доступ ще раз».'
              : 'Ошибка соединения с базой данных. Проверьте интернет и нажмите «Проверить доступ ещё раз».'
        );
      } else {
        setAdminAuthError('');
      }
    }
    setCheckingAdmin(false);
    return result.isAdmin;
  };

  // 1. Firebase Auth listener
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      setCurrentUser(user);
      if (user) {
        setCheckingAdmin(true);
        const result = await verifyAdminAccess(user);
        if (!active) return;
        setIsAdmin(result.isAdmin);
        setAdminAuthReason(result.reason);
        setAdminAuthError(
          !result.isAdmin && result.reason === 'quota'
            ? 'Превышен дневной лимит запросов базы Firestore.'
            : !result.isAdmin && result.reason === 'network'
              ? 'Временная ошибка соединения с базой данных. Нажмите «Проверить доступ ещё раз».'
              : ''
        );
        setCheckingAdmin(false);
      } else {
        setIsAdmin(false);
        setAdminAuthError('');
        setAdminAuthReason(null);
        setCheckingAdmin(false);
        setIsAdminView(false);
      }
      setAuthReady(true);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Direct ?admin=1 or #admin shortcut
  useEffect(() => {
    if (!authReady) return;
    try {
      const params = new URLSearchParams(window.location.search);
      const wantAdmin =
        params.get('admin') === '1' ||
        params.get('admin') === 'true' ||
        window.location.hash.toLowerCase() === '#admin';
      if (!wantAdmin) return;
      if (isAdmin) {
        setIsAdminView(true);
      } else {
        setAdminLoginOpen(true);
      }
      const url = new URL(window.location.href);
      url.searchParams.delete('admin');
      if (url.hash.toLowerCase() === '#admin') url.hash = '';
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore
    }
  }, [authReady, isAdmin]);

  // Auto-enter Admin CRM once verified inside login modal
  useEffect(() => {
    if (adminLoginOpen && isAdmin && !checkingAdmin) {
      setAdminLoginOpen(false);
      setIsAdminView(true);
    }
  }, [adminLoginOpen, isAdmin, checkingAdmin]);

  // 2. Public config loader (realtime inside CRM; cached 10-min one-time fetch for public visitors to save Firestore quota)
  const contactsMigratedRef = useRef(false);
  const citiesMigratedRef = useRef(false);
  const cloudCitiesNeedSyncRef = useRef(false);
  const useLiveAdminMode = authReady && isAdmin && isAdminView;

  useEffect(() => {
    const applyPublicConfig = (config: {
      cities: City[];
      categories: Category[];
      contacts: AgencyContacts;
    } | null) => {
      if (!config) return;
      hasCloudConfigRef.current = true;
      const isLegacyPlaceholder =
        config.contacts?.phone === '+48 500 842 190' ||
        config.contacts?.telegram === '@polandwork_hr' ||
        config.contacts?.telegram === '@lilowork_hr';
      const resolvedContacts = isLegacyPlaceholder ? DEFAULT_CONTACTS : config.contacts || DEFAULT_CONTACTS;
      const ensuredCities = config.cities.length > 0 ? ensureEuropeanCities(config.cities) : [];
      if (config.cities.length > 0) {
        const hadNorway = config.cities.some((c) => (c.countryCode as string) === 'NO');
        const missingCz = !config.cities.some((c) => c.countryCode === 'CZ');
        const missingLt = !config.cities.some((c) => c.countryCode === 'LT');
        const missingBe = !config.cities.some((c) => c.countryCode === 'BE');
        const missingNl = !config.cities.some((c) => c.countryCode === 'NL');
        if (hadNorway || missingCz || missingLt || missingBe || missingNl) {
          cloudCitiesNeedSyncRef.current = true;
        }
      }
      setDb((prev) => ({
        ...prev,
        cities: ensuredCities.length > 0 ? ensuredCities : prev.cities,
        categories: config.categories.length > 0 ? config.categories : prev.categories,
        contacts: resolvedContacts,
      }));
      try {
        if (ensuredCities.length > 0) {
          localStorage.setItem(PUBLIC_CITIES_CACHE_KEY, JSON.stringify(ensuredCities));
        }
        if (config.categories.length > 0) {
          localStorage.setItem(PUBLIC_CATEGORIES_CACHE_KEY, JSON.stringify(config.categories));
        }
        localStorage.setItem(PUBLIC_CONTACTS_CACHE_KEY, JSON.stringify(resolvedContacts));
        localStorage.setItem(PUBLIC_CONFIG_TS_KEY, String(Date.now()));
      } catch {
        // Ignore storage quota or private mode errors
      }
    };

    if (useLiveAdminMode) {
      const unsub = subscribePublicConfig(applyPublicConfig, (err) => {
        console.error('Public config Firestore listener error:', err);
      });
      return () => unsub();
    }

    // Public visitor: skip Firestore if local cache is fresh (< 10 min)
    if (
      isCacheFresh(PUBLIC_CONFIG_TS_KEY) &&
      loadCachedPublicCities().length > 0 &&
      loadCachedPublicCategories().length > 0
    ) {
      return;
    }

    let cancelled = false;
    fetchPublicConfigOnce()
      .then((config) => {
        if (!cancelled) applyPublicConfig(config);
      })
      .catch((err) => {
        console.error('Public config fetch error:', err);
      });
    return () => {
      cancelled = true;
    };
  }, [useLiveAdminMode]);

  // One-time auto-sync real contacts and European cities to Firestore when admin opens CRM
  useEffect(() => {
    if (!useLiveAdminMode || !hasCloudConfigRef.current) return;

    if (cloudCitiesNeedSyncRef.current && !citiesMigratedRef.current) {
      citiesMigratedRef.current = true;
      cloudCitiesNeedSyncRef.current = false;
      savePublicConfigToCloud({
        cities: db.cities,
        categories: db.categories,
        contacts: db.contacts,
      }).catch(() => {
        // Non-blocking sync
      });
      return;
    }

    if (
      !contactsMigratedRef.current &&
      db.contacts.phone === DEFAULT_CONTACTS.phone &&
      db.contacts.whatsapp === DEFAULT_CONTACTS.whatsapp
    ) {
      contactsMigratedRef.current = true;
      savePublicConfigToCloud({
        cities: db.cities,
        categories: db.categories,
        contacts: DEFAULT_CONTACTS,
      }).catch(() => {
        // Non-blocking sync
      });
    }
  }, [useLiveAdminMode, db.contacts, db.cities, db.categories]);

  // 3. Vacancies loader (realtime all vacancies in CRM; cached 10-min one-time fetch for public; skipped while filling direct ?apply=1 form)
  useEffect(() => {
    const cacheActiveVacancies = (vacancies: Vacancy[]) => {
      try {
        const activeOnly = vacancies.filter((v) => v.status === 'active');
        localStorage.setItem(PUBLIC_VACANCIES_CACHE_KEY, JSON.stringify(activeOnly));
        localStorage.setItem(PUBLIC_VACANCIES_TS_KEY, String(Date.now()));
      } catch {
        // Ignore storage quota or private mode errors
      }
    };

    if (useLiveAdminMode) {
      const unsub = subscribeVacancies(
        true,
        (vacancies) => {
          setDb((prev) => ({ ...prev, vacancies }));
          setVacanciesLoaded(true);
          cacheActiveVacancies(vacancies);
        },
        (err) => {
          console.error('Vacancies Firestore listener error:', err);
          setVacanciesLoaded(true);
        }
      );
      return () => unsub();
    }

    // If visitor opened the Direct Application Form (?apply=1) without a specific vacancy/pick link,
    // don't download all 130+ vacancies from Firestore until they close the form and browse the catalog.
    if (directFormMode) {
      try {
        const params = new URLSearchParams(window.location.search);
        if (!params.get('vacancy') && !params.get('pick')) {
          return;
        }
      } catch {
        return;
      }
    }

    // Public visitor: serve cached active vacancies with 0 Firestore reads if fresh (< 10 min)
    // unless a direct ?vacancy=<id> link targets a newly published vacancy not yet in cache
    const cached = loadCachedPublicVacancies();
    const deepLinkVacancyId = (() => {
      try {
        return new URLSearchParams(window.location.search).get('vacancy') || '';
      } catch {
        return '';
      }
    })();
    const cacheHasDeepLink = !deepLinkVacancyId || cached.some((v) => v.id === deepLinkVacancyId);
    if (cached.length > 0 && isCacheFresh(PUBLIC_VACANCIES_TS_KEY) && cacheHasDeepLink) {
      setVacanciesLoaded(true);
      return;
    }

    let cancelled = false;
    fetchActiveVacanciesOnce()
      .then((vacancies) => {
        if (cancelled) return;
        setDb((prev) => ({ ...prev, vacancies }));
        setVacanciesLoaded(true);
        cacheActiveVacancies(vacancies);
      })
      .catch((err) => {
        console.error('Vacancies fetch error:', err);
        if (!cancelled) setVacanciesLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [useLiveAdminMode, directFormMode]);

  // 4. Admin-only listeners (only attached when verified admin actually enters CRM — saves hundreds of reads on public visits)
  useEffect(() => {
    if (!useLiveAdminMode) return;

    if (!seedAttemptedRef.current) {
      seedAttemptedRef.current = true;
      seedCloudDatabaseIfEmpty().catch((err) => {
        console.error('Initial cloud seed error:', err);
      });
    }

    const handleAdminSubError = (label: string) => (err: unknown) => {
      console.error(`Admin Firestore listener error (${label}):`, err);
    };

    const unsubCandidates = subscribeCandidates(
      (candidates) => {
        setDb((prev) => ({ ...prev, candidates }));
      },
      handleAdminSubError('candidates')
    );

    const unsubTelegram = subscribePrivateTelegram(
      (telegram) => {
        setDb((prev) => ({
          ...prev,
          adminConfig: { ...prev.adminConfig, telegram },
        }));
        if (currentUser) {
          currentUser
            .getIdToken()
            .then((token) => syncTelegramConfigToServer(token, telegram))
            .catch(() => {
              // Non-blocking preview server sync
            });
        }
      },
      handleAdminSubError('private_config/telegram')
    );

    const unsubVacancyNotes = subscribeVacancyNotes(
      (notes) => {
        setVacancyNotes(notes);
      },
      handleAdminSubError('vacancy_notes')
    );

    const unsubAgencies = subscribePartnerAgencies(
      (list) => {
        setAgencies(list);
      },
      handleAdminSubError('partner_agencies')
    );

    const unsubPayouts = subscribeCandidatePayouts(
      (list) => {
        setPayouts(list);
      },
      handleAdminSubError('candidate_payouts')
    );

    const unsubTemplates = subscribePrivateMessageTemplates(
      (list, savedIntro) => {
        if (list && list.length > 0) {
          setMessageTemplates(list);
        } else {
          setMessageTemplates(getDefaultMessageTemplates(lang));
        }
        if (typeof savedIntro === 'string') {
          setHandoverIntro(savedIntro);
          try {
            localStorage.setItem('helpwork_handover_intro_v1', savedIntro);
          } catch {
            // Ignore storage quota errors
          }
        }
      },
      handleAdminSubError('private_config/templates')
    );

    return () => {
      unsubCandidates();
      unsubTelegram();
      unsubVacancyNotes();
      unsubAgencies();
      unsubPayouts();
      unsubTemplates();
    };
  }, [useLiveAdminMode, currentUser]);

  // 5. Direct Vacancy Deep Link (?vacancy=<id>)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const targetId = params.get('vacancy');
    if (!targetId || deepLinkHandledRef.current === targetId) return;

    const match = db.vacancies.find((v) => v.id === targetId && v.status === 'active');
    if (match) {
      setDetailVacancy(match);
      deepLinkHandledRef.current = targetId;
    }
  }, [db.vacancies]);

  // 6. Direct CRM Candidate Vacancy Matcher Deep Link (?matchCandidate=<id> from Telegram)
  useEffect(() => {
    if (!authReady) return;
    const params = new URLSearchParams(window.location.search);
    const matchCandId = params.get('matchCandidate');
    if (!matchCandId || !/^[a-zA-Z0-9_-]{1,128}$/.test(matchCandId)) return;
    if (matchLinkHandledRef.current === matchCandId && isAdminView) return;

    setPendingMatchCandidateId(matchCandId);
    if (isAdmin) {
      matchLinkHandledRef.current = matchCandId;
      setIsAdminView(true);
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('matchCandidate');
        window.history.replaceState({}, '', url.toString());
      } catch {
        // Ignore restricted iframe history API errors
      }
    } else if (matchLinkHandledRef.current !== matchCandId) {
      matchLinkHandledRef.current = matchCandId;
      setAdminLoginOpen(true);
    }
  }, [authReady, isAdmin, isAdminView]);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2600);
  };

  const openDetailVacancy = useCallback((vacancy: Vacancy) => {
    setDetailVacancy(vacancy);
    deepLinkHandledRef.current = vacancy.id;
    syncVacancyUrlParam(vacancy.id);
  }, []);

  const closeDetailVacancy = () => {
    setDetailVacancy(null);
    syncVacancyUrlParam(null);
  };

  const activeVacancies = useMemo(
    () => db.vacancies.filter((v) => v.status === 'active'),
    [db.vacancies]
  );

  const cityById = useMemo(() => {
    const map = new Map<string, City>();
    db.cities.forEach((c) => map.set(c.id, c));
    return map;
  }, [db.cities]);

  const categoryById = useMemo(() => {
    const map = new Map<string, Category>();
    db.categories.forEach((c) => map.set(c.id, c));
    return map;
  }, [db.categories]);

  const favoriteVacancyIdSet = useMemo(
    () => new Set(favoriteVacancyIds),
    [favoriteVacancyIds]
  );

  // Canonical 1..N numbering exclusively for active vacancies (archived vacancies have no number)
  const activeVacancyNumberMap = useMemo(() => {
    const map: Record<string, number> = {};
    activeVacancies.forEach((v, idx) => {
      map[v.id] = idx + 1;
    });
    return map;
  }, [activeVacancies]);

  // Keep canonical, og:url, and absolute og:image / twitter:image synced with live origin
  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const origin = window.location.origin;
    if (!origin || origin === 'null') return;

    const canonicalUrl = `${origin}/`;
    const absoluteOgImage = `${origin}/og-preview.jpg?v=2`;

    const canonicalEl = document.querySelector('link[rel="canonical"]');
    if (canonicalEl) canonicalEl.setAttribute('href', canonicalUrl);

    const ogUrlEl = document.querySelector('meta[property="og:url"]');
    if (ogUrlEl) ogUrlEl.setAttribute('content', canonicalUrl);

    const ogImgEl = document.querySelector('meta[property="og:image"]');
    if (ogImgEl) ogImgEl.setAttribute('content', absoluteOgImage);

    const twImgEl = document.querySelector('meta[name="twitter:image"]');
    if (twImgEl) twImgEl.setAttribute('content', absoluteOgImage);
  }, []);

  // Dynamic Schema.org JobPosting JSON-LD for Google Search & Google Jobs indexing
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const scriptId = 'polandwork-jobs-jsonld';
    let scriptEl = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!scriptEl) {
      scriptEl = document.createElement('script');
      scriptEl.id = scriptId;
      scriptEl.type = 'application/ld+json';
      document.head.appendChild(scriptEl);
    }

    const origin =
      typeof window !== 'undefined' && window.location.origin !== 'null'
        ? window.location.origin
        : '';

    const parseBaseSalary = (salaryRaw: string, countryCode: CountryCode) => {
      const text = salaryRaw.replace(/\u00A0/g, ' ');
      const numMatch = text.match(/(\d[\d\s.,]{0,10})/);
      if (!numMatch) return undefined;
      const numeric = Number.parseFloat(numMatch[1].replace(/\s+/g, '').replace(',', '.'));
      if (!Number.isFinite(numeric) || numeric <= 0) return undefined;
      const currency = /€|eur|евро|євро/i.test(text)
        ? 'EUR'
        : /kc|kč|czk|крон/i.test(text)
          ? 'CZK'
          : countryCode === 'DE' ||
              countryCode === 'LT' ||
              countryCode === 'BE' ||
              countryCode === 'NL' ||
              countryCode === 'ES' ||
              countryCode === 'FR'
            ? 'EUR'
            : 'PLN';
      const isMonthly = /мес|міс|mies|month/i.test(text) || numeric >= 500;
      return {
        '@type': 'MonetaryAmount',
        currency,
        value: {
          '@type': 'QuantitativeValue',
          value: numeric,
          unitText: isMonthly ? 'MONTH' : 'HOUR',
        },
      };
    };

    const jsonLdSlice = activeVacancies.slice(0, 60);
    const itemList = {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: 'Help Work — Официальная работа в Польше и странах Евросоюза',
      numberOfItems: activeVacancies.length,
      itemListElement: jsonLdSlice.map((v, idx) => {
        const city = cityById.get(v.cityId);
        const countryCode = getCityCountryCode(city);
        const locality = city ? pickLocalized(city.name, lang) : '';
        const title = pickLocalized(v.title, lang);
        const salaryText = pickLocalized(v.salary, lang);
        const description =
          pickLocalized(v.shortDescription, lang) ||
          pickLocalized(v.fullDescription, lang).slice(0, 500);
        const postedDate = new Date(v.createdAt || Date.now());
        const validThroughDate = new Date(
          (Number.isNaN(postedDate.getTime()) ? Date.now() : postedDate.getTime()) +
            30 * 24 * 60 * 60 * 1000
        );
        const baseSalary = parseBaseSalary(salaryText, countryCode);

        return {
          '@type': 'ListItem',
          position: idx + 1,
          item: {
            '@type': 'JobPosting',
            title,
            description,
            datePosted: (v.createdAt || new Date().toISOString()).slice(0, 10),
            validThrough: validThroughDate.toISOString().slice(0, 10),
            employmentType: 'FULL_TIME',
            hiringOrganization: {
              '@type': 'Organization',
              name: 'Help Work',
              ...(origin ? { sameAs: origin } : {}),
            },
            ...(baseSalary ? { baseSalary } : {}),
            jobLocation: {
              '@type': 'Place',
              address: {
                '@type': 'PostalAddress',
                addressLocality: locality || undefined,
                addressCountry: countryCode,
              },
            },
            ...(origin ? { url: `${origin}/?vacancy=${encodeURIComponent(v.id)}` } : {}),
          },
        };
      }),
    };

    scriptEl.textContent = JSON.stringify(itemList);

    return () => {
      const existing = document.getElementById(scriptId);
      if (existing) existing.remove();
    };
  }, [activeVacancies, cityById, lang]);

  const countryActiveCounts = useMemo(() => {
    const counts: Record<CountryCode, number> = { PL: 0, CZ: 0, LT: 0, BE: 0, NL: 0, DE: 0, ES: 0, FR: 0 };
    activeVacancies.forEach((v) => {
      const city = cityById.get(v.cityId);
      const code = getCityCountryCode(city);
      counts[code] = (counts[code] || 0) + 1;
    });
    return counts;
  }, [activeVacancies, cityById]);

  // Show only countries that actually have active vacancies (so dead/empty tabs are hidden),
  // plus offer remaining European countries under an optional "Other countries (reserve)" expander.
  const visibleCountries = useMemo(() => {
    const working = EUROPEAN_COUNTRIES.filter(
      (c) => (countryActiveCounts[c.code] || 0) > 0 || selectedCountry === c.code
    );
    if (working.length > 0) return working;
    return EUROPEAN_COUNTRIES.filter((c) => ['PL', 'CZ', 'LT'].includes(c.code));
  }, [countryActiveCounts, selectedCountry]);

  const reserveOnlyCountries = useMemo(() => {
    const visibleCodes = new Set(visibleCountries.map((c) => c.code));
    return EUROPEAN_COUNTRIES.filter((c) => !visibleCodes.has(c.code));
  }, [visibleCountries]);

  const activeCityIds = useMemo(
    () => new Set(activeVacancies.map((v) => v.cityId)),
    [activeVacancies]
  );

  const citiesForSelect = useMemo(() => {
    const base = selectedCountry
      ? db.cities.filter((c) => getCityCountryCode(c) === selectedCountry)
      : db.cities;
    const withJobs = base.filter((c) => activeCityIds.has(c.id) || c.id === selectedCityId);
    return withJobs.length > 0 ? withJobs : base;
  }, [db.cities, selectedCountry, activeCityIds, selectedCityId]);

  const handleSelectCountry = (code: '' | CountryCode) => {
    setSelectedCountry(code);
    if (code) {
      earnPassportStamp('routeChosen');
    }
    if (code && selectedCityId) {
      const currentCity = db.cities.find((c) => c.id === selectedCityId);
      if (getCityCountryCode(currentCity) !== code) {
        setSelectedCityId('');
      }
    }
  };

  useEffect(() => {
    if (
      selectedCountry ||
      selectedCityId ||
      selectedCategoryId ||
      selectedAudience ||
      selectedCitizenship ||
      selectedAge ||
      selectedTags.length > 0
    ) {
      earnPassportStamp('routeChosen');
    }
  }, [
    selectedCountry,
    selectedCityId,
    selectedCategoryId,
    selectedAudience,
    selectedCitizenship,
    selectedAge,
    selectedTags,
    earnPassportStamp,
  ]);

  useEffect(() => {
    if (favoriteVacancyIds.length > 0) {
      earnPassportStamp('savedFavorite');
    }
  }, [favoriteVacancyIds.length, earnPassportStamp]);

  const countryScopedActiveVacancies = useMemo(() => {
    if (!selectedCountry) return activeVacancies;
    return activeVacancies.filter((v) => {
      const city = cityById.get(v.cityId);
      return getCityCountryCode(city) === selectedCountry;
    });
  }, [activeVacancies, cityById, selectedCountry]);

  const citizenshipActiveCounts = useMemo(() => {
    const counts: Record<CitizenshipCode, number> = {
      UA: 0,
      MD: 0,
      BY: 0,
      GE: 0,
      PL: 0,
      OTHER: 0,
    };
    countryScopedActiveVacancies.forEach((v) => {
      const acc = v.acceptedCitizenships || [];
      if (acc.length === 0) return;
      CITIZENSHIP_OPTIONS.forEach((opt) => {
        if (acc.includes(opt.code)) {
          counts[opt.code] += 1;
        }
      });
    });
    return counts;
  }, [countryScopedActiveVacancies]);

  const isPersonalPickActive = personalPickIds.length > 0;

  const personalPickVacancies = useMemo(
    () =>
      personalPickIds
        .map((id) => activeVacancies.find((v) => v.id === id))
        .filter((v): v is Vacancy => Boolean(v)),
    [personalPickIds, activeVacancies]
  );

  // Auto-scroll smoothly to personal selection on first load when opened via ?pick=...
  useEffect(() => {
    if (!isPersonalPickActive || pickScrollHandledRef.current || !vacanciesLoaded) return;
    pickScrollHandledRef.current = true;
    window.setTimeout(() => {
      const el = document.getElementById('vacancies');
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
  }, [isPersonalPickActive, vacanciesLoaded]);

  const clearPersonalPick = () => {
    setPersonalPickIds([]);
    setPersonalPickFor('');
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('pick');
      url.searchParams.delete('for');
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore restricted history API
    }
  };

  const parsedSelectedAge = useMemo(() => {
    const trimmed = selectedAge.trim();
    if (!trimmed) return null;
    const n = parseInt(trimmed, 10);
    if (!Number.isFinite(n) || n < 16 || n > 80) return null;
    return n;
  }, [selectedAge]);

  const resolvedAgeByVacancyId = useMemo(() => {
    const map: Record<string, number | null> = {};
    activeVacancies.forEach((v) => {
      map[v.id] = resolveVacancyMaxAge(v);
    });
    return map;
  }, [activeVacancies]);

  const filteredVacancies = useMemo(() => {
    if (isPersonalPickActive) {
      return personalPickVacancies;
    }

    const q = searchQuery.trim().toLowerCase();
    const numericQuery = q.replace(/^[#№\s]+/, '');
    const isPureNumber = /^\d+$/.test(numericQuery);

    const matched = activeVacancies.filter((v) => {
      const city = cityById.get(v.cityId);
      const countryCode = getCityCountryCode(city);
      if (selectedCountry && countryCode !== selectedCountry) return false;
      if (selectedCityId && v.cityId !== selectedCityId) return false;
      if (selectedCategoryId && v.categoryId !== selectedCategoryId) return false;
      if (selectedAudience === 'forMen') {
        if (!v.tags.includes('forMen') && !v.tags.includes('forCouples')) return false;
      } else if (selectedAudience === 'forWomen') {
        if (!v.tags.includes('forWomen') && !v.tags.includes('forCouples')) return false;
      } else if (selectedAudience === 'forCouples') {
        if (!v.tags.includes('forCouples')) return false;
      }
      if (selectedCitizenship) {
        const acc = v.acceptedCitizenships || [];
        if (!acc.includes(selectedCitizenship)) return false;
      }
      if (parsedSelectedAge !== null) {
        const maxAge = resolvedAgeByVacancyId[v.id] ?? null;
        if (maxAge !== null && parsedSelectedAge > maxAge) return false;
      }
      if (onlyDayShifts && v.shiftType !== 'day_only') return false;
      if (onlyWarm && v.temperatureType === 'cool') return false;
      if (noPolishRequired && v.polishRequirement && v.polishRequirement !== 'none') return false;
      if (onlyFavorites && !favoriteVacancyIdSet.has(v.id)) return false;
      if (selectedTags.length > 0 && !selectedTags.every((t) => v.tags.includes(t))) {
        return false;
      }
      if (q) {
        const num = activeVacancyNumberMap[v.id];
        if (isPureNumber && num !== undefined && String(num) === numericQuery) {
          return true;
        }
        const country = getCountryByCode(countryCode);
        const category = categoryById.get(v.categoryId);
        const hay = [
          num !== undefined ? `№${num} #${num} № ${num}` : '',
          v.title.ru,
          v.title.ua,
          v.title.pl,
          v.shortDescription.ru,
          v.shortDescription.ua,
          v.shortDescription.pl,
          v.fullDescription.ru,
          v.salary.ru,
          country.name.ru,
          country.name.ua,
          country.name.pl,
          city?.name.ru,
          city?.name.ua,
          city?.name.pl,
          category?.name.ru,
          category?.name.ua,
          category?.name.pl,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const compareBySort = (a: Vacancy, b: Vacancy): number => {
      if (sortBy === 'highest_rate') {
        const rateA = extractVacancyCalculatorPreset(a, lang).hourlyRate || 0;
        const rateB = extractVacancyCalculatorPreset(b, lang).hourlyRate || 0;
        return rateB - rateA;
      }
      if (sortBy === 'nearest_arrival') {
        const todayIso = new Date().toISOString().slice(0, 10);
        const dateA = a.nextArrivalDate && a.nextArrivalDate >= todayIso ? a.nextArrivalDate : '9999-12-31';
        const dateB = b.nextArrivalDate && b.nextArrivalDate >= todayIso ? b.nextArrivalDate : '9999-12-31';
        if (dateA !== dateB) return dateA.localeCompare(dateB);
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      }
      return 0;
    };

    if (parsedSelectedAge !== null) {
      return [...matched].sort((a, b) => {
        const hasLimitA = (resolvedAgeByVacancyId[a.id] ?? null) !== null ? 0 : 1;
        const hasLimitB = (resolvedAgeByVacancyId[b.id] ?? null) !== null ? 0 : 1;
        if (hasLimitA !== hasLimitB) return hasLimitA - hasLimitB;
        return compareBySort(a, b);
      });
    }

    if (sortBy === 'highest_rate' || sortBy === 'nearest_arrival') {
      return [...matched].sort(compareBySort);
    }

    return matched;
  }, [
    isPersonalPickActive,
    personalPickVacancies,
    activeVacancies,
    activeVacancyNumberMap,
    searchQuery,
    selectedCountry,
    selectedCityId,
    selectedCategoryId,
    selectedAudience,
    selectedCitizenship,
    parsedSelectedAge,
    resolvedAgeByVacancyId,
    onlyDayShifts,
    onlyWarm,
    noPolishRequired,
    onlyFavorites,
    favoriteVacancyIdSet,
    sortBy,
    selectedTags,
    cityById,
    categoryById,
    lang,
  ]);

  const ageFilterSummary = useMemo(() => {
    if (parsedSelectedAge === null || isPersonalPickActive) {
      return { fitCount: 0, unspecifiedCount: 0 };
    }
    let fitCount = 0;
    let unspecifiedCount = 0;
    filteredVacancies.forEach((v) => {
      if ((resolvedAgeByVacancyId[v.id] ?? null) !== null) fitCount += 1;
      else unspecifiedCount += 1;
    });
    return { fitCount, unspecifiedCount };
  }, [parsedSelectedAge, isPersonalPickActive, filteredVacancies, resolvedAgeByVacancyId]);

  const PAGE_SIZE = 12;
  const visibleVacancies = useMemo(
    () => filteredVacancies.slice(0, visibleLimit),
    [filteredVacancies, visibleLimit]
  );
  const hiddenVacanciesCount = Math.max(0, filteredVacancies.length - visibleVacancies.length);

  // Reset pagination to first 12 whenever filters or sorting change
  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
  }, [
    searchQuery,
    selectedCountry,
    selectedCityId,
    selectedCategoryId,
    selectedAudience,
    selectedCitizenship,
    selectedAge,
    onlyDayShifts,
    onlyWarm,
    noPolishRequired,
    onlyFavorites,
    sortBy,
    selectedTags,
  ]);

  const activeFilterCount =
    (selectedCountry ? 1 : 0) +
    (selectedCityId ? 1 : 0) +
    (selectedCategoryId ? 1 : 0) +
    (selectedAudience ? 1 : 0) +
    (selectedCitizenship ? 1 : 0) +
    (parsedSelectedAge !== null ? 1 : 0) +
    (onlyDayShifts ? 1 : 0) +
    (onlyWarm ? 1 : 0) +
    (noPolishRequired ? 1 : 0) +
    (onlyFavorites ? 1 : 0) +
    (sortBy !== 'newest' ? 1 : 0) +
    selectedTags.length;

  const hasActiveFilters = Boolean(searchQuery.trim()) || activeFilterCount > 0;

  const toggleQuickTag = (tag: VacancyTag) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  };

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedCountry('');
    setSelectedCityId('');
    setSelectedCategoryId('');
    setSelectedAudience('');
    setSelectedCitizenship('');
    setSelectedAge('');
    setOnlyDayShifts(false);
    setOnlyWarm(false);
    setNoPolishRequired(false);
    setOnlyFavorites(false);
    setSortBy('newest');
    setSelectedTags([]);
    setVisibleLimit(PAGE_SIZE);
  };

  const favoriteVacancies = useMemo(
    () =>
      favoriteVacancyIds
        .map((id) => activeVacancies.find((v) => v.id === id))
        .filter((v): v is Vacancy => Boolean(v)),
    [favoriteVacancyIds, activeVacancies]
  );

  const persistFavorites = (nextIds: string[]) => {
    setFavoriteVacancyIds(nextIds);
    try {
      localStorage.setItem('helpwork_favorite_vacancies', JSON.stringify(nextIds));
    } catch {
      // ignore storage errors
    }
  };

  const toggleFavoriteVacancy = useCallback(
    (vacancy: Vacancy) => {
      setFavoriteVacancyIds((prev) => {
        const exists = prev.includes(vacancy.id);
        let nextIds = prev;
        if (exists) {
          nextIds = prev.filter((id) => id !== vacancy.id);
          showToast(
            lang === 'pl'
              ? 'Usunięto z ulubionych'
              : lang === 'ua'
                ? 'Прибрано з обраного'
                : 'Убрано из избранного'
          );
        } else if (prev.length >= 10) {
          showToast(
            lang === 'pl'
              ? 'Można zapisać maksymalnie 10 ofert'
              : lang === 'ua'
                ? 'Можна зберегти максимум 10 вакансій'
                : 'Можно сохранить максимум 10 вакансий'
          );
          return prev;
        } else {
          nextIds = [...prev, vacancy.id];
          showToast(
            lang === 'pl'
              ? 'Dodano do ulubionych'
              : lang === 'ua'
                ? 'Додано в обране'
                : 'Добавлено в избранное'
          );
        }
        try {
          localStorage.setItem('helpwork_favorite_vacancies', JSON.stringify(nextIds));
        } catch {
          // ignore storage errors
        }
        return nextIds;
      });
    },
    [lang]
  );

  const removeFavoriteById = (vacancyId: string) => {
    persistFavorites(favoriteVacancyIds.filter((id) => id !== vacancyId));
  };

  const clearFavorites = () => {
    persistFavorites([]);
  };

  const openApplication = useCallback((vacancy: Vacancy | null, prefill: QuizPrefill | null = null) => {
    setApplyFavoritesMode(false);
    setApplyPickMode(false);
    setApplyQuizPrefill(prefill);
    setApplyReservePrefill(null);
    setApplyVacancy(vacancy);
    setApplyModalOpen(true);
  }, []);

  const openReserveFromFilters = useCallback(() => {
    const cityObj = selectedCityId ? cityById.get(selectedCityId) : undefined;
    const resolvedCountry: CountryCode | undefined =
      selectedCountry || (cityObj ? getCityCountryCode(cityObj) : undefined);
    const countryMeta = resolvedCountry ? getCountryByCode(resolvedCountry) : undefined;
    const catObj = selectedCategoryId ? categoryById.get(selectedCategoryId) : undefined;
    const citOpt = selectedCitizenship
      ? CITIZENSHIP_OPTIONS.find((c) => c.code === selectedCitizenship)
      : undefined;

    const parts = [
      countryMeta ? `${countryMeta.flag} ${pickLocalized(countryMeta.name, lang)}` : '',
      cityObj ? pickLocalized(cityObj.name, lang) : '',
      catObj ? pickLocalized(catObj.name, lang) : '',
      citOpt ? `${citOpt.flag} ${citOpt.label[lang]}` : '',
      searchQuery.trim() ? `«${searchQuery.trim()}»` : '',
    ].filter(Boolean);

    setApplyFavoritesMode(false);
    setApplyPickMode(false);
    setApplyQuizPrefill(null);
    setApplyVacancy(null);
    setApplyReservePrefill({
      countryCode: resolvedCountry,
      cityName: cityObj ? pickLocalized(cityObj.name, lang) : undefined,
      categoryId: selectedCategoryId || undefined,
      citizenship: selectedCitizenship || undefined,
      searchQuery: searchQuery.trim() || undefined,
      summaryLabel: parts.join(' · ') || undefined,
    });
    setApplyModalOpen(true);
  }, [
    selectedCountry,
    selectedCityId,
    selectedCategoryId,
    selectedCitizenship,
    searchQuery,
    cityById,
    categoryById,
    lang,
  ]);

  const handleApplyFromCard = useCallback((vacancy: Vacancy) => {
    openApplication(vacancy);
  }, [openApplication]);

  const handleShareCopiedToast = useCallback(() => {
    showToast(translations[lang].vacancy.copied);
  }, [lang]);

  const openFavoritesApplication = () => {
    setApplyQuizPrefill(null);
    setApplyVacancy(null);
    setApplyPickMode(false);
    setApplyFavoritesMode(true);
    setApplyModalOpen(true);
  };

  const openPersonalPickApplication = () => {
    setApplyQuizPrefill(null);
    setApplyVacancy(null);
    setApplyFavoritesMode(false);
    setApplyPickMode(true);
    setApplyModalOpen(true);
  };

  const handleCalculateVacancy = useCallback((vacancy: Vacancy) => {
    const preset = extractVacancyCalculatorPreset(vacancy, lang);
    setCalculatorPreset(preset);
    window.setTimeout(() => {
      const el = document.getElementById('calculator');
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }, [lang]);

  const handleSaveCurrencyRates = (rates: CurrencyRates) => {
    setCurrencyRates(rates);
    try {
      localStorage.setItem('polandwork_currency_rates', JSON.stringify(rates));
    } catch {
      // ignore storage errors
    }
  };

  const handleCreateCandidateFromAdmin = async (candidate: Candidate) => {
    await createCandidateInCloud(candidate);
    showToast(dict.admin.settingsTab.saved);
  };

  const handleCandidateSubmit = async (
    payload: Omit<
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
  ) => {
    const newCandidate: Candidate = {
      ...payload,
      id: `cand-${Date.now()}`,
      createdAt: new Date().toISOString(),
      status: 'new',
      recruiterNotes: '',
      reputationTags: [],
      documentExpiryDate: '',
      documentExpiryType:
        payload.documentStatus === 'karta_pobytu'
          ? 'karta_pobytu'
          : payload.documentStatus === 'work_visa'
            ? 'work_visa'
            : payload.documentStatus === 'biometrics'
              ? 'biometrics'
              : 'pesel_ukr',
      nextCallDate: '',
      contactLogs: [],
    };

    await createCandidateInCloud(newCandidate);

    const category = db.categories.find((c) => c.id === newCandidate.categoryId);
    await sendTelegramNotification(
      db.adminConfig.telegram,
      newCandidate,
      category,
      lang,
      db.categories
    );
  };

  // Cloud Admin mutation handlers
  const handleSaveVacancy = async (
    vacancy: Vacancy,
    privateNote?: {
      factoryName: string;
      note: string;
      maxAgeLimit?: number | null;
      agencyName?: string;
    },
    options?: { silent?: boolean }
  ) => {
    await saveVacancyToCloud(vacancy);
    if (privateNote) {
      await saveVacancyNoteToCloud(
        vacancy.id,
        privateNote.factoryName,
        privateNote.note,
        privateNote.maxAgeLimit,
        privateNote.agencyName
      );
    }
    if (!options?.silent) {
      showToast(dict.admin.settingsTab.saved);
    }
  };

  const handleSaveVacancyNote = async (
    vacancyId: string,
    factoryName: string,
    note: string,
    maxAgeLimit?: number | null,
    agencyName?: string
  ) => {
    await saveVacancyNoteToCloud(vacancyId, factoryName, note, maxAgeLimit, agencyName);
    try {
      await updateVacancyAgeLimitInCloud(vacancyId, maxAgeLimit ?? null);
    } catch {
      // Keep private note save successful even if public age sync fails
    }
    showToast(dict.admin.settingsTab.saved);
  };

  const handleDuplicateVacancy = async (vacancy: Vacancy) => {
    const newId = `vac-${Date.now()}`;
    const copy: Vacancy = {
      ...vacancy,
      id: newId,
      title: {
        ru: `${vacancy.title.ru} (копия)`,
        ua: `${vacancy.title.ua} (копія)`,
        pl: `${vacancy.title.pl} (kopia)`,
      },
      createdAt: new Date().toISOString(),
    };
    await saveVacancyToCloud(copy);
    const existingNote = vacancyNotes[vacancy.id];
    if (
      existingNote &&
      (existingNote.factoryName ||
        existingNote.agencyName ||
        existingNote.note ||
        existingNote.maxAgeLimit)
    ) {
      await saveVacancyNoteToCloud(
        newId,
        existingNote.factoryName,
        existingNote.note,
        existingNote.maxAgeLimit,
        existingNote.agencyName
      );
    }
    showToast(dict.admin.vacanciesTab.duplicate);
  };

  const handleToggleArchive = async (vacancyId: string) => {
    const target = db.vacancies.find((v) => v.id === vacancyId);
    if (!target) return;
    await saveVacancyToCloud({
      ...target,
      status: target.status === 'active' ? 'archived' : 'active',
      updatedAt: new Date().toISOString(),
    });
  };

  const handleRefreshVacancy = async (vacancyId: string, nextArrivalDate?: string) => {
    const target = db.vacancies.find((v) => v.id === vacancyId);
    if (!target) return;
    await saveVacancyToCloud({
      ...target,
      ...(nextArrivalDate !== undefined ? { nextArrivalDate } : {}),
      updatedAt: new Date().toISOString(),
    });
    showToast('Актуальность вакансии обновлена');
  };

  const handleDecrementVacancySpots = async (vacancyId: string) => {
    const target = db.vacancies.find((v) => v.id === vacancyId);
    if (!target || typeof target.spotsLeft !== 'number' || target.spotsLeft <= 0) return;
    const nextSpots = Math.max(0, target.spotsLeft - 1);
    await saveVacancyToCloud({
      ...target,
      spotsLeft: nextSpots,
      updatedAt: new Date().toISOString(),
    });
    showToast(`Остаток мест обновлён: ${nextSpots}`);
  };

  const handleSaveMessageTemplates = async (templates: RecruiterMessageTemplate[]) => {
    await savePrivateMessageTemplatesToCloud(templates, handoverIntro);
    setMessageTemplates(templates);
    showToast(dict.admin.settingsTab.saved);
  };

  const handleSaveHandoverIntro = async (intro: string) => {
    const cleaned = intro.trim().slice(0, 1500);
    setHandoverIntro(cleaned);
    try {
      localStorage.setItem('helpwork_handover_intro_v1', cleaned);
    } catch {
      // Ignore storage quota errors
    }
    await savePrivateMessageTemplatesToCloud(messageTemplates, cleaned);
    showToast(dict.admin.settingsTab.saved);
  };

  const handleDeleteVacancy = async (vacancyId: string) => {
    await deleteVacancyFromCloud(vacancyId);
    await deleteVacancyNoteFromCloud(vacancyId).catch(() => {
      // Non-blocking cleanup if note didn't exist
    });
  };

  const handleUpdateCandidate = async (candidate: Candidate) => {
    await updateCandidateInCloud(candidate);
  };

  const handleDeleteCandidate = async (candidateId: string) => {
    await deleteCandidateFromCloud(candidateId);
  };

  const handleSaveAgency = async (agency: PartnerAgency) => {
    await savePartnerAgencyToCloud(agency);
  };

  const handleDeleteAgency = async (agencyId: string) => {
    await deletePartnerAgencyFromCloud(agencyId);
  };

  const handleSavePayout = async (payout: CandidatePayout) => {
    await saveCandidatePayoutToCloud(payout);
  };

  const handleDeletePayout = async (payoutId: string) => {
    await deleteCandidatePayoutFromCloud(payoutId);
  };

  const handleSaveContacts = async (contacts: AgencyContacts) => {
    await savePublicConfigToCloud({
      cities: db.cities,
      categories: db.categories,
      contacts,
    });
  };

  const handleSaveCities = async (cities: City[]) => {
    await savePublicConfigToCloud({
      cities,
      categories: db.categories,
      contacts: db.contacts,
    });
  };

  const handleSaveCategories = async (categories: Category[]) => {
    await savePublicConfigToCloud({
      cities: db.cities,
      categories,
      contacts: db.contacts,
    });
  };

  const handleUpdateTelegram = async (telegram: TelegramSettings) => {
    await savePrivateTelegramToCloud(telegram);
    if (currentUser) {
      const token = await currentUser.getIdToken();
      await syncTelegramConfigToServer(token, telegram);
    }
  };

  const handleImportDatabase = async (newDb: AppDatabase) => {
    await replaceCloudDatabase(newDb, true);
  };

  const handleResetDemo = async () => {
    const fresh = createSeedDatabase();
    await replaceCloudDatabase(fresh, true);
    showToast(dict.admin.settingsTab.saved);
  };

  const handleOpenAdminClick = () => {
    if (isAdmin) {
      setIsAdminView(true);
    } else {
      setAdminLoginOpen(true);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setIsAdminView(false);
  };

  // Agency direct contact links
  const telHref = db.contacts.phone ? `tel:${sanitizePhoneE164(db.contacts.phone)}` : '';
  const tgHref = buildTelegramLink(db.contacts.telegram, db.contacts.phone);
  const waHref = buildWhatsAppLink(db.contacts.whatsapp || db.contacts.phone);
  const viberHref = buildViberLink(db.contacts.viber || db.contacts.phone);
  const workingHours = pickLocalized(db.contacts.workingHours, lang);

  const handleCopyDocumentsChecklist = async () => {
    const checklistText = [
      ...dict.documentsChecklist.items.map((item) => `📌 ${item}`),
      `📸 ${dict.documentsChecklist.photoRule}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(checklistText);
    } catch {
      const area = document.createElement('textarea');
      area.value = checklistText;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
    }
    showToast(dict.documentsChecklist.copied);
  };

  const handleCopyArrivalMemo = async () => {
    const memoText = buildArrivalMemoText(lang);
    try {
      await navigator.clipboard.writeText(memoText);
    } catch {
      const area = document.createElement('textarea');
      area.value = memoText;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
    }
    showToast(dict.documentsChecklist.copied);
  };

  return (
    <MotionConfig reducedMotion="user">
    <div className="relative min-h-screen text-[#2E1065]">
      <AuroraBackground />
      <OfflineIndicator lang={lang} />

      <div className="relative z-10">
      {isAdminView && isAdmin ? (
        <Suspense
          fallback={
            <div className="flex min-h-screen items-center justify-center px-4 text-sm font-bold text-[#4C1D95]">
              Загрузка CRM…
            </div>
          }
        >
          <AdminPanel
            lang={lang}
            onChangeLang={setLang}
            adminEmail={currentUser?.email || ''}
            db={db}
            vacancyNotes={vacancyNotes}
            agencies={agencies}
            payouts={payouts}
            messageTemplates={messageTemplates}
            handoverIntro={handoverIntro}
            currencyRates={currencyRates}
            onSaveCurrencyRates={handleSaveCurrencyRates}
            onExitToSite={() => setIsAdminView(false)}
            onPreviewDirectForm={(countryCode) => {
              setInitialFormCountries(countryCode ? [countryCode] : []);
              setApplyVacancy(null);
              setApplyFavoritesMode(false);
              setApplyPickMode(false);
              setApplyQuizPrefill(null);
              setIsAdminView(false);
              setDirectFormMode(true);
              setApplyModalOpen(true);
            }}
            onLogout={handleLogout}
            onSaveVacancy={handleSaveVacancy}
            onSaveVacancyNote={handleSaveVacancyNote}
            onDuplicateVacancy={handleDuplicateVacancy}
            onToggleArchive={handleToggleArchive}
            onRefreshVacancy={handleRefreshVacancy}
            onDecrementVacancySpots={handleDecrementVacancySpots}
            onDeleteVacancy={handleDeleteVacancy}
            onCreateCandidate={handleCreateCandidateFromAdmin}
            onUpdateCandidate={handleUpdateCandidate}
            onDeleteCandidate={handleDeleteCandidate}
            onSaveAgency={handleSaveAgency}
            onDeleteAgency={handleDeleteAgency}
            onSavePayout={handleSavePayout}
            onDeletePayout={handleDeletePayout}
            onSaveContacts={handleSaveContacts}
            onUpdateTelegram={handleUpdateTelegram}
            onSaveMessageTemplates={handleSaveMessageTemplates}
            onSaveHandoverIntro={handleSaveHandoverIntro}
            onSaveCities={handleSaveCities}
            onSaveCategories={handleSaveCategories}
            onImportDatabase={handleImportDatabase}
            onResetDemo={handleResetDemo}
            initialMatchCandidateId={pendingMatchCandidateId}
            onClearInitialMatch={() => setPendingMatchCandidateId(null)}
            onShowToast={showToast}
          />
        </Suspense>
      ) : (
        <motion.div
          key={lang}
          initial={{ opacity: 0.7 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.2 }}
        >
          {/* Scroll-driven paper plane gliding down the right margin on desktop */}
          <ScrollPaperPlaneTrack />

          {/* Sticky Top Bar (compact, 3 clean zones — fits 390px mobile with zero horizontal overflow) */}
          <header className="sticky top-0 z-30 border-b border-[#4C1D95]/15 bg-[#FFFBF2]/92 backdrop-blur-md">
            <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-2 px-3 py-2.5 sm:gap-4 sm:px-6 sm:py-3 lg:gap-8 lg:px-8">
              {/* Zone 1: Single-line Brand Wordmark */}
              <a
                href="#"
                className="brand-mark text-lg font-black tracking-tight text-[#2E1065] whitespace-nowrap shrink-0 sm:text-2xl"
              >
                Help <span className="text-[#4C1D95]">Work</span>
              </a>

              {/* Zone 2: Clean nav links + language switcher */}
              <div className="flex min-w-0 items-center gap-2 sm:gap-5 lg:gap-7">
                <nav className="hidden lg:flex items-center gap-6 text-sm font-bold text-[#563C7A]">
                  <a
                    href="#vacancies"
                    className="transition-colors hover:text-[#4C1D95] whitespace-nowrap shrink-0"
                  >
                    {dict.nav.vacancies}
                  </a>
                  <a
                    href="#how-it-works"
                    className="transition-colors hover:text-[#4C1D95] whitespace-nowrap shrink-0"
                  >
                    {dict.nav.howItWorks}
                  </a>
                  <a
                    href="#calculator"
                    className="transition-colors hover:text-[#4C1D95] whitespace-nowrap shrink-0"
                  >
                    {dict.nav.calculator}
                  </a>
                  <a
                    href="#faq"
                    className="transition-colors hover:text-[#4C1D95] whitespace-nowrap shrink-0"
                  >
                    {dict.nav.faq}
                  </a>
                </nav>

                {/* Multilingual Switcher UA / PL / RU */}
                <div
                  role="group"
                  aria-label="Language"
                  className="inline-flex rounded-xl border border-[#4C1D95]/15 bg-white/90 p-0.5 shadow-2xs"
                >
                  {(['ua', 'pl', 'ru'] as Language[]).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setLang(code)}
                      className={`rounded-lg px-2 py-1 text-[11px] font-extrabold uppercase transition-all whitespace-nowrap sm:px-2.5 sm:text-xs ${
                        lang === code
                          ? 'bg-[#4C1D95] text-white shadow-xs'
                          : 'text-[#563C7A] hover:text-[#2E1065]'
                      }`}
                    >
                      {code}
                    </button>
                  ))}
                </div>
              </div>

              {/* Zone 3: Primary Action (+ quick CRM return button for already-signed-in admin) */}
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setIsAdminView(true)}
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#4C1D95]/25 bg-[#F5F0FF] px-2.5 py-1.5 text-[11px] font-extrabold text-[#4C1D95] transition-colors hover:bg-[#EDE9FE] sm:min-h-[42px] sm:gap-1.5 sm:px-3 sm:py-2 sm:text-xs whitespace-nowrap shrink-0"
                  >
                    <Lock className="h-3.5 w-3.5 text-[#4C1D95]" />
                    <span>CRM</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openApplication(null)}
                  className="btn-sticker inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#E8521D] to-[#FF6B35] px-3 py-1.5 text-xs font-extrabold text-white shadow-sm shadow-[#FF6B35]/30 hover:brightness-105 sm:min-h-[42px] sm:gap-2 sm:px-4 sm:py-2 sm:text-sm whitespace-nowrap shrink-0"
                >
                  <UserPlus className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                  <span className="hidden sm:inline">{dict.nav.leaveResume}</span>
                  <span className="sm:hidden">{dict.vacancy.apply}</span>
                </button>
              </div>
            </div>
          </header>

          {/* Hero Section — Living Traveler's Passport */}
          <main className="mx-auto max-w-[1240px] px-4 pt-6 pb-16 sm:px-6 sm:pt-10 lg:px-8">
            <section className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
              {/* Editorial Value Proposition + Paper Airplane Route */}
              <div className="flex flex-col justify-between lg:col-span-6">
                <div className="paper-ink-shadow">
                  <HeroPaperPlaneRoute lang={lang} />

                  <p className="text-xs font-extrabold tracking-wide text-[#4C1D95] sm:text-sm">
                    {dict.hero.kicker}
                  </p>
                  <motion.h1
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                    className="mt-2.5 font-black tracking-tight text-[#2E1065] leading-[1.12]"
                    style={{
                      fontSize: 'clamp(1.95rem, 3.5vw, 3.05rem)',
                      textWrap: 'balance',
                    }}
                  >
                    {dict.hero.title}
                  </motion.h1>
                  <p className="mt-3.5 max-w-xl text-base leading-relaxed font-semibold text-[#2E1065]/85">
                    {dict.hero.subtitle}
                  </p>

                  {/* Handwritten Caveat recruiter margin notes */}
                  <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="font-hand inline-flex items-center gap-1 text-xl font-bold text-[#0F6B62]">
                      <CheckCircle2 className="h-4 w-4 text-[#2EC4B6]" />
                      {lang === 'pl'
                        ? 'bez doświadczenia — można!'
                        : lang === 'ua'
                          ? 'без досвіду — можна!'
                          : 'без опыта — можно!'}
                    </span>
                    <span className="font-hand inline-flex items-center gap-1 text-xl font-bold text-[#4C1D95]">
                      <CheckCircle2 className="h-4 w-4 text-[#2EC4B6]" />
                      {lang === 'pl'
                        ? 'oficjalna umowa'
                        : lang === 'ua'
                          ? 'офіційний договір'
                          : 'официальный договор'}
                    </span>
                    <span className="font-hand text-xl font-bold text-[#C84312]">
                      {lang === 'pl'
                        ? 'odpowiedź w 2 godz. ✍️'
                        : lang === 'ua'
                          ? 'відповідь за 2 год. ✍️'
                          : 'ответ за 2 часа ✍️'}
                    </span>
                  </div>
                </div>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <a
                    href="#vacancies"
                    className="btn-sticker inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#E8521D] to-[#FF6B35] px-6 py-3 text-sm font-extrabold text-white shadow-lg shadow-[#FF6B35]/30 hover:brightness-105 whitespace-nowrap"
                  >
                    <span>{dict.hero.primaryCta}</span>
                    <ArrowDown className="h-4 w-4" />
                  </a>

                  <button
                    type="button"
                    onClick={() => setQuizModalOpen(true)}
                    className="btn-sticker inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#4C1D95] px-5 py-3 text-sm font-extrabold text-white shadow-md shadow-[#4C1D95]/25 hover:bg-[#3B1578] whitespace-nowrap"
                  >
                    <Sparkles className="h-4 w-4 text-[#FFC837]" />
                    <span>
                      {lang === 'pl'
                        ? 'Dopasuj pracę w 30 sek.'
                        : lang === 'ua'
                          ? 'Підібрати за 30 сек.'
                          : 'Подобрать за 30 сек.'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openApplication(null)}
                    className="btn-sticker glass-panel inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-extrabold text-[#2E1065] hover:border-[#4C1D95] whitespace-nowrap"
                  >
                    <span>{dict.hero.secondaryCta}</span>
                    <ArrowUpRight className="h-4 w-4 text-[#FF6B35]" />
                  </button>
                </div>
              </div>

              {/* Editorial Visual Panel — exact 16:9 frame inside passport cover */}
              <div className="lg:col-span-6">
                <div className="glass-panel hero-neon-frame relative overflow-hidden rounded-3xl p-2">
                  {heroImgFailed ? (
                    <div className="flex aspect-[16/9] w-full flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-[#F5F0FF] via-[#FFFBF2] to-[#E6FFFA] p-6 text-center">
                      <Building2 className="h-12 w-12 text-[#4C1D95]" />
                      <p className="mt-3 text-sm font-bold text-[#2E1065]">{dict.brandTagline}</p>
                    </div>
                  ) : (
                    <div className="relative aspect-[16/9] w-full overflow-hidden rounded-2xl bg-[#000818]">
                      <picture>
                        <source srcSet="/hero-eu-banner.webp" type="image/webp" />
                        <img
                          src="/hero-eu-banner.jpg"
                          alt={dict.brandTagline}
                          width={1200}
                          height={675}
                          fetchPriority="high"
                          decoding="async"
                          onError={() => setHeroImgFailed(true)}
                          className="h-full w-full object-cover object-center"
                        />
                      </picture>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Full-width 4-Column Trust & Quantitative Strip */}
            <motion.section
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.42, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
              className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
            >
              <div className="glass-panel rounded-2xl px-4 py-4 sm:px-5">
                <div className="font-mono text-2xl font-extrabold text-[#C84312] tabular-nums sm:text-3xl">
                  {!vacanciesLoaded && activeVacancies.length === 0 ? (
                    '…'
                  ) : (
                    <AnimatedCounter value={activeVacancies.length} />
                  )}
                </div>
                <div className="mt-1 text-xs font-bold text-[#563C7A]">
                  {dict.hero.statActive}
                </div>
              </div>
              <div className="glass-panel rounded-2xl px-4 py-4 sm:px-5">
                <div className="font-mono text-2xl font-extrabold text-[#4C1D95] tabular-nums sm:text-3xl">
                  <AnimatedCounter
                    value={db.cities.filter((c) => c.id !== 'poland-wide').length}
                  />
                </div>
                <div className="mt-1 text-xs font-bold text-[#563C7A]">
                  {dict.hero.statCities}
                </div>
              </div>
              <div className="glass-panel rounded-2xl px-4 py-4 sm:px-5">
                <div className="flex items-center gap-1.5 text-lg font-black text-[#2E1065] sm:text-xl">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-[#2EC4B6]" />
                  <span>{dict.hero.statOfficialValue}</span>
                </div>
                <div className="mt-1 text-xs font-bold text-[#563C7A]">
                  {dict.hero.statOfficial}
                </div>
              </div>
              <div className="glass-panel rounded-2xl px-4 py-4 sm:px-5">
                <div className="flex items-center gap-1.5 text-lg font-black text-[#2E1065] sm:text-xl">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-[#2EC4B6]" />
                  <span>{dict.hero.statSupportValue}</span>
                </div>
                <div className="mt-1 text-xs font-bold text-[#563C7A]">
                  {dict.hero.statSupport}
                </div>
              </div>
            </motion.section>

            {/* Airport Baggage-Tag Marquee Ribbon of Live Cities & Rates */}
            <TravelMarqueeTape
              vacancies={activeVacancies}
              cities={db.cities}
              lang={lang}
              onSelectVacancy={openDetailVacancy}
            />

            {/* Handwritten Caveat arrow pointing straight to the vacancies */}
            <HandwrittenStartArrow lang={lang} />

            {/* Vacancies Showcase & Filter Console */}
            <section id="vacancies" className="mt-6 scroll-mt-20">
              {isPersonalPickActive ? (
                <div className="rounded-3xl border-2 border-[#9333EA] bg-gradient-to-br from-[#F3E8FF]/95 via-[#FAF0D7]/95 to-[#F3E8FF]/95 p-5 shadow-xl shadow-purple-900/15 sm:p-6">
                  <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                    <div className="space-y-1.5">
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-purple-400/70 bg-white/90 px-2.5 py-1 text-[11px] font-extrabold text-[#6B21A8]">
                        <Sparkles className="h-3.5 w-3.5 text-[#9333EA]" />
                        <span>
                          {lang === 'pl'
                            ? 'Spersonalizowana lista od rekrutera'
                            : lang === 'ua'
                              ? 'Персональна підбірка від рекрутера'
                              : 'Персональная подборка от рекрутера'}
                        </span>
                      </span>
                      <h2 className="text-2xl font-extrabold tracking-tight text-[#2E1065] sm:text-3xl">
                        {personalPickFor
                          ? lang === 'pl'
                            ? `Oferty wybrane dla: ${personalPickFor}`
                            : lang === 'ua'
                              ? `Вакансії для вас, ${personalPickFor}`
                              : `Вакансии для вас, ${personalPickFor}`
                          : lang === 'pl'
                            ? 'Twoja indywidualna lista ofert'
                            : lang === 'ua'
                              ? 'Ваша персональна підбірка вакансій'
                              : 'Ваша персональная подборка вакансий'}
                      </h2>
                      <p className="text-sm font-semibold text-[#4A2B73]">
                        {lang === 'pl'
                          ? `Wybraliśmy ${personalPickVacancies.length} dopasowane oferty — porównaj warunki i wybierz najlepszą.`
                          : lang === 'ua'
                            ? `Підібрали для вас ${personalPickVacancies.length} актуальних варіантів — порівняйте умови та оберіть найкращий.`
                            : `Подобрали для вас ${personalPickVacancies.length} актуальных вариантов — сравните условия и выберите лучший.`}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {personalPickVacancies.length >= 2 && (
                        <button
                          type="button"
                          onClick={() => setCompareSource('pick')}
                          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-purple-400/80 bg-white/95 px-4 py-2 text-xs font-extrabold text-[#6B21A8] shadow-xs transition-colors hover:bg-[#F3E8FF] whitespace-nowrap"
                        >
                          <Scale className="h-4 w-4 text-[#9333EA]" />
                          <span>
                            {lang === 'pl'
                              ? 'Porównaj warunki'
                              : lang === 'ua'
                                ? 'Порівняти умови'
                                : 'Сравнить условия'}
                          </span>
                        </button>
                      )}
                      {personalPickVacancies.length > 0 && (
                        <button
                          type="button"
                          onClick={openPersonalPickApplication}
                          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#9333EA] whitespace-nowrap"
                        >
                          <span>
                            {lang === 'pl'
                              ? 'Aplikuj na wybrane'
                              : lang === 'ua'
                                ? 'Відгукнутися на підбірку'
                                : 'Откликнуться на подборку'}
                          </span>
                          <ArrowUpRight className="h-4 w-4 shrink-0" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={clearPersonalPick}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3.5 py-2 text-xs font-bold text-[#3B1F60] transition-colors hover:bg-[#F3E8FF] whitespace-nowrap"
                      >
                        <span>
                          {lang === 'pl'
                            ? `Wszystkie oferty (${activeVacancies.length})`
                            : lang === 'ua'
                              ? `Усі вакансії сайту (${activeVacancies.length})`
                              : `Все вакансии сайта (${activeVacancies.length})`}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <>
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="paper-ink-shadow">
                  <h2 className="text-2xl font-black tracking-tight text-[#2E1065] sm:text-3xl">
                    {dict.filters.sectionTitle}
                  </h2>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-bold text-[#563C7A]">
                    <span>
                      {dict.filters.foundCount}:{' '}
                      <strong className="font-mono text-[#C84312] tabular-nums">
                        {!vacanciesLoaded && activeVacancies.length === 0
                          ? '…'
                          : filteredVacancies.length}
                      </strong>
                    </span>
                    <span aria-hidden="true" className="text-[#4C1D95]/30">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#0F6B62]">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#2EC4B6]" />
                      <span>
                        {lang === 'pl'
                          ? 'zaktualizowano dzisiaj'
                          : lang === 'ua'
                            ? 'оновлено сьогодні'
                            : 'обновлено сегодня'}
                      </span>
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* List vs Swipe Card Deck Toggle */}
                  <div
                    role="group"
                    aria-label={
                      lang === 'pl' ? 'Widok ofert' : lang === 'ua' ? 'Вигляд вакансій' : 'Вид вакансий'
                    }
                    className="inline-flex rounded-xl border border-[#4C1D95]/20 bg-white p-0.5 shadow-2xs"
                  >
                    <button
                      type="button"
                      onClick={() => setVacancyViewMode('grid')}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-extrabold transition-colors ${
                        vacancyViewMode === 'grid'
                          ? 'bg-[#4C1D95] text-white shadow-xs'
                          : 'text-[#563C7A] hover:text-[#2E1065]'
                      }`}
                    >
                      <LayoutGrid className="h-3.5 w-3.5" />
                      <span>{lang === 'pl' ? 'Lista' : lang === 'ua' ? 'Список' : 'Список'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setVacancyViewMode('swipe')}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-extrabold transition-colors ${
                        vacancyViewMode === 'swipe'
                          ? 'bg-[#FF6B35] text-white shadow-xs'
                          : 'text-[#563C7A] hover:text-[#2E1065]'
                      }`}
                    >
                      <Layers className="h-3.5 w-3.5" />
                      <span>
                        {lang === 'pl'
                          ? 'Karty (swipe)'
                          : lang === 'ua'
                            ? 'Свайп-картки'
                            : 'Свайп-карточки'}
                      </span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setQuizModalOpen(true)}
                    className="btn-sticker inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#4C1D95]/25 bg-[#F5F0FF] px-3.5 py-1.5 text-xs font-extrabold text-[#4C1D95] transition-colors hover:bg-[#EDE9FE]"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#FF6B35]" />
                    <span>
                      {lang === 'pl'
                        ? 'Test dopasowania (30 s)'
                        : lang === 'ua'
                          ? 'Підбір за 30 сек'
                          : 'Подбор за 30 сек'}
                    </span>
                  </button>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="btn-sticker inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#FF6B35]/35 bg-[#FF6B35]/10 px-3.5 py-1.5 text-xs font-extrabold text-[#C84312] transition-colors hover:bg-[#FF6B35]/20"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>{dict.filters.resetFilters}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Collectible Passport Stamps Progress Bar */}
              <PassportStampBook
                stamps={passportStamps}
                lang={lang}
                onJumpToFilters={() => {
                  setMobileFiltersOpen(true);
                  document.getElementById('vacancies')?.scrollIntoView({ behavior: 'smooth' });
                }}
                onJumpToVacancies={() => {
                  document.getElementById('vacancies')?.scrollIntoView({ behavior: 'smooth' });
                }}
                onJumpToCalculator={() => {
                  document.getElementById('calculator')?.scrollIntoView({ behavior: 'smooth' });
                }}
                onOpenQuiz={() => setQuizModalOpen(true)}
              />

              {/* Interactive Stylized Europe Map with Live Country Vacancy Pins */}
              <EuropeVacancyMap
                countryCounts={countryActiveCounts}
                selectedCountry={selectedCountry}
                onSelectCountry={handleSelectCountry}
                lang={lang}
              />

              {/* Mobile-First Sticky Search + Collapsible "Фильтры" Button + Quick Chips */}
              <div className="sticky top-[56px] z-20 -mx-4 mt-4 border-y border-[#4C1D95]/12 bg-[#FFFBF2]/95 px-4 py-2.5 backdrop-blur-md md:hidden">
                {!mobileFiltersOpen && (
                  <HandwrittenFilterPointer
                    lang={lang}
                    variant="mobile"
                    onClick={() => setMobileFiltersOpen(true)}
                  />
                )}
                <div className="flex items-center gap-2">
                  <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#563C7A]" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={dict.filters.searchPlaceholder}
                      className="min-h-[46px] w-full rounded-xl border border-[#4C1D95]/20 bg-white py-2 pr-8 pl-9 text-sm font-semibold text-[#2E1065] placeholder:text-[#563C7A]/75 focus:border-[#4C1D95] focus:outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Clear search"
                        className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[#563C7A]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setMobileFiltersOpen((prev) => !prev)}
                    aria-expanded={mobileFiltersOpen}
                    className={`inline-flex min-h-[46px] shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-extrabold transition-colors whitespace-nowrap ${
                      mobileFiltersOpen || activeFilterCount > 0
                        ? 'border-[#4C1D95] bg-[#4C1D95] text-white shadow-xs'
                        : 'border-[#FF6B35]/60 bg-white text-[#4C1D95] shadow-xs shadow-[#FF6B35]/15'
                    }`}
                  >
                    <SlidersHorizontal className="h-4 w-4 shrink-0" />
                    <span>
                      {lang === 'pl' ? 'Filtry' : lang === 'ua' ? 'Фільтри' : 'Фильтры'}
                    </span>
                    {activeFilterCount > 0 ? (
                      <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#FF6B35] px-1.5 font-mono text-[11px] font-black text-white tabular-nums">
                        {activeFilterCount}
                      </span>
                    ) : null}
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
                        mobileFiltersOpen
                          ? 'rotate-180'
                          : activeFilterCount > 0
                            ? 'text-white/90'
                            : 'text-[#FF6B35]'
                      }`}
                    />
                  </button>
                </div>

                {/* Horizontally scrollable 1-tap quick chips */}
                <div className="no-scrollbar mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {(['housing', 'noExperience', 'urgent'] as VacancyTag[]).map((tag) => {
                    const active = selectedTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleQuickTag(tag)}
                        className={`inline-flex min-h-[36px] shrink-0 items-center rounded-xl border px-3 py-1 text-xs font-extrabold transition-colors whitespace-nowrap ${
                          active
                            ? tag === 'housing'
                              ? 'border-[#0F6B62] bg-[#2EC4B6] text-[#083B36]'
                              : 'border-[#2E1065] bg-[#FFC837] text-[#2E1065]'
                            : 'border-[#4C1D95]/15 bg-white text-[#2E1065]'
                        }`}
                      >
                        {dict.tags[tag]}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setNoPolishRequired((prev) => !prev)}
                    className={`inline-flex min-h-[36px] shrink-0 items-center rounded-xl border px-3 py-1 text-xs font-extrabold transition-colors whitespace-nowrap ${
                      noPolishRequired
                        ? 'border-[#4C1D95] bg-[#4C1D95] text-white'
                        : 'border-[#4C1D95]/15 bg-white text-[#2E1065]'
                    }`}
                  >
                    {lang === 'pl'
                      ? 'Bez j. polskiego'
                      : lang === 'ua'
                        ? 'Без польської'
                        : 'Без польского'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOnlyFavorites((prev) => !prev)}
                    className={`inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl border px-3 py-1 text-xs font-extrabold transition-colors whitespace-nowrap ${
                      onlyFavorites
                        ? 'border-rose-600 bg-rose-600 text-white'
                        : 'border-[#4C1D95]/15 bg-white text-[#2E1065]'
                    }`}
                  >
                    <Heart className={`h-3.5 w-3.5 ${onlyFavorites ? 'fill-white' : 'text-rose-500'}`} />
                    <span>
                      {lang === 'pl' ? 'Ulubione' : lang === 'ua' ? 'Обране' : 'Избранное'}
                      {favoriteVacancies.length > 0 ? ` (${favoriteVacancies.length})` : ''}
                    </span>
                  </button>
                </div>
              </div>

              {/* Passport Folio Filter Panel (collapsible on mobile, always expanded on md+ desktop) */}
              <div
                className={`filter-panel-surface mt-4 space-y-4 rounded-3xl p-4 sm:p-5 ${
                  mobileFiltersOpen ? 'block' : 'hidden md:block'
                }`}
              >
                <HandwrittenFilterPointer lang={lang} variant="desktop" />
                {/* European Country Selector Strip */}
                <div className="flex flex-wrap items-center gap-2 border-b border-amber-900/15 pb-3.5">
                  <span className="text-xs font-extrabold text-[#4A2B73]">
                    {dict.filters.countryLabel}:
                  </span>
                  <div
                    role="group"
                    aria-label={dict.filters.countryLabel}
                    className="flex flex-wrap items-center gap-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectCountry('')}
                      className={`relative inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                        selectedCountry === ''
                          ? 'border-[#9333EA] text-white'
                          : 'border-amber-900/20 bg-[#FAF0D7]/95 text-[#3B1F60] hover:border-[#A855F7] hover:bg-[#F3E8FF] hover:text-[#2E1065]'
                      }`}
                    >
                      {selectedCountry === '' && (
                        <motion.span
                          layoutId="country-filter-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 -z-0 rounded-[11px] bg-gradient-to-r from-[#9333EA] to-[#A855F7] shadow-sm shadow-purple-500/25"
                        />
                      )}
                      <span className="relative z-10">🌍 {dict.filters.allCountries}</span>
                      <span
                        className={`relative z-10 font-mono text-[11px] tabular-nums ${
                          selectedCountry === '' ? 'text-purple-100' : 'text-[#6B4C8A]'
                        }`}
                      >
                        ({activeVacancies.length})
                      </span>
                    </button>

                    {visibleCountries.map((country) => {
                      const active = selectedCountry === country.code;
                      const count = countryActiveCounts[country.code] || 0;
                      return (
                        <button
                          key={country.code}
                          type="button"
                          onClick={() => handleSelectCountry(active ? '' : country.code)}
                          className={`relative inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                            active
                              ? 'border-[#9333EA] text-white'
                              : 'border-amber-900/20 bg-[#FAF0D7]/95 text-[#3B1F60] hover:border-[#A855F7] hover:bg-[#F3E8FF] hover:text-[#2E1065]'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="country-filter-pill"
                              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                              className="absolute inset-0 -z-0 rounded-[11px] bg-gradient-to-r from-[#9333EA] to-[#A855F7] shadow-sm shadow-purple-500/25"
                            />
                          )}
                          <span className="relative z-10">
                            {country.flag} {pickLocalized(country.name, lang)}
                          </span>
                          {count > 0 ? (
                            <span
                              className={`relative z-10 font-mono text-[11px] tabular-nums ${
                                active ? 'text-purple-100' : 'text-[#7E22CE]'
                              }`}
                            >
                              ({count})
                            </span>
                          ) : (
                            <span
                              className={`relative z-10 text-[10px] font-bold ${
                                active ? 'text-purple-100' : 'text-[#7E22CE]'
                              }`}
                            >
                              ({lang === 'pl' ? 'rezerwa' : lang === 'ua' ? 'резерв' : 'резерв'})
                            </span>
                          )}
                        </button>
                      );
                    })}

                    {reserveOnlyCountries.length > 0 && !showReserveCountries && (
                      <button
                        type="button"
                        onClick={() => setShowReserveCountries(true)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-dashed border-purple-400/75 bg-[#F3E8FF]/60 px-3 py-1.5 text-xs font-bold text-[#6B21A8] transition-colors hover:border-[#9333EA] hover:bg-[#F3E8FF] whitespace-nowrap"
                      >
                        <span>
                          {lang === 'pl'
                            ? '+ Inne kraje (rezerwa)'
                            : lang === 'ua'
                              ? '+ Інші країни (резерв)'
                              : '+ Другие страны (резерв)'}
                        </span>
                      </button>
                    )}

                    {showReserveCountries &&
                      reserveOnlyCountries.map((country) => (
                        <button
                          key={country.code}
                          type="button"
                          onClick={() => handleSelectCountry(country.code)}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-dashed border-purple-300/90 bg-[#FAF0D7]/80 px-3 py-1.5 text-xs font-bold text-[#5B3E82] transition-all hover:border-[#9333EA] hover:bg-[#F3E8FF] hover:text-[#2E1065] whitespace-nowrap"
                        >
                          <span>
                            {country.flag} {pickLocalized(country.name, lang)}
                          </span>
                          <span className="text-[10px] font-semibold text-[#7E22CE]">
                            ({lang === 'pl' ? 'rezerwa' : lang === 'ua' ? 'резерв' : 'резерв'})
                          </span>
                        </button>
                      ))}
                  </div>
                </div>

                {/* Prominent Accepted Citizenship Quick-Filter Bar */}
                <div className="flex flex-wrap items-center gap-2 border-b border-amber-900/15 pb-3.5">
                  <span className="text-xs font-extrabold text-[#4A2B73]">
                    {lang === 'pl'
                      ? '🛂 Przyjmowane obywatelstwa:'
                      : lang === 'ua'
                        ? '🛂 Приймають громадян:'
                        : '🛂 Принимаемые гражданства:'}
                  </span>
                  <div
                    role="group"
                    aria-label={
                      lang === 'pl'
                        ? 'Przyjmowane obywatelstwa'
                        : lang === 'ua'
                          ? 'Приймають громадян'
                          : 'Принимаемые гражданства'
                    }
                    className="flex flex-wrap items-center gap-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedCitizenship('')}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all whitespace-nowrap ${
                        selectedCitizenship === ''
                          ? 'border-[#9333EA] bg-gradient-to-r from-[#9333EA] to-[#A855F7] text-white shadow-sm shadow-purple-500/25'
                          : 'border-amber-900/20 bg-[#FAF0D7]/95 text-[#3B1F60] hover:border-[#A855F7] hover:bg-[#F3E8FF] hover:text-[#2E1065]'
                      }`}
                    >
                      <span>{lang === 'pl' ? 'Wszystkie' : lang === 'ua' ? 'Усі' : 'Все'}</span>
                      <span
                        className={`font-mono text-[11px] tabular-nums ${
                          selectedCitizenship === '' ? 'text-purple-100' : 'text-[#6B4C8A]'
                        }`}
                      >
                        ({countryScopedActiveVacancies.length})
                      </span>
                    </button>
                    {CITIZENSHIP_OPTIONS.map((opt) => {
                      const active = selectedCitizenship === opt.code;
                      const count = citizenshipActiveCounts[opt.code] || 0;
                      return (
                        <button
                          key={opt.code}
                          type="button"
                          onClick={() => setSelectedCitizenship(active ? '' : opt.code)}
                          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all whitespace-nowrap ${
                            active
                              ? 'border-[#9333EA] bg-gradient-to-r from-[#9333EA] to-[#A855F7] text-white shadow-sm shadow-purple-500/25'
                              : 'border-amber-900/20 bg-[#FAF0D7]/95 text-[#3B1F60] hover:border-[#A855F7] hover:bg-[#F3E8FF] hover:text-[#2E1065]'
                          }`}
                        >
                          <span>
                            {opt.flag} {pickLocalized(opt.label, lang)}
                          </span>
                          <span
                            className={`font-mono text-[11px] tabular-nums ${
                              active ? 'text-purple-100' : count > 0 ? 'text-[#7E22CE]' : 'text-[#8E73A8]'
                            }`}
                          >
                            ({count})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                  {/* Keyword search */}
                  <div className="relative md:col-span-6">
                    <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6B4C8A]" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={dict.filters.searchPlaceholder}
                      className="min-h-[44px] w-full rounded-2xl border border-amber-900/20 bg-[#FAF0D7]/95 py-2.5 pr-4 pl-10 text-sm font-medium text-[#2E1065] placeholder:text-[#6B4C8A]/85 transition-colors focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none focus:ring-2 focus:ring-[#E9D5FF]"
                    />
                  </div>

                  {/* City Select */}
                  <div className="md:col-span-3">
                    <select
                      aria-label={dict.filters.cityLabel}
                      value={selectedCityId}
                      onChange={(e) => setSelectedCityId(e.target.value)}
                      className="min-h-[44px] w-full rounded-2xl border border-amber-900/20 bg-[#FAF0D7]/95 px-3.5 py-2.5 text-sm font-bold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none focus:ring-2 focus:ring-[#E9D5FF]"
                    >
                      <option value="">{dict.filters.allCities}</option>
                      {citiesForSelect.map((c) => {
                        const cInfo = getCountryByCode(getCityCountryCode(c));
                        return (
                          <option key={c.id} value={c.id}>
                            {selectedCountry
                              ? pickLocalized(c.name, lang)
                              : `${cInfo.flag} ${pickLocalized(c.name, lang)}`}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {/* Category Select */}
                  <div className="md:col-span-3">
                    <select
                      aria-label={dict.filters.categoryLabel}
                      value={selectedCategoryId}
                      onChange={(e) => setSelectedCategoryId(e.target.value)}
                      className="min-h-[44px] w-full rounded-2xl border border-amber-900/20 bg-[#FAF0D7]/95 px-3.5 py-2.5 text-sm font-bold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none focus:ring-2 focus:ring-[#E9D5FF]"
                    >
                      <option value="">{dict.filters.allCategories}</option>
                      {db.categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {pickLocalized(cat.name, lang)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Dedicated Audience Filter (Men / Women / Couples) + Condition Quick Filters */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold text-[#4A2B73]">
                      {dict.filters.audienceLabel}:
                    </span>
                    <div
                      role="group"
                      aria-label={dict.filters.audienceLabel}
                      className="inline-flex flex-wrap items-center gap-1 rounded-2xl border border-amber-900/20 bg-[#FAF0D7]/95 p-1"
                    >
                      {(
                        [
                          { value: '' as AudienceFilter, label: dict.filters.audienceAll },
                          { value: 'forMen' as AudienceFilter, label: dict.filters.audienceMen },
                          { value: 'forWomen' as AudienceFilter, label: dict.filters.audienceWomen },
                          {
                            value: 'forCouples' as AudienceFilter,
                            label: dict.filters.audienceCouples,
                          },
                        ] as const
                      ).map((opt) => {
                        const active = selectedAudience === opt.value;
                        return (
                          <button
                            key={opt.value || 'all'}
                            type="button"
                            onClick={() =>
                              setSelectedAudience((prev) =>
                                opt.value !== '' && prev === opt.value ? '' : opt.value
                              )
                            }
                            className={`relative min-h-[34px] rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                              active
                                ? 'text-white'
                                : 'text-[#3B1F60] hover:bg-[#F3E8FF] hover:text-[#2E1065]'
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId="audience-filter-pill"
                                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                                className="absolute inset-0 -z-0 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] shadow-sm shadow-purple-500/25"
                              />
                            )}
                            <span className="relative z-10">{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Condition Quick Filter Buttons */}
                  <div className="flex flex-wrap items-center gap-2">
                    {CONDITION_TAGS.map((tag) => {
                      const active = selectedTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleQuickTag(tag)}
                          className={`inline-flex min-h-[38px] items-center rounded-xl border px-3.5 py-1.5 text-xs font-bold transition-all whitespace-nowrap ${
                            active
                              ? 'border-[#9333EA] bg-gradient-to-r from-[#9333EA] to-[#A855F7] text-white shadow-sm shadow-purple-500/25'
                              : 'border-amber-900/20 bg-[#FAF0D7]/90 text-[#3B1F60] hover:border-[#A855F7] hover:bg-[#F3E8FF] hover:text-[#2E1065]'
                          }`}
                        >
                          {dict.tags[tag]}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setOnlyDayShifts((prev) => !prev)}
                      className={`inline-flex min-h-[38px] items-center rounded-xl border px-3.5 py-1.5 text-xs font-bold transition-all whitespace-nowrap ${
                        onlyDayShifts
                          ? 'border-[#9333EA] bg-gradient-to-r from-[#9333EA] to-[#A855F7] text-white shadow-sm shadow-purple-500/25'
                          : 'border-amber-900/20 bg-[#FAF0D7]/90 text-[#3B1F60] hover:border-[#A855F7] hover:bg-[#F3E8FF]'
                      }`}
                    >
                      ☀️{' '}
                      {lang === 'pl'
                        ? 'Tylko dzienne'
                        : lang === 'ua'
                          ? 'Тільки денні'
                          : 'Только дневные'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setOnlyWarm((prev) => !prev)}
                      className={`inline-flex min-h-[38px] items-center rounded-xl border px-3.5 py-1.5 text-xs font-bold transition-all whitespace-nowrap ${
                        onlyWarm
                          ? 'border-[#9333EA] bg-gradient-to-r from-[#9333EA] to-[#A855F7] text-white shadow-sm shadow-purple-500/25'
                          : 'border-amber-900/20 bg-[#FAF0D7]/90 text-[#3B1F60] hover:border-[#A855F7] hover:bg-[#F3E8FF]'
                      }`}
                    >
                      🔥{' '}
                      {lang === 'pl'
                        ? 'Ciepła hala'
                        : lang === 'ua'
                          ? 'Теплий цех'
                          : 'Тёплый цех'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setNoPolishRequired((prev) => !prev)}
                      className={`inline-flex min-h-[38px] items-center rounded-xl border px-3.5 py-1.5 text-xs font-bold transition-all whitespace-nowrap ${
                        noPolishRequired
                          ? 'border-[#9333EA] bg-gradient-to-r from-[#9333EA] to-[#A855F7] text-white shadow-sm shadow-purple-500/25'
                          : 'border-amber-900/20 bg-[#FAF0D7]/90 text-[#3B1F60] hover:border-[#A855F7] hover:bg-[#F3E8FF]'
                      }`}
                    >
                      🗣{' '}
                      {lang === 'pl'
                        ? 'Bez j. polskiego'
                        : lang === 'ua'
                          ? 'Без польської'
                          : 'Без польского'}
                    </button>

                    <button
                      type="button"
                      onClick={() => setOnlyFavorites((prev) => !prev)}
                      className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-extrabold transition-all whitespace-nowrap ${
                        onlyFavorites
                          ? 'border-rose-500 bg-rose-600 text-white shadow-sm'
                          : favoriteVacancies.length > 0
                            ? 'border-rose-300 bg-rose-50 text-rose-800 hover:border-rose-400 hover:bg-rose-100'
                            : 'border-amber-900/20 bg-[#FAF0D7]/95 text-[#3B1F60] hover:border-rose-300 hover:bg-rose-50'
                      }`}
                    >
                      <Heart
                        className={`h-3.5 w-3.5 ${
                          onlyFavorites
                            ? 'fill-white text-white'
                            : favoriteVacancies.length > 0
                              ? 'fill-rose-500 text-rose-600'
                              : 'text-rose-500'
                        }`}
                      />
                      <span>
                        {lang === 'pl' ? 'Ulubione' : lang === 'ua' ? 'Обране' : 'Избранное'}
                      </span>
                      {favoriteVacancies.length > 0 && (
                        <span
                          className={`rounded-md px-1.5 py-0.2 font-mono text-[10px] tabular-nums ${
                            onlyFavorites
                              ? 'bg-white/25 text-white'
                              : 'bg-rose-200/80 text-rose-900'
                          }`}
                        >
                          {favoriteVacancies.length}
                        </span>
                      )}
                    </button>

                    {favoriteVacancies.length >= 2 && (
                      <button
                        type="button"
                        onClick={() => setCompareSource('favorites')}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-purple-400/80 bg-[#F3E8FF] px-3 py-1 text-xs font-extrabold text-[#6B21A8] transition-all hover:bg-[#E9D5FF] whitespace-nowrap"
                      >
                        <Scale className="h-3.5 w-3.5 text-[#9333EA]" />
                        <span>
                          {lang === 'pl'
                            ? `Porównaj (${Math.min(4, favoriteVacancies.length)})`
                            : lang === 'ua'
                              ? `Порівняти (${Math.min(4, favoriteVacancies.length)})`
                              : `Сравнить (${Math.min(4, favoriteVacancies.length)})`}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Candidate Age Filter Bar */}
                <div className="space-y-2 border-t border-amber-900/15 pt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="shrink-0 text-xs font-extrabold uppercase tracking-wide text-[#5B3E82]">
                      {lang === 'pl' ? 'Twój wiek:' : lang === 'ua' ? 'Ваш вік:' : 'Ваш возраст:'}
                    </span>

                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={16}
                        max={80}
                        inputMode="numeric"
                        value={selectedAge}
                        onChange={(e) => setSelectedAge(e.target.value)}
                        placeholder={lang === 'pl' ? 'np. 45' : lang === 'ua' ? 'напр. 45' : 'напр. 45'}
                        aria-label={lang === 'pl' ? 'Twój wiek' : lang === 'ua' ? 'Ваш вік' : 'Ваш возраст'}
                        className="min-h-[34px] w-24 rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 px-2.5 py-1 text-xs font-extrabold text-[#2E1065] placeholder:text-[#6B4C8A]/70 focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none tabular-nums"
                      />
                      {selectedAge && (
                        <button
                          type="button"
                          onClick={() => setSelectedAge('')}
                          aria-label={lang === 'pl' ? 'Wyczyść wiek' : lang === 'ua' ? 'Очистити вік' : 'Сбросить возраст'}
                          className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-xl border border-purple-200 bg-white/85 text-[#7E22CE] hover:bg-[#F3E8FF]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedAge('')}
                        className={`min-h-[34px] rounded-xl border px-3 py-1 text-xs font-bold transition-colors whitespace-nowrap ${
                          parsedSelectedAge === null
                            ? 'border-[#9333EA] bg-[#9333EA] text-white shadow-sm'
                            : 'border-amber-900/20 bg-[#FAF0D7]/90 text-[#3B1F60] hover:border-[#A855F7] hover:bg-[#F3E8FF]'
                        }`}
                      >
                        {lang === 'pl' ? 'Dowolny' : lang === 'ua' ? 'Будь-який' : 'Любой'}
                      </button>
                      {[25, 35, 40, 45, 50, 55, 60].map((agePreset) => {
                        const isSelected = parsedSelectedAge === agePreset;
                        return (
                          <button
                            key={agePreset}
                            type="button"
                            onClick={() => setSelectedAge(isSelected ? '' : String(agePreset))}
                            className={`min-h-[34px] rounded-xl border px-2.5 py-1 text-xs font-extrabold transition-colors tabular-nums whitespace-nowrap ${
                              isSelected
                                ? 'border-[#9333EA] bg-gradient-to-r from-[#9333EA] to-[#A855F7] text-white shadow-sm shadow-purple-500/20'
                                : 'border-amber-900/20 bg-[#FAF0D7]/90 text-[#3B1F60] hover:border-[#A855F7] hover:bg-[#F3E8FF]'
                            }`}
                          >
                            {agePreset}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <p className="text-xs font-medium text-[#5B3E82]">
                    {parsedSelectedAge !== null ? (
                      lang === 'pl' ? (
                        <>
                          Dla wieku <strong>{parsedSelectedAge} lat</strong>: pasuje{' '}
                          <strong>{ageFilterSummary.fitCount}</strong>, bez podanego wieku (na końcu){' '}
                          <strong>{ageFilterSummary.unspecifiedCount}</strong>.
                        </>
                      ) : lang === 'ua' ? (
                        <>
                          Для віку <strong>{parsedSelectedAge} р.</strong>: підходить{' '}
                          <strong>{ageFilterSummary.fitCount}</strong>, без вказаного віку (в кінці){' '}
                          <strong>{ageFilterSummary.unspecifiedCount}</strong>.
                        </>
                      ) : (
                        <>
                          Для возраста <strong>{parsedSelectedAge} лет</strong>: точно подходят{' '}
                          <strong>{ageFilterSummary.fitCount}</strong>, без указанного возраста (в конце){' '}
                          <strong>{ageFilterSummary.unspecifiedCount}</strong>.
                        </>
                      )
                    ) : lang === 'pl' ? (
                      'Najpierw pokażemy oferty z pasującym wiekiem, a na końcu — bez podanego limitu.'
                    ) : lang === 'ua' ? (
                      'Спочатку покажемо точні збіги за віком, а в кінці — де вік не вказано.'
                    ) : (
                      'Сначала покажем точные совпадения по возрасту, а в конце — где возраст не указан.'
                    )}
                  </p>
                </div>

                {/* Sort Selector Row */}
                <div className="flex flex-wrap items-center justify-end gap-3 border-t border-amber-900/15 pt-3">
                  <div className="flex items-center gap-2">
                    <ArrowUpDown className="h-3.5 w-3.5 shrink-0 text-[#7E22CE]" />
                    <select
                      aria-label={lang === 'pl' ? 'Sortowanie' : lang === 'ua' ? 'Сортування' : 'Сортировка'}
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as VacancySortMode)}
                      className="min-h-[36px] rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 px-3 py-1.5 text-xs font-extrabold text-[#2E1065] focus:border-[#9333EA] focus:outline-none"
                    >
                      <option value="newest">
                        {lang === 'pl'
                          ? 'Najnowsze'
                          : lang === 'ua'
                            ? 'Спочатку нові'
                            : 'Сначала новые'}
                      </option>
                      <option value="highest_rate">
                        {lang === 'pl'
                          ? 'Najwyższa stawka'
                          : lang === 'ua'
                            ? 'Вища ставка (зл/год)'
                            : 'Выше ставка (зл/час)'}
                      </option>
                      <option value="nearest_arrival">
                        {lang === 'pl'
                          ? 'Najbliższy przyjazd'
                          : lang === 'ua'
                            ? 'Найближчий заїзд'
                            : 'Ближайший заезд'}
                      </option>
                    </select>
                  </div>
                </div>
              </div>
                </>
              )}

              {/* Floating Vacancy Grid */}
              {!vacanciesLoaded && activeVacancies.length === 0 ? (
                <div className="mt-7 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="vacancy-card-surface animate-pulse rounded-3xl p-6"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="h-5 w-24 rounded-full bg-purple-900/10" />
                        <div className="h-6 w-28 rounded-xl bg-purple-900/10" />
                      </div>
                      <div className="mt-4 h-6 w-4/5 rounded-lg bg-purple-900/15" />
                      <div className="mt-2 h-4 w-2/5 rounded-lg bg-amber-900/10" />
                      <div className="mt-5 space-y-2">
                        <div className="h-3.5 w-full rounded bg-amber-900/10" />
                        <div className="h-3.5 w-5/6 rounded bg-amber-900/10" />
                      </div>
                      <div className="mt-6 flex gap-2">
                        <div className="h-10 flex-1 rounded-xl bg-purple-900/10" />
                        <div className="h-10 flex-1 rounded-xl bg-purple-600/20" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredVacancies.length === 0 ? (() => {
                const cityObj = selectedCityId ? cityById.get(selectedCityId) : undefined;
                const resolvedCountry: CountryCode | undefined =
                  selectedCountry || (cityObj ? getCityCountryCode(cityObj) : undefined);
                const countryMeta = resolvedCountry ? getCountryByCode(resolvedCountry) : undefined;
                const catObj = selectedCategoryId ? categoryById.get(selectedCategoryId) : undefined;
                const citOpt = selectedCitizenship
                  ? CITIZENSHIP_OPTIONS.find((c) => c.code === selectedCitizenship)
                  : undefined;

                const filterSummaryParts = [
                  countryMeta ? `${countryMeta.flag} ${pickLocalized(countryMeta.name, lang)}` : '',
                  cityObj ? pickLocalized(cityObj.name, lang) : '',
                  catObj ? pickLocalized(catObj.name, lang) : '',
                  citOpt ? `${citOpt.flag} ${citOpt.label[lang]}` : '',
                  searchQuery.trim() ? `«${searchQuery.trim()}»` : '',
                ].filter(Boolean);

                const filterSummary = filterSummaryParts.join(' · ');
                const shortTarget =
                  cityObj
                    ? `${countryMeta ? `${countryMeta.flag} ` : ''}${pickLocalized(cityObj.name, lang)}`
                    : countryMeta
                      ? `${countryMeta.flag} ${pickLocalized(countryMeta.name, lang)}`
                      : catObj
                        ? pickLocalized(catObj.name, lang)
                        : '';

                return (
                  <div className="vacancy-card-surface mt-8 flex flex-col items-center rounded-3xl border border-purple-300/70 px-6 py-12 text-center">
                    <span className="inline-flex items-center gap-1.5 rounded-xl border border-purple-300/80 bg-[#F3E8FF] px-3 py-1 text-xs font-extrabold text-[#6B21A8]">
                      <Sparkles className="h-3.5 w-3.5 text-[#9333EA]" />
                      <span>
                        {lang === 'pl'
                          ? 'Zapis do rezerwy priorytetowej'
                          : lang === 'ua'
                            ? 'Запис у пріоритетний резерв'
                            : 'Запись в приоритетный резерв'}
                      </span>
                    </span>
                    <h3 className="mt-3 max-w-xl text-lg font-extrabold text-[#2E1065] sm:text-xl">
                      {filterSummary
                        ? lang === 'pl'
                          ? `Brak wolnych ofert dla kierunku «${filterSummary}»`
                          : lang === 'ua'
                            ? `За напрямком «${filterSummary}» зараз немає вільних вакансій`
                            : `По направлению «${filterSummary}» сейчас нет свободных вакансий`
                        : dict.filters.emptyTitle}
                    </h3>
                    <p className="mt-2 max-w-lg text-sm font-medium text-[#3B1F60]">
                      {filterSummary
                        ? lang === 'pl'
                          ? 'Zostaw zgłoszenie w rezerwie — automatycznie wpiszemy wybrany kierunek do formularza i napiszemy Ci jako pierwszemu, gdy pojawią się miejsca.'
                          : lang === 'ua'
                            ? 'Залиште заявку в резерв саме під цей напрямок — ми вже підставимо обрані параметри в анкету й напишемо вам першими, щойно з’являться місця.'
                            : 'Оставьте заявку в резерв именно под это направление — мы уже подставим выбранные параметры в анкету и напишем вам первыми при появлении мест.'
                        : dict.filters.emptyDesc}
                    </p>
                    <div className="mt-6 flex flex-wrap justify-center gap-3">
                      <button
                        type="button"
                        onClick={openReserveFromFilters}
                        className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-6 py-2.5 text-sm font-extrabold text-white shadow-md shadow-purple-500/25 transition-all hover:from-[#7E22CE] hover:to-[#9333EA]"
                      >
                        <span>
                          {shortTarget
                            ? lang === 'pl'
                              ? `Zostaw zgłoszenie w rezerwie (${shortTarget})`
                              : lang === 'ua'
                                ? `Залишити заявку в резерв (${shortTarget})`
                                : `Оставить заявку в резерв (${shortTarget})`
                            : dict.filters.leaveResumeAnyway}
                        </span>
                        <ArrowUpRight className="h-4 w-4" />
                      </button>
                      {isPersonalPickActive ? (
                        <button
                          type="button"
                          onClick={clearPersonalPick}
                          className="min-h-[46px] rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-5 py-2.5 text-sm font-bold text-[#3B1F60] hover:bg-[#F3E8FF]"
                        >
                          {lang === 'pl'
                            ? 'Pokaż wszystkie oferty'
                            : lang === 'ua'
                              ? 'Показати всі вакансії сайту'
                              : 'Показать все вакансии сайта'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={resetFilters}
                          className="min-h-[46px] rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-5 py-2.5 text-sm font-bold text-[#3B1F60] hover:bg-[#F3E8FF]"
                        >
                          {dict.filters.resetFilters}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })() : vacancyViewMode === 'swipe' ? (
                <div className="mt-7">
                  <VacancySwipeDeck
                    vacancies={filteredVacancies}
                    cities={db.cities}
                    categories={db.categories}
                    lang={lang}
                    favoriteIds={favoriteVacancyIdSet}
                    activeNumberMap={activeVacancyNumberMap}
                    onToggleFavorite={toggleFavoriteVacancy}
                    onOpenDetail={openDetailVacancy}
                    onApply={handleApplyFromCard}
                  />
                </div>
              ) : (
                <>
                  {(() => {
                    const gridKey = `${selectedCountry}|${selectedCityId}|${selectedCategoryId}|${selectedAudience}|${selectedCitizenship}|${parsedSelectedAge ?? ''}|${selectedTags.join(',')}|${sortBy}|${searchQuery.trim().toLowerCase()}`;
                    const renderCard = (vacancy: Vacancy, idx: number) => (
                      <FloatingVacancyCard
                        key={vacancy.id}
                        vacancy={vacancy}
                        vacancyNumber={activeVacancyNumberMap[vacancy.id]}
                        city={cityById.get(vacancy.cityId)}
                        category={categoryById.get(vacancy.categoryId)}
                        lang={lang}
                        index={idx}
                        isFavorite={favoriteVacancyIdSet.has(vacancy.id)}
                        ageFilterActive={parsedSelectedAge !== null}
                        resolvedMaxAge={resolvedAgeByVacancyId[vacancy.id] ?? null}
                        onToggleFavorite={toggleFavoriteVacancy}
                        onOpenDetail={openDetailVacancy}
                        onApply={handleApplyFromCard}
                        onCalculate={handleCalculateVacancy}
                        onShareCopied={handleShareCopiedToast}
                      />
                    );

                    if (parsedSelectedAge !== null && !isPersonalPickActive) {
                      const fitVisible = visibleVacancies.filter(
                        (v) => (resolvedAgeByVacancyId[v.id] ?? null) !== null
                      );
                      const unspecifiedVisible = visibleVacancies.filter(
                        (v) => (resolvedAgeByVacancyId[v.id] ?? null) === null
                      );

                      return (
                        <motion.div
                          key={gridKey}
                          initial={{ opacity: 0.5, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                          className="mt-7 space-y-8"
                        >
                          {fitVisible.length > 0 && (
                            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                              {fitVisible.map((v, idx) => renderCard(v, idx))}
                            </div>
                          )}

                          {unspecifiedVisible.length > 0 && (
                            <div className="space-y-5">
                              <div className="flex items-center gap-3">
                                <div className="h-px flex-1 bg-amber-900/20" />
                                <span className="rounded-xl border border-amber-300/80 bg-[#FAF0D7]/95 px-4 py-1.5 text-center text-xs font-extrabold text-[#4A2B73] shadow-xs">
                                  {lang === 'pl'
                                    ? 'Wiek nie podany — zapytaj menedżera'
                                    : lang === 'ua'
                                      ? 'Вік не вказано — уточнюйте у менеджера'
                                      : 'Возраст не указан — уточняйте у менеджера'}
                                </span>
                                <div className="h-px flex-1 bg-amber-900/20" />
                              </div>

                              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                                {unspecifiedVisible.map((v, idx) => renderCard(v, idx))}
                              </div>
                            </div>
                          )}
                        </motion.div>
                      );
                    }

                    return (
                      <motion.div
                        key={gridKey}
                        initial={{ opacity: 0.5, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                        className="mt-7 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
                      >
                        {visibleVacancies.map((vacancy, idx) => renderCard(vacancy, idx))}
                      </motion.div>
                    );
                  })()}

                  {filteredVacancies.length > PAGE_SIZE && (
                    <div className="mt-8 flex flex-col items-center justify-center gap-3">
                      <p className="font-mono text-xs font-bold text-[#4A2B73] tabular-nums">
                        {dict.filters.showingOf
                          .replace('{shown}', String(visibleVacancies.length))
                          .replace('{total}', String(filteredVacancies.length))}
                      </p>

                      <div className="flex flex-wrap items-center justify-center gap-2.5">
                        {hiddenVacanciesCount > 0 && (
                          <button
                            type="button"
                            onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
                            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-7 py-3 text-sm font-extrabold text-white shadow-lg shadow-purple-500/25 transition-all hover:from-[#7E22CE] hover:to-[#9333EA] hover:shadow-purple-500/35 active:scale-[0.98]"
                          >
                            <span>
                              {lang === 'pl'
                                ? `Pokaż kolejne ${Math.min(PAGE_SIZE, hiddenVacanciesCount)}`
                                : lang === 'ua'
                                  ? `Показати ще ${Math.min(PAGE_SIZE, hiddenVacanciesCount)}`
                                  : `Показать ещё ${Math.min(PAGE_SIZE, hiddenVacanciesCount)}`}
                              {hiddenVacanciesCount > PAGE_SIZE
                                ? lang === 'pl'
                                  ? ` (zostało ${hiddenVacanciesCount})`
                                  : lang === 'ua'
                                    ? ` (залишилось ${hiddenVacanciesCount})`
                                    : ` (осталось ${hiddenVacanciesCount})`
                                : ''}
                            </span>
                            <ChevronDown className="h-4 w-4 shrink-0" />
                          </button>
                        )}

                        {visibleLimit > PAGE_SIZE && (
                          <button
                            type="button"
                            onClick={() => {
                              setVisibleLimit(PAGE_SIZE);
                              const el = document.getElementById('vacancies');
                              el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }}
                            className="glass-panel inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-purple-400/55 px-6 py-2.5 text-sm font-extrabold text-[#2E1065] transition-colors hover:border-[#9333EA] hover:bg-[#F3E8FF]"
                          >
                            <span>{dict.filters.collapseVacancies}</span>
                            <ChevronUp className="h-4 w-4 shrink-0 text-[#9333EA]" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>

            {/* How It Works — 4-Step Travel Journal Onboarding Plan */}
            <motion.section
              id="how-it-works"
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.08 }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="mt-20 scroll-mt-20 border-t border-dashed border-[#4C1D95]/20 pt-14"
            >
              <div className="flex flex-wrap items-end justify-between gap-2">
                <h2 className="paper-ink-shadow text-2xl font-black tracking-tight text-[#2E1065] sm:text-3xl">
                  {dict.howItWorks.title}
                </h2>
                <span className="font-hand text-xl font-bold text-[#0F6B62] sm:text-2xl">
                  {lang === 'pl'
                    ? 'wszystko oficjalnie i bez ukrytych opłat ✓'
                    : lang === 'ua'
                      ? 'усе офіційно та без прихованих оплат ✓'
                      : 'всё официально и без скрытых оплат ✓'}
                </span>
              </div>

              <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                <div className="glass-panel space-y-2.5 rounded-2xl p-5">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#4C1D95] font-mono text-xs font-extrabold text-white">
                    01
                  </span>
                  <h3 className="text-base font-black text-[#2E1065]">
                    {dict.howItWorks.step1Title}
                  </h3>
                  <p className="text-sm leading-relaxed font-semibold text-[#563C7A]">
                    {dict.howItWorks.step1Desc}
                  </p>
                </div>

                <div className="glass-panel space-y-2.5 rounded-2xl p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#FF6B35] font-mono text-xs font-extrabold text-white">
                      02
                    </span>
                    <span className="font-hand text-lg font-bold text-[#C84312]">
                      {lang === 'pl'
                        ? 'odpowiedź w 2 godz.'
                        : lang === 'ua'
                          ? 'відповідь за 2 год.'
                          : 'ответ за 2 часа'}
                    </span>
                  </div>
                  <h3 className="text-base font-black text-[#2E1065]">
                    {dict.howItWorks.step2Title}
                  </h3>
                  <p className="text-sm leading-relaxed font-semibold text-[#563C7A]">
                    {dict.howItWorks.step2Desc}
                  </p>

                  {/* Direct Agency Messenger Actions right under Step 2 */}
                  <div className="flex flex-wrap gap-1.5 pt-2">
                    {db.contacts.phone && viberHref && (
                      <a
                        href={viberHref}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-[#4C1D95]/20 bg-white px-2.5 py-1 text-[11px] font-bold text-[#2E1065] transition-colors hover:border-[#4C1D95] hover:bg-[#F5F0FF]"
                      >
                        <MessageCircle className="h-3 w-3 text-[#9333EA]" />
                        <span className="font-mono tabular-nums">{db.contacts.phone}</span>
                        <span className="text-[#7E22CE]">(Viber)</span>
                      </a>
                    )}
                    {db.contacts.whatsapp && db.contacts.whatsapp !== db.contacts.phone && (
                      <a
                        href={waHref || tgHref}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-900/20 bg-[#FAF0D7]/95 px-2.5 py-1 text-[11px] font-bold text-[#2E1065] transition-colors hover:border-[#C084FC] hover:bg-[#F3E8FF]"
                      >
                        <MessageCircle className="h-3 w-3 text-[#166534]" />
                        <span className="font-mono tabular-nums">{db.contacts.whatsapp}</span>
                        <span className="text-[#6B21A8]">(WA / TG)</span>
                      </a>
                    )}
                    {viberHref && (
                      <a
                        href={viberHref}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-fuchsia-200 bg-fuchsia-50/95 px-2.5 py-1 text-[11px] font-bold text-[#86198F] transition-colors hover:bg-fuchsia-100"
                      >
                        <MessageCircle className="h-3 w-3" />
                        <span>Viber</span>
                      </a>
                    )}
                    {waHref && (
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50/95 px-2.5 py-1 text-[11px] font-bold text-[#166534] transition-colors hover:bg-emerald-100"
                      >
                        <MessageCircle className="h-3 w-3" />
                        <span>WhatsApp</span>
                      </a>
                    )}
                    {tgHref && (
                      <a
                        href={tgHref}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-purple-200 bg-purple-50/95 px-2.5 py-1 text-[11px] font-bold text-[#6B21A8] transition-colors hover:bg-purple-100"
                      >
                        <Send className="h-3 w-3" />
                        <span>Telegram</span>
                      </a>
                    )}
                  </div>
                </div>

                <div className="glass-panel space-y-2.5 rounded-2xl p-5">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#FFC837] font-mono text-xs font-extrabold text-[#2E1065]">
                    03
                  </span>
                  <h3 className="text-base font-black text-[#2E1065]">
                    {dict.howItWorks.step3Title}
                  </h3>
                  <p className="text-sm leading-relaxed font-semibold text-[#563C7A]">
                    {dict.howItWorks.step3Desc}
                  </p>
                </div>

                <div className="glass-panel space-y-2.5 rounded-2xl p-5">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#2EC4B6] font-mono text-xs font-extrabold text-[#083B36]">
                    04
                  </span>
                  <h3 className="text-base font-black text-[#2E1065]">
                    {dict.howItWorks.step4Title}
                  </h3>
                  <p className="text-sm leading-relaxed font-semibold text-[#563C7A]">
                    {dict.howItWorks.step4Desc}
                  </p>
                </div>
              </div>

              {/* Official Onboarding Documents Checklist & Arrival Packing Memo */}
              <div className="glass-panel mt-6 rounded-3xl p-6 sm:p-7">
                {/* Tab Switcher */}
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-amber-900/15 pb-4">
                  <div
                    role="tablist"
                    className="inline-flex flex-wrap rounded-2xl border border-amber-900/20 bg-[#FAF0D7]/95 p-1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={checklistTab === 'docs'}
                      onClick={() => setChecklistTab('docs')}
                      className={`relative inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-extrabold transition-colors ${
                        checklistTab === 'docs'
                          ? 'text-white'
                          : 'text-[#3B1F60] hover:bg-[#F3E8FF]'
                      }`}
                    >
                      {checklistTab === 'docs' && (
                        <motion.span
                          layoutId="checklist-tab-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 -z-0 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] shadow-xs"
                        />
                      )}
                      <FileCheck2 className="relative z-10 h-3.5 w-3.5" />
                      <span className="relative z-10">
                        {lang === 'pl'
                          ? 'Dokumenty do rejestracji'
                          : lang === 'ua'
                            ? 'Документи для оформлення'
                            : 'Документы для оформления'}
                      </span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={checklistTab === 'arrival_memo'}
                      onClick={() => setChecklistTab('arrival_memo')}
                      className={`relative inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-extrabold transition-colors ${
                        checklistTab === 'arrival_memo'
                          ? 'text-white'
                          : 'text-[#3B1F60] hover:bg-[#F3E8FF]'
                      }`}
                    >
                      {checklistTab === 'arrival_memo' && (
                        <motion.span
                          layoutId="checklist-tab-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 -z-0 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] shadow-xs"
                        />
                      )}
                      <Luggage className="relative z-10 h-3.5 w-3.5" />
                      <span className="relative z-10">
                        {lang === 'pl'
                          ? 'Co zabrać na przyjazd'
                          : lang === 'ua'
                            ? 'Пам’ятка: що взяти на заїзд'
                            : 'Памятка: что взять на заезд'}
                      </span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={
                      checklistTab === 'docs' ? handleCopyDocumentsChecklist : handleCopyArrivalMemo
                    }
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 px-3.5 py-2 text-xs font-bold text-[#3B1F60] transition-colors hover:border-[#A855F7] hover:bg-[#F3E8FF] hover:text-[#2E1065]"
                  >
                    <Copy className="h-3.5 w-3.5 text-[#9333EA]" />
                    <span>
                      {checklistTab === 'docs'
                        ? dict.documentsChecklist.copyList
                        : lang === 'pl'
                          ? 'Kopiuj poradnik'
                          : lang === 'ua'
                            ? 'Скопіювати пам’ятку'
                            : 'Скопировать памятку'}
                    </span>
                  </button>
                </div>

                {checklistTab === 'docs' ? (
                  <>
                    <div className="flex items-start gap-3.5">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#9333EA] to-[#A855F7] text-white shadow-sm shadow-purple-500/25">
                        <FileCheck2 className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="text-lg font-extrabold tracking-tight text-[#2E1065] sm:text-xl">
                          {dict.documentsChecklist.title}
                        </h3>
                        <p className="mt-1 text-xs font-medium text-[#5B3E82] sm:text-sm">
                          {dict.documentsChecklist.subtitle}
                        </p>
                      </div>
                    </div>

                    <ul className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
                      {dict.documentsChecklist.items.map((item, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-3 rounded-2xl border border-amber-900/15 bg-[#FAF0D7]/90 px-4 py-3 text-sm leading-relaxed font-semibold text-[#2E1065]"
                        >
                          <span
                            aria-hidden="true"
                            className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#9333EA]/12 font-mono text-xs font-extrabold text-[#7E22CE]"
                          >
                            {idx + 1}
                          </span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-4 flex flex-col justify-between gap-4 rounded-2xl border border-amber-700/25 bg-amber-100/75 px-4 py-3.5 sm:flex-row sm:items-center">
                      <div className="flex items-start gap-2.5 text-sm font-bold text-[#2E1065]">
                        <Camera className="mt-0.5 h-5 w-5 shrink-0 text-[#9333EA]" />
                        <span>{dict.documentsChecklist.photoRule}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {viberHref && (
                          <a
                            href={viberHref}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-fuchsia-300 bg-fuchsia-50 px-3 py-1.5 text-xs font-bold text-[#86198F] transition-colors hover:bg-fuchsia-100"
                          >
                            <Phone className="h-3.5 w-3.5" />
                            <span>Viber</span>
                          </a>
                        )}
                        {waHref && (
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-[#166534] transition-colors hover:bg-emerald-100"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span>WhatsApp</span>
                          </a>
                        )}
                        {tgHref && (
                          <a
                            href={tgHref}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-purple-300 bg-purple-50 px-3 py-1.5 text-xs font-bold text-[#6B21A8] transition-colors hover:bg-purple-100"
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>Telegram</span>
                          </a>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-start gap-3.5">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#9333EA] to-[#A855F7] text-white shadow-sm shadow-purple-500/25">
                        <Luggage className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="text-lg font-extrabold tracking-tight text-[#2E1065] sm:text-xl">
                          {lang === 'pl'
                            ? 'Poradnik przed wyjazdem: co zabrać na przyjazd'
                            : lang === 'ua'
                              ? 'Пам’ятка перед виїздом: що взяти з собою на заїзд'
                              : 'Памятка перед выездом: что взять с собой на заезд'}
                        </h3>
                        <p className="mt-1 text-xs font-medium text-[#5B3E82] sm:text-sm">
                          {lang === 'pl'
                            ? 'Krótka lista rzeczy i porad na pierwszy tydzień, aby start w pracy był spokojny.'
                            : lang === 'ua'
                              ? 'Короткий список речей і порад на перший тиждень, щоб заселення та старт пройшли спокійно.'
                              : 'Короткий список вещей и советов на первую неделю, чтобы заселение и старт прошли спокойно.'}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                      {getArrivalMemoSections(lang).map((section) => (
                        <div
                          key={section.title}
                          className="rounded-2xl border border-amber-900/15 bg-[#FAF0D7]/90 p-4"
                        >
                          <h4 className="text-sm font-extrabold text-[#2E1065]">{section.title}</h4>
                          <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed font-semibold text-[#3B1F60]">
                            {section.items.map((item, i) => (
                              <li key={i} className="flex items-start gap-2">
                                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#9333EA]" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </motion.section>

            {/* Trust Polaroids Travel Journal Section */}
            <TrustPolaroidsSection lang={lang} />

            {/* Net Salary Calculator & FAQ Accordion */}
            <SalaryCalculatorAndFaq
              lang={lang}
              preset={calculatorPreset}
              currencyRates={currencyRates}
              onClearPreset={() => setCalculatorPreset(null)}
              onOpenApplication={(v) => openApplication(v ?? null)}
              onInteract={() => earnPassportStamp('salaryCalculated')}
            />

            {/* Bottom General Resume CTA Banner */}
            <section className="neon-card mt-20 overflow-hidden rounded-3xl bg-gradient-to-br from-[#2E1065] via-[#4C1D95] to-[#3B1578] p-8 text-white sm:p-10">
              <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
                <div className="max-w-2xl">
                  <span className="font-hand text-2xl font-bold text-[#FFC837]">
                    {lang === 'pl'
                      ? 'zostaw ankietę — dobierzemy najlepsze oferty ✈️'
                      : lang === 'ua'
                        ? 'залиште анкету — підберемо найкращі варіанти ✈️'
                        : 'оставьте анкету — подберём лучшие варианты ✈️'}
                  </span>
                  <h2
                    className="mt-1 text-2xl font-black tracking-tight sm:text-3xl"
                    style={{ textWrap: 'balance' }}
                  >
                    {dict.ctaBanner.title}
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-purple-100 sm:text-base">
                    {dict.ctaBanner.subtitle}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => openApplication(null)}
                  className="btn-sticker inline-flex min-h-[50px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#E8521D] to-[#FF6B35] px-6 py-3 text-sm font-extrabold text-white shadow-lg shadow-black/25 hover:brightness-105 whitespace-nowrap"
                >
                  <UserPlus className="h-4 w-4 text-white" />
                  <span>{dict.ctaBanner.button}</span>
                </button>
              </div>
            </section>
          </main>

          {/* Footer with Help Work branding, Direct Contacts & Admin CRM Login */}
          <footer className="border-t border-[#4C1D95]/15 bg-[#FFF7E6]/90 pb-24 backdrop-blur-md md:pb-0">
            <div className="mx-auto flex max-w-[1240px] flex-col justify-between gap-6 px-4 py-9 sm:px-6 lg:flex-row lg:items-center lg:px-8">
              <div>
                <div className="brand-mark text-xl font-black tracking-tight text-[#2E1065]">
                  Help <span className="text-[#4C1D95]">Work</span>
                </div>
                <p className="mt-1 text-xs font-bold text-[#2E1065]/80">{dict.footer.rights}</p>
                <p className="mt-0.5 text-xs font-semibold text-[#563C7A]">{dict.footer.location}</p>
              </div>

              {/* Direct Contacts Column */}
              <div className="flex flex-wrap items-center gap-2">
                {telHref && (
                  <a
                    href={telHref}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 px-3 py-1.5 font-mono text-xs font-bold text-[#2E1065] tabular-nums transition-colors hover:border-[#C084FC] hover:bg-[#F3E8FF]"
                  >
                    <Phone className="h-3.5 w-3.5 text-[#9333EA]" />
                    <span>{db.contacts.phone}</span>
                  </a>
                )}
                {viberHref && (
                  <a
                    href={viberHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-fuchsia-200 bg-fuchsia-50/90 px-3 py-1.5 text-xs font-bold text-[#86198F] transition-colors hover:bg-fuchsia-100"
                  >
                    <Phone className="h-3.5 w-3.5" />
                    <span>Viber</span>
                  </a>
                )}
                {db.contacts.whatsapp && db.contacts.whatsapp !== db.contacts.phone && (
                  <a
                    href={waHref || tgHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 px-3 py-1.5 font-mono text-xs font-bold text-[#2E1065] tabular-nums transition-colors hover:border-[#C084FC] hover:bg-[#F3E8FF]"
                  >
                    <MessageCircle className="h-3.5 w-3.5 text-[#166534]" />
                    <span>{db.contacts.whatsapp}</span>
                  </a>
                )}
                {waHref && (
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3 py-1.5 text-xs font-bold text-[#166534] transition-colors hover:bg-emerald-100"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>WhatsApp</span>
                  </a>
                )}
                {tgHref && (
                  <a
                    href={tgHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50/90 px-3 py-1.5 text-xs font-bold text-[#6B21A8] transition-colors hover:bg-purple-100"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Telegram</span>
                  </a>
                )}
                {workingHours && (
                  <span className="inline-flex items-center gap-1 text-xs text-[#6B4C8A]">
                    <Clock className="h-3.5 w-3.5 text-[#9333EA]" />
                    <span>{workingHours}</span>
                  </span>
                )}
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setRodoModalOpen(true)}
                  className="text-xs font-bold text-[#5B3E82] underline decoration-purple-300 underline-offset-2 transition-colors hover:text-[#2E1065]"
                >
                  {dict.footer.rodoPolicyLink}
                </button>
                <span aria-hidden="true" className="text-purple-300">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => openApplication(null)}
                  className="text-xs font-bold text-[#7E22CE] hover:text-[#2E1065]"
                >
                  {dict.footer.leaveResume}
                </button>
                <span aria-hidden="true" className="text-purple-300">
                  ·
                </span>
                <PWAInstallButton lang={lang} />
                <button
                  type="button"
                  onClick={handleOpenAdminClick}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 px-3.5 py-1.5 text-xs font-bold text-[#3B1F60] transition-colors hover:border-[#C084FC] hover:bg-[#F3E8FF] hover:text-[#2E1065]"
                >
                  <Lock className="h-3.5 w-3.5 text-[#9333EA]" />
                  <span>{dict.footer.adminAccess}</span>
                </button>
              </div>
            </div>
          </footer>

          {/* Sticky Floating Favorites Bar (Compare + 1 application for all saved vacancies) */}
          <AnimatePresence>
            {favoriteVacancies.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 16 }}
                className="fixed bottom-[76px] left-3 z-40 flex max-w-[calc(100vw-1.5rem)] flex-wrap items-center gap-2 rounded-2xl border-2 border-rose-300/90 bg-[#FFFDF7]/95 px-3.5 py-2.5 shadow-xl shadow-[#4C1D95]/20 backdrop-blur-md md:bottom-6 md:left-6 md:max-w-xl"
              >
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#2E1065]">
                  <Heart className="h-4 w-4 shrink-0 fill-rose-500 text-rose-600" />
                  <span className="whitespace-nowrap">
                    {lang === 'pl'
                      ? 'Ulubione'
                      : lang === 'ua'
                        ? 'Обране'
                        : 'Избранное'}
                    : <span className="font-mono text-rose-700">{favoriteVacancies.length}</span>
                  </span>
                </div>

                {favoriteVacancies.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => setCompareSource('favorites')}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#4C1D95]/30 bg-[#F5F0FF] px-3 py-1.5 text-xs font-extrabold text-[#4C1D95] transition-colors hover:bg-[#EDE9FE] whitespace-nowrap"
                  >
                    <Scale className="h-3.5 w-3.5 shrink-0 text-[#4C1D95]" />
                    <span>
                      {lang === 'pl' ? 'Porównaj' : lang === 'ua' ? 'Порівняти' : 'Сравнить'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={openFavoritesApplication}
                  className="btn-sticker inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-gradient-to-r from-[#E8521D] to-[#FF6B35] px-3 py-1.5 text-xs font-extrabold text-white shadow-xs hover:brightness-105 whitespace-nowrap"
                >
                  <span>
                    {lang === 'pl'
                      ? 'Aplikuj na wszystkie'
                      : lang === 'ua'
                        ? 'Відгукнутися на всі'
                        : 'Откликнуться на все'}
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={clearFavorites}
                  aria-label="Clear favorites"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#4C1D95]/15 bg-[#FFF7E6] text-[#563C7A] hover:bg-rose-100 hover:text-rose-800"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Compact Floating Direct Contact Widget (desktop FAB + controlled by mobile bottom nav) */}
          <FloatingContactWidget
            contacts={db.contacts}
            lang={lang}
            onOpenApplication={() => openApplication(null)}
            controlledOpen={contactsWidgetOpen}
            onControlledOpenChange={setContactsWidgetOpen}
          />

          {/* Mobile Bottom Navigation Bar (Vacancies / Quiz / Form / Calculator / Contact) */}
          <MobileBottomNav
            lang={lang}
            contactsOpen={contactsWidgetOpen}
            onOpenQuiz={() => {
              setContactsWidgetOpen(false);
              setQuizModalOpen(true);
            }}
            onOpenApplication={() => {
              setContactsWidgetOpen(false);
              openApplication(null);
            }}
            onToggleContacts={() => setContactsWidgetOpen((prev) => !prev)}
          />
        </motion.div>
      )}
      </div>

      {/* Modals */}
      <VacancyDetailModal
        vacancy={detailVacancy}
        vacancyNumber={detailVacancy ? activeVacancyNumberMap[detailVacancy.id] : undefined}
        city={detailVacancy ? db.cities.find((c) => c.id === detailVacancy.cityId) : undefined}
        category={
          detailVacancy ? db.categories.find((c) => c.id === detailVacancy.categoryId) : undefined
        }
        allActiveVacancies={activeVacancies}
        cities={db.cities}
        categories={db.categories}
        activeNumberMap={activeVacancyNumberMap}
        contacts={db.contacts}
        lang={lang}
        isFavorite={detailVacancy ? favoriteVacancyIds.includes(detailVacancy.id) : false}
        onToggleFavorite={toggleFavoriteVacancy}
        onSelectVacancy={openDetailVacancy}
        onClose={closeDetailVacancy}
        onApply={(v) => openApplication(v)}
        onCalculate={handleCalculateVacancy}
        onShareCopied={() => showToast(dict.vacancy.copied)}
      />

      <QuickJobQuizModal
        isOpen={quizModalOpen}
        activeVacancies={activeVacancies}
        cities={db.cities}
        categories={db.categories}
        activeNumberMap={activeVacancyNumberMap}
        lang={lang}
        onClose={() => setQuizModalOpen(false)}
        onOpenVacancyDetail={(v) => openDetailVacancy(v)}
        onApplyWithPrefill={(v, prefill) => {
          earnPassportStamp('readyToDepart');
          openApplication(v, prefill);
        }}
      />

      <VacancyCompareModal
        isOpen={compareSource !== null}
        vacancies={compareSource === 'pick' ? personalPickVacancies : favoriteVacancies}
        cities={db.cities}
        categories={db.categories}
        activeNumberMap={activeVacancyNumberMap}
        lang={lang}
        titleOverride={
          compareSource === 'pick'
            ? lang === 'pl'
              ? 'Porównanie Twojej listy ofert'
              : lang === 'ua'
                ? 'Порівняння вашої підбірки'
                : 'Сравнение вашей подборки'
            : undefined
        }
        onClose={() => setCompareSource(null)}
        onOpenDetail={(v) => {
          setCompareSource(null);
          openDetailVacancy(v);
        }}
        onApplySingle={(v) => {
          setCompareSource(null);
          openApplication(v);
        }}
        onApplyAll={() => {
          const src = compareSource;
          setCompareSource(null);
          if (src === 'pick') {
            openPersonalPickApplication();
          } else {
            openFavoritesApplication();
          }
        }}
        onRemoveVacancy={
          compareSource === 'favorites'
            ? (id) => {
                removeFavoriteById(id);
                if (favoriteVacancies.length <= 2) {
                  setCompareSource(null);
                }
              }
            : undefined
        }
      />

      <ApplicationModal
        isOpen={applyModalOpen}
        vacancy={applyVacancy}
        vacancyNumber={applyVacancy ? activeVacancyNumberMap[applyVacancy.id] : undefined}
        favoriteVacancies={
          applyFavoritesMode
            ? favoriteVacancies
            : applyPickMode
              ? personalPickVacancies
              : []
        }
        activeVacancies={activeVacancies}
        cities={db.cities}
        activeNumberMap={activeVacancyNumberMap}
        categories={db.categories}
        lang={lang}
        onChangeLang={setLang}
        directFormMode={directFormMode}
        initialCountries={initialFormCountries}
        quizPrefill={applyQuizPrefill}
        reserveFilterPrefill={applyReservePrefill}
        defaultLeadSource={leadTracking.leadSource}
        defaultReferredBy={leadTracking.referredBy}
        onClose={() => {
          setApplyModalOpen(false);
          setDirectFormMode(false);
          setApplyFavoritesMode(false);
          setApplyPickMode(false);
          setApplyQuizPrefill(null);
          setApplyReservePrefill(null);
          try {
            const url = new URL(window.location.href);
            if (
              url.searchParams.has('apply') ||
              url.searchParams.has('form') ||
              url.searchParams.has('anketa') ||
              url.searchParams.has('country')
            ) {
              url.searchParams.delete('apply');
              url.searchParams.delete('form');
              url.searchParams.delete('anketa');
              url.searchParams.delete('country');
              window.history.replaceState({}, '', url.toString());
            }
          } catch {
            // Ignore restricted iframe history API errors
          }
        }}
        onRemoveFavoriteVacancy={applyFavoritesMode ? removeFavoriteById : undefined}
        onClearFavorites={applyFavoritesMode ? clearFavorites : undefined}
        onOpenVacancyDetail={(v) => {
          setApplyModalOpen(false);
          setDirectFormMode(false);
          setApplyFavoritesMode(false);
          setApplyPickMode(false);
          setApplyQuizPrefill(null);
          openDetailVacancy(v);
        }}
        onOpenRodo={() => setRodoModalOpen(true)}
        contacts={db.contacts}
        onSubmitCandidate={async (payload) => {
          await handleCandidateSubmit(payload);
          earnPassportStamp('readyToDepart');
        }}
      />

      <RodoPrivacyModal
        isOpen={rodoModalOpen}
        lang={lang}
        contacts={db.contacts}
        onClose={() => setRodoModalOpen(false)}
      />

      <AdminLoginModal
        isOpen={adminLoginOpen}
        lang={lang}
        currentUser={currentUser}
        isAdmin={isAdmin}
        checkingAdmin={checkingAdmin}
        adminAuthError={adminAuthError}
        adminAuthReason={adminAuthReason}
        onClose={() => setAdminLoginOpen(false)}
        onRetryAdminCheck={() => runAdminVerification(auth.currentUser)}
        onAuthenticated={() => {
          setAdminLoginOpen(false);
          setIsAdminView(true);
        }}
      />

      {/* Toast Feedback */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="fixed right-4 bottom-20 left-4 z-50 mx-auto flex w-fit max-w-md items-center gap-2 rounded-2xl bg-[#2E1065] px-4 py-3 text-xs font-bold text-white shadow-xl shadow-purple-900/30 sm:bottom-6"
          >
            <Check className="h-4 w-4 shrink-0 text-[#C084FC]" />
            <span>{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
    </MotionConfig>
  );
}
