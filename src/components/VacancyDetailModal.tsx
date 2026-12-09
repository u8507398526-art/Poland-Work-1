import { useState } from 'react';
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
  Share2,
  Users,
  X,
} from 'lucide-react';
import { pickLocalized, translations } from '../i18n/translations';
import { getCityCountryCode, getCountryByCode } from '../services/storageService';
import { AgencyContacts, Category, City, Language, Vacancy, VacancyTag } from '../types';
import { formatAcceptedCitizenships } from '../utils/citizenship';
import { formatDayMonth, formatSpotsLeft } from '../utils/dateUtils';
import { buildShareableVacancyText } from '../utils/postGenerator';
import {
  buildTelegramLink,
  buildViberLink,
  buildWhatsAppLink,
  sanitizePhoneE164,
} from '../services/telegramService';

interface VacancyDetailModalProps {
  vacancy: Vacancy | null;
  vacancyNumber?: number;
  city?: City;
  category?: Category;
  contacts: AgencyContacts;
  lang: Language;
  isFavorite?: boolean;
  onToggleFavorite?: (vacancy: Vacancy) => void;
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
  contacts,
  lang,
  isFavorite = false,
  onToggleFavorite,
  onClose,
  onApply,
  onCalculate,
  onShareCopied,
}: VacancyDetailModalProps) {
  const dict = translations[lang];
  const [copied, setCopied] = useState(false);
  const [friendCopied, setFriendCopied] = useState(false);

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

  const handleShare = async () => {
    if (!vacancy) return;
    const text = buildShareableVacancyText(vacancy, city, category, lang, vacancyNumber);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const el = document.createElement('textarea');
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setCopied(true);
    onShareCopied();
    window.setTimeout(() => setCopied(false), 2000);
  };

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

  return (
    <AnimatePresence>
      {vacancy && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-6"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#2E1065]/40 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="glass-panel-strong relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-purple-200/80 px-6 py-5 sm:px-8">
              <div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-[#6B4C8A]">
                  {vacancyNumber !== undefined && (
                    <span className="inline-flex items-center rounded-lg border border-purple-300/80 bg-[#F3E8FF] px-2.5 py-0.5 font-mono text-xs font-extrabold text-[#6B21A8] tabular-nums">
                      № {vacancyNumber}
                    </span>
                  )}
                  {city && (() => {
                    const country = getCountryByCode(getCityCountryCode(city));
                    return (
                      <span className="inline-flex items-center gap-1 text-[#7E22CE]">
                        <MapPin className="h-3.5 w-3.5" />
                        <span>
                          {country.flag} {pickLocalized(city.name, lang)},{' '}
                          {pickLocalized(country.name, lang)}
                        </span>
                      </span>
                    );
                  })()}
                  {category && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Briefcase className="h-3.5 w-3.5" />
                        {pickLocalized(category.name, lang)}
                      </span>
                    </>
                  )}
                </div>
                <h2 className="mt-2 font-sans text-xl leading-snug font-extrabold tracking-tight text-[#2E1065] sm:text-2xl">
                  {pickLocalized(vacancy.title, lang)}
                </h2>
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
                    className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-all ${
                      isFavorite
                        ? 'border-rose-300 bg-rose-50 text-rose-600'
                        : 'border-amber-900/20 bg-[#FAF0D7]/90 text-[#4A2B73] hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600'
                    }`}
                  >
                    <Heart className={`h-5 w-5 ${isFavorite ? 'fill-rose-500 text-rose-600' : ''}`} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={dict.vacancy.close}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-900/20 bg-[#FAF0D7]/90 text-[#4A2B73] transition-colors hover:bg-[#F3E8FF] hover:text-[#2E1065]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="space-y-6 overflow-y-auto px-6 py-6 sm:px-8">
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
            </div>

            {/* Footer */}
            <div className="flex flex-col-reverse gap-2.5 border-t border-amber-900/15 bg-[#EFE1B8]/70 px-6 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleShare}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3.5 py-2.5 text-xs font-bold text-[#3B1F60] transition-colors hover:border-[#A855F7] hover:bg-[#F3E8FF] hover:text-[#2E1065] sm:flex-none sm:text-sm whitespace-nowrap"
                >
                  {copied ? <Check className="h-4 w-4 text-[#9333EA]" /> : <Share2 className="h-4 w-4" />}
                  <span>{copied ? dict.vacancy.copied : dict.vacancy.share}</span>
                </button>

                <button
                  type="button"
                  onClick={handleInviteFriend}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-emerald-400/60 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-900 transition-colors hover:bg-emerald-100 sm:flex-none sm:text-sm whitespace-nowrap"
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
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-purple-400/50 bg-[#F3E8FF] px-3.5 py-2.5 text-xs font-bold text-[#6B21A8] transition-colors hover:border-[#9333EA] hover:bg-[#E9D5FF] hover:text-[#2E1065] sm:flex-none sm:text-sm whitespace-nowrap"
                >
                  <Calculator className="h-4 w-4" />
                  <span>{dict.vacancy.calculate}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  const chosen = vacancy;
                  onClose();
                  onApply(chosen);
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-6 py-2.5 text-sm font-bold text-white shadow-md shadow-purple-500/25 transition-all hover:from-[#7E22CE] hover:to-[#9333EA] whitespace-nowrap"
              >
                <span>{dict.vacancy.apply}</span>
                <ArrowUpRight className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
