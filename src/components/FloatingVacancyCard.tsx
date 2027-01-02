import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowUpRight,
  Calculator,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  Heart,
  MapPin,
} from 'lucide-react';
import { pickLocalized, translations } from '../i18n/translations';
import { getCityCountryCode, getCountryByCode } from '../services/storageService';
import { Category, City, Language, Vacancy, VacancyTag } from '../types';
import { formatDayMonth, formatSpotsLeft } from '../utils/dateUtils';
import {
  formatAcceptedCitizenships,
  formatAcceptedCitizenshipsCompact,
} from '../utils/citizenship';
import { formatAgeLimitBadge } from '../utils/vacancyAge';
import { VacancyShareMenu } from './VacancyShareMenu';

interface FloatingVacancyCardProps {
  vacancy: Vacancy;
  vacancyNumber?: number;
  city?: City;
  category?: Category;
  lang: Language;
  index: number;
  isFavorite?: boolean;
  ageFilterActive?: boolean;
  resolvedMaxAge?: number | null;
  onToggleFavorite?: (vacancy: Vacancy) => void;
  onOpenDetail: (vacancy: Vacancy) => void;
  onApply: (vacancy: Vacancy) => void;
  onCalculate: (vacancy: Vacancy) => void;
  onShareCopied: () => void;
}

const STICKER_STYLES: Record<VacancyTag, { cls: string; rot: string }> = {
  urgent: {
    cls: 'bg-[#FFC837] text-[#2E1065]',
    rot: '-rotate-2',
  },
  housing: {
    cls: 'bg-[#2EC4B6] text-[#083B36]',
    rot: 'rotate-1',
  },
  noExperience: {
    cls: 'bg-[#FFE07D] text-[#2E1065]',
    rot: '-rotate-1',
  },
  forMen: {
    cls: 'bg-[#EDE9FE] text-[#4C1D95]',
    rot: 'rotate-1',
  },
  forWomen: {
    cls: 'bg-[#FFE4E6] text-[#881337]',
    rot: '-rotate-1',
  },
  forCouples: {
    cls: 'bg-[#FCE7F3] text-[#831843]',
    rot: 'rotate-2',
  },
};

const STAMP_ROTATIONS = [-3.5, 2.5, -2, 3.2, -2.8, 1.8];
const STAMP_INK_PALETTE = [
  'text-[#4C1D95] bg-[#4C1D95]/[0.06]',
  'text-[#C84312] bg-[#FF6B35]/[0.08]',
  'text-[#0F6B62] bg-[#2EC4B6]/[0.1]',
];

function getWorkHoursLabel(workHours: Vacancy['workHours'], lang: Language): string {
  if (workHours === '8h') {
    return lang === 'pl' ? '8 godz./dzień' : lang === 'ua' ? '8 год/зміна' : '8 ч/смена';
  }
  if (workHours === '10_12h') {
    return lang === 'pl' ? '10–12 godz./dzień' : lang === 'ua' ? '10–12 год/зміна' : '10–12 ч/смена';
  }
  if (workHours === 'flexible') {
    return lang === 'pl' ? 'Elastyczny grafik' : lang === 'ua' ? 'Гнучкий графік' : 'Гибкий график';
  }
  return lang === 'pl' ? '8–12 godz./dzień' : lang === 'ua' ? '8–12 год/зміна' : '8–12 ч/смена';
}

function getContractSummary(vacancy: Vacancy, countryCode: string, lang: Language): string {
  const full = `${vacancy.shortDescription.ru} ${vacancy.fullDescription.ru}`.toLowerCase();
  if (/umowa o prac|умова о прац/.test(full)) {
    return 'Umowa o pracę';
  }
  if (/umowa zleceni|умова злецен/.test(full) || countryCode === 'PL') {
    return 'Umowa zlecenie';
  }
  return lang === 'pl'
    ? 'Oficjalna umowa'
    : lang === 'ua'
      ? 'Офіційний договір'
      : 'Официальный договор';
}

function getHandwrittenRecruiterNote(vacancy: Vacancy, lang: Language): string {
  if (vacancy.tags.includes('noExperience')) {
    return lang === 'pl'
      ? 'bez doświadczenia — można!'
      : lang === 'ua'
        ? 'без досвіду — можна!'
        : 'без опыта — можно!';
  }
  if (vacancy.tags.includes('housing')) {
    return lang === 'pl'
      ? 'zakwaterowanie już w cenie!'
      : lang === 'ua'
        ? 'житло вже включено!'
        : 'жильё уже включено!';
  }
  return lang === 'pl'
    ? 'odpowiedź w 2 godziny'
    : lang === 'ua'
      ? 'відповідь за 2 години'
      : 'ответ за 2 часа';
}

