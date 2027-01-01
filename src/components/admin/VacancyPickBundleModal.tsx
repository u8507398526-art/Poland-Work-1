import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  Layers,
  Link2,
  MessageCircle,
  RotateCcw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { pickLocalized } from '../../i18n/translations';
import { getCityCountryCode, getCountryByCode } from '../../services/storageService';
import { City, Language, Vacancy } from '../../types';
import { formatDayMonth, formatSpotsLeft } from '../../utils/dateUtils';
import { getPublicSiteBaseUrl } from '../../utils/leadSource';

interface VacancyPickBundleModalProps {
  isOpen: boolean;
  pickedVacancies: Vacancy[];
  cities: City[];
  activeVacancyNumberMap: Record<string, number>;
  lang: Language;
  recipientName: string;
  onRecipientNameChange: (name: string) => void;
  onRemoveVacancy: (vacancyId: string) => void;
  onMoveVacancy: (vacancyId: string, dir: 'up' | 'down') => void;
  onClearAll: () => void;
  onClose: () => void;
  onShowToast: (msg: string) => void;
}

async function copyToClipboard(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  }
}

export function VacancyPickBundleModal({
  isOpen,
  pickedVacancies,
  cities,
  activeVacancyNumberMap,
  lang,
  recipientName,
  onRecipientNameChange,
  onRemoveVacancy,
  onMoveVacancy,
  onClearAll,
  onClose,
  onShowToast,
}: VacancyPickBundleModalProps) {
  const [msgLang, setMsgLang] = useState<Language>(lang);
  const [detailMode, setDetailMode] = useState<'compact' | 'detailed'>('compact');
  const [customDraft, setCustomDraft] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setMsgLang(lang);
      setCustomDraft(null);
    }
  }, [isOpen, lang]);

  // Lock background scroll while modal is open so mobile swipes stay smooth inside modal
  useEffect(() => {
    if (!isOpen) return;
    const prevBody = document.body.style.overflow;
    const prevHtml = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevBody;
      document.documentElement.style.overflow = prevHtml;
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, onClose]);

  const cityById = useMemo(() => {
    const map = new Map<string, City>();
    cities.forEach((c) => map.set(c.id, c));
    return map;
  }, [cities]);

  const pickUrl = useMemo(() => {
    if (pickedVacancies.length === 0) return '';
    const url = new URL(getPublicSiteBaseUrl());
    url.searchParams.set(
      'pick',
      pickedVacancies.map((v) => v.id).join(',')
    );
    const cleanName = recipientName.trim().slice(0, 40);
    if (cleanName) {
      url.searchParams.set('for', cleanName);
    }
    url.hash = '';
    return url.toString();
  }, [pickedVacancies, recipientName]);

  const generatedMessageBody = useMemo(() => {
    if (pickedVacancies.length === 0) return '';
    const cleanName = recipientName.trim().slice(0, 40);
    const count = pickedVacancies.length;

    const greeting =
      msgLang === 'pl'
        ? cleanName
          ? `Dzień dobry, ${cleanName}! Przygotowałam dla Pani/Pana aktualną listę ofert pracy (${count}):`
          : `Dzień dobry! Przygotowałam aktualną listę ofert pracy (${count}):`
        : msgLang === 'ua'
          ? cleanName
            ? `Добрий день, ${cleanName}! Підготувала для вас актуальну підбірку вакансій (${count}):`
            : `Добрий день! Підготувала актуальну підбірку вакансій (${count}):`
          : cleanName
            ? `Здравствуйте, ${cleanName}! Подготовила для вас актуальную подборку вакансий (${count}):`
            : `Здравствуйте! Подготовила актуальную подборку вакансий (${count}):`;

    const lines = pickedVacancies.map((v, idx) => {
      const city = cityById.get(v.cityId);
      const cInfo = getCountryByCode(getCityCountryCode(city));
      const loc = city ? pickLocalized(city.name, msgLang) : pickLocalized(cInfo.name, msgLang);
      const title = pickLocalized(v.title, msgLang);
      const salary = pickLocalized(v.salary, msgLang);
      const num = activeVacancyNumberMap[v.id];
      const numPrefix = num !== undefined ? `№${num} · ` : '';

      if (detailMode === 'compact') {
        return `${idx + 1}. ${numPrefix}${title} — ${cInfo.flag} ${loc} · ${salary}`;
      }

      const arrivalPart = v.nextArrivalDate ? formatDayMonth(v.nextArrivalDate, msgLang) : '';
      const spotsPart =
        typeof v.spotsLeft === 'number' && v.spotsLeft > 0
          ? formatSpotsLeft(v.spotsLeft, msgLang)
          : '';
      const arrivalLabel =
        msgLang === 'pl' ? 'Przyjazd' : msgLang === 'ua' ? 'Заїзд' : 'Заезд';
      const arrivalLine = [arrivalPart ? `${arrivalLabel}: ${arrivalPart}` : '', spotsPart]
        .filter(Boolean)
        .join(' · ');
      const housingLine = v.tags.includes('housing')
        ? msgLang === 'pl'
          ? '🏠 Zakwaterowanie zapewnione'
          : msgLang === 'ua'
            ? '🏠 Житло надається'
            : '🏠 Жильё предоставляется'
        : '';
      const sanepidLine = v.requiresSanepid
        ? msgLang === 'pl'
          ? '🩺 Wymagany sanepid (pomagamy wyrobić)'
          : msgLang === 'ua'
            ? '🩺 Потрібна санкнижка (допомагаємо оформити)'
            : '🩺 Нужна санкнижка (помогаем оформить)'
        : '';

      return [
        `${idx + 1}) ${numPrefix}${title}`,
        `📍 ${cInfo.flag} ${loc}`,
        `💰 ${salary}`,
        housingLine,
        arrivalLine ? `📅 ${arrivalLine}` : '',
        sanepidLine,
      ]
        .filter(Boolean)
        .join('\n');
    });

    const footerPrompt =
      msgLang === 'pl'
        ? 'Wszystkie oferty, pełne warunki i szybkie zgłoszenie pod jednym linkiem:'
        : msgLang === 'ua'
          ? 'Усі вакансії, повні умови та швидкий відгук за одним спільним посиланням:'
          : 'Посмотреть все вакансии, сравнить условия и откликнуться можно по одной общей ссылке:';

    const joiner = detailMode === 'detailed' ? '\n\n' : '\n';
    return [greeting, '', lines.join(joiner), '', footerPrompt].join('\n');
  }, [pickedVacancies, cityById, activeVacancyNumberMap, recipientName, msgLang, detailMode]);

  const generatedFullMessage = useMemo(() => {
    if (!generatedMessageBody || !pickUrl) return '';
    return `${generatedMessageBody}\n${pickUrl}`;
  }, [generatedMessageBody, pickUrl]);

  const activeMessage = customDraft !== null ? customDraft : generatedFullMessage;

  const handleCopyLink = async () => {
    if (!pickUrl) return;
    await copyToClipboard(pickUrl);
    setCopiedLink(true);
    onShowToast(
      lang === 'pl'
        ? `Skopiowano 1 wspólny link (${pickedVacancies.length} ofert)`
        : lang === 'ua'
          ? `Скопійовано 1 спільне посилання (${pickedVacancies.length} вакансій)`
          : `Скопирована 1 общая ссылка (${pickedVacancies.length} вакансий)`
    );
    window.setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCopyMessage = async () => {
    if (!activeMessage) return;
    await copyToClipboard(activeMessage);
    setCopiedMsg(true);
    onShowToast(
      lang === 'pl'
        ? `Skopiowano wiadomość z ${pickedVacancies.length} ofertami i 1 linkiem!`
        : lang === 'ua'
          ? `Скопійовано повідомлення з ${pickedVacancies.length} вакансіями та 1 посиланням!`
          : `Скопировано сообщение с ${pickedVacancies.length} вакансиями и 1 ссылкой!`
    );
    window.setTimeout(() => setCopiedMsg(false), 2000);
  };

  const whatsappUrl = activeMessage
    ? `https://wa.me/?text=${encodeURIComponent(activeMessage)}`
    : '';
  const telegramUrl =
    pickUrl && generatedMessageBody
      ? customDraft !== null
        ? `https://t.me/share/url?url=${encodeURIComponent(pickUrl)}&text=${encodeURIComponent(
            customDraft.replace(pickUrl, '').trim()
          )}`
        : `https://t.me/share/url?url=${encodeURIComponent(pickUrl)}&text=${encodeURIComponent(
            generatedMessageBody
          )}`
      : '';
  const viberUrl = activeMessage
    ? `viber://forward?text=${encodeURIComponent(activeMessage)}`
    : '';

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex h-[100dvh] w-full items-end justify-center overflow-hidden p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#2E1065]/50 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="glass-panel-strong relative z-10 flex h-[92dvh] max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl sm:h-auto sm:max-h-[90dvh] sm:rounded-3xl"
          >
            {/* Header */}
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-purple-200/80 px-4 py-3.5 sm:px-6 sm:py-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#9333EA] to-[#C084FC] text-white shadow-sm">
                  <Layers className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h3 className="truncate font-sans text-base font-extrabold text-[#2E1065] sm:text-lg">
                    {lang === 'pl'
                      ? `Podbiór ofert (${pickedVacancies.length})`
                      : lang === 'ua'
                        ? `Підбір вакансій (${pickedVacancies.length})`
                        : `Подбор вакансий (${pickedVacancies.length})`}
                  </h3>
                  <p className="truncate text-[11px] font-medium text-[#5B3E82] sm:text-xs">
                    {lang === 'pl'
                      ? 'Zbieraj oferty między filtrami i wyślij wszystkie naraz pod 1 linkiem'
                      : lang === 'ua'
                        ? 'Накопичувальний підбір — можна змінювати фільтри та надіслати всі разом за 1 посиланням'
                        : 'Накопительный подбор — можно менять фильтры и скинуть все сразу одной ссылкой'}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {pickedVacancies.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onClearAll();
                      setCustomDraft(null);
                    }}
                    className="inline-flex h-9 items-center gap-1 rounded-xl border border-rose-300/80 bg-rose-50 px-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">
                      {lang === 'pl' ? 'Wyczyść' : lang === 'ua' ? 'Очистити' : 'Очистить'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-900/20 bg-[#FAF0D7] text-[#4A2B73] hover:bg-[#F3E8FF]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Content */}
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain touch-pan-y px-4 py-4 sm:px-6 sm:py-5">
              {pickedVacancies.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-purple-300 bg-[#FAF0D7]/70 px-5 py-10 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F3E8FF] text-[#7E22CE]">
                    <Layers className="h-6 w-6" />
                  </div>
                  <p className="mt-3 text-sm font-extrabold text-[#2E1065]">
                    {lang === 'pl'
                      ? 'Podbiór jest na razie pusty'
                      : lang === 'ua'
                        ? 'У підборі поки що немає вакансій'
                        : 'В подборе пока нет вакансий'}
                  </p>
                  <p className="mx-auto mt-1.5 max-w-md text-xs font-medium text-[#5B3E82]">
                    {lang === 'pl'
                      ? 'Klikaj «+ Do podbioru» na wybranych ofertach. Lista jest zbiorcza — możesz zmieniać filtry (np. Kobiety, miasta, wiek), a wybrane oferty zostaną zachowane do wysłania jednym wspólnym linkiem.'
                      : lang === 'ua'
                        ? 'Натискайте «+ У підбір» на потрібних вакансіях. Підбір накопичувальний — можна змінювати фільтри (напр. «Жінки», міста, вік), і всі обрані варіанти збережуться, щоб скинути їх одним спільним посиланням.'
                        : 'Нажимайте «+ В подбор» на понравившихся вакансиях. Подбор накопительный — можно свободно менять фильтры (например, «Женщины», города, возраст), и все отмеченные варианты останутся здесь, чтобы скинуть 4–6+ вакансий сразу одной ссылкой.'}
                  </p>
                  <button
                    type="button"
                    onClick={onClose}
                    className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#9333EA]"
                  >
                    {lang === 'pl'
                      ? 'Wróć do wyboru ofert'
                      : lang === 'ua'
                        ? 'Перейти до вибору вакансій'
                        : 'Перейти к выбору вакансий'}
                  </button>
                </div>
              ) : (
                <>
                  {/* Picked Vacancies List */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#4A2B73]">
                        {lang === 'pl'
                          ? `Wybrane oferty (${pickedVacancies.length} z 15):`
                          : lang === 'ua'
                            ? `Обрані вакансії (${pickedVacancies.length} із 15):`
                            : `Выбранные вакансии (${pickedVacancies.length} из 15):`}
                      </span>
                      <button
                        type="button"
                        onClick={onClose}
                        className="text-xs font-extrabold text-[#7E22CE] underline decoration-purple-400 underline-offset-2 hover:text-[#2E1065]"
                      >
                        {lang === 'pl'
                          ? '+ Dodaj kolejne'
                          : lang === 'ua'
                            ? '+ Додати ще'
                            : '+ Добавить ещё'}
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      {pickedVacancies.map((v, idx) => {
                        const city = cityById.get(v.cityId);
                        const cInfo = getCountryByCode(getCityCountryCode(city));
                        const loc = city
                          ? pickLocalized(city.name, lang)
                          : pickLocalized(cInfo.name, lang);
                        const num = activeVacancyNumberMap[v.id];

                        return (
                          <div
                            key={v.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-purple-300/75 bg-white/95 px-3 py-2 shadow-2xs"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#9333EA] font-mono text-[11px] font-extrabold text-white">
                                  {idx + 1}
                                </span>
                                {num !== undefined && (
                                  <span className="rounded bg-[#F3E8FF] px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-[#6B21A8]">
                                    №{num}
                                  </span>
                                )}
                                <span className="truncate text-xs font-extrabold text-[#2E1065] sm:text-sm">
                                  {pickLocalized(v.title, lang)}
                                </span>
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-[#5B3E82]">
                                <span>
                                  {cInfo.flag} {loc}
                                </span>
                                <span>·</span>
                                <span className="font-mono font-bold text-[#7E22CE]">
                                  {pickLocalized(v.salary, lang)}
                                </span>
                                {v.tags.includes('forWomen') && (
                                  <span className="rounded bg-rose-100 px-1.5 py-0.2 text-[10px] font-bold text-rose-800">
                                    👩
                                  </span>
                                )}
                                {v.tags.includes('forMen') && (
                                  <span className="rounded bg-amber-100 px-1.5 py-0.2 text-[10px] font-bold text-amber-900">
                                    👨
                                  </span>
                                )}
                                {v.tags.includes('forCouples') && (
                                  <span className="rounded bg-pink-100 px-1.5 py-0.2 text-[10px] font-bold text-pink-900">
                                    👫
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-1">
                              {pickedVacancies.length > 1 && (
                                <>
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() => {
                                      onMoveVacancy(v.id, 'up');
                                      setCustomDraft(null);
                                    }}
                                    aria-label="Move up"
                                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-purple-200 bg-[#F8F4FF] text-[#6B21A8] hover:bg-[#F3E8FF] disabled:opacity-35"
                                  >
                                    <ArrowUp className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === pickedVacancies.length - 1}
                                    onClick={() => {
                                      onMoveVacancy(v.id, 'down');
                                      setCustomDraft(null);
                                    }}
                                    aria-label="Move down"
                                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-purple-200 bg-[#F8F4FF] text-[#6B21A8] hover:bg-[#F3E8FF] disabled:opacity-35"
                                  >
                                    <ArrowDown className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  onRemoveVacancy(v.id);
                                  setCustomDraft(null);
                                }}
                                aria-label="Remove"
                                className="flex h-7 w-7 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Single Combined Link Preview */}
                  <div className="rounded-2xl border border-purple-300/80 bg-[#F3E8FF]/75 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#4C1D95]">
                        <Link2 className="h-3.5 w-3.5 text-[#7E22CE]" />
                        <span>
                          {lang === 'pl'
                            ? `1 wspólny link na wszystkie ${pickedVacancies.length} ofert:`
                            : lang === 'ua'
                              ? `1 спільне посилання на всі ${pickedVacancies.length} вакансій:`
                              : `1 общая ссылка на все ${pickedVacancies.length} вакансий:`}
                        </span>
                      </span>
                      <div className="flex items-center gap-1.5">
                        <a
                          href={pickUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-purple-300 bg-white px-2.5 py-1 text-[11px] font-bold text-[#6B21A8] hover:bg-[#FAF0D7]"
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span>
                            {lang === 'pl' ? 'Podgląd' : lang === 'ua' ? 'Перегляд' : 'Открыть'}
                          </span>
                        </a>
                        <button
                          type="button"
                          onClick={handleCopyLink}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#7E22CE] px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-[#6B21A8]"
                        >
                          {copiedLink ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>
                            {lang === 'pl' ? 'Kopiuj link' : lang === 'ua' ? 'Копіювати' : 'Копировать'}
                          </span>
                        </button>
                      </div>
                    </div>
                    <p className="mt-1.5 truncate rounded-lg bg-white/85 px-2.5 py-1.5 font-mono text-[11px] text-[#4A2B73]">
                      {pickUrl}
                    </p>
                  </div>

                  {/* Message Controls */}
                  <div className="space-y-2.5 rounded-2xl border border-amber-900/15 bg-[#FAF0D7]/70 p-3.5">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-extrabold text-[#4A2B73]">
                          {lang === 'pl'
                            ? 'Imię odbiorcy (opcjonalnie)'
                            : lang === 'ua'
                              ? 'Ім’я отримувача (необов’язково)'
                              : 'Имя получателя (необязательно)'}
                        </label>
                        <input
                          type="text"
                          maxLength={40}
                          value={recipientName}
                          onChange={(e) => {
                            onRecipientNameChange(e.target.value);
                            setCustomDraft(null);
                          }}
                          placeholder={
                            lang === 'pl'
                              ? 'np. Olena (albo zostaw puste)'
                              : lang === 'ua'
                                ? 'напр. Олена (або залиште порожнім)'
                                : 'напр. Елена (или оставьте пустым)'
                          }
                          className="min-h-[38px] w-full rounded-xl border border-amber-900/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#2E1065] placeholder:text-[#6B4C8A]/70 focus:border-[#9333EA] focus:outline-none"
                        />
                      </div>

                      <div className="flex flex-wrap items-end justify-between gap-2">
                        <div>
                          <span className="mb-1 block text-[11px] font-extrabold text-[#4A2B73]">
                            {lang === 'pl'
                              ? 'Język wiadomości'
                              : lang === 'ua'
                                ? 'Мова повідомлення'
                                : 'Язык сообщения'}
                          </span>
                          <div className="inline-flex rounded-xl border border-purple-200 bg-white p-0.5">
                            {(['ru', 'ua', 'pl'] as Language[]).map((code) => (
                              <button
                                key={code}
                                type="button"
                                onClick={() => {
                                  setMsgLang(code);
                                  setCustomDraft(null);
                                }}
                                className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold uppercase transition-colors ${
                                  msgLang === code
                                    ? 'bg-[#9333EA] text-white'
                                    : 'text-[#5B3E82] hover:bg-[#F3E8FF]'
                                }`}
                              >
                                {code}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <span className="mb-1 block text-[11px] font-extrabold text-[#4A2B73]">
                            {lang === 'pl' ? 'Format' : lang === 'ua' ? 'Формат' : 'Формат'}
                          </span>
                          <div className="inline-flex rounded-xl border border-purple-200 bg-white p-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                setDetailMode('compact');
                                setCustomDraft(null);
                              }}
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition-colors ${
                                detailMode === 'compact'
                                  ? 'bg-[#9333EA] text-white'
                                  : 'text-[#5B3E82] hover:bg-[#F3E8FF]'
                              }`}
                            >
                              {lang === 'pl' ? 'Krótko' : lang === 'ua' ? 'Коротко' : 'Коротко'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDetailMode('detailed');
                                setCustomDraft(null);
                              }}
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition-colors ${
                                detailMode === 'detailed'
                                  ? 'bg-[#9333EA] text-white'
                                  : 'text-[#5B3E82] hover:bg-[#F3E8FF]'
                              }`}
                            >
                              {lang === 'pl' ? 'Szczegóły' : lang === 'ua' ? 'Детально' : 'Подробно'}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold text-[#4A2B73]">
                          {lang === 'pl'
                            ? 'Gotowa wiadomość (można edytować):'
                            : lang === 'ua'
                              ? 'Готове повідомлення (можна редагувати):'
                              : 'Готовое сообщение (можно поправить текст):'}
                        </span>
                        {customDraft !== null && (
                          <button
                            type="button"
                            onClick={() => setCustomDraft(null)}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#7E22CE] hover:underline"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>
                              {lang === 'pl' ? 'Przywróć' : lang === 'ua' ? 'Скинути' : 'Вернуть'}
                            </span>
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={7}
                        value={activeMessage}
                        onChange={(e) => setCustomDraft(e.target.value)}
                        className="w-full rounded-xl border border-amber-900/20 bg-white px-3 py-2 text-xs leading-relaxed font-medium text-[#2E1065] focus:border-[#9333EA] focus:outline-none"
                      />
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Sticky Bottom Share Bar */}
            {pickedVacancies.length > 0 && (
              <div className="shrink-0 space-y-2 border-t border-purple-200/80 bg-[#FAF0D7]/95 px-4 py-3 sm:px-6">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleCopyMessage}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-3 py-2 text-xs font-extrabold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#9333EA] sm:text-sm whitespace-nowrap"
                  >
                    {copiedMsg ? (
                      <Check className="h-4 w-4 shrink-0" />
                    ) : (
                      <Copy className="h-4 w-4 shrink-0" />
                    )}
                    <span>
                      {lang === 'pl'
                        ? 'Kopiuj wiadomość'
                        : lang === 'ua'
                          ? 'Копіювати текст'
                          : 'Копировать текст'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-purple-400/70 bg-[#F3E8FF] px-3 py-2 text-xs font-extrabold text-[#581C87] hover:bg-[#E9D5FF] sm:text-sm whitespace-nowrap"
                  >
                    {copiedLink ? (
                      <Check className="h-4 w-4 shrink-0" />
                    ) : (
                      <Link2 className="h-4 w-4 shrink-0" />
                    )}
                    <span>
                      {lang === 'pl'
                        ? 'Tylko 1 link'
                        : lang === 'ua'
                          ? 'Тільки 1 посилання'
                          : 'Только 1 ссылку'}
                    </span>
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <a
                    href={telegramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-[#0284C7] px-2.5 py-1.5 text-xs font-extrabold text-white shadow-xs hover:opacity-90 whitespace-nowrap"
                  >
                    <Send className="h-3.5 w-3.5 shrink-0" />
                    <span>Telegram</span>
                  </a>

                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-[#16A34A] px-2.5 py-1.5 text-xs font-extrabold text-white shadow-xs hover:opacity-90 whitespace-nowrap"
                  >
                    <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>WhatsApp</span>
                  </a>

                  <a
                    href={viberUrl}
                    className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-[#7C3AED] px-2.5 py-1.5 text-xs font-extrabold text-white shadow-xs hover:opacity-90 whitespace-nowrap"
                  >
                    <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>Viber</span>
                  </a>
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
