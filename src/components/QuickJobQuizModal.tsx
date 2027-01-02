import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  Check,
  MapPin,
  Plane,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { pickLocalized } from '../i18n/translations';
import { getCityCountryCode, getCountryByCode } from '../services/storageService';
import {
  ApplicantType,
  CandidateLocation,
  Category,
  CitizenshipCode,
  City,
  Language,
  PolishLevel,
  StartUrgency,
  Vacancy,
  VacancyPolishRequirement,
} from '../types';
import { CITIZENSHIP_OPTIONS, checkCitizenshipCompatibility } from '../utils/citizenship';
import { formatDayMonth, formatSpotsLeft } from '../utils/dateUtils';

export interface QuizPrefill {
  applicantType: ApplicantType;
  citizenship: CitizenshipCode | '';
  currentLocation: CandidateLocation;
  startUrgency: StartUrgency;
  categoryIds: string[];
  cityIds: string[];
  cityNames: string[];
  nightShiftsOk: boolean;
  coldEnvironmentOk: boolean;
  needsHousing: boolean;
  polishLevel: PolishLevel;
}

interface QuickJobQuizModalProps {
  isOpen: boolean;
  activeVacancies: Vacancy[];
  cities: City[];
  categories: Category[];
  activeNumberMap: Record<string, number>;
  lang: Language;
  onClose: () => void;
  onOpenVacancyDetail: (vacancy: Vacancy) => void;
  onApplyWithPrefill: (vacancy: Vacancy | null, prefill: QuizPrefill) => void;
}

const POLISH_RANK: Record<PolishLevel | VacancyPolishRequirement, number> = {
  none: 0,
  basic: 1,
  conversational: 2,
  fluent: 3,
};

const COPY: Record<
  Language,
  {
    title: string;
    subtitle: string;
    stepOf: string;
    step1Title: string;
    housingQ: string;
    yes: string;
    no: string;
    step2Title: string;
    polishQ: string;
    polishOpts: Record<'none' | 'basic' | 'conversational', string>;
    step3Title: string;
    cityQ: string;
    cityHint: string;
    anyCity: string;
    showAllCitiesBtn: string;
    urgencyQ: string;
    step4Title: string;
    step4Hint: string;
    conditionsQ: string;
    nightYes: string;
    nightNo: string;
    coldYes: string;
    coldNo: string;
    back: string;
    next: string;
    showResults: string;
    resultsTitle: string;
    resultsSubtitle: string;
    matchLabel: string;
    details: string;
    applyBtn: string;
    generalApplyBtn: string;
    restart: string;
    emptyTitle: string;
    emptyDesc: string;
    applicants: Record<Exclude<ApplicantType, ''>, string>;
    locations: Record<CandidateLocation, string>;
    urgencies: Record<StartUrgency, string>;
  }
