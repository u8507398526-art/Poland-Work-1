import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Eye,
  Home,
  Scale,
  Sparkles,
  Stethoscope,
  Thermometer,
  Trash2,
  X,
} from 'lucide-react';
import { pickLocalized, translations } from '../i18n/translations';
import { getCityCountryCode, getCountryByCode } from '../services/storageService';
import { Category, City, Language, Vacancy } from '../types';
import { formatAcceptedCitizenships } from '../utils/citizenship';
import { formatDayMonth, formatSpotsLeft } from '../utils/dateUtils';

interface VacancyCompareModalProps {
  isOpen: boolean;
  vacancies: Vacancy[];
  cities: City[];
  categories: Category[];
  activeNumberMap: Record<string, number>;
  lang: Language;
  titleOverride?: string;
  onClose: () => void;
  onOpenDetail: (vacancy: Vacancy) => void;
  onApplySingle: (vacancy: Vacancy) => void;
  onApplyAll?: () => void;
  onRemoveVacancy?: (vacancyId: string) => void;
}

export function VacancyCompareModal({
  isOpen,
  vacancies,
  cities,
  categories,
  activeNumberMap,
  lang,
  titleOverride,
  onClose,
  onOpenDetail,
  onApplySingle,
  onApplyAll,
  onRemoveVacancy,
}: VacancyCompareModalProps) {
  const dict = translations[lang];
  const compared = vacancies.slice(0, 4);

  const labels =
    lang === 'pl'
      ? {
          title: 'Porównanie wybranych ofert',
          subtitle: 'Porównaj stawkę, zakwaterowanie, zmiany i wymagania obok siebie.',
          maxNote: 'Wyświetlane są pierwsze 4 zapisane oferty. Usuń niepotrzebną, aby zobaczyć kolejną.',
          countryCity: 'Kraj i miasto',
          category: 'Branża',
          salary: 'Stawka',
          housing: 'Zakwaterowanie',
          housingYes: 'Zapewnione',
          housingCheck: 'Do uzgodnienia',
          shifts: 'Zmiany i godziny',
          dayOnly: 'Tylko dzienne',
          dayNight: 'Dzienne i nocne',
          hours8: '8 godz./dzień',
          hours10: '10–12 godz./dzień',
          hoursFlex: 'Elastyczny grafik',
          temp: 'Temperatura',
          tempWarm: 'Ciepłe pomieszczenie',
          tempCool: 'Chłodna hala',
          polish: 'Język polski',
          polishNone: 'Nie wymagany',
          audience: 'Dla kogo / doświadczenie',
          arrival: 'Przyjazd i wymogi',
          sanepid: 'Wymagany sanepid',
          noSpecialReq: 'Standardowe warunki',
          details: 'Szczegóły',
          apply: 'Aplikuj',
          applyAll: 'Aplikuj na wszystkie',
          close: 'Zamknij',
          remove: 'Usuń z porównania',
        }
      : lang === 'ua'
        ? {
            title: 'Порівняння відкладених вакансій',
            subtitle: 'Порівняйте ставку, житло, зміни та вимоги поруч, щоб обрати найкращий варіант.',
            maxNote: 'Показано перші 4 обрані вакансії. Приберіть зайву, щоб додати наступну.',
            countryCity: 'Країна та місто',
            category: 'Сфера',
            salary: 'Ставка',
            housing: 'Житло',
            housingYes: 'Надається',
            housingCheck: 'Уточнюється',
            shifts: 'Зміни та графік',
            dayOnly: 'Тільки денні',
            dayNight: 'Денні та нічні',
            hours8: '8 год/день',
            hours10: '10–12 год/день',
            hoursFlex: 'Гнучкий графік',
            temp: 'Умови в цеху',
            tempWarm: 'Тепле приміщення',
            tempCool: 'Прохолодний цех',
            polish: 'Знання польської',
            polishNone: 'Не потрібна',
            audience: 'Для кого / досвід',
            arrival: 'Заїзд та вимоги',
            sanepid: 'Потрібен санпін',
            noSpecialReq: 'Стандартні умови',
            details: 'Детальніше',
            apply: 'Відгукнутися',
            applyAll: 'Відгукнутися на всі',
            close: 'Закрити',
            remove: 'Прибрати з порівняння',
          }
        : {
            title: 'Сравнение отложенных вакансий',
            subtitle: 'Сравните ставку, жильё, смены и требования рядом, чтобы выбрать лучший вариант.',
            maxNote: 'Показаны первые 4 сохранённые вакансии. Уберите лишнюю, чтобы сравнить следующую.',
            countryCity: 'Страна и город',
            category: 'Сфера',
            salary: 'Ставка',
            housing: 'Жильё',
            housingYes: 'Предоставляется',
            housingCheck: 'Уточняется',
            shifts: 'Смены и часы',
            dayOnly: 'Только дневные',
            dayNight: 'Дневные и ночные',
            hours8: '8 ч/день',
            hours10: '10–12 ч/день',
            hoursFlex: 'Гибкий график',
            temp: 'Условия в цеху',
            tempWarm: 'Тёплое помещение',
            tempCool: 'Прохладный цех',
            polish: 'Знание польского',
            polishNone: 'Не требуется',
            audience: 'Для кого / опыт',
            arrival: 'Заезд и требования',
            sanepid: 'Нужен санпин',
            noSpecialReq: 'Стандартные условия',
            details: 'Подробнее',
            apply: 'Откликнуться',
            applyAll: 'Откликнуться на все',
            close: 'Закрыть',
            remove: 'Убрать из сравнения',
          };

  const formatHours = (hours?: Vacancy['workHours']) => {
    if (hours === '8h') return labels.hours8;
    if (hours === 'flexible') return labels.hoursFlex;
    return labels.hours10;
  };

  const formatPolish = (req?: Vacancy['polishRequirement']) => {
    if (!req || req === 'none') return labels.polishNone;
    return dict.polishLevels[req];
  };

  return (
    <AnimatePresence>
      {isOpen && compared.length > 0 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#2E1065]/55 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.2 }}
            className="glass-panel-strong relative z-10 flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-purple-300/80 shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-amber-900/15 bg-[#F5E7C1]/90 px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#9333EA] to-[#A855F7] text-white shadow-xs">
                    <Scale className="h-4 w-4" />
                  </div>
                  <h2 className="text-lg font-extrabold text-[#2E1065] sm:text-xl">
                    {titleOverride || labels.title} ({compared.length})
                  </h2>
                </div>
                <p className="mt-1 text-xs font-medium text-[#5B3E82]">{labels.subtitle}</p>
                {vacancies.length > 4 && (
                  <p className="mt-1 text-[11px] font-bold text-amber-900">{labels.maxNote}</p>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label={labels.close}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82] hover:bg-[#F3E8FF] hover:text-[#2E1065]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable Comparison Table */}
            <div className="flex-1 overflow-auto bg-[#FFF9EC]/90 p-4 sm:p-6">
              <div className="overflow-x-auto rounded-2xl border border-amber-900/15 bg-[#FAF0D7]/70">
                <table className="w-full min-w-[640px] border-collapse text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-amber-900/15 bg-[#F3E8FF]/85">
                      <th className="sticky left-0 z-10 w-36 bg-[#EFE0FF] p-3.5 text-[11px] font-extrabold tracking-wide text-[#5B3E82] uppercase sm:w-44">
                        {lang === 'pl' ? 'Parametr' : lang === 'ua' ? 'Параметр' : 'Параметр'}
                      </th>
                      {compared.map((v) => {
                        const num = activeNumberMap[v.id];
                        return (
                          <th
                            key={v.id}
                            className="min-w-[200px] border-l border-amber-900/10 p-3.5 align-top"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                {num && (
                                  <span className="inline-block rounded-md border border-purple-300 bg-white/90 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-[#6B21A8] tabular-nums">
                                    № {num}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onOpenDetail(v)}
                                  className="mt-1 block text-left text-sm leading-snug font-extrabold text-[#2E1065] hover:text-[#7E22CE]"
                                >
                                  {pickLocalized(v.title, lang)}
                                </button>
                              </div>
                              {onRemoveVacancy && (
                                <button
                                  type="button"
                                  onClick={() => onRemoveVacancy(v.id)}
                                  title={labels.remove}
                                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-rose-200 bg-white/85 text-rose-600 hover:bg-rose-50 hover:text-rose-800"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-amber-900/10">
                    {/* Salary */}
                    <tr className="bg-[#FFF9EC]/90">
                      <td className="sticky left-0 z-10 bg-[#F7ECD0] p-3.5 text-xs font-extrabold text-[#4A2B73]">
                        💰 {labels.salary}
                      </td>
                      {compared.map((v) => (
                        <td key={v.id} className="border-l border-amber-900/10 p-3.5 align-top">
                          <div className="inline-block rounded-xl border border-purple-300/80 bg-[#F3E8FF] px-2.5 py-1 font-mono text-xs font-extrabold text-[#6B21A8] tabular-nums sm:text-sm">
                            {pickLocalized(v.salary, lang)}
                          </div>
                          {v.hasPit0Bonus && (
                            <div className="mt-1.5 inline-flex items-center gap-1 rounded-md border border-emerald-400/60 bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-900">
                              <Sparkles className="h-3 w-3" />
                              PIT-0 (&lt;26)
                            </div>
                          )}
                        </td>
                      ))}
                    </tr>

                    {/* Country & City */}
                    <tr>
                      <td className="sticky left-0 z-10 bg-[#F3E5C3] p-3.5 text-xs font-extrabold text-[#4A2B73]">
                        📍 {labels.countryCity}
                      </td>
                      {compared.map((v) => {
                        const city = cities.find((c) => c.id === v.cityId);
                        const country = getCountryByCode(getCityCountryCode(city));
                        const category = categories.find((c) => c.id === v.categoryId);
                        return (
                          <td key={v.id} className="border-l border-amber-900/10 p-3.5 align-top">
                            <div className="font-bold text-[#2E1065]">
                              {country.flag}{' '}
                              {city ? pickLocalized(city.name, lang) : pickLocalized(country.name, lang)}
                            </div>
                            {category && (
                              <div className="mt-0.5 text-[11px] font-semibold text-[#6B4C8A]">
                                {pickLocalized(category.name, lang)}
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>

                    {/* Housing */}
                    <tr className="bg-[#FFF9EC]/90">
                      <td className="sticky left-0 z-10 bg-[#F7ECD0] p-3.5 text-xs font-extrabold text-[#4A2B73]">
                        <span className="inline-flex items-center gap-1">
                          <Home className="h-3.5 w-3.5 text-[#7E22CE]" />
                          {labels.housing}
                        </span>
                      </td>
                      {compared.map((v) => {
                        const hasHousing = v.tags.includes('housing');
                        return (
                          <td key={v.id} className="border-l border-amber-900/10 p-3.5 align-top">
                            {hasHousing ? (
                              <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/60 bg-emerald-50 px-2 py-0.5 text-xs font-extrabold text-emerald-900">
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                {labels.housingYes}
                              </span>
                            ) : (
                              <span className="text-xs font-semibold text-[#6B4C8A]">
                                {labels.housingCheck}
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>

                    {/* Shifts & Hours */}
                    <tr>
                      <td className="sticky left-0 z-10 bg-[#F3E5C3] p-3.5 text-xs font-extrabold text-[#4A2B73]">
                        ⏰ {labels.shifts}
                      </td>
                      {compared.map((v) => (
                        <td key={v.id} className="border-l border-amber-900/10 p-3.5 align-top">
                          <div className="font-bold text-[#2E1065]">
                            {v.shiftType === 'day_only' ? `☀️ ${labels.dayOnly}` : `🌓 ${labels.dayNight}`}
                          </div>
                          <div className="mt-0.5 text-[11px] font-semibold text-[#5B3E82]">
                            {formatHours(v.workHours)}
                          </div>
                        </td>
                      ))}
                    </tr>

                    {/* Temperature */}
                    <tr className="bg-[#FFF9EC]/90">
                      <td className="sticky left-0 z-10 bg-[#F7ECD0] p-3.5 text-xs font-extrabold text-[#4A2B73]">
                        <span className="inline-flex items-center gap-1">
                          <Thermometer className="h-3.5 w-3.5 text-[#7E22CE]" />
                          {labels.temp}
                        </span>
                      </td>
                      {compared.map((v) => (
                        <td key={v.id} className="border-l border-amber-900/10 p-3.5 align-top">
                          <span
                            className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-xs font-bold ${
                              v.temperatureType === 'cool'
                                ? 'border-sky-300 bg-sky-50 text-sky-900'
                                : 'border-amber-300 bg-amber-50 text-amber-950'
                            }`}
                          >
                            {v.temperatureType === 'cool' ? `❄️ ${labels.tempCool}` : `🔥 ${labels.tempWarm}`}
                          </span>
                        </td>
                      ))}
                    </tr>

                    {/* Language */}
                    <tr>
                      <td className="sticky left-0 z-10 bg-[#F3E5C3] p-3.5 text-xs font-extrabold text-[#4A2B73]">
                        🗣️ {labels.polish}
                      </td>
                      {compared.map((v) => (
                        <td key={v.id} className="border-l border-amber-900/10 p-3.5 align-top">
                          <span
                            className={`inline-flex rounded-lg border px-2 py-0.5 text-xs font-bold ${
                              !v.polishRequirement || v.polishRequirement === 'none'
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                : 'border-purple-300 bg-[#F3E8FF] text-[#6B21A8]'
                            }`}
                          >
                            {formatPolish(v.polishRequirement)}
                          </span>
                        </td>
                      ))}
                    </tr>

                    {/* Audience & Experience */}
                    <tr className="bg-[#FFF9EC]/90">
                      <td className="sticky left-0 z-10 bg-[#F7ECD0] p-3.5 text-xs font-extrabold text-[#4A2B73]">
                        👥 {labels.audience}
                      </td>
                      {compared.map((v) => {
                        const relevantTags = v.tags.filter((t) =>
                          ['forMen', 'forWomen', 'forCouples', 'noExperience', 'urgent'].includes(t)
                        );
                        return (
                          <td key={v.id} className="border-l border-amber-900/10 p-3.5 align-top">
                            <div className="flex flex-wrap gap-1">
                              {relevantTags.length > 0 ? (
                                relevantTags.map((tag) => (
                                  <span
                                    key={tag}
                                    className={`rounded-md border px-1.5 py-0.5 text-[11px] font-bold ${
                                      tag === 'urgent'
                                        ? 'border-rose-300 bg-rose-50 text-rose-800'
                                        : 'border-purple-200 bg-white/90 text-[#4A2B73]'
                                    }`}
                                  >
                                    {dict.tags[tag]}
                                  </span>
                                ))
                              ) : (
                                <span className="text-xs text-[#6B4C8A]">—</span>
                              )}
                            </div>
                          </td>
                        );
                      })}
                    </tr>

                    {/* Arrival & Requirements */}
                    <tr>
                      <td className="sticky left-0 z-10 bg-[#F3E5C3] p-3.5 text-xs font-extrabold text-[#4A2B73]">
                        📋 {labels.arrival}
                      </td>
                      {compared.map((v) => {
                        const hasAnything =
                          Boolean(v.nextArrivalDate) ||
                          (typeof v.spotsLeft === 'number' && v.spotsLeft > 0) ||
                          Boolean(v.requiresSanepid) ||
                          (v.requiredDriverCategories && v.requiredDriverCategories.length > 0) ||
                          (v.acceptedCitizenships && v.acceptedCitizenships.length > 0);
                        return (
                          <td key={v.id} className="border-l border-amber-900/10 p-3.5 align-top">
                            {hasAnything ? (
                              <div className="space-y-1.5">
                                {(v.nextArrivalDate ||
                                  (typeof v.spotsLeft === 'number' && v.spotsLeft > 0)) && (
                                  <div className="inline-flex items-center gap-1 rounded-md border border-amber-400/70 bg-amber-100/80 px-2 py-0.5 text-[11px] font-bold text-amber-950">
                                    <Calendar className="h-3 w-3 shrink-0" />
                                    <span>
                                      {[
                                        v.nextArrivalDate ? formatDayMonth(v.nextArrivalDate, lang) : '',
                                        typeof v.spotsLeft === 'number' && v.spotsLeft > 0
                                          ? formatSpotsLeft(v.spotsLeft, lang)
                                          : '',
                                      ]
                                        .filter(Boolean)
                                        .join(' · ')}
                                    </span>
                                  </div>
                                )}
                                {v.requiresSanepid && (
                                  <div className="inline-flex items-center gap-1 rounded-md border border-emerald-400/60 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-900">
                                    <Stethoscope className="h-3 w-3 shrink-0" />
                                    <span>{labels.sanepid}</span>
                                  </div>
                                )}
                                {v.requiredDriverCategories && v.requiredDriverCategories.length > 0 && (
                                  <div className="text-[11px] font-bold text-[#6B21A8]">
                                    🚗 {v.requiredDriverCategories.join(', ')}
                                  </div>
                                )}
                                {v.acceptedCitizenships && v.acceptedCitizenships.length > 0 && (
                                  <div className="text-[11px] font-semibold text-[#5B3E82]">
                                    {formatAcceptedCitizenships(
                                      v.acceptedCitizenships,
                                      v.acceptedCitizenshipOther,
                                      lang
                                    )}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs font-semibold text-[#6B4C8A]">
                                {labels.noSpecialReq}
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>

                    {/* Action Row */}
                    <tr className="bg-[#FFF9EC]">
                      <td className="sticky left-0 z-10 bg-[#F7ECD0] p-3.5 text-xs font-extrabold text-[#4A2B73]">
                        ✨ {lang === 'pl' ? 'Wybór' : lang === 'ua' ? 'Вибір' : 'Выбор'}
                      </td>
                      {compared.map((v) => (
                        <td key={v.id} className="border-l border-amber-900/10 p-3.5 align-top">
                          <div className="flex flex-col gap-2">
                            <button
                              type="button"
                              onClick={() => onApplySingle(v)}
                              className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-3 py-2 text-xs font-extrabold text-white shadow-xs hover:from-[#7E22CE] hover:to-[#9333EA]"
                            >
                              <span>{labels.apply}</span>
                              <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenDetail(v)}
                              className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-1.5 text-xs font-bold text-[#3B1F60] hover:border-[#A855F7] hover:bg-[#F3E8FF]"
                            >
                              <Eye className="h-3.5 w-3.5 shrink-0" />
                              <span>{labels.details}</span>
                            </button>
                          </div>
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-amber-900/15 bg-[#F5E7C1]/90 px-5 py-3.5 sm:px-6">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-4 py-2 text-xs font-bold text-[#3B1F60] hover:bg-[#F3E8FF]"
              >
                {labels.close}
              </button>

              {onApplyAll && compared.length >= 2 && (
                <button
                  type="button"
                  onClick={onApplyAll}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-5 py-2 text-xs font-extrabold text-white shadow-md shadow-purple-500/25 hover:from-[#7E22CE] hover:to-[#9333EA] sm:text-sm"
                >
                  <span>
                    {labels.applyAll} ({vacancies.length})
                  </span>
                  <ArrowUpRight className="h-4 w-4 shrink-0" />
                </button>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
