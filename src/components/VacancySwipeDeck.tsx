import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import {
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  Heart,
  MapPin,
  RotateCcw,
  X,
} from 'lucide-react';
import { pickLocalized, translations } from '../i18n/translations';
import { getCityCountryCode, getCountryByCode } from '../services/storageService';
import { Category, City, Language, Vacancy } from '../types';
import { formatDayMonth, formatSpotsLeft } from '../utils/dateUtils';
import { formatAcceptedCitizenshipsCompact } from '../utils/citizenship';

interface VacancySwipeDeckProps {
  vacancies: Vacancy[];
  cities: City[];
  categories: Category[];
  lang: Language;
  favoriteIds: Set<string>;
  activeNumberMap: Record<string, number>;
  onToggleFavorite: (vacancy: Vacancy) => void;
  onOpenDetail: (vacancy: Vacancy) => void;
  onApply: (vacancy: Vacancy) => void;
}

function SwipeCardItem({
  vacancy,
  city,
  category,
  vacancyNumber,
  lang,
  isFavorite,
  onSwipeLeft,
  onSwipeRight,
  onOpenDetail,
  onApply,
}: {
  vacancy: Vacancy;
  city?: City;
  category?: Category;
  vacancyNumber?: number;
  lang: Language;
  isFavorite: boolean;
  onSwipeLeft: () => void;
  onSwipeRight: () => void;
  onOpenDetail: (v: Vacancy) => void;
  onApply: (v: Vacancy) => void;
}) {
  const dict = translations[lang];
  const prefersReducedMotion = useReducedMotion();
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-220, 0, 220], [-11, 0, 11]);
  const saveOpacity = useTransform(x, [35, 115], [0, 1]);
  const skipOpacity = useTransform(x, [-115, -35], [1, 0]);

  const title = pickLocalized(vacancy.title, lang);
  const cityName = city ? pickLocalized(city.name, lang) : '';
  const country = getCountryByCode(getCityCountryCode(city));
  const countryName = pickLocalized(country.name, lang);
  const categoryName = category ? pickLocalized(category.name, lang) : '';
  const salary = pickLocalized(vacancy.salary, lang);
  const shortDesc = pickLocalized(vacancy.shortDescription, lang);

  const arrivalLabel = vacancy.nextArrivalDate
    ? formatDayMonth(vacancy.nextArrivalDate, lang)
    : '';
  const spotsLabel =
    typeof vacancy.spotsLeft === 'number' && vacancy.spotsLeft > 0
      ? formatSpotsLeft(vacancy.spotsLeft, lang)
      : '';
  const citizenships = formatAcceptedCitizenshipsCompact(
    vacancy.acceptedCitizenships,
    vacancy.acceptedCitizenshipOther,
    lang
  );

  return (
    <motion.div
      style={prefersReducedMotion ? undefined : { x, rotate }}
      drag={prefersReducedMotion ? false : 'x'}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.85}
      onDragEnd={(_, info) => {
        if (info.offset.x > 95 || info.velocity.x > 480) {
          onSwipeRight();
        } else if (info.offset.x < -95 || info.velocity.x < -480) {
          onSwipeLeft();
        }
      }}
      initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.94, y: 12 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: -12 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className="vacancy-card-surface relative cursor-grab overflow-hidden rounded-3xl border-2 border-[#4C1D95]/18 p-5 pl-7 shadow-xl shadow-[#4C1D95]/12 active:cursor-grabbing sm:p-6 sm:pl-8"
    >
      {/* Left luggage perforation */}
      <span
        aria-hidden="true"
        className="passport-perforation pointer-events-none absolute top-4 bottom-4 left-2 w-2 opacity-80"
      />

      {/* Swipe stamp overlays */}
      {!prefersReducedMotion && (
        <>
          <motion.div
            style={{ opacity: saveOpacity }}
            className="pointer-events-none absolute top-5 left-6 z-20 -rotate-12 rounded-xl border-[3px] border-[#0F6B62] bg-[#2EC4B6]/95 px-3 py-1 text-sm font-black tracking-wider text-white uppercase shadow-md"
          >
            ♥ {lang === 'pl' ? 'ZAPISANO' : lang === 'ua' ? 'В ОБРАНЕ' : 'В ИЗБРАННОЕ'}
          </motion.div>
          <motion.div
            style={{ opacity: skipOpacity }}
            className="pointer-events-none absolute top-5 right-6 z-20 rotate-12 rounded-xl border-[3px] border-[#C84312] bg-[#FF6B35]/95 px-3 py-1 text-sm font-black tracking-wider text-white uppercase shadow-md"
          >
            ✕ {lang === 'pl' ? 'DALEJ' : lang === 'ua' ? 'ДАЛІ' : 'ПРОПУСТИТЬ'}
          </motion.div>
        </>
      )}

      {/* Top Passport Stamp & Number */}
      <div className="flex items-center justify-between gap-2">
        <span className="passport-stamp -rotate-2 bg-[#4C1D95]/[0.06] text-[#4C1D95]">
          <span aria-hidden="true">{country.flag}</span>
          <span>{countryName}</span>
        </span>
        <div className="flex items-center gap-2">
          {vacancyNumber !== undefined && (
            <span className="font-mono text-xs font-extrabold text-[#563C7A] tabular-nums">
              №{vacancyNumber}
            </span>
          )}
          {isFavorite && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-rose-100 px-2 py-0.5 text-[11px] font-extrabold text-rose-700">
              <Heart className="h-3 w-3 fill-rose-500" />
            </span>
          )}
        </div>
      </div>

      {/* City & Category */}
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-bold text-[#563C7A]">
        {cityName && (
          <span className="inline-flex items-center gap-1 text-[#4C1D95]">
            <MapPin className="h-3.5 w-3.5 text-[#FF6B35]" />
            <span>{cityName}</span>
          </span>
        )}
        {categoryName && (
          <>
            <span aria-hidden="true">·</span>
            <span>{categoryName}</span>
          </>
        )}
      </div>

      <h3 className="mt-2 text-xl leading-snug font-black text-[#2E1065] sm:text-2xl">
        {title}
      </h3>

      {/* Prominent Net Salary */}
      <div className="mt-3 rounded-2xl border border-[#FF6B35]/30 bg-[#FF6B35]/[0.09] px-3.5 py-2.5">
        <div className="font-mono text-xl font-extrabold text-[#C84312] tabular-nums sm:text-2xl">
          {salary}
        </div>
      </div>

      {/* Key details */}
      <div className="mt-3 space-y-1.5 text-xs font-bold text-[#2E1065]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#4A2B73]">
          {vacancy.workHours && (
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-[#4C1D95]" />
              <span>
                {vacancy.workHours === '8h'
                  ? '8 h'
                  : vacancy.workHours === '10_12h'
                    ? '10–12 h'
                    : lang === 'pl'
                      ? 'Elastyczny'
                      : lang === 'ua'
                        ? 'Гнучкий'
                        : 'Гибкий'}
              </span>
            </span>
          )}
          {vacancy.tags.includes('housing') && (
            <span className="inline-flex items-center gap-1 text-[#0F6B62]">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#2EC4B6]" />
              <span>{dict.tags.housing}</span>
            </span>
          )}
          {(arrivalLabel || spotsLabel) && (
            <span className="inline-flex items-center gap-1 text-[#4C1D95]">
              <Calendar className="h-3.5 w-3.5 text-[#FF6B35]" />
              <span>{[arrivalLabel, spotsLabel].filter(Boolean).join(' · ')}</span>
            </span>
          )}
        </div>

        {citizenships && (
          <div className="text-xs font-bold text-[#563C7A]">
            {lang === 'pl' ? 'Obywatelstwo:' : lang === 'ua' ? 'Приймають:' : 'Принимают:'}{' '}
            <span className="font-extrabold text-[#4C1D95]">{citizenships}</span>
          </div>
        )}
      </div>

      {shortDesc && (
        <p className="mt-3 line-clamp-3 text-sm leading-relaxed font-semibold text-[#2E1065]/80">
          {shortDesc}
        </p>
      )}

      {/* Direct action buttons on card */}
      <div className="mt-5 grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => onOpenDetail(vacancy)}
          className="btn-sticker inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-[#4C1D95]/25 bg-white px-3 py-2.5 text-sm font-extrabold text-[#4C1D95]"
        >
          <Eye className="h-4 w-4" />
          <span>{dict.vacancy.details}</span>
        </button>
        <button
          type="button"
          onClick={() => onApply(vacancy)}
          className="btn-sticker inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-[#E8521D] to-[#FF6B35] px-3 py-2.5 text-sm font-extrabold text-white shadow-md shadow-[#FF6B35]/25"
        >
          <span>{dict.vacancy.apply}</span>
          <ArrowUpRight className="h-4 w-4" />
        </button>
      </div>
    </motion.div>
  );
}

