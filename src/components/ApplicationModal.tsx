import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Camera, CheckCircle2, FileCheck2, Send, X } from 'lucide-react';
import { pickLocalized, translations } from '../i18n/translations';
import {
  ApplicantType,
  Candidate,
  CandidateLocation,
  Category,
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
} from '../types';
import { EUROPEAN_COUNTRIES } from '../services/storageService';
import { sanitizePhoneDigits } from '../services/telegramService';

interface ApplicationModalProps {
  isOpen: boolean;
  vacancy: Vacancy | null;
  vacancyNumber?: number;
  categories: Category[];
  lang: Language;
  onClose: () => void;
  onOpenRodo?: () => void;
  onSubmitCandidate: (
    candidate: Omit<
      Candidate,
      | 'id'
      | 'createdAt'
      | 'status'
      | 'recruiterNotes'
      | 'documentExpiryDate'
      | 'documentExpiryType'
      | 'nextCallDate'
      | 'contactLogs'
    >
  ) => Promise<void>;
}

const DRIVER_CATEGORIES: DriverCategory[] = ['B', 'C', 'C+E', 'D', 'UDT'];
const DOC_STATUSES: DocumentStatus[] = [
  'pesel_ukr',
  'karta_pobytu',
  'work_visa',
  'biometrics',
  'eu_citizen',
  'other',
];
const POLISH_LEVELS: PolishLevel[] = ['none', 'basic', 'conversational', 'fluent'];
const SANEPID_STATUSES: SanepidStatus[] = ['has', 'no', 'willing'];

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
  categories,
  lang,
  onClose,
  onOpenRodo,
  onSubmitCandidate,
}: ApplicationModalProps) {
  const dict = translations[lang];
  const qc = QUICK_COPY[lang];

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [messengers, setMessengers] = useState({
    telegram: true,
    whatsapp: true,
    viber: false,
  });
  const [telegramUsername, setTelegramUsername] = useState('');
  const [applicantType, setApplicantType] = useState<ApplicantType>('');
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
  const [documentStatus, setDocumentStatus] = useState<DocumentStatus>('pesel_ukr');
  const [polishLevel, setPolishLevel] = useState<PolishLevel>('basic');
  const [sanepid, setSanepid] = useState<SanepidStatus>('no');
  const [hasDriverLicense, setHasDriverLicense] = useState(false);
  const [driverCategories, setDriverCategories] = useState<DriverCategory[]>([]);
  const [hasOwnCar, setHasOwnCar] = useState(false);
  const [needsHousing, setNeedsHousing] = useState(true);
  const [comment, setComment] = useState('');
  const [rodoAccepted, setRodoAccepted] = useState(false);

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setError('');
      setSubmitted(false);
      setSubmitting(false);
      if (vacancy) {
        setSelectedCategoryIds(vacancy.categoryId ? [vacancy.categoryId] : []);
      } else if (categories.length > 0) {
        setSelectedCategoryIds([categories[0].id]);
      }
    }
  }, [isOpen, vacancy, categories]);

  const resetForm = () => {
    setFullName('');
    setPhone('');
    setMessengers({ telegram: true, whatsapp: true, viber: false });
    setTelegramUsername('');
    setApplicantType('');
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
    setDocumentStatus('pesel_ukr');
    setPolishLevel('basic');
    setSanepid('no');
    setHasDriverLicense(false);
    setDriverCategories([]);
    setHasOwnCar(false);
    setNeedsHousing(true);
    setComment('');
    setRodoAccepted(false);
    setError('');
  };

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
      if (prev.includes(code)) {
        return prev.length > 1 ? prev.filter((c) => c !== code) : prev;
      }
      return [...prev, code];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!fullName.trim() || !phone.trim()) {
      setError(dict.form.requiredError);
      return;
    }

    if (sanitizePhoneDigits(phone).length < 9) {
      setError(dict.form.phoneError);
      return;
    }

    if (!rodoAccepted) {
      setError(dict.form.rodoError);
      return;
    }

    setSubmitting(true);
    try {
      const parsedAge = age.trim() ? Number.parseInt(age.trim(), 10) : null;
      const rawTitle = vacancy ? pickLocalized(vacancy.title, lang) : '';
      const numberedSnapshot =
        vacancy && vacancyNumber ? `№${vacancyNumber} · ${rawTitle}` : rawTitle;
      const finalCategoryIds = selectedCategoryIds.slice(0, 10);
      const finalCountries: CountryCode[] =
        relocationReadiness === 'eu_wide'
          ? preferredCountries.length > 0
            ? preferredCountries
            : ['PL', 'DE']
          : ['PL'];

      await onSubmitCandidate({
        vacancyId: vacancy ? vacancy.id : null,
        vacancyTitleSnapshot: numberedSnapshot,
        fullName: fullName.trim(),
        phone: phone.trim(),
        messengers,
        telegramUsername: telegramUsername.trim(),
        age: parsedAge && !Number.isNaN(parsedAge) ? parsedAge : null,
        currentCity: currentCity.trim(),
        categoryId: finalCategoryIds[0] || '',
        categoryIds: finalCategoryIds,
        customSphere: customSphereEnabled ? customSphere.trim() : '',
        applicantType,
        relocationReadiness,
        preferredCountries: finalCountries,
        currentLocation,
        startUrgency,
        nightShiftsOk,
        preferredHours,
        coldEnvironmentOk,
        experience: experience.trim(),
        documentStatus,
        polishLevel,
        sanepid,
        hasDriverLicense,
        driverCategories: hasDriverLicense ? driverCategories : [],
        hasOwnCar: hasDriverLicense ? hasOwnCar : false,
        needsHousing,
        comment: comment.trim(),
        rodoAccepted,
      });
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
            onClick={onClose}
            className="fixed inset-0 bg-[#2E1065]/45 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.97 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="glass-panel-strong relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-purple-200/80 px-6 py-5">
              <div>
                <h2 className="text-xl font-extrabold tracking-tight text-[#2E1065]">
                  {vacancy ? dict.form.titleApply : dict.form.titleReserve}
                </h2>
                {vacancy && (
                  <p className="mt-1 text-xs font-semibold text-[#9333EA]">
                    {dict.form.selectedVacancy}:{' '}
                    {vacancyNumber ? `№${vacancyNumber} · ` : ''}
                    {pickLocalized(vacancy.title, lang)}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={dict.vacancy.close}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-900/20 bg-[#FAF0D7]/90 text-[#4A2B73] transition-colors hover:bg-[#F3E8FF] hover:text-[#2E1065]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {submitted ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                className="flex flex-col items-center overflow-y-auto px-6 py-8 text-center sm:px-8"
              >
                <motion.div
                  initial={{ scale: 0.5, rotate: -12 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 18 }}
                  className="flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-[#9333EA] to-[#C084FC] text-white shadow-lg shadow-purple-500/30"
                >
                  <CheckCircle2 className="h-8 w-8" />
                </motion.div>
                <h3 className="mt-4 text-2xl font-extrabold text-[#2E1065]">
                  {dict.form.successTitle}
                </h3>
                <p className="mt-2 max-w-md text-sm leading-relaxed text-[#5B3E82]">
                  {dict.form.successSubtitle}
                </p>

                {/* Documents to prepare next */}
                <div className="mt-6 w-full rounded-2xl border border-amber-900/20 bg-[#FAF0D7]/95 p-4 text-left">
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
                <div className="space-y-5 overflow-y-auto px-6 py-5">
                  {!vacancy && (
                    <div className="rounded-2xl border border-purple-300/70 bg-[#F3E8FF]/85 px-4 py-3 text-xs leading-relaxed font-semibold text-[#3B1F60]">
                      {dict.form.reserveHint}
                    </div>
                  )}

                  {error && (
                    <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
                      {error}
                    </div>
                  )}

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

                  {/* Messengers & Telegram username */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <span className="mb-2 block text-xs font-bold text-[#2E1065]">
                        {dict.form.messengers}
                      </span>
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
                  </div>

                  {/* 1. Who is looking for work (Man / Woman / Couple / 2 people) */}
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
                        onChange={(e) => setAge(e.target.value)}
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

                  {/* 2 & 3. Current location + Start urgency + Relocation & Countries */}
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
                                if (rel === 'eu_wide' && preferredCountries.length <= 1) {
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

                      {relocationReadiness === 'eu_wide' && (
                        <div className="mt-3 border-t border-amber-900/15 pt-3">
                          <span className="mb-2 block text-[11px] font-bold text-[#5B3E82]">
                            {qc.countriesLabel}
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {EUROPEAN_COUNTRIES.map((country) => {
                              const active = preferredCountries.includes(country.code);
                              return (
                                <button
                                  key={country.code}
                                  type="button"
                                  onClick={() => togglePreferredCountry(country.code)}
                                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                                    active
                                      ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                      : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:border-[#A855F7]'
                                  }`}
                                >
                                  {country.flag} {pickLocalized(country.name, lang)}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 4. Multi-select Spheres / Categories */}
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

                  {/* 5 & 6. Work conditions: Night shifts, Preferred hours, Cool facility */}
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

                  {/* Work Experience (NO education field) */}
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

                  {/* Documents, Polish level, Sanepid */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                        {dict.form.documentStatus}
                      </label>
                      <select
                        value={documentStatus}
                        onChange={(e) => setDocumentStatus(e.target.value as DocumentStatus)}
                        className={inputBase}
                      >
                        {DOC_STATUSES.map((ds) => (
                          <option key={ds} value={ds}>
                            {dict.documentStatuses[ds]}
                          </option>
                        ))}
                      </select>
                    </div>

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

                  {/* Comment */}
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

                {/* Sticky Submit Footer */}
                <div className="flex items-center justify-end gap-3 border-t border-amber-900/15 bg-[#EFE1B8]/70 px-6 py-4">
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[44px] rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-4 py-2 text-sm font-bold text-[#3B1F60] transition-colors hover:bg-[#F3E8FF]"
                  >
                    {dict.vacancy.close}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-6 py-2.5 text-sm font-bold text-white shadow-md shadow-purple-500/25 transition-all hover:from-[#7E22CE] hover:to-[#9333EA] disabled:opacity-60"
                  >
                    <Send className="h-4 w-4" />
                    <span>{submitting ? dict.form.submitting : dict.form.submit}</span>
                  </button>
                </div>
              </form>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