export const FloatingVacancyCard = React.memo(function FloatingVacancyCard({
  vacancy,
  vacancyNumber,
  city,
  category,
  lang,
  index,
  isFavorite = false,
  ageFilterActive = false,
  resolvedMaxAge = null,
  onToggleFavorite,
  onOpenDetail,
  onApply,
  onCalculate,
  onShareCopied,
}: FloatingVacancyCardProps) {
  const dict = translations[lang];
  const prefersReducedMotion = useReducedMotion();

  const title = pickLocalized(vacancy.title, lang);
  const cityName = city ? pickLocalized(city.name, lang) : '';
  const countryCode = getCityCountryCode(city);
  const country = getCountryByCode(countryCode);
  const countryName = pickLocalized(country.name, lang);
  const categoryName = category ? pickLocalized(category.name, lang) : '';
  const salary = pickLocalized(vacancy.salary, lang);
  const shortDesc = pickLocalized(vacancy.shortDescription, lang);

  const stampRotation = STAMP_ROTATIONS[index % STAMP_ROTATIONS.length];
  const stampInk = STAMP_INK_PALETTE[index % STAMP_INK_PALETTE.length];

  const isUntranslatedRussian =
    lang !== 'ru' &&
    Boolean(vacancy.title.ru?.trim()) &&
    vacancy.title[lang]?.trim() === vacancy.title.ru.trim() &&
    /[а-яёА-ЯЁ]/.test(vacancy.title.ru);

  const arrivalDateLabel = vacancy.nextArrivalDate
    ? formatDayMonth(vacancy.nextArrivalDate, lang)
    : '';
  const spotsLabel =
    typeof vacancy.spotsLeft === 'number' && vacancy.spotsLeft > 0
      ? formatSpotsLeft(vacancy.spotsLeft, lang)
      : '';
  const arrivalPrefix =
    lang === 'pl' ? 'Przyjazd' : lang === 'ua' ? 'Заїзд' : 'Заезд';
  const arrivalSummary = [
    arrivalDateLabel ? `${arrivalPrefix} ${arrivalDateLabel}` : '',
    spotsLabel,
  ]
    .filter(Boolean)
    .join(' · ');
  const isLowSpots =
    typeof vacancy.spotsLeft === 'number' && vacancy.spotsLeft > 0 && vacancy.spotsLeft <= 3;

  const acceptedCitizenshipsCompact = formatAcceptedCitizenshipsCompact(
    vacancy.acceptedCitizenships,
    vacancy.acceptedCitizenshipOther,
    lang
  );
  const acceptedCitizenshipsFull = formatAcceptedCitizenships(
    vacancy.acceptedCitizenships,
    vacancy.acceptedCitizenshipOther,
    lang
  );

  const contractLabel = getContractSummary(vacancy, countryCode, lang);
  const hoursLabel = getWorkHoursLabel(vacancy.workHours, lang);
  const hasHousing = vacancy.tags.includes('housing');
  const recruiterNote = getHandwrittenRecruiterNote(vacancy, lang);

  const handleCardClick = (e: React.MouseEvent<HTMLElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, textarea, [data-card-action="true"]')) {
      return;
    }
    onOpenDetail(vacancy);
  };

  const handleOpenDetailClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onOpenDetail(vacancy);
  };

  const handleApplyClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onApply(vacancy);
  };

  const handleCalculateClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onCalculate(vacancy);
  };

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.06 }}
      transition={{
        duration: 0.36,
        delay: prefersReducedMotion ? 0 : Math.min((index % 6) * 0.04, 0.2),
        ease: [0.22, 1, 0.36, 1],
      }}
      className="vacancy-levitate cv-auto h-full"
    >
      <article
        onClick={handleCardClick}
        className="vacancy-card-surface group relative flex h-full cursor-pointer flex-col justify-between overflow-hidden rounded-2xl p-5 pl-6 text-left sm:p-6 sm:pl-7"
      >
        {/* Subtle perforated baggage-tag edge along left margin */}
        <span
          aria-hidden="true"
          className="passport-perforation pointer-events-none absolute top-3 bottom-3 left-1.5 w-2 opacity-75"
        />

        {/* Cut baggage-tag corner accent (top-right fold) */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 right-0 h-5 w-5 rounded-bl-lg border-b border-l border-[#4C1D95]/15 bg-[#FFFBF2]"
        />

        <div>
          {/* Top Passport Row: Animated Country Stamp + Vacancy Number & Favorite */}
          <div className="flex items-start justify-between gap-2 pr-2">
            <motion.div
              initial={
                prefersReducedMotion
                  ? { opacity: 1, scale: 1, rotate: stampRotation }
                  : { opacity: 0, scale: 1.42, y: -8, rotate: stampRotation - 7 }
              }
              whileInView={{ opacity: 1, scale: 1, y: 0, rotate: stampRotation }}
              viewport={{ once: true, amount: 0.15 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : {
                      type: 'spring',
                      stiffness: 420,
                      damping: 19,
                      delay: Math.min((index % 4) * 0.05 + 0.08, 0.25),
                    }
              }
              className={`passport-stamp shrink-0 ${stampInk}`}
            >
              <span aria-hidden="true">{country.flag}</span>
              <span>{countryName}</span>
            </motion.div>

            <div
              data-card-action="true"
              className="relative z-10 flex shrink-0 items-center gap-1.5"
            >
              {vacancyNumber !== undefined && (
                <span className="font-mono text-xs font-extrabold text-[#563C7A] tabular-nums">
                  №{vacancyNumber}
                </span>
              )}
              {onToggleFavorite && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleFavorite(vacancy);
                  }}
                  aria-label={
                    isFavorite
                      ? lang === 'pl'
                        ? 'Usuń z ulubionych'
                        : lang === 'ua'
                          ? 'Прибрати з обраного'
                          : 'Убрать из избранного'
                      : lang === 'pl'
                        ? 'Dodaj do ulubionych'
                        : lang === 'ua'
                          ? 'Додати в обране'
                          : 'Добавить в избранное'
                  }
                  title={
                    isFavorite
                      ? lang === 'pl'
                        ? 'W ulubionych'
                        : lang === 'ua'
                          ? 'В обраному'
                          : 'В избранном'
                      : lang === 'pl'
                        ? 'Dodaj do ulubionych'
                        : lang === 'ua'
                          ? 'В обране'
                          : 'В избранное'
                  }
                  className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-all ${
                    isFavorite
                      ? 'border-rose-300 bg-rose-50 text-rose-600 shadow-xs'
                      : 'border-[#4C1D95]/15 bg-white/90 text-[#563C7A] hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600'
                  }`}
                >
                  <Heart className={`h-4 w-4 ${isFavorite ? 'fill-rose-500 text-rose-600' : ''}`} />
                </button>
              )}
            </div>
          </div>

          {/* City & Category quiet unboxed metadata */}
          <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-bold text-[#563C7A]">
            {cityName && (
              <span className="inline-flex items-center gap-1 text-[#4C1D95]">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#FF6B35]" />
                <span>{cityName}</span>
              </span>
            )}
            {cityName && categoryName && <span aria-hidden="true">·</span>}
            {categoryName && <span>{categoryName}</span>}
          </div>

          {/* Vacancy Title */}
          <h3 className="mt-1.5 font-sans text-[19px] leading-snug font-black tracking-tight text-[#2E1065] transition-colors group-hover:text-[#4C1D95]">
            <button
              type="button"
              data-no-press-scale="true"
              onClick={handleOpenDetailClick}
              className="w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4C1D95]"
            >
              {title}
            </button>
          </h3>

          {isUntranslatedRussian && (
            <span className="mt-1.5 inline-flex items-center rounded-md bg-[#FFC837]/30 px-2 py-0.5 text-[11px] font-extrabold text-[#2E1065]">
              {lang === 'pl' ? 'Opis w języku rosyjskim' : 'Текст російською'}
            </span>
          )}

          {/* Prominent Coral Net Salary Highlight — immediately visible without opening Details */}
          <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 rounded-xl border border-[#FF6B35]/25 bg-[#FF6B35]/[0.08] px-3 py-2">
            <span className="font-mono text-lg font-extrabold tracking-tight text-[#C84312] tabular-nums sm:text-[19px]">
              {salary}
            </span>
            <span className="font-hand text-base font-bold text-[#4C1D95] leading-none">
              {recruiterNote}
            </span>
          </div>

          {/* Essential At-a-Glance Passport Rows: Contract + Hours + Housing + Arrival/Spots */}
          <div className="mt-3 space-y-1.5 text-xs font-bold text-[#2E1065]">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#4A2B73]">
              <span className="inline-flex items-center gap-1">
                <FileCheck2 className="h-3.5 w-3.5 shrink-0 text-[#0F6B62]" />
                <span>{contractLabel}</span>
              </span>
              <span aria-hidden="true" className="text-[#4C1D95]/35">
                ·
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 shrink-0 text-[#4C1D95]" />
                <span>{hoursLabel}</span>
              </span>
              {hasHousing && (
                <>
                  <span aria-hidden="true" className="text-[#4C1D95]/35">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#0F6B62]">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#2EC4B6]" />
                    <span>{dict.tags.housing}</span>
                  </span>
                </>
              )}
            </div>

            {arrivalSummary && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <span
                  className={
                    isLowSpots
                      ? 'sticker-badge -rotate-1 bg-[#FFC837] text-[#2E1065]'
                      : 'inline-flex items-center gap-1 text-xs font-extrabold text-[#4C1D95]'
                  }
                >
                  <Calendar className="h-3.5 w-3.5 shrink-0" />
                  <span>{arrivalSummary}</span>
                </span>
              </div>
            )}

            {acceptedCitizenshipsCompact && (
              <div
                title={acceptedCitizenshipsFull}
                className="flex items-center gap-1.5 text-xs font-bold text-[#2E1065]"
              >
                <span className="shrink-0 text-[#563C7A]">
                  {lang === 'pl' ? 'Obywatelstwo:' : lang === 'ua' ? 'Приймають:' : 'Принимают:'}
                </span>
                <span className="truncate font-extrabold text-[#4C1D95]">
                  {acceptedCitizenshipsCompact}
                </span>
              </div>
            )}
          </div>

          {/* Tilted Sticker Badges (Housing, No Experience, Urgent, Audience) */}
          {vacancy.tags.length > 0 && (
            <div className="mt-3.5 flex flex-wrap gap-2">
              {vacancy.tags.map((tag) => {
                const st = STICKER_STYLES[tag];
                return (
                  <span
                    key={tag}
                    className={`sticker-badge ${st.cls} ${st.rot}`}
                  >
                    {dict.tags[tag]}
                  </span>
                );
              })}
            </div>
          )}

          {/* Age match indicator when public age filter is active */}
          {ageFilterActive && (
            <div
              className={`mt-3 inline-flex max-w-full items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-extrabold ${
                resolvedMaxAge !== null
                  ? 'border-[#2EC4B6]/60 bg-[#2EC4B6]/15 text-[#0F6B62]'
                  : 'border-[#FFC837]/80 bg-[#FFC837]/25 text-[#2E1065]'
              }`}
            >
              {resolvedMaxAge !== null ? (
                <>
                  <span aria-hidden="true">✓</span>
                  <span>
                    {lang === 'pl'
                      ? `Pasuje · ${formatAgeLimitBadge(resolvedMaxAge, lang)}`
                      : lang === 'ua'
                        ? `Підходить · ${formatAgeLimitBadge(resolvedMaxAge, lang)}`
                        : `Подходит · ${formatAgeLimitBadge(resolvedMaxAge, lang)}`}
                  </span>
                </>
              ) : (
                <span>
                  {lang === 'pl'
                    ? 'Wiek nie podany — zapytaj'
                    : lang === 'ua'
                      ? 'Вік не вказано — уточніть'
                      : 'Возраст не указан — уточните'}
                </span>
              )}
            </div>
          )}

          {/* Short Description */}
          <p className="mt-3.5 line-clamp-2 font-sans text-[14px] leading-relaxed font-semibold text-[#2E1065]/85">
            {shortDesc}
          </p>
        </div>

        {/* Footer actions — 48px tactile sticker buttons (Details + Coral Apply + Calc + Share) */}
        <div
          data-card-action="true"
          className="relative z-10 mt-5 flex flex-col gap-2 border-t border-dashed border-[#4C1D95]/20 pt-4"
        >
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleOpenDetailClick}
              className="btn-sticker inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border-2 border-[#4C1D95]/25 bg-white px-2.5 py-2 text-[13px] font-extrabold text-[#4C1D95] shadow-xs hover:border-[#4C1D95] hover:bg-[#F5F0FF] sm:px-3 sm:text-sm whitespace-nowrap"
            >
              <Eye className="h-4 w-4 shrink-0" />
              <span>{dict.vacancy.details}</span>
            </button>

            <button
              type="button"
              onClick={handleApplyClick}
              className="btn-sticker inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#E8521D] to-[#FF6B35] px-2.5 py-2 text-[13px] font-extrabold text-white shadow-md shadow-[#FF6B35]/30 hover:brightness-105 sm:px-3 sm:text-sm whitespace-nowrap"
            >
              <span>{dict.vacancy.apply}</span>
              <ArrowUpRight className="h-4 w-4 shrink-0" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCalculateClick}
              title={dict.vacancy.calculate}
              aria-label={dict.vacancy.calculate}
              className="btn-sticker inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#4C1D95]/20 bg-[#FFF7E6] px-3 py-2 text-xs font-extrabold text-[#4C1D95] hover:border-[#4C1D95] hover:bg-[#F5F0FF] whitespace-nowrap"
            >
              <Calculator className="h-4 w-4 shrink-0 text-[#FF6B35]" />
              <span>{dict.vacancy.calculate}</span>
            </button>

            <VacancyShareMenu
              vacancy={vacancy}
              vacancyNumber={vacancyNumber}
              city={city}
              category={category}
              lang={lang}
              onShareCopied={onShareCopied}
              variant="icon"
              align="right"
            />
          </div>
        </div>
      </article>
    </motion.div>
  );
});
