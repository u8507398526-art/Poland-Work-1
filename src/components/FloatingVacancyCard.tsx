import React from 'react';
import { motion } from 'motion/react';
import {
  ArrowUpRight,
  Calculator,
  Calendar,
  Eye,
  Heart,
  MapPin,
  MessageCircle,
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

const TAG_STYLES: Record<VacancyTag, string> = {
  urgent: 'bg-fuchsia-100/90 text-fuchsia-900 border-fuchsia-300/80',
  housing: 'bg-purple-100/90 text-purple-900 border-purple-300/75',
  noExperience: 'bg-violet-100/90 text-violet-900 border-violet-300/75',
  forMen: 'bg-amber-100/90 text-amber-950 border-amber-400/75',
  forWomen: 'bg-rose-100/90 text-rose-900 border-rose-300/80',
  forCouples: 'bg-pink-100/85 text-pink-900 border-pink-300/75',
};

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

  const title = pickLocalized(vacancy.title, lang);
  const cityName = city ? pickLocalized(city.name, lang) : '';
  const country = getCountryByCode(getCityCountryCode(city));
  const countryName = pickLocalized(country.name, lang);
  const categoryName = category ? pickLocalized(category.name, lang) : '';
  const salary = pickLocalized(vacancy.salary, lang);
  const shortDesc = pickLocalized(vacancy.shortDescription, lang);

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
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.06 }}
      transition={{
        duration: 0.38,
        delay: Math.min((index % 6) * 0.045, 0.22),
        ease: [0.22, 1, 0.36, 1],
      }}
      className="vacancy-levitate cv-auto h-full"
    >
      <article
        onClick={handleCardClick}
        className="vacancy-card-surface group relative flex h-full cursor-pointer flex-col justify-between rounded-2xl p-5 text-left sm:p-6"
      >
        <div>
          {/* Clean top location, category & active vacancy number */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-bold text-[#4A2B73]">
              <span className="inline-flex items-center gap-1 text-[#7E22CE]">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {country.flag} {cityName ? `${cityName}, ${countryName}` : countryName}
                </span>
              </span>
              {categoryName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{categoryName}</span>
                </>
              )}
            </div>
            <div className="relative z-10 flex shrink-0 items-center gap-1.5">
              {vacancyNumber !== undefined && (
                <span className="rounded-lg border border-purple-300/80 bg-[#F3E8FF]/95 px-2.5 py-0.5 font-mono text-xs font-extrabold text-[#6B21A8] tabular-nums">
                  № {vacancyNumber}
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
                  className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-all ${
                    isFavorite
                      ? 'border-rose-300 bg-rose-50 text-rose-600 shadow-xs'
                      : 'border-amber-900/20 bg-[#FAF0D7]/90 text-[#6B4C8A] hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600'
                  }`}
                >
                  <Heart className={`h-4 w-4 ${isFavorite ? 'fill-rose-500 text-rose-600' : ''}`} />
                </button>
              )}
            </div>
          </div>

          {/* Vacancy Title — clean accessible button without fragile ::after overlay */}
          <h3 className="mt-2.5 font-sans text-[18px] leading-snug font-extrabold tracking-tight text-[#2E1065] transition-colors group-hover:text-[#7E22CE]">
            <button
              type="button"
              data-no-press-scale="true"
              onClick={handleOpenDetailClick}
              className="w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9333EA]"
            >
              {title}
            </button>
          </h3>

          {isUntranslatedRussian && (
            <span className="mt-1.5 inline-flex items-center rounded-md border border-amber-500/50 bg-amber-100/85 px-2 py-0.5 text-[11px] font-bold text-amber-950">
              {lang === 'pl' ? 'Opis w języku rosyjskim' : 'Текст російською'}
            </span>
          )}

          {/* Salary highlight */}
          <div className="mt-2.5 font-mono text-base font-bold text-[#7E22CE] tabular-nums">
            {salary}
          </div>

          {/* Nearest arrival date & remaining spots */}
          {arrivalSummary && (
            <div
              className={`mt-2.5 inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-extrabold ${
                isLowSpots
                  ? 'border-rose-300/90 bg-rose-50/95 text-rose-900'
                  : 'border-amber-500/45 bg-amber-100/90 text-amber-950'
              }`}
            >
              <Calendar className="h-3.5 w-3.5 shrink-0" />
              <span>{arrivalSummary}</span>
            </div>
          )}

          {/* Condition tags */}
          {vacancy.tags.length > 0 && (
            <div className="mt-3.5 flex flex-wrap gap-1.5">
              {vacancy.tags.map((tag) => (
                <span
                  key={tag}
                  className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-bold whitespace-nowrap ${TAG_STYLES[tag]}`}
                >
                  {dict.tags[tag]}
                </span>
              ))}
            </div>
          )}

          {/* Accepted citizenships badge */}
          {acceptedCitizenshipsCompact && (
            <div
              title={acceptedCitizenshipsFull}
              className="mt-3 inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-xl border border-purple-300/75 bg-[#F3E8FF]/85 px-2.5 py-1 text-xs font-extrabold text-[#4C1D95]"
            >
              <span className="text-[#7E22CE]">
                {lang === 'pl' ? '🛂 Obywatelstwo:' : lang === 'ua' ? '🛂 Приймають:' : '🛂 Принимают:'}
              </span>
              <span className="truncate">{acceptedCitizenshipsCompact}</span>
            </div>
          )}

          {/* Age match indicator when public age filter is active */}
          {ageFilterActive && (
            <div
              className={`mt-2.5 inline-flex max-w-full items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-bold ${
                resolvedMaxAge !== null
                  ? 'border-emerald-300/85 bg-emerald-50/90 text-emerald-900'
                  : 'border-amber-300/80 bg-amber-50/90 text-amber-900'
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

          {/* Short Description — crisp high-contrast ink */}
          <p className="mt-4 line-clamp-3 font-sans text-[14.5px] leading-relaxed font-medium text-[#3B1F60]">
            {shortDesc}
          </p>

          {/* Availability inquiry reminder */}
          <p className="mt-3.5 inline-flex items-start gap-1.5 text-xs font-bold text-[#7E22CE]">
            <MessageCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{dict.vacancy.checkAvailabilityShort}</span>
          </p>
        </div>

        {/* Footer actions — clear Details + Apply buttons plus Calculator & Share */}
        <div
          data-card-action="true"
          className="relative z-10 mt-5 flex flex-col gap-2 border-t border-amber-900/15 pt-4"
        >
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleOpenDetailClick}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-purple-400/55 bg-[#F3E8FF]/95 px-2.5 py-2 text-[13px] font-bold text-[#581C87] transition-colors duration-150 hover:border-[#9333EA] hover:bg-[#E9D5FF] hover:text-[#2E1065] sm:px-3 sm:text-sm whitespace-nowrap"
            >
              <Eye className="h-4 w-4 shrink-0" />
              <span>{dict.vacancy.details}</span>
            </button>

            <button
              type="button"
              onClick={handleApplyClick}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-2.5 py-2 text-[13px] font-semibold text-white shadow-sm shadow-purple-500/25 transition-all duration-150 hover:from-[#7E22CE] hover:to-[#9333EA] hover:shadow-md hover:shadow-purple-500/35 active:scale-[0.98] sm:px-3 sm:text-sm whitespace-nowrap"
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
              className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-purple-400/45 bg-[#FAF0D7]/90 px-3 py-2 text-xs font-bold text-[#581C87] transition-colors duration-150 hover:border-[#9333EA] hover:bg-[#F3E8FF] hover:text-[#2E1065] whitespace-nowrap"
            >
              <Calculator className="h-4 w-4 shrink-0" />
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
