import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Briefcase,
  Calendar,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  GraduationCap,
  Home,
  Lock,
  MapPin,
  MessageCircle,
  Send,
  SlidersHorizontal,
  Sparkles,
  Square,
  Stethoscope,
  X,
} from 'lucide-react';
import { pickLocalized, translations } from '../../i18n/translations';
import { getCityCountryCode, getCountryByCode } from '../../services/storageService';
import {
  buildTelegramLink,
  buildViberLink,
  buildWhatsAppLink,
} from '../../services/telegramService';
import {
  ApplicantType,
  Candidate,
  CandidateLocation,
  Category,
  CitizenshipCode,
  City,
  Language,
  PolishLevel,
  PreferredHours,
  RelocationReadiness,
  StartUrgency,
  Vacancy,
  VacancyPolishRequirement,
  VacancyPrivateNote,
} from '../../types';
import {
  CITIZENSHIP_OPTIONS,
  checkCitizenshipCompatibility,
  formatAcceptedCitizenships,
  formatCandidateCitizenship,
} from '../../utils/citizenship';
import { formatDayMonth, formatSpotsLeft } from '../../utils/dateUtils';
import {
  evaluateEuDocumentCompatibility,
  formatCandidateDocuments,
  formatStudentStatusBadge,
  isEligibleStudentUnder26,
} from '../../utils/documents';
import { buildVacancyDirectUrl } from '../../utils/postGenerator';
import { extractVacancyCalculatorPreset } from '../../utils/vacancySalaryParser';

interface VacancyMatchModalProps {
  candidate: Candidate | null;
  vacancies: Vacancy[];
  vacancyNotes: Record<string, VacancyPrivateNote>;
  cities: City[];
  categories: Category[];
  lang: Language;
  onClose: () => void;
  onShowToast: (msg: string) => void;
  onUpdateCandidate?: (candidate: Candidate) => void;
}

type SanepidPriorityMode = 'sanepid_first' | 'no_sanepid_first';
type CityMode = '__candidate_first__' | '__sort_city_asc__' | string;
type MatchSortMode = 'match' | 'highest_rate' | 'nearest_arrival';

const POLISH_RANK: Record<PolishLevel | VacancyPolishRequirement, number> = {
  none: 0,
  basic: 1,
  conversational: 2,
  fluent: 3,
};

interface VacancyEvaluation {
  score: number;
  matchPercent: number;
  hourlyRatePln: number;
  hasHardConflict: boolean;
  badges: { label: string; tone: 'positive' | 'warning' | 'neutral' }[];
}

function extractComparableHourlyRatePln(v: Vacancy, lang: Language): number {
  const salaryText = pickLocalized(v.salary, lang);
  if (/€|\beur\b/i.test(salaryText)) {
    const rangeMatch = salaryText.match(/(\d+(?:[.,]\d{1,2})?)\s*[-–—]\s*(\d+(?:[.,]\d{1,2})?)/);
    if (rangeMatch) {
      const low = Number.parseFloat(rangeMatch[1].replace(',', '.'));
      const high = Number.parseFloat(rangeMatch[2].replace(',', '.'));
      if (!Number.isNaN(low) && !Number.isNaN(high)) {
        const avg = (low + high) / 2;
        return avg > 150 ? (avg / 168) * 4.3 : avg * 4.3;
      }
    }
    const singleMatch = salaryText.match(/(\d+(?:[.,]\d{1,2})?)/);
    if (singleMatch) {
      const val = Number.parseFloat(singleMatch[1].replace(',', '.'));
      if (!Number.isNaN(val)) {
        return val > 150 ? (val / 168) * 4.3 : val * 4.3;
      }
    }
  }
  return extractVacancyCalculatorPreset(v, lang).hourlyRate;
}