> = {
  ru: {
    title: 'Подбор работы за 30 секунд',
    subtitle: 'Без номера телефона — ответьте на 4 вопроса и сразу увидите лучшие варианты',
    stepOf: 'Шаг {step} из 4',
    step1Title: '1. Кто планирует ехать на работу?',
    housingQ: 'Нужно ли жильё от агентства?',
    yes: 'Да, нужно жильё',
    no: 'Нет, своё жильё',
    step2Title: '2. Ваше гражданство и язык',
    polishQ: 'Уровень польского языка',
    polishOpts: {
      none: 'Не знаю польский',
      basic: 'Базовый / понимаю',
      conversational: 'Разговорный',
    },
    step3Title: '3. Где вы сейчас, город работы и дата старта',
    cityQ: 'Желаемый город работы (можно несколько)',
    cityHint: 'Оставьте «Любой город», чтобы увидеть все подходящие варианты',
    anyCity: 'Любой город',
    showAllCitiesBtn: 'Показать по всем городам',
    urgencyQ: 'Когда готовы приступить к работе?',
    step4Title: '4. Какие сферы и условия подходят?',
    step4Hint: 'Можно выбрать несколько или пропустить, чтобы показать все сферы',
    conditionsQ: 'Условия работы',
    nightYes: 'Готов к ночным сменам',
    nightNo: 'Только дневные смены',
    coldYes: 'Прохладный цех (+4°C) подходит',
    coldNo: 'Только тёплое помещение',
    back: 'Назад',
    next: 'Далее',
    showResults: 'Показать подходящие вакансии',
    resultsTitle: 'Ваша персональная подборка',
    resultsSubtitle: 'При отклике все ваши ответы уже автоматически подставятся в анкету.',
    matchLabel: 'совпадение',
    details: 'Подробнее',
    applyBtn: 'Откликнуться',
    generalApplyBtn: 'Оставить анкету с этими ответами',
    restart: 'Пройти заново',
    emptyTitle: 'Точных совпадений на витрине сейчас нет',
    emptyDesc: 'Но у нас ежедневно появляются закрытые заезды от агентств — отправьте анкету с уже заполненными ответами, и рекрутер подберёт варианты лично.',
    applicants: {
      man: 'Мужчина',
      woman: 'Женщина',
      couple: 'Семейная пара',
      two_people: '2 человека вместе',
    },
    locations: {
      in_poland: 'Уже в Польше',
      in_eu: 'В другой стране ЕС',
      in_ukraine: 'В Украине / за границей',
    },
    urgencies: {
      asap: 'Срочно (1–3 дня)',
      '1_2_weeks': 'Через 1–2 недели',
      month: 'Через месяц',
      browsing: 'Пока присматриваюсь',
    },
  },
  ua: {
    title: 'Підбір роботи за 30 секунд',
    subtitle: 'Без номера телефону — дайте відповідь на 4 питання та одразу побачите найкращі варіанти',
    stepOf: 'Крок {step} із 4',
    step1Title: '1. Хто планує їхати на роботу?',
    housingQ: 'Чи потрібне житло від агентства?',
    yes: 'Так, потрібне житло',
    no: 'Ні, своє житло',
    step2Title: '2. Ваше громадянство та мова',
    polishQ: 'Рівень польської мови',
    polishOpts: {
      none: 'Не знаю польської',
      basic: 'Базовий / розумію',
      conversational: 'Розмовний',
    },
    step3Title: '3. Де ви зараз, місто роботи та дата старту',
    cityQ: 'Бажане місто роботи (можна кілька)',
    cityHint: 'Залиште «Будь-яке місто», щоб побачити всі підходящі варіанти',
    anyCity: 'Будь-яке місто',
    showAllCitiesBtn: 'Показати по всіх містах',
    urgencyQ: 'Коли готові стати до роботи?',
    step4Title: '4. Які сфери та умови підходять?',
    step4Hint: 'Можна обрати кілька або пропустити, щоб показати всі сфери',
    conditionsQ: 'Умови роботи',
    nightYes: 'Готовий до нічних змін',
    nightNo: 'Тільки денні зміни',
    coldYes: 'Прохолодний цех (+4°C) підходить',
    coldNo: 'Тільки тепле приміщення',
    back: 'Назад',
    next: 'Далі',
    showResults: 'Показати підходящі вакансії',
    resultsTitle: 'Ваша персональна добірка',
    resultsSubtitle: 'Під час відгуку всі ваші відповіді вже автоматично підставляться в анкету.',
    matchLabel: 'збіг',
    details: 'Детальніше',
    applyBtn: 'Відгукнутися',
    generalApplyBtn: 'Залишити анкету з цими відповідями',
    restart: 'Пройти заново',
    emptyTitle: 'Точних збігів на вітрині зараз немає',
    emptyDesc: 'Але у нас щодня з’являються закриті заїзди від агентств — надішліть анкету з уже заповненими відповідями, і рекрутер підбере варіанти особисто.',
    applicants: {
      man: 'Чоловік',
      woman: 'Жінка',
      couple: 'Сімейна пара',
      two_people: '2 людини разом',
    },
    locations: {
      in_poland: 'Вже у Польщі',
      in_eu: 'В іншій країні ЄС',
      in_ukraine: 'В Україні / за кордоном',
    },
    urgencies: {
      asap: 'Терміново (1–3 дні)',
      '1_2_weeks': 'Через 1–2 тижні',
      month: 'Через місяць',
      browsing: 'Поки приглядаюсь',
    },
  },
  pl: {
    title: 'Dopasuj pracę w 30 sekund',
    subtitle: 'Bez podawania numeru telefonu — odpowiedz na 4 pytania i zobacz najlepsze oferty',
    stepOf: 'Krok {step} z 4',
    step1Title: '1. Kto szuka pracy?',
    housingQ: 'Czy potrzebujesz zakwaterowania?',
    yes: 'Tak, z zakwaterowaniem',
    no: 'Nie, mam własne',
    step2Title: '2. Obywatelstwo i język polski',
    polishQ: 'Poziom języka polskiego',
    polishOpts: {
      none: 'Nie znam polskiego',
      basic: 'Podstawowy / rozumiem',
      conversational: 'Komunikatywny',
    },
    step3Title: '3. Gdzie jesteś teraz, miasto pracy i termin',
    cityQ: 'Preferowane miasto pracy (można kilka)',
    cityHint: 'Zostaw „Dowolne miasto”, aby zobaczyć wszystkie dopasowane oferty',
    anyCity: 'Dowolne miasto',
    showAllCitiesBtn: 'Pokaż wszystkie miasta',
    urgencyQ: 'Kiedy możesz zacząć pracę?',
    step4Title: '4. Jakie branże i warunki Ci pasują?',
    step4Hint: 'Możesz wybrać kilka lub pominąć, aby zobaczyć wszystkie branże',
    conditionsQ: 'Warunki pracy',
    nightYes: 'Mogą być zmiany nocne',
    nightNo: 'Tylko zmiany dzienne',
    coldYes: 'Chłodna hala (+4°C) OK',
    coldNo: 'Tylko ciepłe pomieszczenie',
    back: 'Wstecz',
    next: 'Dalej',
    showResults: 'Pokaż dopasowane oferty',
    resultsTitle: 'Twoje dopasowane oferty',
    resultsSubtitle: 'Podczas aplikacji wszystkie odpowiedzi automatycznie wypełnią formularz.',
    matchLabel: 'dopasowania',
    details: 'Szczegóły',
    applyBtn: 'Aplikuj',
    generalApplyBtn: 'Wyślij ankietę z tymi odpowiedziami',
    restart: 'Wypełnij ponownie',
    emptyTitle: 'Brak dokładnych dopasowań na liście',
    emptyDesc: 'Codziennie dostajemy nowe zlecenia — wyślij ankietę z uzupełnionymi odpowiedziami, a rekruter dobierze oferty indywidualnie.',
    applicants: {
      man: 'Mężczyzna',
      woman: 'Kobieta',
      couple: 'Para',
      two_people: '2 osoby razem',
    },
    locations: {
      in_poland: 'Już w Polsce',
      in_eu: 'W innym kraju UE',
      in_ukraine: 'Na Ukrainie / za granicą',
    },
    urgencies: {
      asap: 'Pilnie (1–3 dni)',
      '1_2_weeks': 'Za 1–2 tygodnie',
      month: 'Za miesiąc',
      browsing: 'Na razie sprawdzam',
    },
  },
};

