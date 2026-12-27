import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUpRight,
  Briefcase,
  Calculator,
  Calendar,
  Check,
  Heart,
  MapPin,
  MessageCircle,
  Phone,
  Send,
  Users,
  X,
} from 'lucide-react';
import { pickLocalized, translations } from '../i18n/translations';
import { getCityCountryCode, getCountryByCode } from '../services/storageService';
import { AgencyContacts, Category, City, Language, Vacancy, VacancyTag } from '../types';
import { formatAcceptedCitizenships } from '../utils/citizenship';
import { formatDayMonth, formatSpotsLeft } from '../utils/dateUtils';
import {
  buildTelegramLink,
  buildViberLink,
  buildWhatsAppLink,
  sanitizePhoneE164,
} from '../services/telegramService';
import { VacancyShareMenu } from './VacancyShareMenu';

interface VacancyDetailModalProps {
  vacancy: Vacancy | null;
  vacancyNumber?: number;
  city?: City;
  category?: Category;
  allActiveVacancies?: Vacancy[];
  cities?: City[];
  categories?: Category[];
  activeNumberMap?: Record<string, number>;
  contacts: AgencyContacts;
  lang: Language;
  isFavorite?: boolean;
  onToggleFavorite?: (vacancy: Vacancy) => void;
  onSelectVacancy?: (vacancy: Vacancy) => void;
  onClose: () => void;
  onApply: (vacancy: Vacancy) => void;
  onCalculate: (vacancy: Vacancy) => void;
  onShareCopied: () => void;
}

const TAG_STYLES: Record<VacancyTag, string> = {
  urgent: 'bg-fuchsia-100 text-fuchsia-900 border-fuchsia-300/80',
  housing: 'bg-purple-100 text-purple-900 border-purple-300/80',
  noExperience: 'bg-violet-100 text-violet-900 border-violet-300/80',
  forMen: 'bg-amber-100 text-amber-950 border-amber-400/80',
  forWomen: 'bg-rose-100 text-rose-900 border-rose-300/80',
  forCouples: 'bg-pink-100 text-pink-900 border-pink-300/80',
};