export function VacancyMatchModal({
  candidate,
  vacancies,
  vacancyNotes,
  cities,
  categories,
  lang,
  onClose,
  onShowToast,
  onUpdateCandidate,
}: VacancyMatchModalProps) {
  const dict = translations[lang];

  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [selectedCitizenship, setSelectedCitizenship] = useState<'' | CitizenshipCode>('');
  const [sanepidMode, setSanepidMode] = useState<SanepidPriorityMode>('sanepid_first');
  const [cityMode, setCityMode] = useState<CityMode>('__candidate_first__');
  const [matchSortMode, setMatchSortMode] = useState<MatchSortMode>('match');
  const [hideIncompatible, setHideIncompatible] = useState(false);
  const [hideOffered, setHideOffered] = useState(false);
  const [copiedVacancyId, setCopiedVacancyId] = useState<string | null>(null);
  const [selectedVacancyIds, setSelectedVacancyIds] = useState<string[]>([]);
  const [copiedBundle, setCopiedBundle] = useState(false);
  const [showBundlePreview, setShowBundlePreview] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Lock background page scroll while modal is open so touch scrolling stays inside the modal
  useEffect(() => {
    if (!candidate || typeof document === 'undefined') return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [candidate]);

  const activeVacancies = useMemo(
    () => vacancies.filter((v) => v.status === 'active'),
    [vacancies]
  );

  const activeNumberMap = useMemo(() => {
    const map: Record<string, number> = {};
    activeVacancies.forEach((v, idx) => {
      map[v.id] = idx + 1;
    });
    return map;
  }, [activeVacancies]);

  const candidateSphereIds = useMemo(() => {
    if (!candidate) return [] as string[];
    const list = Array.isArray(candidate.categoryIds) ? [...candidate.categoryIds] : [];
    if (candidate.categoryId && !list.includes(candidate.categoryId)) {
      list.unshift(candidate.categoryId);
    }
    return list;
  }, [candidate]);

  // Initialize smart defaults from candidate's application when opened
  useEffect(() => {
    if (!candidate) return;
    const spheres = Array.isArray(candidate.categoryIds) && candidate.categoryIds.length > 0
      ? candidate.categoryIds
      : candidate.categoryId
        ? [candidate.categoryId]
        : [];
    // If candidate selected exactly 1 sphere that has active vacancies, pre-filter; if >1, show all with candidate spheres ranked first
    if (spheres.length === 1 && activeVacancies.some((v) => v.categoryId === spheres[0])) {
      setSelectedCategory(spheres[0]);
    } else {
      setSelectedCategory('');
    }
    setSelectedCitizenship('');
    setSanepidMode(candidate.sanepid === 'no' ? 'no_sanepid_first' : 'sanepid_first');
    setCityMode('__candidate_first__');
    setMatchSortMode('match');
    setHideIncompatible(false);
    setHideOffered(false);
    setCopiedVacancyId(null);
    setSelectedVacancyIds([]);
    setCopiedBundle(false);
    setShowBundlePreview(false);
    setMobileFiltersOpen(false);
  }, [candidate?.id, activeVacancies]);

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    activeVacancies.forEach((v) => {
      map[v.categoryId] = (map[v.categoryId] || 0) + 1;
    });
    return map;
  }, [activeVacancies]);

  const cityCounts = useMemo(() => {
    const map: Record<string, number> = {};
    activeVacancies.forEach((v) => {
      map[v.cityId] = (map[v.cityId] || 0) + 1;
    });
    return map;
  }, [activeVacancies]);

  const activeCityOptions = useMemo(() => {
    const usedIds = new Set(activeVacancies.map((v) => v.cityId));
    const normCandCity = (candidate?.currentCity || '').trim().toLowerCase();
    const matchesCand = (city: City) => {
      if (!normCandCity) return false;
      return [city.name.ru, city.name.ua, city.name.pl].some((n) => {
        const lower = n.trim().toLowerCase();
        return lower.length >= 3 && (normCandCity.includes(lower) || lower.includes(normCandCity));
      });
    };
    return cities
      .filter((c) => usedIds.has(c.id))
      .sort((a, b) => {
        const aMatch = matchesCand(a) ? 1 : 0;
        const bMatch = matchesCand(b) ? 1 : 0;
        if (bMatch !== aMatch) return bMatch - aMatch;
        return pickLocalized(a.name, lang).localeCompare(pickLocalized(b.name, lang));
      });
  }, [activeVacancies, cities, candidate?.currentCity, lang]);

  const quickCityChips = useMemo(() => {
    const normCandCity = (candidate?.currentCity || '').trim().toLowerCase();
    const matchesCand = (city: City) => {
      if (!normCandCity) return false;
      return [city.name.ru, city.name.ua, city.name.pl].some((n) => {
        const lower = n.trim().toLowerCase();
        return lower.length >= 3 && (normCandCity.includes(lower) || lower.includes(normCandCity));
      });
    };
    return [...activeCityOptions]
      .sort((a, b) => {
        const aMatch = matchesCand(a) ? 1 : 0;
        const bMatch = matchesCand(b) ? 1 : 0;
        if (bMatch !== aMatch) return bMatch - aMatch;
        const countDiff = (cityCounts[b.id] || 0) - (cityCounts[a.id] || 0);
        if (countDiff !== 0) return countDiff;
        return pickLocalized(a.name, lang).localeCompare(pickLocalized(b.name, lang));
      })
      .slice(0, 10);
  }, [activeCityOptions, cityCounts, candidate?.currentCity, lang]);

  const candidateCityIdSet = useMemo(() => {
    const normCandCity = (candidate?.currentCity || '').trim().toLowerCase();
    const set = new Set<string>();
    if (!normCandCity) return set;
    activeCityOptions.forEach((city) => {
      const hit = [city.name.ru, city.name.ua, city.name.pl].some((n) => {
        const lower = n.trim().toLowerCase();
        return lower.length >= 3 && (normCandCity.includes(lower) || lower.includes(normCandCity));
      });
      if (hit) set.add(city.id);
    });
    return set;
  }, [activeCityOptions, candidate?.currentCity]);

  const ui = {
    ru: {
      title: 'Быстрый подбор вакансии для кандидата',
      allSpheres: 'Все сферы',
      sanepidFirst: 'Все: сначала с санпином',
      noSanepidFirst: 'Все: сначала без санпина',
      sanepidHint: 'Показываются все вакансии — санпин можно оформить',
      cityCandidateFirst: 'Сначала город кандидата',
      citySortAsc: 'Сортировать по городу (А–Я)',
      hideIncompatible: 'Скрыть неподходящие',
      sanepidRequired: 'Нужен санпин',
      sanepidCanMake: 'Нужен санпин (можно сделать)',
      sanepidNotRequired: 'Без санпина',
      cityExact: 'Город совпадает',
      sphereExact: 'Сфера совпадает',
      housingOk: 'Есть жильё',
      housingGap: 'Нет жилья',
      coupleOk: 'Подходит для пары',
      coupleGap: 'Нет мест для пар',
      genderOk: 'Пол подходит',
      onlyMen: 'Только для мужчин',
      onlyWomen: 'Только для женщин',
      inPolandOnlyGap: 'Только уже в Польше',
      inPolandOk: 'Уже в Польше — ок',
      localOnlyGap: 'Кандидат без переезда',
      countryOk: 'Подходящая страна',
      nightGap: 'Есть ночные смены',
      dayOnlyOk: 'Только дневные',
      hoursGap: 'График 10–12 ч',
      coldGap: 'Прохладный цех (+2…+8°C)',
      polishOk: 'Польский подходит',
      polishGap: 'Нужен польский',
      driverOk: 'Права/UDT подходят',
      driverGap: 'Нужны права',
      pit0Bonus: 'Ставка выше до 26 (PIT-0)',
      ageLimitGap: 'Лимит завода',
      sendWa: 'WhatsApp',
      openTg: 'Telegram',
      copyOffer: 'Копировать предложение',
      copiedOffer: 'Предложение скопировано',
      empty: 'По выбранным фильтрам активных вакансий нет.',
      showAllSpheres: 'Сбросить фильтры',
      foundLabel: 'Показано вакансий',
      applicantTypes: {
        man: 'Мужчина',
        woman: 'Женщина',
        couple: 'Семейная пара',
        two_people: '2 чел. вместе',
      } as Record<Exclude<ApplicantType, ''>, string>,
      locations: {
        in_poland: 'Уже в Польше',
        in_eu: 'В стране ЕС',
        in_ukraine: 'В Украине',
      } as Record<CandidateLocation, string>,
      urgencies: {
        asap: 'Срочно (1–3 дня)',
        '1_2_weeks': '1–2 недели',
        month: 'Через месяц',
        browsing: 'Присматривается',
      } as Record<StartUrgency, string>,
      relocations: {
        local_only: 'Только свой город',
        poland_wide: 'Переезд по Польше',
        eu_wide: 'Страны ЕС',
      } as Record<RelocationReadiness, string>,
      hours: {
        any: 'Любой график',
        '10_12h': '10–12 ч',
        '8h': '8 ч',
      } as Record<PreferredHours, string>,
      noNights: 'Без ночных',
      noCold: 'Только тёплое',
      addToBundle: 'В подборку',
      inBundle: 'В подборке',
      bundleLimit: 'Можно выбрать до 5 вакансий за раз',
      bundleSelected: 'Выбрано в подборку',
      bundleClear: 'Очистить',
      bundlePreview: 'Текст',
      bundleCopy: 'Копировать подборку',
      bundleCopied: 'Подборка скопирована!',
      bundleCopiedOpen: 'Подборка скопирована — вставьте в чат',
      sendViber: 'Viber',
    },
    ua: {
      title: 'Швидкий підбір вакансії для кандидата',
      allSpheres: 'Усі сфери',
      sanepidFirst: 'Усі: спочатку з санпіном',
      noSanepidFirst: 'Усі: спочатку без санпіну',
      sanepidHint: 'Показуються всі вакансії — санпін можна оформити',
      cityCandidateFirst: 'Спочатку місто кандидата',
      citySortAsc: 'Сортувати за містом (А–Я)',
      hideIncompatible: 'Сховати невідповідні',
      sanepidRequired: 'Потрібен санпін',
      sanepidCanMake: 'Потрібен санпін (можна зробити)',
      sanepidNotRequired: 'Без санпіну',
      cityExact: 'Місто збігається',
      sphereExact: 'Сфера збігається',
      housingOk: 'Є житло',
      housingGap: 'Немає житла',
      coupleOk: 'Підходить для пари',
      coupleGap: 'Немає місць для пар',
      genderOk: 'Стать підходить',
      onlyMen: 'Тільки для чоловіків',
      onlyWomen: 'Тільки для жінок',
      inPolandOnlyGap: 'Тільки вже у Польщі',
      inPolandOk: 'Вже у Польщі — ок',
      localOnlyGap: 'Кандидат без переїзду',
      countryOk: 'Відповідна країна',
      nightGap: 'Є нічні зміни',
      dayOnlyOk: 'Тільки денні',
      hoursGap: 'Графік 10–12 год',
      coldGap: 'Прохолодний цех (+2…+8°C)',
      polishOk: 'Польська підходить',
      polishGap: 'Потрібна польська',
      driverOk: 'Права/UDT підходять',
      driverGap: 'Потрібні права',
      pit0Bonus: 'Ставка вища до 26 (PIT-0)',
      ageLimitGap: 'Ліміт заводу',
      sendWa: 'WhatsApp',
      openTg: 'Telegram',
      copyOffer: 'Копіювати пропозицію',
      copiedOffer: 'Пропозицію скопійовано',
      empty: 'За вибраними фільтрами активних вакансій немає.',
      showAllSpheres: 'Скинути фільтри',
      foundLabel: 'Показано вакансій',
      applicantTypes: {
        man: 'Чоловік',
        woman: 'Жінка',
        couple: 'Сімейна пара',
        two_people: '2 людини разом',
      } as Record<Exclude<ApplicantType, ''>, string>,
      locations: {
        in_poland: 'Вже у Польщі',
        in_eu: 'В країні ЄС',
        in_ukraine: 'В Україні',
      } as Record<CandidateLocation, string>,
      urgencies: {
        asap: 'Терміново (1–3 дні)',
        '1_2_weeks': '1–2 тижні',
        month: 'Через місяць',
        browsing: 'Приглядається',
      } as Record<StartUrgency, string>,
      relocations: {
        local_only: 'Тільки своє місто',
        poland_wide: 'Переїзд по Польщі',
        eu_wide: 'Країни ЄС',
      } as Record<RelocationReadiness, string>,
      hours: {
        any: 'Будь-який графік',
        '10_12h': '10–12 год',
        '8h': '8 год',
      } as Record<PreferredHours, string>,
      noNights: 'Без нічних',
      noCold: 'Тільки тепле',
      addToBundle: 'У підбірку',
      inBundle: 'У підбірці',
      bundleLimit: 'Можна вибрати до 5 вакансій за раз',
      bundleSelected: 'Вибрано у підбірку',
      bundleClear: 'Очистити',
      bundlePreview: 'Текст',
      bundleCopy: 'Копіювати підбірку',
      bundleCopied: 'Підбірку скопійовано!',
      bundleCopiedOpen: 'Підбірку скопійовано — вставте у чат',
      sendViber: 'Viber',
    },
    pl: {
      title: 'Szybki dobór oferty pracy dla kandydata',
      allSpheres: 'Wszystkie branże',
      sanepidFirst: 'Wszystkie: najpierw z sanepidem',
      noSanepidFirst: 'Wszystkie: najpierw bez sanepidu',
      sanepidHint: 'Wyświetlane są wszystkie oferty — sanepid można wyrobić',
      cityCandidateFirst: 'Najpierw miasto kandydata',
      citySortAsc: 'Sortuj według miasta (A–Z)',
      hideIncompatible: 'Ukryj niepasujące',
      sanepidRequired: 'Wymagany sanepid',
      sanepidCanMake: 'Wymagany sanepid (można wyrobić)',
      sanepidNotRequired: 'Bez sanepidu',
      cityExact: 'Miasto pasuje',
      sphereExact: 'Branża pasuje',
      housingOk: 'Jest zakwaterowanie',
      housingGap: 'Brak zakwaterowania',
      coupleOk: 'Dla pary',
      coupleGap: 'Brak miejsc dla par',
      genderOk: 'Płeć pasuje',
      onlyMen: 'Tylko dla mężczyzn',
      onlyWomen: 'Tylko dla kobiet',
      inPolandOnlyGap: 'Tylko już w Polsce',
      inPolandOk: 'Już w Polsce — OK',
      localOnlyGap: 'Kandydat bez relokacji',
      countryOk: 'Pasujący kraj',
      nightGap: 'Są zmiany nocne',
      dayOnlyOk: 'Tylko dzienne',
      hoursGap: 'Zmiany 10–12 godz.',
      coldGap: 'Chłodna hala (+2…+8°C)',
      polishOk: 'Język polski OK',
      polishGap: 'Wymagany polski',
      driverOk: 'Uprawnienia OK',
      driverGap: 'Wymagane uprawnienia',
      pit0Bonus: 'Wyższa stawka <26 (PIT-0)',
      ageLimitGap: 'Limit zakładu',
      sendWa: 'WhatsApp',
      openTg: 'Telegram',
      copyOffer: 'Kopiuj ofertę',
      copiedOffer: 'Oferta skopiowana',
      empty: 'Brak aktywnych ofert dla wybranych filtrów.',
      showAllSpheres: 'Resetuj filtry',
      foundLabel: 'Wyświetlono ofert',
      applicantTypes: {
        man: 'Mężczyzna',
        woman: 'Kobieta',
        couple: 'Para',
        two_people: '2 osoby razem',
      } as Record<Exclude<ApplicantType, ''>, string>,
      locations: {
        in_poland: 'Już w Polsce',
        in_eu: 'W kraju UE',
        in_ukraine: 'Na Ukrainie',
      } as Record<CandidateLocation, string>,
      urgencies: {
        asap: 'Pilnie (1–3 dni)',
        '1_2_weeks': '1–2 tygodnie',
        month: 'Za miesiąc',
        browsing: 'Sprawdza',
      } as Record<StartUrgency, string>,
      relocations: {
        local_only: 'Tylko swoje miasto',
        poland_wide: 'Relokacja w Polsce',
        eu_wide: 'Kraje UE',
      } as Record<RelocationReadiness, string>,
      hours: {
        any: 'Dowolny grafik',
        '10_12h': '10–12 godz.',
        '8h': '8 godz.',
      } as Record<PreferredHours, string>,
      noNights: 'Bez nocnych',
      noCold: 'Tylko ciepłe',
      addToBundle: 'Do zestawu',
      inBundle: 'Wybrano',
      bundleLimit: 'Można wybrać maks. 5 ofert naraz',
      bundleSelected: 'Wybrano do zestawu',
      bundleClear: 'Wyczyść',
      bundlePreview: 'Podgląd',
      bundleCopy: 'Kopiuj zestaw',
      bundleCopied: 'Zestaw ofert skopiowany!',
      bundleCopiedOpen: 'Zestaw skopiowany — wklej do czatu',
      sendViber: 'Viber',
    },
  }[lang];

  const isCityMatchingCandidate = (city: City | undefined, candCity: string): boolean => {
    const norm = candCity.trim().toLowerCase();
    if (!norm || !city) return false;
    return [city.name.ru, city.name.ua, city.name.pl].some((n) => {
      const lower = n.trim().toLowerCase();
      return lower.length >= 3 && (norm.includes(lower) || lower.includes(norm));
    });
  };

  const evaluateVacancy = (cand: Candidate, v: Vacancy): VacancyEvaluation => {
    const vCity = cities.find((c) => c.id === v.cityId);
    const vCountryCode = getCityCountryCode(vCity);
    const pNote = vacancyNotes[v.id];
    const badges: VacancyEvaluation['badges'] = [];
    let score = 0;
    let hasHardConflict = false;

    const cityMatches = isCityMatchingCandidate(vCity, cand.currentCity);
    if (cityMatches) {
      score += 30;
      badges.push({ label: `📍 ${ui.cityExact}`, tone: 'positive' });
    } else if (cand.relocationReadiness === 'local_only' && cand.currentCity.trim()) {
      score -= 25;
      badges.push({ label: `⚠️ ${ui.localOnlyGap}`, tone: 'warning' });
    }

    if (
      cand.relocationReadiness === 'eu_wide' &&
      Array.isArray(cand.preferredCountries) &&
      cand.preferredCountries.length > 0
    ) {
      if (cand.preferredCountries.includes(vCountryCode)) {
        score += 12;
        if (vCountryCode !== 'PL') {
          badges.push({ label: `🌍 ${ui.countryOk}`, tone: 'positive' });
        }
      } else {
        score -= 20;
      }
    }

    // Multi-sphere match
    if (candidateSphereIds.includes(v.categoryId)) {
      score += 28;
      badges.push({ label: `💼 ${ui.sphereExact}`, tone: 'positive' });
    }

    // 1. Applicant type vs Vacancy tags (forMen / forWomen / forCouples)
    const forMen = v.tags.includes('forMen');
    const forWomen = v.tags.includes('forWomen');
    const forCouples = v.tags.includes('forCouples');
    if (cand.applicantType === 'couple' || cand.applicantType === 'two_people') {
      if (forCouples) {
        score += 24;
        badges.push({ label: `👫 ${ui.coupleOk}`, tone: 'positive' });
      } else {
        score -= 35;
        hasHardConflict = true;
        badges.push({ label: ui.coupleGap, tone: 'warning' });
      }
    } else if (cand.applicantType === 'man') {
      if (forWomen && !forMen && !forCouples) {
        score -= 40;
        hasHardConflict = true;
        badges.push({ label: ui.onlyWomen, tone: 'warning' });
      } else if (forMen) {
        score += 12;
      }
    } else if (cand.applicantType === 'woman') {
      if (forMen && !forWomen && !forCouples) {
        score -= 40;
        hasHardConflict = true;
        badges.push({ label: ui.onlyMen, tone: 'warning' });
      } else if (forWomen) {
        score += 12;
      }
    }

    // 1b. Citizenship compatibility
    const effectiveCitizenship = selectedCitizenship || cand.citizenship || '';
    const citCompat = checkCitizenshipCompatibility(effectiveCitizenship, v.acceptedCitizenships);
    if (citCompat === 'exact') {
      score += 28;
      const matchedLabel = formatCandidateCitizenship(
        effectiveCitizenship,
        cand.citizenshipOther,
        lang
      );
      badges.push({
        label: `✓ ${matchedLabel}`,
        tone: 'positive',
      });
    } else if (citCompat === 'mismatch') {
      score -= 45;
      hasHardConflict = true;
      const acceptedText = formatAcceptedCitizenships(
        v.acceptedCitizenships,
        v.acceptedCitizenshipOther,
        lang
      );
      const onlyPrefix =
        lang === 'pl' ? 'Tylko' : lang === 'ua' ? 'Тільки' : 'Только';
      badges.push({
        label: `⚠️ ${onlyPrefix}: ${acceptedText}`,
        tone: 'warning',
      });
    } else if (v.acceptedCitizenships && v.acceptedCitizenships.length > 0) {
      const acceptedText = formatAcceptedCitizenships(
        v.acceptedCitizenships,
        v.acceptedCitizenshipOther,
        lang
      );
      badges.push({
        label: acceptedText,
        tone: 'neutral',
      });
    }

    // 3. Location requirement vs candidate current location
    if (v.locationRequirement === 'in_poland_only') {
      if (cand.currentLocation && cand.currentLocation !== 'in_poland') {
        score -= 35;
        hasHardConflict = true;
        badges.push({ label: `🇵🇱 ${ui.inPolandOnlyGap}`, tone: 'warning' });
      } else if (cand.currentLocation === 'in_poland') {
        score += 10;
        badges.push({ label: `🇵🇱 ${ui.inPolandOk}`, tone: 'positive' });
      }
    }

    // Urgent / upcoming arrival synergy
    if (cand.startUrgency === 'asap' && (v.tags.includes('urgent') || v.nextArrivalDate)) {
      score += 8;
    }

    // Housing
    if (cand.needsHousing && v.tags.includes('housing')) {
      score += 15;
      badges.push({ label: `🏠 ${ui.housingOk}`, tone: 'positive' });
    } else if (cand.needsHousing && !v.tags.includes('housing')) {
      score -= 12;
      badges.push({ label: ui.housingGap, tone: 'warning' });
    }

    // 5. Night shifts & work hours
    if (cand.nightShiftsOk === false) {
      if (v.shiftType === 'day_only') {
        score += 14;
        badges.push({ label: `☀️ ${ui.dayOnlyOk}`, tone: 'positive' });
      } else {
        score -= 22;
        badges.push({ label: `🌙 ${ui.nightGap}`, tone: 'warning' });
      }
    }
    if (cand.preferredHours === '8h' && v.workHours === '10_12h') {
      score -= 10;
      badges.push({ label: `⏱️ ${ui.hoursGap}`, tone: 'warning' });
    }

    // 6. Cold environment
    if (cand.coldEnvironmentOk === false && v.temperatureType === 'cool') {
      score -= 26;
      hasHardConflict = true;
      badges.push({ label: `❄️ ${ui.coldGap}`, tone: 'warning' });
    }

    // 7a. Polish language requirement
    const polReq = v.polishRequirement || 'none';
    if (polReq !== 'none') {
      const candRank = POLISH_RANK[cand.polishLevel] ?? 0;
      const reqRank = POLISH_RANK[polReq] ?? 0;
      if (candRank >= reqRank) {
        score += 12;
        badges.push({ label: `🗣️ ${ui.polishOk}`, tone: 'positive' });
      } else {
        score -= 25;
        hasHardConflict = true;
        badges.push({
          label: `🗣️ ${ui.polishGap}: ${dict.polishLevels[polReq]}`,
          tone: 'warning',
        });
      }
    }

    // 7b. Driver license / UDT requirement
    const reqDrivers = v.requiredDriverCategories || [];
    if (reqDrivers.length > 0) {
      const candDrivers = cand.driverCategories || [];
      const hasMatch = reqDrivers.some((d) => candDrivers.includes(d));
      if (hasMatch) {
        score += 20;
        badges.push({
          label: `🚗 ${ui.driverOk} (${reqDrivers.filter((d) => candDrivers.includes(d)).join(', ')})`,
          tone: 'positive',
        });
      } else {
        score -= 35;
        hasHardConflict = true;
        badges.push({
          label: `🚗 ${ui.driverGap}: ${reqDrivers.join(', ')}`,
          tone: 'warning',
        });
      }
    }

    // 7c. Sanepid compatibility (account for conflict when candidate refused Sanepid)
    if (v.requiresSanepid) {
      if (cand.sanepid === 'no') {
        score -= 30;
        hasHardConflict = true;
        badges.push({
          label:
            lang === 'pl'
              ? '🩺 Wymagany sanepid (kandydat nie chce)'
              : lang === 'ua'
                ? '🩺 Потрібна санкнижка (не готовий робити)'
                : '🩺 Нужна санкнижка (не готов делать)',
          tone: 'warning',
        });
      } else if (cand.sanepid === 'has') {
        score += 14;
        badges.push({
          label:
            lang === 'pl'
              ? '🩺 Ma sanepid'
              : lang === 'ua'
                ? '🩺 Є санкнижка'
                : '🩺 Есть санкнижка',
          tone: 'positive',
        });
      } else if (cand.sanepid === 'willing') {
        score += 5;
        badges.push({
          label:
            lang === 'pl'
              ? '🩺 Gotowy wyrobić sanepid'
              : lang === 'ua'
                ? '🩺 Готовий зробити санкнижку'
                : '🩺 Готов сделать санкнижку',
          tone: 'positive',
        });
      }
    }

    // 7d. EU / Passport documents check
    const docCompat = evaluateEuDocumentCompatibility(cand, vCountryCode, lang);
    score += docCompat.scoreDelta;
    if (docCompat.status === 'hard_conflict') {
      hasHardConflict = true;
    }
    if (docCompat.label) {
      badges.push({
        label: `📄 ${docCompat.label}`,
        tone: docCompat.status === 'ok' ? 'positive' : 'warning',
      });
    }

    // 7e. Student <26 & PIT-0 bonus
    const eligibleStudent = isEligibleStudentUnder26(cand);
    const studentBadge = formatStudentStatusBadge(cand, lang);
    if (
      (eligibleStudent || (cand.age !== null && cand.age < 26)) &&
      v.hasPit0Bonus
    ) {
      score += eligibleStudent ? 16 : 10;
      badges.push({
        label: eligibleStudent
          ? cand.studentStudyLocation === 'abroad'
            ? lang === 'pl'
              ? `🎓 ${studentBadge} (0% ZUS + PIT-0 · potrzebne zaświadczenie)`
              : lang === 'ua'
                ? `🎓 ${studentBadge} (0% ZUS + PIT-0 · потрібна довідка)`
                : `🎓 ${studentBadge} (0% ZUS + PIT-0 · нужна справка)`
            : lang === 'pl'
              ? `🎓 ${studentBadge} (wyższa stawka · 0% ZUS + PIT-0)`
              : lang === 'ua'
                ? `🎓 ${studentBadge} (вища ставка · 0% ZUS + PIT-0)`
                : `🎓 ${studentBadge} (выше ставка · 0% ZUS + PIT-0)`
          : `✨ ${ui.pit0Bonus}`,
        tone: 'positive',
      });
    }

    // 7f. Strictly private CRM age limit check
    if (
      cand.age !== null &&
      typeof pNote?.maxAgeLimit === 'number' &&
      pNote.maxAgeLimit > 0 &&
      cand.age > pNote.maxAgeLimit
    ) {
      score -= 45;
      hasHardConflict = true;
      badges.push({
        label: `🔒 ${ui.ageLimitGap}: ≤${pNote.maxAgeLimit} (${cand.age})`,
        tone: 'warning',
      });
    }

    const rawPercent = Math.min(99, Math.max(18, Math.round(54 + score * 0.45)));
    const matchPercent = hasHardConflict ? Math.min(54, rawPercent) : rawPercent;
    const hourlyRatePln = extractComparableHourlyRatePln(v, lang);

    return { score, matchPercent, hourlyRatePln, hasHardConflict, badges };
  };

  const offeredVacancyIdSet = useMemo(
    () => new Set(candidate?.offeredVacancyIds || []),
    [candidate?.offeredVacancyIds]
  );

  const markVacanciesAsOffered = (ids: string[]) => {
    if (!candidate || !onUpdateCandidate || ids.length === 0) return;
    const existing = Array.isArray(candidate.offeredVacancyIds)
      ? candidate.offeredVacancyIds
      : [];
    const merged = Array.from(new Set([...ids, ...existing])).slice(0, 60);
    if (
      merged.length === existing.length &&
      merged.every((item, idx) => item === existing[idx])
    ) {
      return;
    }
    onUpdateCandidate({
      ...candidate,
      offeredVacancyIds: merged,
    });
  };

  const toggleVacancyOffered = (vacancyId: string) => {
    if (!candidate || !onUpdateCandidate) return;
    const existing = Array.isArray(candidate.offeredVacancyIds)
      ? candidate.offeredVacancyIds
      : [];
    const alreadyOffered = existing.includes(vacancyId);
    const next = alreadyOffered
      ? existing.filter((id) => id !== vacancyId)
      : [vacancyId, ...existing].slice(0, 60);
    onUpdateCandidate({
      ...candidate,
      offeredVacancyIds: next,
    });
    onShowToast(
      alreadyOffered
        ? lang === 'pl'
          ? 'Usunięto oznaczenie „Już proponowano”'
          : lang === 'ua'
            ? 'Знято позначку «Вже пропонували»'
            : 'Снята отметка «Уже предлагали»'
        : lang === 'pl'
          ? 'Oznaczono jako „Już proponowano”'
          : lang === 'ua'
            ? 'Позначено як «Вже пропонували»'
            : 'Отмечено как «Уже предлагали»'
    );
  };

  const rankedEntries = useMemo(() => {
    if (!candidate) return [];

    const filtered = activeVacancies
      .filter((v) => {
        if (selectedCategory && v.categoryId !== selectedCategory) return false;
        if (selectedCitizenship) {
          const acc = v.acceptedCitizenships || [];
          if (acc.length > 0 && !acc.includes(selectedCitizenship)) return false;
        }
        if (
          cityMode !== '__candidate_first__' &&
          cityMode !== '__sort_city_asc__' &&
          v.cityId !== cityMode
        ) {
          return false;
        }
        if (hideOffered && offeredVacancyIdSet.has(v.id)) {
          return false;
        }
        return true;
      })
      .map((v) => ({ vacancy: v, evalResult: evaluateVacancy(candidate, v) }))
      .filter((entry) => (!hideIncompatible ? true : !entry.evalResult.hasHardConflict));

    return [...filtered].sort((a, b) => {
      // Quick sort: Highest hourly rate first
      if (matchSortMode === 'highest_rate') {
        if (b.evalResult.hourlyRatePln !== a.evalResult.hourlyRatePln) {
          return b.evalResult.hourlyRatePln - a.evalResult.hourlyRatePln;
        }
        if (b.evalResult.matchPercent !== a.evalResult.matchPercent) {
          return b.evalResult.matchPercent - a.evalResult.matchPercent;
        }
        return b.vacancy.createdAt.localeCompare(a.vacancy.createdAt);
      }

      // Quick sort: Nearest arrival date first
      if (matchSortMode === 'nearest_arrival') {
        const dateA = a.vacancy.nextArrivalDate || '';
        const dateB = b.vacancy.nextArrivalDate || '';
        if (dateA && dateB && dateA !== dateB) {
          return dateA.localeCompare(dateB);
        }
        if (dateA && !dateB) return -1;
        if (!dateA && dateB) return 1;
        if (b.evalResult.matchPercent !== a.evalResult.matchPercent) {
          return b.evalResult.matchPercent - a.evalResult.matchPercent;
        }
        return b.vacancy.createdAt.localeCompare(a.vacancy.createdAt);
      }

      const cityA = cities.find((c) => c.id === a.vacancy.cityId);
      const cityB = cities.find((c) => c.id === b.vacancy.cityId);

      // 1. If sorting alphabetically by city
      if (cityMode === '__sort_city_asc__') {
        const nameA = cityA ? pickLocalized(cityA.name, lang) : '';
        const nameB = cityB ? pickLocalized(cityB.name, lang) : '';
        const cityCmp = nameA.localeCompare(nameB);
        if (cityCmp !== 0) return cityCmp;
      }

      // 2. Hard conflicts go below compatible vacancies
      if (a.evalResult.hasHardConflict !== b.evalResult.hasHardConflict) {
        return a.evalResult.hasHardConflict ? 1 : -1;
      }

      // 3. Sanepid priority (always shows ALL vacancies, just orders chosen Sanepid group first!)
      const sanA = Boolean(a.vacancy.requiresSanepid) ? 1 : 0;
      const sanB = Boolean(b.vacancy.requiresSanepid) ? 1 : 0;
      if (sanepidMode === 'sanepid_first' && sanB !== sanA) {
        return sanB - sanA;
      }
      if (sanepidMode === 'no_sanepid_first' && sanA !== sanB) {
        return sanA - sanB;
      }

      // 4. Candidate city match boost
      if (cityMode === '__candidate_first__') {
        const matchCityA = isCityMatchingCandidate(cityA, candidate.currentCity) ? 1 : 0;
        const matchCityB = isCityMatchingCandidate(cityB, candidate.currentCity) ? 1 : 0;
        if (matchCityB !== matchCityA) return matchCityB - matchCityA;
      }

      // 5. Overall paired compatibility score
      if (b.evalResult.score !== a.evalResult.score) {
        return b.evalResult.score - a.evalResult.score;
      }

      return b.vacancy.createdAt.localeCompare(a.vacancy.createdAt);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    candidate,
    activeVacancies,
    selectedCategory,
    selectedCitizenship,
    cityMode,
    sanepidMode,
    matchSortMode,
    hideIncompatible,
    hideOffered,
    offeredVacancyIdSet,
    cities,
    vacancyNotes,
    candidateSphereIds,
    lang,
  ]);

  const buildOfferMessage = (cand: Candidate, v: Vacancy): string => {
    const firstName = cand.fullName.trim().split(/\s+/)[0] || '';
    const vTitle = pickLocalized(v.title, lang);
    const vSalary = pickLocalized(v.salary, lang);
    const vCity = cities.find((c) => c.id === v.cityId);
    const cityName = vCity ? pickLocalized(vCity.name, lang) : '';
    const num = activeNumberMap[v.id];
    const directUrl = buildVacancyDirectUrl(v.id);
    const arrivalPart = v.nextArrivalDate ? formatDayMonth(v.nextArrivalDate, lang) : '';
    const spotsPart =
      typeof v.spotsLeft === 'number' && v.spotsLeft > 0
        ? formatSpotsLeft(v.spotsLeft, lang)
        : '';

    if (lang === 'pl') {
      const arrival = [arrivalPart ? `Przyjazd: ${arrivalPart}` : '', spotsPart]
        .filter(Boolean)
        .join(' · ');
      return [
        `Dzień dobry${firstName ? `, ${firstName}` : ''}! Otrzymałam Pani/Pana zgłoszenie i dobrałam aktualną ofertę:`,
        `📌 ${num ? `№${num} · ` : ''}${vTitle}${cityName ? ` (${cityName})` : ''}`,
        `💰 ${vSalary}`,
        arrival ? `📅 ${arrival}` : '',
        v.requiresSanepid ? '🩺 Wymagana książeczka sanepidowska (pomagamy wyrobić)' : '',
        `🔗 Szczegóły: ${directUrl}`,
        'Proszę dać znać, czy ta oferta pasuje!',
      ]
        .filter(Boolean)
        .join('\n');
    }

    if (lang === 'ua') {
      const arrival = [arrivalPart ? `Заїзд: ${arrivalPart}` : '', spotsPart]
        .filter(Boolean)
        .join(' · ');
      return [
        `Доброго дня${firstName ? `, ${firstName}` : ''}! Отримала вашу анкету та підібрала актуальну вакансію:`,
        `📌 ${num ? `№${num} · ` : ''}${vTitle}${cityName ? ` (${cityName})` : ''}`,
        `💰 ${vSalary}`,
        arrival ? `📅 ${arrival}` : '',
        v.requiresSanepid ? '🩺 Потрібна санкнижка (допомагаємо оформити)' : '',
        `🔗 Деталі: ${directUrl}`,
        'Підкажіть, чи підходить вам цей варіант?',
      ]
        .filter(Boolean)
        .join('\n');
    }

    const arrival = [arrivalPart ? `Заезд: ${arrivalPart}` : '', spotsPart]
      .filter(Boolean)
      .join(' · ');
    return [
      `Здравствуйте${firstName ? `, ${firstName}` : ''}! Получила вашу анкету и подобрала актуальную вакансию:`,
      `📌 ${num ? `№${num} · ` : ''}${vTitle}${cityName ? ` (${cityName})` : ''}`,
      `💰 ${vSalary}`,
      arrival ? `📅 ${arrival}` : '',
      v.requiresSanepid ? '🩺 Нужна санкнижка (помогаем оформить)' : '',
      `🔗 Подробнее: ${directUrl}`,
      'Подскажите, подходит ли вам этот вариант?',
    ]
      .filter(Boolean)
      .join('\n');
  };

  const handleCopyOffer = async (cand: Candidate, v: Vacancy) => {
    const text = buildOfferMessage(cand, v);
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
    setCopiedVacancyId(v.id);
    markVacanciesAsOffered([v.id]);
    onShowToast(ui.copiedOffer);
    window.setTimeout(
      () => setCopiedVacancyId((prev) => (prev === v.id ? null : prev)),
      2000
    );
  };

  const toggleSelectVacancy = (vacancyId: string) => {
    setSelectedVacancyIds((prev) => {
      if (prev.includes(vacancyId)) {
        return prev.filter((id) => id !== vacancyId);
      }
      if (prev.length >= 5) {
        onShowToast(ui.bundleLimit);
        return prev;
      }
      return [...prev, vacancyId];
    });
  };

  const selectedVacanciesList = useMemo(
    () =>
      selectedVacancyIds
        .map((id) => activeVacancies.find((v) => v.id === id))
        .filter((v): v is Vacancy => Boolean(v)),
    [selectedVacancyIds, activeVacancies]
  );

  const buildBundleMessage = (cand: Candidate, list: Vacancy[]): string => {
    if (list.length === 1) {
      return buildOfferMessage(cand, list[0]);
    }
    const firstName = cand.fullName.trim().split(/\s+/)[0] || '';
    const header =
      lang === 'pl'
        ? `Dzień dobry${firstName ? `, ${firstName}` : ''}! Otrzymałam Pani/Pana zgłoszenie i dobrałam ${list.length} najlepsze aktualne oferty:`
        : lang === 'ua'
          ? `Доброго дня${firstName ? `, ${firstName}` : ''}! Отримала вашу анкету та підібрала ${list.length} найкращі актуальні вакансії:`
          : `Здравствуйте${firstName ? `, ${firstName}` : ''}! Получила вашу анкету и подобрала ${list.length} лучшие актуальные вакансии:`;

    const footer =
      lang === 'pl'
        ? 'Proszę napisać numer oferty, która najbardziej Pani/Panu pasuje — omówimy szczegóły i termin przyjazdu!'
        : lang === 'ua'
          ? 'Напишіть, будь ласка, номер вакансії, яка вам найбільше підходить — обговоримо деталі та дату заїзду!'
          : 'Напишите, пожалуйста, номер вакансии, которая вам больше всего подходит — обсудим детали и дату заезда!';

    const blocks = list.map((v, idx) => {
      const vTitle = pickLocalized(v.title, lang);
      const vSalary = pickLocalized(v.salary, lang);
      const vCity = cities.find((c) => c.id === v.cityId);
      const vCountry = getCountryByCode(getCityCountryCode(vCity));
      const cityName = vCity ? pickLocalized(vCity.name, lang) : pickLocalized(vCountry.name, lang);
      const num = activeNumberMap[v.id];
      const directUrl = buildVacancyDirectUrl(v.id);
      const arrivalPart = v.nextArrivalDate ? formatDayMonth(v.nextArrivalDate, lang) : '';
      const spotsPart =
        typeof v.spotsLeft === 'number' && v.spotsLeft > 0
          ? formatSpotsLeft(v.spotsLeft, lang)
          : '';
      const hasHousing = v.tags.includes('housing');
      const housingLine = hasHousing
        ? lang === 'pl'
          ? '🏠 Zakwaterowanie zapewnione'
          : lang === 'ua'
            ? '🏠 Житло надається'
            : '🏠 Жильё предоставляется'
        : '';
      const arrivalLabel =
        lang === 'pl' ? 'Przyjazd' : lang === 'ua' ? 'Заїзд' : 'Заезд';
      const arrivalCombined = [arrivalPart ? `${arrivalLabel}: ${arrivalPart}` : '', spotsPart]
        .filter(Boolean)
        .join(' · ');
      const sanepidLine = v.requiresSanepid
        ? lang === 'pl'
          ? '🩺 Wymagany sanepid (pomagamy wyrobić)'
          : lang === 'ua'
            ? '🩺 Потрібна санкнижка (допомагаємо оформити)'
            : '🩺 Нужна санкнижка (помогаем оформить)'
        : '';
      const linkLabel = lang === 'pl' ? 'Szczegóły' : lang === 'ua' ? 'Деталі' : 'Подробнее';

      return [
        `${idx + 1}) ${num ? `№${num} · ` : ''}${vTitle}`,
        `📍 ${vCountry.flag} ${cityName}`,
        `💰 ${vSalary}`,
        housingLine,
        arrivalCombined ? `📅 ${arrivalCombined}` : '',
        sanepidLine,
        `🔗 ${linkLabel}: ${directUrl}`,
      ]
        .filter(Boolean)
        .join('\n');
    });

    return [header, '', ...blocks.flatMap((b) => [b, '']), footer].join('\n');
  };

  const copyTextReliable = async (text: string) => {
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
  };

  const handleCopyBundle = async (toastOverride?: string) => {
    if (!candidate || selectedVacanciesList.length === 0) return;
    const text = buildBundleMessage(candidate, selectedVacanciesList);
    await copyTextReliable(text);
    markVacanciesAsOffered(selectedVacanciesList.map((sv) => sv.id));
    setCopiedBundle(true);
    onShowToast(toastOverride || ui.bundleCopied);
    window.setTimeout(() => setCopiedBundle(false), 2200);
  };

  const candSphereLabels = useMemo(() => {
    if (!candidate) return [] as string[];
    const names = candidateSphereIds
      .map((id) => {
        const obj = categories.find((c) => c.id === id);
        return obj ? pickLocalized(obj.name, lang) : '';
      })
      .filter(Boolean);
    if (candidate.customSphere) names.push(candidate.customSphere);
    return names;
  }, [candidate, candidateSphereIds, categories, lang]);

  return (
    <AnimatePresence>
      {candidate && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#2E1065]/45 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.97 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="glass-panel-strong relative z-10 flex h-[94dvh] max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl sm:h-auto sm:max-h-[92dvh] sm:rounded-3xl"
          >
            {/* Compact Sticky Header */}
            <div className="shrink-0 border-b border-purple-200/80 px-4 py-3 sm:px-6 sm:py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#7E22CE] sm:text-xs">
                    <Sparkles className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                    <span className="truncate">{ui.title}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-baseline gap-2">
                    <h2 className="truncate text-base font-extrabold text-[#2E1065] sm:text-lg">
                      {candidate.fullName}
                    </h2>
                    {candidate.age !== null && (
                      <span className="rounded-md border border-amber-900/15 bg-[#FAF0D7] px-2 py-0.5 font-mono text-xs font-extrabold text-[#5B3E82] tabular-nums">
                        {candidate.age} {candidate.age < 26 ? '· PIT-0' : ''}
                      </span>
                    )}
                    {isEligibleStudentUnder26(candidate) && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-400 bg-emerald-50 px-2 py-0.5 text-xs font-extrabold text-emerald-900">
                        <GraduationCap className="h-3.5 w-3.5" />
                        <span>{formatStudentStatusBadge(candidate, lang)}</span>
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={dict.vacancy.close}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82] hover:bg-[#F3E8FF]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Unified Scrollable Body: Candidate Brief + Collapsible Filters + Matching Vacancies List */}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y">
              {/* Quick Candidate Profile Chips */}
              <div className="border-b border-purple-200/60 px-4 py-2.5 sm:px-6 sm:py-3">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                  {candidate.applicantType && (
                    <span className="rounded-lg border border-purple-400/70 bg-[#F3E8FF] px-2 py-0.5 text-[#6B21A8]">
                      👤 {ui.applicantTypes[candidate.applicantType]}
                    </span>
                  )}
                  {candidate.citizenship && (
                    <span className="rounded-lg border border-purple-400/70 bg-[#F3E8FF] px-2 py-0.5 text-[#6B21A8]">
                      {formatCandidateCitizenship(
                        candidate.citizenship,
                        candidate.citizenshipOther,
                        lang
                      )}
                    </span>
                  )}
                  <span className="rounded-lg border border-amber-900/20 bg-[#FAF0D7] px-2 py-0.5 text-[#3B1F60]">
                    📄 {formatCandidateDocuments(candidate, lang, dict.documentStatuses, true)}
                  </span>
                  {candidate.currentLocation && (
                    <span className="rounded-lg border border-amber-500/45 bg-amber-100/80 px-2 py-0.5 text-amber-950">
                      📍 {ui.locations[candidate.currentLocation]}
                    </span>
                  )}
                  {candidate.startUrgency && (
                    <span className="rounded-lg border border-emerald-400/70 bg-emerald-50 px-2 py-0.5 text-emerald-900">
                      ⚡ {ui.urgencies[candidate.startUrgency]}
                    </span>
                  )}
                  {candidate.relocationReadiness && (
                    <span className="rounded-lg border border-amber-900/20 bg-[#FAF0D7] px-2 py-0.5 text-[#3B1F60]">
                      🧳 {ui.relocations[candidate.relocationReadiness]}
                      {candidate.relocationReadiness === 'eu_wide' &&
                      candidate.preferredCountries?.length
                        ? `: ${candidate.preferredCountries
                            .map((code) => getCountryByCode(code).flag)
                            .join(' ')}`
                        : ''}
                    </span>
                  )}
                  {candSphereLabels.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-lg border border-purple-300/80 bg-[#F3E8FF] px-2 py-0.5 text-[#6B21A8]">
                      <Briefcase className="h-3 w-3" />
                      <span>{candSphereLabels.join(', ')}</span>
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 ${
                      candidate.sanepid === 'has'
                        ? 'border-emerald-400 bg-emerald-50 text-emerald-900'
                        : candidate.sanepid === 'willing'
                          ? 'border-amber-400 bg-amber-100 text-amber-950'
                          : 'border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82]'
                    }`}
                  >
                    <Stethoscope className="h-3 w-3" />
                    <span>Sanepid: {dict.sanepidStatuses[candidate.sanepid]}</span>
                  </span>
                  {candidate.currentCity && (
                    <span className="inline-flex items-center gap-1 rounded-lg border border-amber-900/20 bg-[#FAF0D7] px-2 py-0.5 text-[#2E1065]">
                      <MapPin className="h-3 w-3 text-[#7E22CE]" />
                      <span>{candidate.currentCity}</span>
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 rounded-lg border border-amber-900/20 bg-[#FAF0D7] px-2 py-0.5 text-[#5B3E82]">
                    <Home className="h-3 w-3" />
                    <span>
                      {candidate.needsHousing
                        ? dict.admin.candidatesTab.housingNeeded
                        : dict.admin.candidatesTab.housingNotNeeded}
                    </span>
                  </span>
                  <span className="rounded-lg border border-amber-900/15 bg-[#FAF0D7] px-2 py-0.5 text-[#5B3E82]">
                    🗣️ PL: {dict.polishLevels[candidate.polishLevel]}
                  </span>
                  {candidate.driverCategories.length > 0 && (
                    <span className="rounded-lg border border-purple-300 bg-[#F3E8FF] px-2 py-0.5 text-[#6B21A8]">
                      🚗 {candidate.driverCategories.join(', ')}
                    </span>
                  )}
                  {candidate.nightShiftsOk === false && (
                    <span className="rounded-lg border border-amber-500/50 bg-amber-50 px-2 py-0.5 text-amber-950">
                      ☀️ {ui.noNights}
                    </span>
                  )}
                  {candidate.preferredHours && candidate.preferredHours !== 'any' && (
                    <span className="rounded-lg border border-amber-900/15 bg-[#FAF0D7] px-2 py-0.5 text-[#5B3E82]">
                      ⏱️ {ui.hours[candidate.preferredHours]}
                    </span>
                  )}
                  {candidate.coldEnvironmentOk === false && (
                    <span className="rounded-lg border border-amber-500/50 bg-amber-50 px-2 py-0.5 text-amber-950">
                      🔥 {ui.noCold}
                    </span>
                  )}
                </div>
              </div>

              {/* 3 Core Filters (collapsible on mobile so vacancies appear immediately on screen) */}
              <div className="border-b border-amber-900/15 bg-[#EFE1B8]/70 px-4 py-3 sm:px-6 sm:py-3.5">
                {/* Mobile Compact Row: Always-visible City Filter + Filters Toggle + Count */}
                <div className="flex items-center gap-2 sm:hidden">
                  <button
                    type="button"
                    onClick={() => setMobileFiltersOpen((prev) => !prev)}
                    className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl border border-purple-300 bg-[#FAF0D7] px-2.5 py-1.5 text-xs font-extrabold text-[#4C1D95] active:scale-[0.98]"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5 text-[#9333EA]" />
                    <span>
                      {lang === 'pl' ? 'Filtry' : lang === 'ua' ? 'Фільтри' : 'Фильтры'}
                    </span>
                    {(selectedCategory || selectedCitizenship || hideIncompatible || hideOffered) && (
                      <span className="rounded-md bg-[#9333EA] px-1 py-0.2 font-mono text-[10px] text-white">
                        •
                      </span>
                    )}
                    {mobileFiltersOpen ? (
                      <ChevronUp className="h-3.5 w-3.5 text-[#7E22CE]" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 text-[#7E22CE]" />
                    )}
                  </button>

                  <select
                    aria-label={lang === 'pl' ? 'Filtr miasta' : lang === 'ua' ? 'Фільтр за містом' : 'Фильтр по городу'}
                    value={cityMode}
                    onChange={(e) => setCityMode(e.target.value)}
                    className={`min-h-[36px] min-w-0 flex-1 rounded-xl border px-2.5 py-1.5 text-xs font-extrabold focus:border-[#9333EA] focus:outline-none ${
                      cityMode !== '__candidate_first__' && cityMode !== '__sort_city_asc__'
                        ? 'border-[#9333EA] bg-[#9333EA] text-white'
                        : 'border-purple-300 bg-[#FAF0D7] text-[#2E1065]'
                    }`}
                  >
                    <option value="__candidate_first__" className="bg-white text-[#2E1065]">
                      📍 {lang === 'pl' ? 'Wszystkie miasta' : lang === 'ua' ? 'Усі міста' : 'Все города'} ({activeVacancies.length})
                    </option>
                    <option value="__sort_city_asc__" className="bg-white text-[#2E1065]">
                      🔤 {ui.citySortAsc}
                    </option>
                    {activeCityOptions.map((c) => {
                      const cInfo = getCountryByCode(getCityCountryCode(c));
                      const star = candidateCityIdSet.has(c.id) ? '★ ' : '';
                      return (
                        <option key={c.id} value={c.id} className="bg-white text-[#2E1065]">
                          {star}
                          {cInfo.flag} {pickLocalized(c.name, lang)} ({cityCounts[c.id] || 0})
                        </option>
                      );
                    })}
                  </select>

                  <span className="shrink-0 font-mono text-xs font-extrabold text-[#6B21A8] tabular-nums">
                    {rankedEntries.length}
                  </span>
                </div>

                <div className={`${mobileFiltersOpen ? 'mt-3 block' : 'hidden'} space-y-3 sm:mt-0 sm:block`}>
                  {/* 1. Sphere buttons */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedCategory('')}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                        selectedCategory === ''
                          ? 'border-[#9333EA] bg-[#9333EA] text-white'
                          : 'border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82] hover:bg-[#F3E8FF]'
                      }`}
                    >
                      {ui.allSpheres} ({activeVacancies.length})
                    </button>
                {categories.map((cat) => {
                  const cnt = categoryCounts[cat.id] || 0;
                  const active = selectedCategory === cat.id;
                  const isCandSphere = candidateSphereIds.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategory(active ? '' : cat.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                        active
                          ? 'border-[#9333EA] bg-[#9333EA] text-white'
                          : isCandSphere
                            ? 'border-[#9333EA]/70 bg-[#F3E8FF] text-[#6B21A8]'
                            : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:border-[#C084FC] hover:bg-[#F3E8FF]'
                      }`}
                    >
                      <span>
                        {isCandSphere ? '★ ' : ''}
                        {pickLocalized(cat.name, lang)}
                      </span>
                      <span
                        className={`rounded-md px-1.5 font-mono text-[10px] tabular-nums ${
                          active ? 'bg-white/20 text-white' : 'bg-purple-100 text-[#6B21A8]'
                        }`}
                      >
                        {cnt}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* 1b. Citizenship filter buttons */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] font-extrabold text-[#5B3E82]">
                  {lang === 'pl'
                    ? 'Obywatelstwo:'
                    : lang === 'ua'
                      ? 'Громадянство:'
                      : 'Гражданство:'}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedCitizenship('')}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                    selectedCitizenship === ''
                      ? 'border-[#9333EA] bg-[#9333EA] text-white'
                      : 'border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82] hover:bg-[#F3E8FF]'
                  }`}
                >
                  {lang === 'pl' ? 'Wszystkie' : lang === 'ua' ? 'Усі країни' : 'Все страны'}
                </button>
                {CITIZENSHIP_OPTIONS.map((opt) => {
                  const active = selectedCitizenship === opt.code;
                  const isCandCit = candidate.citizenship === opt.code;
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => setSelectedCitizenship(active ? '' : opt.code)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                        active
                          ? 'border-[#9333EA] bg-[#9333EA] text-white'
                          : isCandCit
                            ? 'border-[#9333EA]/70 bg-[#F3E8FF] text-[#6B21A8]'
                            : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:border-[#C084FC] hover:bg-[#F3E8FF]'
                      }`}
                    >
                      {isCandCit ? '★ ' : ''}
                      {opt.flag} {opt.label[lang]}
                    </button>
                  );
                })}
              </div>

              {/* 1c. Dedicated City filter row (dropdown + 1-click chips with counts) */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-extrabold text-[#5B3E82]">
                  <MapPin className="h-3.5 w-3.5 text-[#9333EA]" />
                  <span>{lang === 'pl' ? 'Miasto:' : lang === 'ua' ? 'Місто:' : 'Город:'}</span>
                </span>

                <div className="inline-flex items-center gap-1">
                  <select
                    aria-label={lang === 'pl' ? 'Wybierz miasto' : lang === 'ua' ? 'Вибрати місто' : 'Выбрать город'}
                    value={cityMode}
                    onChange={(e) => setCityMode(e.target.value)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-extrabold focus:border-[#9333EA] focus:outline-none ${
                      cityMode !== '__candidate_first__' && cityMode !== '__sort_city_asc__'
                        ? 'border-[#9333EA] bg-[#9333EA] text-white'
                        : 'border-amber-900/20 bg-[#FAF0D7] text-[#2E1065]'
                    }`}
                  >
                    <option value="__candidate_first__" className="bg-white text-[#2E1065]">
                      📍 {ui.cityCandidateFirst}
                      {candidate.currentCity ? ` (${candidate.currentCity})` : ''}
                    </option>
                    <option value="__sort_city_asc__" className="bg-white text-[#2E1065]">
                      🔤 {ui.citySortAsc}
                    </option>
                    {activeCityOptions.map((c) => {
                      const cInfo = getCountryByCode(getCityCountryCode(c));
                      const star = candidateCityIdSet.has(c.id) ? '★ ' : '';
                      return (
                        <option key={c.id} value={c.id} className="bg-white text-[#2E1065]">
                          {star}
                          {cInfo.flag} {pickLocalized(c.name, lang)} ({cityCounts[c.id] || 0})
                        </option>
                      );
                    })}
                  </select>
                  {cityMode !== '__candidate_first__' && (
                    <button
                      type="button"
                      onClick={() => setCityMode('__candidate_first__')}
                      aria-label={lang === 'pl' ? 'Resetuj miasto' : lang === 'ua' ? 'Скинути місто' : 'Сбросить город'}
                      className="inline-flex h-6 w-6 items-center justify-center rounded-lg border border-purple-300 bg-white/90 text-[#7E22CE] hover:bg-[#F3E8FF]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>

                {quickCityChips.map((c) => {
                  const active = cityMode === c.id;
                  const isCandCity = candidateCityIdSet.has(c.id);
                  const cInfo = getCountryByCode(getCityCountryCode(c));
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCityMode(active ? '__candidate_first__' : c.id)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                        active
                          ? 'border-[#9333EA] bg-[#9333EA] text-white'
                          : isCandCity
                            ? 'border-[#9333EA]/70 bg-[#F3E8FF] text-[#6B21A8]'
                            : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:border-[#C084FC] hover:bg-[#F3E8FF]'
                      }`}
                    >
                      <span>
                        {isCandCity ? '★ ' : ''}
                        {cInfo.flag} {pickLocalized(c.name, lang)}
                      </span>
                      <span
                        className={`rounded px-1 font-mono text-[10px] tabular-nums ${
                          active ? 'bg-white/20 text-white' : 'bg-purple-100 text-[#6B21A8]'
                        }`}
                      >
                        {cityCounts[c.id] || 0}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* 2. Sanepid priority + sort + hide incompatible toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-xl border border-amber-900/20 bg-[#FAF0D7] p-1">
                    <button
                      type="button"
                      onClick={() => setSanepidMode('sanepid_first')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors whitespace-nowrap ${
                        sanepidMode === 'sanepid_first'
                          ? 'bg-emerald-700 text-white shadow-xs'
                          : 'text-[#5B3E82] hover:text-[#2E1065]'
                      }`}
                    >
                      <Stethoscope className="h-3.5 w-3.5" />
                      <span>{ui.sanepidFirst}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSanepidMode('no_sanepid_first')}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                        sanepidMode === 'no_sanepid_first'
                          ? 'bg-[#9333EA] text-white shadow-xs'
                          : 'text-[#5B3E82] hover:text-[#2E1065]'
                      }`}
                    >
                      {ui.noSanepidFirst}
                    </button>
                  </div>
                  <span className="hidden text-[11px] font-semibold text-[#6B4C8A] xl:inline">
                    {ui.sanepidHint}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Quick Sort Selector: Match % / Highest Rate / Nearest Arrival */}
                  <select
                    value={matchSortMode}
                    onChange={(e) => setMatchSortMode(e.target.value as MatchSortMode)}
                    className="rounded-xl border border-purple-300 bg-[#F3E8FF] px-3 py-2 text-xs font-extrabold text-[#4C1D95] focus:border-[#9333EA] focus:outline-none"
                  >
                    <option value="match">
                      {lang === 'pl'
                        ? '✨ Najlepsze dopasowanie (%)'
                        : lang === 'ua'
                          ? '✨ За співпадінням (%)'
                          : '✨ По совпадению (%)'}
                    </option>
                    <option value="highest_rate">
                      {lang === 'pl'
                        ? '💰 Najwyższa stawka'
                        : lang === 'ua'
                          ? '💰 Спочатку вища ставка'
                          : '💰 Сначала выше ставка'}
                    </option>
                    <option value="nearest_arrival">
                      {lang === 'pl'
                        ? '📅 Najbliższy przyjazd'
                        : lang === 'ua'
                          ? '📅 Найближчий заїзд'
                          : '📅 Ближайший заезд'}
                    </option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setHideIncompatible((v) => !v)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                      hideIncompatible
                        ? 'border-[#9333EA] bg-[#9333EA] text-white'
                        : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:bg-[#F3E8FF]'
                    }`}
                  >
                    {ui.hideIncompatible}
                  </button>

                  {offeredVacancyIdSet.size > 0 && (
                    <button
                      type="button"
                      onClick={() => setHideOffered((v) => !v)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                        hideOffered
                          ? 'border-[#9333EA] bg-[#9333EA] text-white'
                          : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:bg-[#F3E8FF]'
                      }`}
                    >
                      {lang === 'pl'
                        ? `Ukryj proponowane (${offeredVacancyIdSet.size})`
                        : lang === 'ua'
                          ? `Сховати запропоновані (${offeredVacancyIdSet.size})`
                          : `Скрыть предложенные (${offeredVacancyIdSet.size})`}
                    </button>
                  )}

                  <span className="hidden font-mono text-xs font-bold text-[#6B21A8] tabular-nums sm:inline">
                    {ui.foundLabel}: {rankedEntries.length}
                  </span>
                </div>
              </div>
              </div>
              </div>

              {/* Matching Vacancies List */}
              <div className="space-y-3 p-4 sm:p-6">
              {rankedEntries.length === 0 ? (
                <div className="rounded-2xl border border-amber-900/15 bg-[#FAF0D7]/95 px-6 py-10 text-center">
                  <Briefcase className="mx-auto h-9 w-9 text-[#9333EA]/50" />
                  <p className="mt-3 text-sm font-extrabold text-[#2E1065]">{ui.empty}</p>
                  {(selectedCategory ||
                    selectedCitizenship ||
                    hideIncompatible ||
                    hideOffered ||
                    cityMode !== '__candidate_first__') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory('');
                        setSelectedCitizenship('');
                        setCityMode('__candidate_first__');
                        setHideIncompatible(false);
                        setHideOffered(false);
                      }}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#9333EA] px-4 py-2 text-xs font-bold text-white hover:bg-[#7E22CE]"
                    >
                      {ui.showAllSpheres}
                    </button>
                  )}
                </div>
              ) : (
                rankedEntries.map(({ vacancy: v, evalResult }) => {
                  const vCity = cities.find((c) => c.id === v.cityId);
                  const vCountry = getCountryByCode(getCityCountryCode(vCity));
                  const vCat = categories.find((c) => c.id === v.categoryId);
                  const pNote = vacancyNotes[v.id];
                  const activeNum = activeNumberMap[v.id];

                  const offerText = buildOfferMessage(candidate, v);
                  const waBase = buildWhatsAppLink(candidate.phone);
                  const waHref = waBase
                    ? `${waBase}?text=${encodeURIComponent(offerText)}`
                    : '';
                  const tgHref = buildTelegramLink(
                    candidate.telegramUsername,
                    candidate.phone
                  );

                  const arrivalSummary = [
                    v.nextArrivalDate
                      ? `${lang === 'pl' ? 'Przyjazd' : lang === 'ua' ? 'Заїзд' : 'Заезд'} ${formatDayMonth(v.nextArrivalDate, lang)}`
                      : '',
                    typeof v.spotsLeft === 'number' && v.spotsLeft > 0
                      ? formatSpotsLeft(v.spotsLeft, lang)
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  const isSelected = selectedVacancyIds.includes(v.id);
                  const isAlreadyOffered = offeredVacancyIdSet.has(v.id);
                  const matchBadgeStyle =
                    evalResult.matchPercent >= 80
                      ? 'border-emerald-400 bg-emerald-600 text-white'
                      : evalResult.matchPercent >= 60
                        ? 'border-amber-400 bg-amber-100 text-amber-950'
                        : 'border-rose-300 bg-rose-100 text-rose-900';

                  return (
                    <div
                      key={v.id}
                      className={`rounded-2xl border p-4 shadow-xs transition-colors ${
                        isSelected
                          ? 'border-[#9333EA] bg-[#F3E8FF]/65 ring-2 ring-[#9333EA]/25'
                          : evalResult.hasHardConflict
                            ? 'border-amber-500/45 bg-[#FAF0D7]/80 opacity-90'
                            : isAlreadyOffered
                              ? 'border-purple-300/75 bg-[#F3E8FF]/35'
                              : 'border-amber-900/15 bg-[#FAF0D7]/95 hover:border-[#C084FC]'
                      }`}
                    >
                      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {/* Color-coded Match Percentage Badge */}
                            <span
                              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 font-mono text-[11px] font-black tabular-nums ${matchBadgeStyle}`}
                            >
                              <span>{evalResult.matchPercent}%</span>
                              <span className="font-sans text-[10px] font-bold">
                                {lang === 'pl'
                                  ? 'zgodności'
                                  : lang === 'ua'
                                    ? 'збіг'
                                    : 'совпадение'}
                              </span>
                            </span>

                            <button
                              type="button"
                              onClick={() => toggleSelectVacancy(v.id)}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-extrabold transition-colors whitespace-nowrap ${
                                isSelected
                                  ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                  : 'border-purple-300 bg-white/80 text-[#6B21A8] hover:border-[#9333EA] hover:bg-[#F3E8FF]'
                              }`}
                            >
                              {isSelected ? (
                                <CheckSquare className="h-3.5 w-3.5 shrink-0" />
                              ) : (
                                <Square className="h-3.5 w-3.5 shrink-0" />
                              )}
                              <span>{isSelected ? ui.inBundle : ui.addToBundle}</span>
                            </button>

                            {isAlreadyOffered && (
                              <span className="inline-flex items-center gap-1 rounded-md border border-purple-400 bg-[#EDE9FE] px-2 py-0.5 text-[11px] font-extrabold text-[#5B21B6]">
                                <CheckCircle2 className="h-3 w-3 shrink-0" />
                                <span>
                                  {lang === 'pl'
                                    ? 'Już proponowano'
                                    : lang === 'ua'
                                      ? 'Вже пропонували'
                                      : 'Уже предлагали'}
                                </span>
                              </span>
                            )}

                            {activeNum !== undefined && (
                              <span className="rounded-md border border-purple-300 bg-[#F3E8FF] px-2 py-0.5 font-mono text-[11px] font-extrabold text-[#6B21A8] tabular-nums">
                                № {activeNum}
                              </span>
                            )}

                            {/* Sanepid badge */}
                            {v.requiresSanepid ? (
                              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-400/80 bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-emerald-900">
                                <Stethoscope className="h-3 w-3 shrink-0" />
                                <span>
                                  {candidate.sanepid === 'has'
                                    ? ui.sanepidRequired
                                    : ui.sanepidCanMake}
                                </span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-md border border-amber-900/15 bg-[#EFE1B8]/80 px-2 py-0.5 text-[11px] font-bold text-[#5B3E82]">
                                {ui.sanepidNotRequired}
                              </span>
                            )}

                            {/* Confidential internal factory badge */}
                            {pNote?.factoryName && (
                              <span className="inline-flex items-center gap-1 rounded-md border border-amber-600/40 bg-amber-100/90 px-2 py-0.5 text-[11px] font-extrabold text-amber-950">
                                <Lock className="h-3 w-3 shrink-0" />
                                <span>{pNote.factoryName}</span>
                              </span>
                            )}

                            {/* All paired match & warning badges */}
                            {evalResult.badges.map((b, idx) => (
                              <span
                                key={`${v.id}-b-${idx}`}
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-extrabold ${
                                  b.tone === 'warning'
                                    ? 'border-rose-300 bg-rose-50 text-rose-900'
                                    : 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                }`}
                              >
                                {b.tone === 'warning' && (
                                  <AlertTriangle className="h-3 w-3 shrink-0" />
                                )}
                                <span>{b.label}</span>
                              </span>
                            ))}
                          </div>

                          <h3 className="mt-1.5 text-base font-extrabold text-[#2E1065]">
                            {pickLocalized(v.title, lang)}
                          </h3>

                          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-[#5B3E82]">
                            <span className="text-[#7E22CE]">
                              {vCountry.flag}{' '}
                              {vCity
                                ? pickLocalized(vCity.name, lang)
                                : pickLocalized(vCountry.name, lang)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{vCat ? pickLocalized(vCat.name, lang) : '—'}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono font-extrabold text-[#9333EA] tabular-nums">
                              {pickLocalized(v.salary, lang)}
                            </span>
                            {arrivalSummary && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1 font-bold text-amber-950">
                                  <Calendar className="h-3 w-3" />
                                  <span>{arrivalSummary}</span>
                                </span>
                              </>
                            )}
                          </div>

                          <p className="mt-1.5 line-clamp-2 text-xs font-medium text-[#4A2B73]">
                            {pickLocalized(v.shortDescription, lang)}
                          </p>
                        </div>

                        {/* Quick Send Actions */}
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0 sm:flex-col sm:items-stretch">
                          <div className="flex items-center gap-1.5">
                            {waHref && (
                              <a
                                href={waHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => markVacanciesAsOffered([v.id])}
                                className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#166534] px-3 py-1.5 text-xs font-bold text-white hover:opacity-90 whitespace-nowrap"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                <span>{ui.sendWa}</span>
                              </a>
                            )}
                            {tgHref && (
                              <a
                                href={tgHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => markVacanciesAsOffered([v.id])}
                                className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#7E22CE] px-3 py-1.5 text-xs font-bold text-white hover:opacity-90 whitespace-nowrap"
                              >
                                <Send className="h-3.5 w-3.5" />
                                <span>{ui.openTg}</span>
                              </a>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => handleCopyOffer(candidate, v)}
                            className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-purple-300 bg-[#F3E8FF] px-3 py-1.5 text-xs font-extrabold text-[#6B21A8] transition-colors hover:border-[#9333EA] hover:bg-[#E9D5FF] whitespace-nowrap"
                          >
                            {copiedVacancyId === v.id ? (
                              <Check className="h-3.5 w-3.5 text-emerald-700" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            <span>{ui.copyOffer}</span>
                          </button>

                          {onUpdateCandidate && (
                            <button
                              type="button"
                              onClick={() => toggleVacancyOffered(v.id)}
                              className={`inline-flex min-h-[32px] items-center justify-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                                isAlreadyOffered
                                  ? 'border-purple-400 bg-[#EDE9FE] text-[#5B21B6] hover:bg-rose-50 hover:text-rose-800'
                                  : 'border-amber-900/20 bg-white/80 text-[#5B3E82] hover:border-purple-300 hover:bg-[#F3E8FF]'
                              }`}
                            >
                              <CheckCircle2 className="h-3 w-3 shrink-0" />
                              <span>
                                {isAlreadyOffered
                                  ? lang === 'pl'
                                    ? 'Proponowano ✓'
                                    : lang === 'ua'
                                      ? 'Запропоновано ✓'
                                      : 'Предлагали ✓'
                                  : lang === 'pl'
                                    ? 'Oznacz jako wysłaną'
                                    : lang === 'ua'
                                      ? 'Позначити запропонованою'
                                      : 'Отметить предложенной'}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              </div>
            </div>

            {/* Sticky Multi-Vacancy Shortlist Bundle Action Bar */}
            {selectedVacanciesList.length > 0 && (() => {
              const bundleText = buildBundleMessage(candidate, selectedVacanciesList);
              const waBase = buildWhatsAppLink(candidate.phone);
              const waBundleHref = waBase
                ? `${waBase}?text=${encodeURIComponent(bundleText)}`
                : '';
              const tgBundleHref = buildTelegramLink(
                candidate.telegramUsername,
                candidate.phone
              );
              const viberBundleHref = buildViberLink(candidate.phone);

              return (
                <div className="shrink-0 border-t-2 border-[#9333EA]/40 bg-[#EFE1B8] px-5 py-3.5 shadow-[0_-8px_24px_rgba(46,16,101,0.12)]">
                  {showBundlePreview && (
                    <div className="mb-3 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-xl border border-amber-900/20 bg-[#FAF0D7] p-3 font-mono text-[11px] font-medium text-[#2E1065]">
                      {bundleText}
                    </div>
                  )}

                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#9333EA] px-2.5 py-1 text-xs font-extrabold text-white">
                        <CheckSquare className="h-3.5 w-3.5" />
                        <span>
                          {ui.bundleSelected}: {selectedVacanciesList.length}
                        </span>
                      </span>
                      <div className="flex flex-wrap items-center gap-1">
                        {selectedVacanciesList.map((sv) => (
                          <button
                            key={sv.id}
                            type="button"
                            onClick={() => toggleSelectVacancy(sv.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-purple-300 bg-[#FAF0D7] px-2 py-0.5 font-mono text-[11px] font-extrabold text-[#6B21A8] hover:bg-rose-50 hover:text-rose-800"
                            title={pickLocalized(sv.title, lang)}
                          >
                            <span>№{activeNumberMap[sv.id] ?? '•'}</span>
                            <X className="h-3 w-3" />
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowBundlePreview((v) => !v)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-900/20 bg-[#FAF0D7] px-2 py-1 text-[11px] font-bold text-[#5B3E82] hover:bg-[#F3E8FF]"
                      >
                        <Eye className="h-3 w-3" />
                        <span>{ui.bundlePreview}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedVacancyIds([]);
                          setShowBundlePreview(false);
                        }}
                        className="text-[11px] font-bold text-[#6B4C8A] underline-offset-2 hover:text-rose-700 hover:underline"
                      >
                        {ui.bundleClear}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopyBundle()}
                        className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-[#2E1065] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-xs hover:bg-[#4C1D95] whitespace-nowrap"
                      >
                        {copiedBundle ? (
                          <Check className="h-3.5 w-3.5 text-emerald-300" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{ui.bundleCopy}</span>
                      </button>

                      {waBundleHref && (
                        <a
                          href={waBundleHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() =>
                            markVacanciesAsOffered(selectedVacanciesList.map((sv) => sv.id))
                          }
                          className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-[#166534] px-3 py-1.5 text-xs font-extrabold text-white shadow-xs hover:opacity-90 whitespace-nowrap"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span>{ui.sendWa}</span>
                        </a>
                      )}

                      {tgBundleHref && (
                        <a
                          href={tgBundleHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => void handleCopyBundle(ui.bundleCopiedOpen)}
                          className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-[#7E22CE] px-3 py-1.5 text-xs font-extrabold text-white shadow-xs hover:opacity-90 whitespace-nowrap"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>{ui.openTg}</span>
                        </a>
                      )}

                      {viberBundleHref && (
                        <a
                          href={viberBundleHref}
                          onClick={() => void handleCopyBundle(ui.bundleCopiedOpen)}
                          className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-purple-400 bg-[#6B21A8] px-3 py-1.5 text-xs font-extrabold text-white shadow-xs hover:opacity-90 whitespace-nowrap"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span>{ui.sendViber}</span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