export function QuickJobQuizModal({
  isOpen,
  activeVacancies,
  cities,
  categories,
  activeNumberMap,
  lang,
  onClose,
  onOpenVacancyDetail,
  onApplyWithPrefill,
}: QuickJobQuizModalProps) {
  const t = COPY[lang];
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [showConfetti, setShowConfetti] = useState(false);

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [applicantType, setApplicantType] = useState<ApplicantType>('man');
  const [needsHousing, setNeedsHousing] = useState(true);
  const [citizenship, setCitizenship] = useState<CitizenshipCode | ''>('UA');
  const [polishLevel, setPolishLevel] = useState<PolishLevel>('none');
  const [currentLocation, setCurrentLocation] = useState<CandidateLocation>('in_poland');
  const [selectedCityIds, setSelectedCityIds] = useState<string[]>([]);
  const [startUrgency, setStartUrgency] = useState<StartUrgency>('asap');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [nightShiftsOk, setNightShiftsOk] = useState(true);
  const [coldEnvironmentOk, setColdEnvironmentOk] = useState(true);

  const availableCities = useMemo(() => {
    const counts = new Map<string, number>();
    activeVacancies.forEach((v) => {
      counts.set(v.cityId, (counts.get(v.cityId) || 0) + 1);
    });
    return cities
      .filter((c) => (counts.get(c.id) || 0) > 0)
      .map((c) => ({
        city: c,
        count: counts.get(c.id) || 0,
      }))
      .sort((a, b) => b.count - a.count || pickLocalized(a.city.name, lang).localeCompare(pickLocalized(b.city.name, lang)));
  }, [activeVacancies, cities, lang]);

  const selectedCityNames = useMemo(
    () =>
      selectedCityIds
        .map((id) => cities.find((c) => c.id === id))
        .filter((c): c is City => Boolean(c))
        .map((c) => pickLocalized(c.name, lang)),
    [selectedCityIds, cities, lang]
  );

  const prefill: QuizPrefill = {
    applicantType,
    citizenship,
    currentLocation,
    startUrgency,
    categoryIds: selectedCategories,
    cityIds: selectedCityIds,
    cityNames: selectedCityNames,
    nightShiftsOk,
    coldEnvironmentOk,
    needsHousing,
    polishLevel,
  };

  const toggleCat = (id: string) => {
    setSelectedCategories((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleCity = (id: string) => {
    setSelectedCityIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleRestart = () => {
    setStep(1);
    setSelectedCategories([]);
    setSelectedCityIds([]);
  };

  const matchedVacancies = useMemo(() => {
    if (step !== 5) return [] as Array<{ vacancy: Vacancy; percent: number }>;

    const scored = activeVacancies
      .map((v) => {
        let score = 62;
        let hardBlock = false;

        // Audience check
        const isCouple = applicantType === 'couple' || applicantType === 'two_people';
        if (isCouple) {
          if (v.tags.includes('forCouples')) score += 16;
          else {
            score -= 38;
            hardBlock = true;
          }
        } else if (applicantType === 'man') {
          if (v.tags.includes('forMen') || v.tags.includes('forCouples')) score += 10;
          else if (v.tags.includes('forWomen')) hardBlock = true;
        } else if (applicantType === 'woman') {
          if (v.tags.includes('forWomen') || v.tags.includes('forCouples')) score += 10;
          else if (v.tags.includes('forMen')) hardBlock = true;
        }

        // Citizenship check
        const citCompat = checkCitizenshipCompatibility(citizenship, v.acceptedCitizenships);
        if (citCompat === 'exact') score += 14;
        else if (citCompat === 'mismatch') hardBlock = true;

        // Location check
        if (v.locationRequirement === 'in_poland_only' && currentLocation !== 'in_poland') {
          score -= 32;
          hardBlock = true;
        } else {
          score += 5;
        }

        // Housing check
        if (needsHousing) {
          if (v.tags.includes('housing')) score += 9;
          else score -= 24;
        }

        // City filter check
        if (selectedCityIds.length > 0) {
          if (selectedCityIds.includes(v.cityId)) {
            score += 10;
          } else {
            hardBlock = true;
          }
        }

        // Category check
        if (selectedCategories.length > 0) {
          if (selectedCategories.includes(v.categoryId)) score += 15;
          else score -= 12;
        }

        // Night shifts & cold hall
        if (!nightShiftsOk) {
          if (v.shiftType === 'day_only') score += 10;
          else score -= 22;
        }
        if (!coldEnvironmentOk && v.temperatureType === 'cool') {
          score -= 24;
        }

        // Polish level
        const reqPolish = v.polishRequirement || 'none';
        if (reqPolish !== 'none') {
          if (POLISH_RANK[polishLevel] >= POLISH_RANK[reqPolish]) score += 8;
          else score -= 22;
        } else {
          score += 4;
        }

        // Urgency bonus
        if (startUrgency === 'asap' && (v.tags.includes('urgent') || Boolean(v.nextArrivalDate))) {
          score += 5;
        }

        const clampedPercent = Math.max(48, Math.min(99, Math.round(score)));
        return { vacancy: v, percent: clampedPercent, hardBlock };
      })
      .filter((item) => !item.hardBlock && item.percent >= 55)
      .sort((a, b) => b.percent - a.percent)
      .slice(0, 5);

    return scored.map(({ vacancy, percent }) => ({ vacancy, percent }));
  }, [
    step,
    activeVacancies,
    applicantType,
    citizenship,
    currentLocation,
    selectedCityIds,
    needsHousing,
    selectedCategories,
    nightShiftsOk,
    coldEnvironmentOk,
    polishLevel,
    startUrgency,
  ]);

  const optBtn = (active: boolean) =>
    `min-h-[42px] rounded-xl border px-3.5 py-2 text-xs font-extrabold transition-all text-left ${
      active
        ? 'border-[#9333EA] bg-gradient-to-r from-[#9333EA] to-[#A855F7] text-white shadow-sm shadow-purple-500/20'
        : 'border-amber-900/20 bg-[#FAF0D7]/95 text-[#2E1065] hover:border-[#A855F7] hover:bg-[#F3E8FF]'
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
            onClick={onClose}
            className="fixed inset-0 bg-[#2E1065]/45 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="glass-panel-strong relative z-10 flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-purple-200/80 px-6 py-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#7E22CE]">
                  <Sparkles className="h-4 w-4" />
                  <span>
                    {step <= 4 ? t.stepOf.replace('{step}', String(step)) : t.resultsTitle}
                  </span>
                </div>
                <h2 className="mt-1 text-lg font-extrabold tracking-tight text-[#2E1065] sm:text-xl">
                  {t.title}
                </h2>
                <p className="mt-0.5 text-xs font-medium text-[#5B3E82]">
                  {step <= 4 ? t.subtitle : t.resultsSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-900/20 bg-[#FAF0D7]/90 text-[#4A2B73] hover:bg-[#F3E8FF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Progress Bar */}
            <div className="h-1.5 w-full bg-purple-100">
              <div
                className="h-full bg-gradient-to-r from-[#9333EA] to-[#C084FC] transition-all duration-300"
                style={{ width: `${step <= 4 ? step * 25 : 100}%` }}
              />
            </div>

            {/* Body */}
            <div className="space-y-5 overflow-y-auto px-6 py-5">
              {step === 1 && (
                <div className="space-y-5">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#2E1065]">{t.step1Title}</h3>
                    <div className="mt-3 grid grid-cols-2 gap-2.5">
                      {(['man', 'woman', 'couple', 'two_people'] as const).map((type) => (
                        <button
                          key={type}
                          type="button"
                          onClick={() => setApplicantType(type)}
                          className={optBtn(applicantType === type)}
                        >
                          {t.applicants[type]}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-extrabold text-[#4A2B73]">{t.housingQ}</h4>
                    <div className="mt-2 grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setNeedsHousing(true)}
                        className={optBtn(needsHousing)}
                      >
                        🏠 {t.yes}
                      </button>
                      <button
                        type="button"
                        onClick={() => setNeedsHousing(false)}
                        className={optBtn(!needsHousing)}
                      >
                        🔑 {t.no}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-5">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#2E1065]">{t.step2Title}</h3>
                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {CITIZENSHIP_OPTIONS.map((opt) => (
                        <button
                          key={opt.code}
                          type="button"
                          onClick={() => setCitizenship(opt.code)}
                          className={optBtn(citizenship === opt.code)}
                        >
                          {opt.flag} {pickLocalized(opt.label, lang)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-extrabold text-[#4A2B73]">{t.polishQ}</h4>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {(['none', 'basic', 'conversational'] as const).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setPolishLevel(lvl)}
                          className={optBtn(polishLevel === lvl)}
                        >
                          {t.polishOpts[lvl]}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-5">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#2E1065]">{t.step3Title}</h3>
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {(['in_poland', 'in_eu', 'in_ukraine'] as CandidateLocation[]).map((loc) => (
                        <button
                          key={loc}
                          type="button"
                          onClick={() => setCurrentLocation(loc)}
                          className={optBtn(currentLocation === loc)}
                        >
                          {t.locations[loc]}
                        </button>
                      ))}
                    </div>
                  </div>

                  {availableCities.length > 0 && (
                    <div>
                      <h4 className="flex items-center gap-1.5 text-xs font-extrabold text-[#4A2B73]">
                        <MapPin className="h-3.5 w-3.5 text-[#9333EA]" />
                        <span>{t.cityQ}</span>
                      </h4>
                      <p className="mt-0.5 text-[11px] font-medium text-[#6B4C8A]">{t.cityHint}</p>
                      <div className="mt-2 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto pr-1">
                        <button
                          type="button"
                          onClick={() => setSelectedCityIds([])}
                          className={`inline-flex min-h-[34px] items-center gap-1 rounded-xl border px-3 py-1 text-xs font-extrabold transition-all ${
                            selectedCityIds.length === 0
                              ? 'border-[#9333EA] bg-[#9333EA] text-white shadow-xs'
                              : 'border-amber-900/20 bg-[#FAF0D7]/95 text-[#2E1065] hover:border-[#A855F7]'
                          }`}
                        >
                          {t.anyCity}
                        </button>
                        {availableCities.map(({ city, count }) => {
                          const active = selectedCityIds.includes(city.id);
                          const country = getCountryByCode(getCityCountryCode(city));
                          return (
                            <button
                              key={city.id}
                              type="button"
                              onClick={() => toggleCity(city.id)}
                              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-bold transition-all ${
                                active
                                  ? 'border-[#9333EA] bg-[#9333EA] text-white shadow-xs'
                                  : 'border-amber-900/20 bg-[#FAF0D7]/95 text-[#2E1065] hover:border-[#A855F7] hover:bg-[#F3E8FF]'
                              }`}
                            >
                              {active && <Check className="h-3 w-3 shrink-0" />}
                              <span>
                                {country.flag} {pickLocalized(city.name, lang)}
                              </span>
                              <span
                                className={`rounded px-1 font-mono text-[10px] tabular-nums ${
                                  active ? 'bg-white/20 text-white' : 'bg-purple-100 text-[#6B21A8]'
                                }`}
                              >
                                {count}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div>
                    <h4 className="text-xs font-extrabold text-[#4A2B73]">{t.urgencyQ}</h4>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {(['asap', '1_2_weeks', 'month', 'browsing'] as StartUrgency[]).map((urg) => (
                        <button
                          key={urg}
                          type="button"
                          onClick={() => setStartUrgency(urg)}
                          className={optBtn(startUrgency === urg)}
                        >
                          {t.urgencies[urg]}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {step === 4 && (
                <div className="space-y-5">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#2E1065]">{t.step4Title}</h3>
                    <p className="mt-0.5 text-xs font-medium text-[#5B3E82]">{t.step4Hint}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {categories.map((cat) => {
                        const active = selectedCategories.includes(cat.id);
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => toggleCat(cat.id)}
                            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition-all ${
                              active
                                ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                : 'border-amber-900/20 bg-[#FAF0D7]/95 text-[#2E1065] hover:border-[#A855F7]'
                            }`}
                          >
                            {active && <Check className="h-3.5 w-3.5" />}
                            <span>{pickLocalized(cat.name, lang)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2.5 rounded-2xl border border-amber-900/15 bg-[#EFE1B8]/70 p-3.5">
                    <h4 className="text-xs font-extrabold text-[#2E1065]">{t.conditionsQ}</h4>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setNightShiftsOk(true)}
                        className={optBtn(nightShiftsOk)}
                      >
                        🌙 {t.nightYes}
                      </button>
                      <button
                        type="button"
                        onClick={() => setNightShiftsOk(false)}
                        className={optBtn(!nightShiftsOk)}
                      >
                        ☀️ {t.nightNo}
                      </button>
                      <button
                        type="button"
                        onClick={() => setColdEnvironmentOk(true)}
                        className={optBtn(coldEnvironmentOk)}
                      >
                        ❄️ {t.coldYes}
                      </button>
                      <button
                        type="button"
                        onClick={() => setColdEnvironmentOk(false)}
                        className={optBtn(!coldEnvironmentOk)}
                      >
                        🔥 {t.coldNo}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {step === 5 && (
                <div className="relative space-y-3">
                  {/* Celebration Banner + Lightweight Paper-Plane & Star Confetti */}
                  {matchedVacancies.length > 0 && (
                    <div className="relative overflow-hidden rounded-2xl border-2 border-[#2EC4B6]/50 bg-gradient-to-r from-[#2EC4B6]/15 via-[#FFFBF2] to-[#FFC837]/20 px-4 py-3.5 text-center">
                      {showConfetti && !prefersReducedMotion && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 overflow-hidden"
                        >
                          {[
                            { x: '-110px', y: '-65px', r: '-45deg', delay: '0ms', type: 'plane', color: '#4C1D95', left: '46%' },
                            { x: '115px', y: '-70px', r: '40deg', delay: '40ms', type: 'plane', color: '#FF6B35', left: '54%' },
                            { x: '-65px', y: '-85px', r: '-120deg', delay: '20ms', type: 'star', color: '#FFC837', left: '42%' },
                            { x: '70px', y: '-80px', r: '140deg', delay: '60ms', type: 'star', color: '#2EC4B6', left: '58%' },
                            { x: '-145px', y: '-35px', r: '-80deg', delay: '90ms', type: 'star', color: '#FF6B35', left: '38%' },
                            { x: '145px', y: '-40px', r: '95deg', delay: '80ms', type: 'star', color: '#FFC837', left: '62%' },
                            { x: '-25px', y: '-95px', r: '-25deg', delay: '50ms', type: 'plane', color: '#2EC4B6', left: '49%' },
                            { x: '28px', y: '-92px', r: '25deg', delay: '110ms', type: 'star', color: '#4C1D95', left: '51%' },
                            { x: '-90px', y: '-48px', r: '-160deg', delay: '130ms', type: 'star', color: '#2EC4B6', left: '44%' },
                            { x: '95px', y: '-52px', r: '160deg', delay: '120ms', type: 'plane', color: '#FF6B35', left: '56%' },
                          ].map((p, i) => (
                            <span
                              key={i}
                              className="quiz-confetti-piece absolute bottom-2 inline-flex items-center justify-center"
                              style={
                                {
                                  left: p.left,
                                  color: p.color,
                                  animationDelay: p.delay,
                                  '--cx': p.x,
                                  '--cy': p.y,
                                  '--cr': p.r,
                                } as React.CSSProperties
                              }
                            >
                              {p.type === 'plane' ? (
                                <Plane className="h-4 w-4" />
                              ) : (
                                <span className="text-sm font-black">★</span>
                              )}
                            </span>
                          ))}
                        </div>
                      )}

                      <p className="font-hand text-2xl font-bold text-[#4C1D95]">
                        {lang === 'pl'
                          ? '✈️ Twoje oferty są gotowe!'
                          : lang === 'ua'
                            ? '✈️ Ваші вакансії готові!'
                            : '✈️ Ваши вакансии готовы!'}
                      </p>
                      <p className="mt-0.5 text-xs font-bold text-[#563C7A]">
                        {lang === 'pl'
                          ? `Wybraliśmy ${matchedVacancies.length} najlepiej dopasowane propozycje`
                          : lang === 'ua'
                            ? `Підібрали ${matchedVacancies.length} найкращих варіантів під ваші відповіді`
                            : `Подобрали ${matchedVacancies.length} лучших вариантов под ваши ответы`}
                      </p>
                    </div>
                  )}

                  {/* Live City Filter Strip right on the results screen */}
                  {availableCities.length > 1 && (
                    <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-amber-900/15 bg-[#EFE1B8]/65 p-2.5">
                      <span className="inline-flex items-center gap-1 px-1 text-[11px] font-extrabold text-[#5B3E82]">
                        <MapPin className="h-3.5 w-3.5 text-[#9333EA]" />
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedCityIds([])}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-extrabold transition-colors ${
                          selectedCityIds.length === 0
                            ? 'border-[#9333EA] bg-[#9333EA] text-white'
                            : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:bg-[#F3E8FF]'
                        }`}
                      >
                        {t.anyCity}
                      </button>
                      {availableCities.map(({ city, count }) => {
                        const active = selectedCityIds.includes(city.id);
                        return (
                          <button
                            key={city.id}
                            type="button"
                            onClick={() => toggleCity(city.id)}
                            className={`rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors ${
                              active
                                ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:bg-[#F3E8FF]'
                            }`}
                          >
                            {pickLocalized(city.name, lang)}{' '}
                            <span className={active ? 'text-white/80' : 'text-[#7E22CE]'}>
                              ({count})
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {matchedVacancies.length === 0 ? (
                    <div className="rounded-2xl border border-purple-300/80 bg-[#F3E8FF]/70 p-5 text-center">
                      <h3 className="text-base font-extrabold text-[#2E1065]">{t.emptyTitle}</h3>
                      <p className="mt-2 text-xs leading-relaxed font-medium text-[#4A2B73]">
                        {t.emptyDesc}
                      </p>
                      {selectedCityIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedCityIds([])}
                          className="mt-3 inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#9333EA] bg-white px-4 py-1.5 text-xs font-extrabold text-[#7E22CE] hover:bg-[#F3E8FF]"
                        >
                          <MapPin className="h-3.5 w-3.5" />
                          <span>{t.showAllCitiesBtn}</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    matchedVacancies.map(({ vacancy, percent }) => {
                      const city = cities.find((c) => c.id === vacancy.cityId);
                      const country = getCountryByCode(getCityCountryCode(city));
                      const num = activeNumberMap[vacancy.id];
                      const arrivalText = [
                        vacancy.nextArrivalDate
                          ? `${lang === 'pl' ? 'Przyjazd' : lang === 'ua' ? 'Заїзд' : 'Заезд'} ${formatDayMonth(vacancy.nextArrivalDate, lang)}`
                          : '',
                        typeof vacancy.spotsLeft === 'number' && vacancy.spotsLeft > 0
                          ? formatSpotsLeft(vacancy.spotsLeft, lang)
                          : '',
                      ]
                        .filter(Boolean)
                        .join(' · ');

                      return (
                        <div
                          key={vacancy.id}
                          className="rounded-2xl border border-amber-900/20 bg-[#FAF0D7]/95 p-4 shadow-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {num !== undefined && (
                                  <span className="rounded-md border border-purple-300 bg-[#F3E8FF] px-1.5 py-0.5 font-mono text-[11px] font-extrabold text-[#6B21A8]">
                                    №{num}
                                  </span>
                                )}
                                <h3 className="text-sm font-extrabold text-[#2E1065]">
                                  {pickLocalized(vacancy.title, lang)}
                                </h3>
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-[#5B3E82]">
                                <span className="inline-flex items-center gap-1 text-[#7E22CE]">
                                  <MapPin className="h-3.5 w-3.5" />
                                  {country.flag}{' '}
                                  {city ? pickLocalized(city.name, lang) : pickLocalized(country.name, lang)}
                                </span>
                                <span className="font-mono font-extrabold text-[#9333EA] tabular-nums">
                                  {pickLocalized(vacancy.salary, lang)}
                                </span>
                                {arrivalText && (
                                  <span className="inline-flex items-center gap-1 font-bold text-amber-950">
                                    <Calendar className="h-3.5 w-3.5" />
                                    {arrivalText}
                                  </span>
                                )}
                              </div>
                            </div>
                            <span className="shrink-0 rounded-xl border border-emerald-300 bg-emerald-100 px-2.5 py-1 font-mono text-xs font-extrabold text-emerald-900 tabular-nums">
                              {percent}% {t.matchLabel}
                            </span>
                          </div>

                          <p className="mt-2 line-clamp-2 text-xs font-medium text-[#3B1F60]">
                            {pickLocalized(vacancy.shortDescription, lang)}
                          </p>

                          <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenVacancyDetail(vacancy);
                              }}
                              className="min-h-[38px] rounded-xl border border-amber-900/20 bg-white/80 px-3 py-1.5 text-xs font-bold text-[#3B1F60] hover:border-[#A855F7] hover:bg-[#F3E8FF]"
                            >
                              {t.details}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onApplyWithPrefill(vacancy, prefill);
                              }}
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-xs hover:from-[#7E22CE] hover:to-[#9333EA]"
                            >
                              <span>{t.applyBtn}</span>
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            {/* Footer Navigation */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-900/15 bg-[#EFE1B8]/70 px-6 py-4">
              {step === 1 ? (
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-4 py-2 text-xs font-bold text-[#3B1F60] hover:bg-[#F3E8FF]"
                >
                  {lang === 'pl' ? 'Zamknij' : lang === 'ua' ? 'Закрити' : 'Закрыть'}
                </button>
              ) : step === 5 ? (
                <button
                  type="button"
                  onClick={handleRestart}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3.5 py-2 text-xs font-bold text-[#3B1F60] hover:bg-[#F3E8FF]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t.restart}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setStep((prev) => (prev > 1 ? ((prev - 1) as 1 | 2 | 3 | 4) : 1))}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-4 py-2 text-xs font-bold text-[#3B1F60] hover:bg-[#F3E8FF]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>{t.back}</span>
                </button>
              )}

              {step < 4 && (
                <button
                  type="button"
                  onClick={() => setStep((prev) => ((prev + 1) as 2 | 3 | 4))}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-5 py-2 text-xs font-extrabold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#9333EA]"
                >
                  <span>{t.next}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}

              {step === 4 && (
                <button
                  type="button"
                  onClick={() => {
                    setStep(5);
                    if (!prefersReducedMotion) {
                      setShowConfetti(true);
                      window.setTimeout(() => setShowConfetti(false), 2300);
                    }
                  }}
                  className="btn-sticker inline-flex min-h-[46px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#E8521D] to-[#FF6B35] px-5 py-2 text-xs font-extrabold text-white shadow-md hover:brightness-105"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{t.showResults}</span>
                </button>
              )}

              {step === 5 && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onApplyWithPrefill(null, prefill);
                  }}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#9333EA]"
                >
                  <span>{t.generalApplyBtn}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