export function VacancyDetailModal({
  vacancy,
  vacancyNumber,
  city,
  category,
  allActiveVacancies = [],
  cities = [],
  categories = [],
  activeNumberMap = {},
  contacts,
  lang,
  isFavorite = false,
  onToggleFavorite,
  onSelectVacancy,
  onClose,
  onApply,
  onCalculate,
  onShareCopied,
}: VacancyDetailModalProps) {
  const dict = translations[lang];
  const [friendCopied, setFriendCopied] = useState(false);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (vacancy && scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
  }, [vacancy?.id]);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const isModalOpen = Boolean(vacancy);

  // Lock background page scroll while modal is open so mobile touch swipes scroll only the vacancy
  useEffect(() => {
    if (!isModalOpen) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isModalOpen]);

  const similarVacancies = useMemo(() => {
    if (!vacancy || allActiveVacancies.length <= 1) return [] as Vacancy[];
    const scored = allActiveVacancies
      .filter((v) => v.id !== vacancy.id && v.status === 'active')
      .map((candidate) => {
        let score = 0;
        if (candidate.cityId === vacancy.cityId) score += 4;
        if (candidate.categoryId === vacancy.categoryId) score += 3;
        const sharedTags = candidate.tags.filter((t) => vacancy.tags.includes(t)).length;
        score += Math.min(sharedTags, 3);
        if (
          candidate.acceptedCitizenships &&
          vacancy.acceptedCitizenships &&
          candidate.acceptedCitizenships.some((c) => vacancy.acceptedCitizenships?.includes(c))
        ) {
          score += 1;
        }
        return { vacancy: candidate, score };
      })
      .filter((item) => item.score >= 3)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
    return scored.map((s) => s.vacancy);
  }, [vacancy, allActiveVacancies]);

  const telHref = contacts.phone ? `tel:${sanitizePhoneE164(contacts.phone)}` : '';
  const tgHref = buildTelegramLink(contacts.telegram, contacts.phone);
  const waBaseHref = buildWhatsAppLink(contacts.whatsapp || contacts.phone);
  const vacancyTitle = vacancy ? pickLocalized(vacancy.title, lang) : '';
  const waTitleWithNumber = vacancyNumber ? `№${vacancyNumber} «${vacancyTitle}»` : `«${vacancyTitle}»`;
  const waHref =
    waBaseHref && vacancyTitle
      ? `${waBaseHref}?text=${encodeURIComponent(`${dict.vacancy.checkAvailabilityPrefill} ${waTitleWithNumber}`)}`
      : waBaseHref;
  const viberHref = buildViberLink(contacts.viber || contacts.phone);

  const handleInviteFriend = async () => {
    if (!vacancy) return;
    const origin =
      typeof window !== 'undefined' && window.location.origin !== 'null'
        ? window.location.origin
        : '';
    const referralLink = origin
      ? `${origin}/?vacancy=${encodeURIComponent(vacancy.id)}&src=referral`
      : '';
    const cityLabel = city ? pickLocalized(city.name, lang) : '';
    const salaryLabel = pickLocalized(vacancy.salary, lang);
    const inviteText =
      lang === 'pl'
        ? `Hej! Zobacz tę ofertę pracy: ${vacancyTitle}${cityLabel ? ` (${cityLabel})` : ''} — ${salaryLabel}. Możemy pojechać razem! ${referralLink}`
        : lang === 'ua'
          ? `Привіт! Подивись цю вакансію: ${vacancyTitle}${cityLabel ? ` (${cityLabel})` : ''} — ${salaryLabel}. Можемо поїхати разом! ${referralLink}`
          : `Привет! Посмотри эту вакансию: ${vacancyTitle}${cityLabel ? ` (${cityLabel})` : ''} — ${salaryLabel}. Можем поехать вместе! ${referralLink}`;

    try {
      if (typeof navigator !== 'undefined' && 'share' in navigator && typeof navigator.share === 'function') {
        await navigator.share({ title: vacancyTitle, text: inviteText, url: referralLink || undefined });
        return;
      }
    } catch {
      // Fall back to clipboard copy if share sheet dismissed/blocked
    }

    try {
      await navigator.clipboard.writeText(inviteText);
    } catch {
      const el = document.createElement('textarea');
      el.value = inviteText;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setFriendCopied(true);
    onShareCopied();
    window.setTimeout(() => setFriendCopied(false), 2200);
  };

  const country = city ? getCountryByCode(getCityCountryCode(city)) : null;

  return (
    <AnimatePresence>
      {vacancy && (
        <div
          className="fixed inset-0 z-50 flex h-[100dvh] w-full items-end justify-center overflow-hidden p-0 sm:items-center sm:p-6"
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
            exit={{ opacity: 0, y: 18, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="glass-panel-strong relative z-10 flex h-[92dvh] max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl sm:h-auto sm:max-h-[90dvh] sm:rounded-3xl"
          >
            {/* Slim Sticky Top Bar — keeps >= 75% of mobile screen free for smooth reading & scrolling */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-purple-200/80 px-4 py-3 sm:px-8 sm:py-4">
              <div className="flex min-w-0 items-center gap-2 text-xs font-semibold text-[#6B4C8A]">
                {vacancyNumber !== undefined && (
                  <span className="inline-flex shrink-0 items-center rounded-lg border border-purple-300/80 bg-[#F3E8FF] px-2.5 py-0.5 font-mono text-xs font-extrabold text-[#6B21A8] tabular-nums">
                    № {vacancyNumber}
                  </span>
                )}
                {city && country && (
                  <span className="inline-flex min-w-0 items-center gap-1 truncate font-bold text-[#7E22CE]">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      {country.flag} {pickLocalized(city.name, lang)}
                    </span>
                  </span>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {onToggleFavorite && (
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(vacancy)}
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
                    className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-all sm:h-10 sm:w-10 ${
                      isFavorite
                        ? 'border-rose-300 bg-rose-50 text-rose-600'
                        : 'border-amber-900/20 bg-[#FAF0D7]/90 text-[#4A2B73] hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600'
                    }`}
                  >
                    <Heart className={`h-4 w-4 sm:h-5 sm:w-5 ${isFavorite ? 'fill-rose-500 text-rose-600' : ''}`} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={dict.vacancy.close}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-900/20 bg-[#FAF0D7]/90 text-[#4A2B73] transition-colors hover:bg-[#F3E8FF] hover:text-[#2E1065] sm:h-10 sm:w-10"
                >
                  <X className="h-4 w-4 sm:h-5 sm:w-5" />
                </button>
              </div>
            </div>

            {/* Full Scrollable Body — includes title, salary, arrival date, description, contacts & share */}
            <div
              ref={scrollBodyRef}
              className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain touch-pan-y px-5 py-5 sm:space-y-6 sm:px-8 sm:py-6"
            >
              {/* Vacancy Headline, Location, Salary & Arrival */}
              <div className="border-b border-purple-200/70 pb-4">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-[#6B4C8A]">
                  {city && country && (
                    <span className="inline-flex items-center gap-1 text-[#7E22CE]">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {country.flag} {pickLocalized(city.name, lang)},{' '}
                        {pickLocalized(country.name, lang)}
                      </span>
                    </span>
                  )}
                  {category && (
                    <>
                      {city && <span aria-hidden="true">·</span>}
                      <span className="inline-flex items-center gap-1">
                        <Briefcase className="h-3.5 w-3.5 shrink-0" />
                        <span>{pickLocalized(category.name, lang)}</span>
                      </span>
                    </>
                  )}
                </div>

                <h2 className="mt-2 font-sans text-xl leading-snug font-extrabold tracking-tight text-[#2E1065] sm:text-2xl">
                  {pickLocalized(vacancy.title, lang)}
                </h2>

                {lang !== 'ru' &&
                  Boolean(vacancy.title.ru?.trim()) &&
                  vacancy.title[lang]?.trim() === vacancy.title.ru.trim() &&
                  /[а-яёА-ЯЁ]/.test(vacancy.title.ru) && (
                    <span className="mt-1.5 inline-flex items-center rounded-md border border-amber-500/50 bg-amber-100/85 px-2.5 py-0.5 text-xs font-bold text-amber-950">
                      {lang === 'pl' ? 'Opis w języku rosyjskim' : 'Текст російською'}
                    </span>
                  )}

                <div className="mt-2 font-mono text-lg font-bold text-[#7E22CE] tabular-nums">
                  {pickLocalized(vacancy.salary, lang)}
                </div>

                {(() => {
                  const arrivalDateLabel = vacancy.nextArrivalDate
                    ? formatDayMonth(vacancy.nextArrivalDate, lang)
                    : '';
                  const spotsLabel =
                    typeof vacancy.spotsLeft === 'number' && vacancy.spotsLeft > 0
                      ? formatSpotsLeft(vacancy.spotsLeft, lang)
                      : '';
                  const arrivalPrefix =
                    lang === 'pl' ? 'Przyjazd' : lang === 'ua' ? 'Заїзд' : 'Заезд';
                  const summary = [
                    arrivalDateLabel ? `${arrivalPrefix} ${arrivalDateLabel}` : '',
                    spotsLabel,
                  ]
                    .filter(Boolean)
                    .join(' · ');
                  if (!summary) return null;
                  const lowSpots =
                    typeof vacancy.spotsLeft === 'number' &&
                    vacancy.spotsLeft > 0 &&
                    vacancy.spotsLeft <= 3;
                  return (
                    <div
                      className={`mt-2.5 inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold ${
                        lowSpots
                          ? 'border-rose-300 bg-rose-50 text-rose-900'
                          : 'border-amber-500/45 bg-amber-100/90 text-amber-950'
                      }`}
                    >
                      <Calendar className="h-3.5 w-3.5 shrink-0" />
                      <span>{summary}</span>
                    </div>
                  );
                })()}
              </div>

              {vacancy.tags.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-bold text-[#4A2B73]">
                    {dict.vacancy.conditionsTitle}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {vacancy.tags.map((tag) => (
                      <span
                        key={tag}
                        className={`inline-flex items-center rounded-lg border px-3 py-1.5 text-xs font-bold ${TAG_STYLES[tag]}`}
                      >
                        {dict.tags[tag]}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {vacancy.acceptedCitizenships && vacancy.acceptedCitizenships.length > 0 && (
                <div className="rounded-xl border border-purple-200/90 bg-[#F3E8FF]/65 px-3.5 py-2.5 text-xs font-bold text-[#2E1065]">
                  <span className="text-[#6B21A8]">
                    {lang === 'pl'
                      ? 'Przyjmowane obywatelstwo: '
                      : lang === 'ua'
                        ? 'Приймають громадян: '
                        : 'Принимают граждан: '}
                  </span>
                  <span>
                    {formatAcceptedCitizenships(
                      vacancy.acceptedCitizenships,
                      vacancy.acceptedCitizenshipOther,
                      lang
                    )}
                  </span>
                </div>
              )}

              <div>
                <h3 className="font-sans text-sm font-extrabold text-[#2E1065]">
                  {dict.vacancy.fullDescription}
                </h3>
                <div className="mt-3 space-y-2 whitespace-pre-line font-sans text-[15px] leading-relaxed font-medium text-[#3B1F60]">
                  {pickLocalized(vacancy.fullDescription, lang) ||
                    pickLocalized(vacancy.shortDescription, lang)}
                </div>
              </div>

              {/* Direct Recruiter Contact Strip */}
              <div className="rounded-2xl border border-amber-900/15 bg-[#EFE1B8]/75 p-4">
                <p className="text-xs font-extrabold text-[#2E1065]">
                  {dict.vacancy.directContactTitle}
                </p>
                <p className="mt-1 text-xs font-bold text-[#7E22CE]">
                  {dict.vacancy.checkAvailabilityNote}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {telHref && (
                    <a
                      href={telHref}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#4C1D95] px-3.5 py-1.5 text-xs font-bold text-white hover:opacity-90 whitespace-nowrap"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      <span className="font-mono tabular-nums">{contacts.phone}</span>
                    </a>
                  )}
                  {viberHref && (
                    <a
                      href={viberHref}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#9333EA] px-3.5 py-1.5 text-xs font-bold text-white hover:opacity-90 whitespace-nowrap"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>Viber</span>
                    </a>
                  )}
                  {contacts.whatsapp && contacts.whatsapp !== contacts.phone && (
                    <a
                      href={waHref || tgHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3.5 py-1.5 font-mono text-xs font-bold text-[#2E1065] tabular-nums hover:bg-[#F3E8FF] whitespace-nowrap"
                    >
                      <MessageCircle className="h-3.5 w-3.5 text-[#166534]" />
                      <span>{contacts.whatsapp}</span>
                    </a>
                  )}
                  {waHref && (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#166534] px-3.5 py-1.5 text-xs font-bold text-white hover:opacity-90 whitespace-nowrap"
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
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#7E22CE] px-3.5 py-1.5 text-xs font-bold text-white hover:opacity-90 whitespace-nowrap"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Telegram</span>
                    </a>
                  )}
                </div>
              </div>

              {/* 1-Click Share Vacancy to Friends / Partner (WhatsApp / Telegram / Viber / Copy) */}
              <VacancyShareMenu
                vacancy={vacancy}
                vacancyNumber={vacancyNumber}
                city={city}
                category={category}
                lang={lang}
                onShareCopied={onShareCopied}
                variant="inline-strip"
              />

              {/* Similar Vacancies Section */}
              {similarVacancies.length > 0 && onSelectVacancy && (
                <div className="space-y-3 border-t border-amber-900/15 pt-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-sans text-sm font-extrabold text-[#2E1065]">
                      {lang === 'pl'
                        ? 'Podobne oferty w tym mieście lub branży'
                        : lang === 'ua'
                          ? 'Схожі вакансії в цьому місті або сфері'
                          : 'Похожие вакансии в этом городе или сфере'}
                    </h3>
                    <span className="font-mono text-[11px] font-bold text-[#7E22CE]">
                      {similarVacancies.length}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    {similarVacancies.map((sim) => {
                      const simCity = cities.find((c) => c.id === sim.cityId);
                      const simCat = categories.find((c) => c.id === sim.categoryId);
                      const simCountry = getCountryByCode(getCityCountryCode(simCity));
                      const simNum = activeNumberMap[sim.id];
                      return (
                        <button
                          key={sim.id}
                          type="button"
                          onClick={() => onSelectVacancy(sim)}
                          className="group flex flex-col justify-between rounded-2xl border border-amber-900/20 bg-[#FAF0D7]/90 p-3 text-left transition-all hover:border-[#9333EA] hover:bg-[#F8F1FF] hover:shadow-xs"
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-1 text-[10px] font-bold text-[#6B4C8A]">
                              {simNum !== undefined && (
                                <span className="rounded bg-[#F3E8FF] px-1.5 py-0.5 font-mono font-extrabold text-[#6B21A8]">
                                  №{simNum}
                                </span>
                              )}
                              <span className="truncate">
                                {simCountry.flag}{' '}
                                {simCity ? pickLocalized(simCity.name, lang) : pickLocalized(simCountry.name, lang)}
                              </span>
                            </div>
                            <p className="mt-1.5 line-clamp-2 text-xs font-extrabold leading-snug text-[#2E1065] group-hover:text-[#7E22CE]">
                              {pickLocalized(sim.title, lang)}
                            </p>
                            {simCat && (
                              <p className="mt-1 truncate text-[10px] font-semibold text-[#6B4C8A]">
                                {pickLocalized(simCat.name, lang)}
                              </p>
                            )}
                          </div>
                          <div className="mt-2.5 flex items-center justify-between gap-1 border-t border-amber-900/10 pt-2">
                            <span className="truncate font-mono text-xs font-extrabold text-[#7E22CE] tabular-nums">
                              {pickLocalized(sim.salary, lang)}
                            </span>
                            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#9333EA] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Slim Sticky Footer — single clean row on mobile so it never eats screen height */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-amber-900/15 bg-[#EFE1B8]/85 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-8 sm:py-4">
              <div className="flex shrink-0 items-center gap-2">
                <VacancyShareMenu
                  vacancy={vacancy}
                  vacancyNumber={vacancyNumber}
                  city={city}
                  category={category}
                  lang={lang}
                  onShareCopied={onShareCopied}
                  variant="button"
                  align="left"
                />

                <button
                  type="button"
                  onClick={handleInviteFriend}
                  className="hidden min-h-[44px] items-center justify-center gap-2 rounded-xl border border-emerald-400/60 bg-emerald-50 px-3.5 py-2.5 text-sm font-bold text-emerald-900 transition-colors hover:bg-emerald-100 md:inline-flex whitespace-nowrap"
                >
                  {friendCopied ? (
                    <Check className="h-4 w-4 text-emerald-700" />
                  ) : (
                    <Users className="h-4 w-4 text-emerald-700" />
                  )}
                  <span>
                    {friendCopied
                      ? lang === 'pl'
                        ? 'Skopiowano!'
                        : lang === 'ua'
                          ? 'Скопійовано!'
                          : 'Скопировано!'
                      : lang === 'pl'
                        ? 'Wyślij znajomemu'
                        : lang === 'ua'
                          ? 'Поїхати з другом'
                          : 'Поехать с другом'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const chosen = vacancy;
                    onClose();
                    onCalculate(chosen);
                  }}
                  title={dict.vacancy.calculate}
                  aria-label={dict.vacancy.calculate}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-xl border border-purple-400/50 bg-[#F3E8FF] px-3 py-2.5 text-xs font-bold text-[#6B21A8] transition-colors hover:border-[#9333EA] hover:bg-[#E9D5FF] hover:text-[#2E1065] sm:px-3.5 sm:text-sm whitespace-nowrap"
                >
                  <Calculator className="h-4 w-4 shrink-0" />
                  <span className="hidden sm:inline">{dict.vacancy.calculate}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  const chosen = vacancy;
                  onClose();
                  onApply(chosen);
                }}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-purple-500/25 transition-all hover:from-[#7E22CE] hover:to-[#9333EA] sm:flex-none sm:px-6 whitespace-nowrap"
              >
                <span>{dict.vacancy.apply}</span>
                <ArrowUpRight className="h-4 w-4 shrink-0" />
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