export const VacancySwipeDeck = React.memo(function VacancySwipeDeck({
  vacancies,
  cities,
  categories,
  lang,
  favoriteIds,
  activeNumberMap,
  onToggleFavorite,
  onOpenDetail,
  onApply,
}: VacancySwipeDeckProps) {
  const [deckIndex, setDeckIndex] = useState(0);

  useEffect(() => {
    setDeckIndex(0);
  }, [vacancies]);

  const currentVacancy = vacancies[deckIndex];
  const nextVacancy = vacancies[deckIndex + 1];
  const cityMap = React.useMemo(() => new Map(cities.map((c) => [c.id, c])), [cities]);
  const categoryMap = React.useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const handleSkip = () => {
    setDeckIndex((prev) => prev + 1);
  };

  const handleSaveAndNext = () => {
    if (currentVacancy && !favoriteIds.has(currentVacancy.id)) {
      onToggleFavorite(currentVacancy);
    }
    setDeckIndex((prev) => prev + 1);
  };

  if (!currentVacancy) {
    return (
      <div className="passport-paper-grain mx-auto max-w-md rounded-3xl border border-[#4C1D95]/18 bg-white/95 p-7 text-center shadow-lg">
        <p className="font-hand text-3xl font-bold text-[#4C1D95]">
          {lang === 'pl'
            ? 'To już wszystkie karty!'
            : lang === 'ua'
              ? 'Усі картки переглянуто!'
              : 'Все карточки просмотрены!'}
        </p>
        <p className="mt-2 text-sm font-semibold text-[#563C7A]">
          {lang === 'pl'
            ? 'Możesz zacząć przeglądanie od początku lub zmienić filtry.'
            : lang === 'ua'
              ? 'Можна почати перегляд спочатку або змінити фільтри.'
              : 'Можно начать просмотр сначала или изменить фильтры.'}
        </p>
        <button
          type="button"
          onClick={() => setDeckIndex(0)}
          className="btn-sticker mt-5 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#4C1D95] px-5 py-2.5 text-sm font-extrabold text-white"
        >
          <RotateCcw className="h-4 w-4" />
          <span>
            {lang === 'pl'
              ? 'Przeglądaj ponownie'
              : lang === 'ua'
                ? 'Листати спочатку'
                : 'Листать сначала'}
          </span>
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg">
      {/* Progress & swipe gesture instruction */}
      <div className="mb-3 flex items-center justify-between gap-2 text-xs font-extrabold text-[#563C7A]">
        <span className="font-hand text-xl leading-none font-bold text-[#C84312]">
          {lang === 'pl'
            ? '← przesuń w lewo (pomiń) · w prawo (zapisz ♥) →'
            : lang === 'ua'
              ? '← свайп вліво (далі) · вправо (в обране ♥) →'
              : '← свайп влево (дальше) · вправо (в избранное ♥) →'}
        </span>
        <span className="shrink-0 rounded-lg bg-[#4C1D95]/10 px-2.5 py-1 font-mono text-xs font-black text-[#4C1D95] tabular-nums">
          {deckIndex + 1} / {vacancies.length}
        </span>
      </div>

      {/* Stacked card visual container */}
      <div className="relative pb-2">
        {nextVacancy && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-3 top-3 -bottom-1 rounded-3xl border border-[#4C1D95]/15 bg-[#FFFBF2] opacity-80 shadow-sm"
          />
        )}

        <AnimatePresence mode="wait">
          <SwipeCardItem
            key={currentVacancy.id}
            vacancy={currentVacancy}
            city={cityMap.get(currentVacancy.cityId)}
            category={categoryMap.get(currentVacancy.categoryId)}
            vacancyNumber={activeNumberMap[currentVacancy.id]}
            lang={lang}
            isFavorite={favoriteIds.has(currentVacancy.id)}
            onSwipeLeft={handleSkip}
            onSwipeRight={handleSaveAndNext}
            onOpenDetail={onOpenDetail}
            onApply={onApply}
          />
        </AnimatePresence>
      </div>

      {/* Large thumb-friendly Swipe Controls */}
      <div className="mt-4 flex items-center justify-center gap-4">
        <button
          type="button"
          onClick={handleSkip}
          className="btn-sticker flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-[#4C1D95]/20 bg-white px-4 text-sm font-extrabold text-[#563C7A] hover:border-[#FF6B35] hover:text-[#C84312]"
        >
          <X className="h-5 w-5" />
          <span>
            {lang === 'pl' ? 'Pomiń' : lang === 'ua' ? 'Пропустити' : 'Пропустить'}
          </span>
        </button>

        <button
          type="button"
          onClick={handleSaveAndNext}
          className="btn-sticker flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-[#0F6B62] bg-[#2EC4B6] px-4 text-sm font-extrabold text-[#083B36] shadow-md shadow-[#2EC4B6]/25 hover:brightness-105"
        >
          <Heart className="h-5 w-5 fill-[#083B36]" />
          <span>
            {lang === 'pl' ? 'Zapisz ♥' : lang === 'ua' ? 'В обране ♥' : 'В избранное ♥'}
          </span>
        </button>
      </div>
    </div>
  );
});
