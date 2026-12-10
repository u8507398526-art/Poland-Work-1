import { useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  BarChart3,
  BellRing,
  Briefcase,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  MessageCircle,
  Phone,
  PhoneCall,
  Plus,
  RefreshCw,
  Sun,
  Truck,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { pickLocalized, translations } from '../../i18n/translations';
import { buildWhatsAppLink, sanitizePhoneE164 } from '../../services/telegramService';
import {
  Candidate,
  CandidatePayout,
  CandidateStatus,
  Category,
  Language,
  PartnerAgency,
  PayoutCurrency,
  Vacancy,
} from '../../types';
import {
  addDaysToIsoDate,
  formatShortDate,
  getExpiryInfo,
  isIsoToday,
} from '../../utils/dateUtils';
import { getLeadSourceLabel, sanitizeLeadSource } from '../../utils/leadSource';

interface DashboardTabProps {
  lang: Language;
  vacancies: Vacancy[];
  candidates: Candidate[];
  categories: Category[];
  payouts: CandidatePayout[];
  agencies: PartnerAgency[];
  onOpenCandidate: (candidateId: string) => void;
  onGoToCandidates: () => void;
  onGoToVacancies: () => void;
  onGoToPayouts: () => void;
  onCreateVacancy: () => void;
  onEditVacancy?: (vacancyId: string) => void;
  onRefreshVacancy?: (vacancyId: string, nextArrivalDate?: string) => void;
  onToggleArchiveVacancy?: (vacancyId: string) => void;
  onUpdateCandidate?: (candidate: Candidate) => void;
  onShowToast: (msg: string) => void;
}

const STATUS_ORDER: CandidateStatus[] = ['new', 'in_progress', 'reserve', 'employed', 'rejected'];

const STATUS_BAR_STYLES: Record<CandidateStatus, string> = {
  new: 'bg-[#9333EA]',
  in_progress: 'bg-[#C084FC]',
  reserve: 'bg-amber-500',
  employed: 'bg-emerald-600',
  rejected: 'bg-rose-500',
};

const STATUS_CHIP_STYLES: Record<CandidateStatus, string> = {
  new: 'bg-purple-100 text-purple-900 border-purple-300',
  in_progress: 'bg-fuchsia-100 text-fuchsia-900 border-fuchsia-300',
  reserve: 'bg-amber-100 text-amber-900 border-amber-300',
  employed: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  rejected: 'bg-rose-100 text-rose-900 border-rose-300',
};

export function DashboardTab({
  lang,
  vacancies,
  candidates,
  categories,
  payouts,
  agencies,
  onOpenCandidate,
  onGoToCandidates,
  onGoToVacancies,
  onGoToPayouts,
  onCreateVacancy,
  onEditVacancy,
  onRefreshVacancy,
  onToggleArchiveVacancy,
  onUpdateCandidate,
  onShowToast,
}: DashboardTabProps) {
  const dict = translations[lang];
  const d = dict.admin.dashboard;
  const [todayFilter, setTodayFilter] = useState<'all' | 'calls' | 'payouts' | 'arrivals' | 'new'>('all');
  const [copiedTaskId, setCopiedTaskId] = useState<string | null>(null);

  const activeVacanciesCount = vacancies.filter((v) => v.status === 'active').length;
  const totalCandidatesCount = candidates.length;
  const newTodayCount = candidates.filter((c) => isIsoToday(c.createdAt)).length;

  const formatPayoutSums = (items: CandidatePayout[]) => {
    const map = new Map<PayoutCurrency, number>();
    items.forEach((p) => map.set(p.currency, (map.get(p.currency) || 0) + (p.amount || 0)));
    if (map.size === 0) return '0 PLN';
    return Array.from(map.entries())
      .map(
        ([cur, val]) =>
          `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(val)} ${cur}`
      )
      .join(' + ');
  };

  const unpaidPayouts = payouts.filter((p) => !p.isPaid && p.workStage !== 'left_early');
  const paidPayouts = payouts.filter((p) => p.isPaid);

  const urgentPayouts = unpaidPayouts
    .map((p) => {
      const effectiveDue =
        p.dueDate ||
        (p.paymentTermDays > 0
          ? addDaysToIsoDate(p.employmentDate || p.arrivalDate, p.paymentTermDays)
          : '');
      const daysLeft = effectiveDue ? getExpiryInfo(effectiveDue).daysRemaining : null;
      return { payout: p, effectiveDue, daysLeft };
    })
    .filter((item) => item.daysLeft !== null && item.daysLeft <= 5)
    .sort((a, b) => (a.daysLeft ?? 999) - (b.daysLeft ?? 999));

  const dueNowPayoutsCount = urgentPayouts.filter((item) => (item.daysLeft ?? 1) <= 0).length;

  const expiringCandidates = candidates
    .map((c) => ({ candidate: c, expiry: getExpiryInfo(c.documentExpiryDate) }))
    .filter((item) => item.expiry.needsAttention)
    .sort((a, b) => (a.expiry.daysRemaining ?? 9999) - (b.expiry.daysRemaining ?? 9999));

  const upcomingCalls = candidates
    .filter((c) => Boolean(c.nextCallDate) && c.status !== 'rejected')
    .map((c) => ({ candidate: c, callInfo: getExpiryInfo(c.nextCallDate) }))
    .sort((a, b) => (a.callInfo.daysRemaining ?? 9999) - (b.callInfo.daysRemaining ?? 9999))
    .slice(0, 6);

  const statusCounts = STATUS_ORDER.map((status) => {
    const count = candidates.filter((c) => c.status === status).length;
    const pct = totalCandidatesCount > 0 ? Math.round((count / totalCandidatesCount) * 100) : 0;
    return { status, count, pct };
  });

  const recentCandidates = [...candidates]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 5);

  const formatDaysBadge = (days: number) => {
    if (days < 0) return d.expiredDays.replace('{n}', String(Math.abs(days)));
    if (days === 0) return d.expiresToday;
    return d.daysLeft.replace('{n}', String(days));
  };

  // Morning "Today's Tasks" 4 live queues
  const todayCalls = candidates
    .filter((c) => Boolean(c.nextCallDate) && c.status !== 'rejected')
    .map((c) => ({ candidate: c, days: getExpiryInfo(c.nextCallDate).daysRemaining }))
    .filter((item) => item.days !== null && item.days <= 0)
    .sort((a, b) => (a.days ?? 0) - (b.days ?? 0));

  const todayDuePayouts = urgentPayouts.filter((item) => (item.daysLeft ?? 1) <= 0);

  const todayArrivals = payouts
    .filter((p) => p.workStage !== 'left_early' && p.workStage !== 'completed')
    .map((p) => {
      const arrDays = p.arrivalDate ? getExpiryInfo(p.arrivalDate).daysRemaining : null;
      const empDays = p.employmentDate ? getExpiryInfo(p.employmentDate).daysRemaining : null;
      const checkShift = p.workStage === 'departed' && arrDays !== null && arrDays <= 0;
      const upcomingArr = arrDays !== null && arrDays >= 0 && arrDays <= 1;
      const upcomingEmp = empDays !== null && empDays >= 0 && empDays <= 1;
      const relevantDays =
        empDays !== null && (upcomingEmp || checkShift)
          ? empDays
          : arrDays !== null
            ? arrDays
            : null;
      return {
        payout: p,
        checkShift,
        upcomingArr,
        upcomingEmp,
        relevantDays,
      };
    })
    .filter((item) => item.checkShift || item.upcomingArr || item.upcomingEmp)
    .sort((a, b) => (a.relevantDays ?? 99) - (b.relevantDays ?? 99));

  const nowMs = Date.now();
  const unansweredNewCandidates = candidates
    .filter((c) => c.status === 'new')
    .map((c) => {
      const createdMs = new Date(c.createdAt).getTime();
      const hoursAgo = Number.isFinite(createdMs)
        ? Math.max(0, Math.floor((nowMs - createdMs) / (1000 * 60 * 60)))
        : 0;
      return { candidate: c, hoursAgo };
    })
    .sort((a, b) => b.hoursAgo - a.hoursAgo);

  const totalTodayTasks =
    todayCalls.length +
    todayDuePayouts.length +
    todayArrivals.length +
    unansweredNewCandidates.length;

  // Vacancy Freshness Monitor: active vacancies with past nextArrivalDate or >14 days without update
  const staleVacancies = vacancies
    .filter((v) => v.status === 'active')
    .map((v) => {
      const arrivalInfo = v.nextArrivalDate ? getExpiryInfo(v.nextArrivalDate) : null;
      const arrivalPassed =
        arrivalInfo !== null &&
        arrivalInfo.hasDate &&
        arrivalInfo.daysRemaining !== null &&
        arrivalInfo.daysRemaining < 0;
      const refIso = v.updatedAt || v.createdAt;
      const refMs = new Date(refIso).getTime();
      const daysSinceUpdate = Number.isFinite(refMs)
        ? Math.floor((nowMs - refMs) / (1000 * 60 * 60 * 24))
        : 0;
      const isOld = daysSinceUpdate >= 14;
      return { vacancy: v, arrivalPassed, daysSinceUpdate, isOld };
    })
    .filter((item) => item.arrivalPassed || item.isOld)
    .sort((a, b) => Number(b.arrivalPassed) - Number(a.arrivalPassed) || b.daysSinceUpdate - a.daysSinceUpdate);

  // Lead Source Channel Analytics
  const channelStats = (() => {
    const map = new Map<string, { code: string; total: number; employed: number }>();
    candidates.forEach((c) => {
      const code = sanitizeLeadSource(c.leadSource) || 'direct';
      const entry = map.get(code) || { code, total: 0, employed: 0 };
      entry.total += 1;
      if (c.status === 'employed') entry.employed += 1;
      map.set(code, entry);
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  })();

  const findAgencyByName = (name: string): PartnerAgency | undefined => {
    const clean = name.trim().toLowerCase();
    if (!clean) return undefined;
    return agencies.find((a) => a.name.trim().toLowerCase() === clean);
  };

  const buildPayoutReminderText = (p: CandidatePayout): string => {
    const startRef = p.employmentDate || p.arrivalDate;
    const datePart = startRef ? formatShortDate(startRef, lang) : '';
    const amountPart = p.amount > 0 ? `${p.amount} ${p.currency}` : '';
    const factoryPart = p.factoryName ? ` (${p.factoryName})` : '';
    const termPart = p.paymentTermDays > 0 ? `${p.paymentTermDays}` : '';

    if (lang === 'pl') {
      return `Dzień dobry! Przypominam uprzejmie o rozliczeniu prowizji za kandydata ${p.candidateName}${factoryPart}${datePart ? `, start: ${datePart}` : ''}${termPart ? ` (termin ${termPart} dni)` : ''}${amountPart ? ` — kwota ${amountPart}` : ''}. Czy płatność jest już w realizacji? Dziękuję!`;
    }
    if (lang === 'ua') {
      return `Доброго дня! Підкажіть, будь ласка, щодо оплати комісії за кандидата ${p.candidateName}${factoryPart}${datePart ? ` (вихід: ${datePart})` : ''}${termPart ? `, термін ${termPart} дн.` : ''}${amountPart ? ` — сума ${amountPart}` : ''}. Чи вже заплановано переказ? Дякую!`;
    }
    return `Здравствуйте! Подскажите, пожалуйста, по оплате комиссии за кандидата ${p.candidateName}${factoryPart}${datePart ? ` (выход: ${datePart})` : ''}${termPart ? `, срок ${termPart} дн.` : ''}${amountPart ? ` — сумма ${amountPart}` : ''}. Когда ориентировочно ожидать перевод? Спасибо!`;
  };

  const buildShiftCheckText = (p: CandidatePayout): string => {
    const factoryPart = p.factoryName ? ` (${p.factoryName})` : '';
    if (lang === 'pl') {
      return `Dzień dobry! Czy kandydat ${p.candidateName}${factoryPart} dotarł na miejsce i rozpoczął już zmianę? Dziękuję za informację!`;
    }
    if (lang === 'ua') {
      return `Доброго дня! Підкажіть, будь ласка, кандидат ${p.candidateName}${factoryPart} вже доїхав та вийшов на зміну? Дякую!`;
    }
    return `Здравствуйте! Подскажите, пожалуйста, кандидат ${p.candidateName}${factoryPart} уже доехал и вышел на смену? Спасибо!`;
  };

  const copyTaskMessage = async (taskKey: string, text: string, toastMsg: string) => {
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
    setCopiedTaskId(taskKey);
    onShowToast(toastMsg);
    window.setTimeout(() => setCopiedTaskId((prev) => (prev === taskKey ? null : prev)), 2200);
  };

  return (
    <div className="space-y-6">
      {/* Quick Vacancy Management Bar */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <div className="flex items-center gap-2.5">
          <Briefcase className="h-5 w-5 text-[#9333EA]" />
          <span className="text-sm font-extrabold text-[#2E1065]">
            {dict.admin.tabs.vacancies} ({vacancies.length})
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onGoToVacancies}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-purple-200 bg-white px-3.5 py-2 text-xs font-bold text-[#6B21A8] transition-colors hover:border-[#C084FC] hover:bg-[#F3E8FF] whitespace-nowrap"
          >
            <span>
              {lang === 'ua'
                ? 'Редагувати / видалити вакансії'
                : lang === 'pl'
                  ? 'Edytuj / usuń oferty'
                  : 'Редактировать / удалить вакансии'}
            </span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onCreateVacancy}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-4 py-2 text-xs font-bold text-white shadow-sm shadow-purple-500/25 hover:from-[#7E22CE] hover:to-[#9333EA] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>{dict.admin.vacanciesTab.addNew}</span>
          </button>
        </div>
      </div>

      {/* Morning "Today's Tasks" Action Block */}
      <section className="glass-panel rounded-2xl border-2 border-[#9333EA]/30 p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#9333EA] to-[#7E22CE] text-white shadow-sm">
              <Sun className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-sans text-base font-extrabold text-[#2E1065]">
                  {lang === 'pl'
                    ? 'Zadania na dziś'
                    : lang === 'ua'
                      ? 'Справи на сьогодні'
                      : 'Дела на сегодня'}
                </h2>
                <span
                  className={`rounded-md px-2 py-0.5 font-mono text-xs font-extrabold tabular-nums ${
                    totalTodayTasks > 0
                      ? 'bg-[#9333EA] text-white'
                      : 'bg-emerald-100 text-emerald-900'
                  }`}
                >
                  {totalTodayTasks}
                </span>
              </div>
              <p className="text-xs font-medium text-[#6B4C8A]">
                {lang === 'pl'
                  ? 'Telefony, terminy wypłat z agencji, przyjazdy i nowe zgłoszenia'
                  : lang === 'ua'
                    ? 'Дзвінки, терміни оплат від агентств, заїзди та нові анкети без відповіді'
                    : 'Звонки, сроки оплат от агентств, заезды и новые анкеты без ответа'}
              </p>
            </div>
          </div>

          {totalTodayTasks > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  {
                    id: 'all',
                    label: lang === 'pl' ? 'Wszystkie' : lang === 'ua' ? 'Усі' : 'Все',
                    count: totalTodayTasks,
                  },
                  {
                    id: 'calls',
                    label: lang === 'pl' ? 'Telefony' : lang === 'ua' ? 'Дзвінки' : 'Звонки',
                    count: todayCalls.length,
                  },
                  {
                    id: 'payouts',
                    label: lang === 'pl' ? 'Wypłaty' : lang === 'ua' ? 'Оплати' : 'Оплаты',
                    count: todayDuePayouts.length,
                  },
                  {
                    id: 'arrivals',
                    label: lang === 'pl' ? 'Przyjazdy' : lang === 'ua' ? 'Заїзди' : 'Заезды',
                    count: todayArrivals.length,
                  },
                  {
                    id: 'new',
                    label: lang === 'pl' ? 'Nowe' : lang === 'ua' ? 'Нові' : 'Новые',
                    count: unansweredNewCandidates.length,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTodayFilter(tab.id)}
                  className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-bold transition-colors whitespace-nowrap ${
                    todayFilter === tab.id
                      ? 'border-[#9333EA] bg-[#9333EA] text-white'
                      : 'border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82] hover:bg-[#F3E8FF]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-md px-1 font-mono text-[10px] tabular-nums ${
                      todayFilter === tab.id ? 'bg-white/20 text-white' : 'bg-purple-100 text-[#6B21A8]'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {totalTodayTasks === 0 ? (
          <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-emerald-300 bg-emerald-50/90 px-4 py-3 text-xs font-bold text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            <span>
              {lang === 'pl'
                ? 'Brak pilnych zadań na dziś — wszystko pod kontrolą!'
                : lang === 'ua'
                  ? 'Термінових справ на сьогодні немає — усе під контролем!'
                  : 'Срочных дел на сегодня нет — всё под контролем!'}
            </span>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
            {/* Queue 1: Scheduled Calls Today / Overdue */}
            {(todayFilter === 'all' || todayFilter === 'calls') && todayCalls.length > 0 && (
              <div className="space-y-2 rounded-2xl border border-purple-200/90 bg-[#FAF0D7]/90 p-3.5">
                <div className="flex items-center justify-between text-xs font-extrabold text-[#2E1065]">
                  <span className="inline-flex items-center gap-1.5">
                    <PhoneCall className="h-4 w-4 text-[#9333EA]" />
                    <span>
                      {lang === 'pl'
                        ? 'Napisać / zadzwonić dziś'
                        : lang === 'ua'
                          ? 'Написати / подзвонити сьогодні'
                          : 'Написать / позвонить сегодня'}
                    </span>
                  </span>
                  <span className="font-mono text-[#7E22CE] tabular-nums">{todayCalls.length}</span>
                </div>
                <div className="space-y-1.5">
                  {todayCalls.slice(0, 8).map(({ candidate: c, days }) => {
                    const waHref = buildWhatsAppLink(c.phone);
                    const todayIso = new Date().toISOString().slice(0, 10);
                    return (
                      <div
                        key={c.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-900/15 bg-[#FFF8E6] px-3 py-2 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenCandidate(c.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="truncate font-extrabold text-[#2E1065] hover:text-[#7E22CE]">
                            {c.fullName}
                          </div>
                          <div className="font-mono text-[11px] text-[#6B4C8A] tabular-nums">
                            {c.phone} · {formatShortDate(c.nextCallDate, lang)}
                          </div>
                          {c.recruiterNotes && (
                            <div className="mt-0.5 line-clamp-1 text-[11px] font-medium text-[#5B3E82]">
                              {c.recruiterNotes}
                            </div>
                          )}
                        </button>
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <span
                            className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-extrabold ${
                              (days ?? 0) < 0
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-purple-100 text-[#6B21A8]'
                            }`}
                          >
                            {formatDaysBadge(days ?? 0)}
                          </span>
                          {waHref && (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg bg-[#166534] px-2 py-1 text-[11px] font-bold text-white hover:opacity-90"
                              title="WhatsApp"
                            >
                              <MessageCircle className="h-3 w-3" />
                              <span className="hidden sm:inline">WA</span>
                            </a>
                          )}
                          <a
                            href={`tel:${sanitizePhoneE164(c.phone)}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#4C1D95] px-2.5 py-1 text-[11px] font-bold text-white hover:opacity-90"
                          >
                            <Phone className="h-3 w-3" />
                            <span>{lang === 'pl' ? 'Zadzwoń' : lang === 'ua' ? 'Дзвінок' : 'Звонок'}</span>
                          </a>
                          {onUpdateCandidate && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  const nextDate = addDaysToIsoDate(todayIso, 3);
                                  onUpdateCandidate({ ...c, nextCallDate: nextDate });
                                  onShowToast(
                                    lang === 'pl'
                                      ? `Przełożono kontakt na ${formatShortDate(nextDate, lang)}`
                                      : lang === 'ua'
                                        ? `Перенесено контакт на ${formatShortDate(nextDate, lang)}`
                                        : `Перенесено на ${formatShortDate(nextDate, lang)}`
                                  );
                                }}
                                title={
                                  lang === 'pl'
                                    ? 'Przełóż o 3 dni'
                                    : lang === 'ua'
                                      ? 'Відкласти на 3 дні'
                                      : 'Отложить на 3 дня'
                                }
                                className="rounded-lg border border-amber-400/70 bg-amber-50 px-2 py-1 text-[11px] font-extrabold text-amber-950 hover:bg-amber-100"
                              >
                                +3д
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateCandidate({ ...c, nextCallDate: '' });
                                  onShowToast(
                                    lang === 'pl'
                                      ? 'Kontakt oznaczony jako wykonany'
                                      : lang === 'ua'
                                        ? 'Нагадування виконано'
                                        : 'Напоминание выполнено'
                                  );
                                }}
                                title={
                                  lang === 'pl'
                                    ? 'Oznacz jako wykonane'
                                    : lang === 'ua'
                                      ? 'Позначити як виконане'
                                      : 'Отметить выполненным'
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/70 bg-emerald-50 px-2 py-1 text-[11px] font-extrabold text-emerald-900 hover:bg-emerald-100"
                              >
                                <Check className="h-3 w-3" />
                                <span className="hidden sm:inline">
                                  {lang === 'pl' ? 'Gotowe' : lang === 'ua' ? 'Готово' : 'Готово'}
                                </span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Queue 2: Agency Payouts Due Today / Overdue + 1-Click Reminder */}
            {(todayFilter === 'all' || todayFilter === 'payouts') && todayDuePayouts.length > 0 && (
              <div className="space-y-2 rounded-2xl border border-rose-300/80 bg-rose-50/75 p-3.5">
                <div className="flex items-center justify-between text-xs font-extrabold text-rose-950">
                  <span className="inline-flex items-center gap-1.5">
                    <Wallet className="h-4 w-4 text-rose-700" />
                    <span>
                      {lang === 'pl'
                        ? 'Termin wypłaty od agencji (14/30 dni)'
                        : lang === 'ua'
                          ? 'Пора отримати оплату від агентства'
                          : 'Пора получить оплату от агентства'}
                    </span>
                  </span>
                  <span className="font-mono text-rose-700 tabular-nums">
                    {todayDuePayouts.length}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {todayDuePayouts.slice(0, 5).map(({ payout: p, daysLeft }) => {
                    const matchedAgency = findAgencyByName(p.agencyName);
                    const reminderText = buildPayoutReminderText(p);
                    const agencyWaBase = matchedAgency?.phone
                      ? buildWhatsAppLink(matchedAgency.phone)
                      : '';
                    const agencyWaHref = agencyWaBase
                      ? `${agencyWaBase}?text=${encodeURIComponent(reminderText)}`
                      : '';
                    const taskKey = `pay-${p.id}`;

                    return (
                      <div
                        key={p.id}
                        className="flex flex-col gap-2 rounded-xl border border-rose-200 bg-[#FAF0D7]/95 px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            p.candidateId ? onOpenCandidate(p.candidateId) : onGoToPayouts()
                          }
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-extrabold text-[#2E1065]">
                              {p.agencyName || '—'}
                            </span>
                            <span className="font-mono font-extrabold text-rose-800 tabular-nums">
                              {p.amount} {p.currency}
                            </span>
                            <span className="rounded-md bg-rose-100 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-rose-800">
                              {formatDaysBadge(daysLeft ?? 0)}
                            </span>
                          </div>
                          <div className="truncate text-[11px] font-semibold text-[#5B3E82]">
                            {p.candidateName}
                            {p.factoryName ? ` · ${p.factoryName}` : ''}
                          </div>
                        </button>
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              void copyTaskMessage(
                                taskKey,
                                reminderText,
                                lang === 'pl'
                                  ? 'Przypomnienie dla agencji skopiowane'
                                  : lang === 'ua'
                                    ? 'Нагадування агентству скопійовано'
                                    : 'Напоминание агентству скопировано'
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-[#2E1065] px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-[#4C1D95] whitespace-nowrap"
                          >
                            {copiedTaskId === taskKey ? (
                              <Check className="h-3 w-3 text-emerald-300" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            <span>
                              {lang === 'pl'
                                ? 'Przypomnij'
                                : lang === 'ua'
                                  ? 'Нагадати агентству'
                                  : 'Напомнить агентству'}
                            </span>
                          </button>
                          {agencyWaHref && (
                            <a
                              href={agencyWaHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg bg-[#166534] px-2 py-1 text-[11px] font-bold text-white hover:opacity-90"
                              title={matchedAgency?.coordinatorName || matchedAgency?.name}
                            >
                              <MessageCircle className="h-3 w-3" />
                              <span>WA</span>
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Queue 3: Arrivals & Shift Start Check-ins */}
            {(todayFilter === 'all' || todayFilter === 'arrivals') && todayArrivals.length > 0 && (
              <div className="space-y-2 rounded-2xl border border-amber-400/75 bg-amber-50/80 p-3.5">
                <div className="flex items-center justify-between text-xs font-extrabold text-amber-950">
                  <span className="inline-flex items-center gap-1.5">
                    <Truck className="h-4 w-4 text-amber-700" />
                    <span>
                      {lang === 'pl'
                        ? 'Przyjazdy i kontrola wyjścia na zmianę'
                        : lang === 'ua'
                          ? 'Заїзди та контроль виходу на зміну'
                          : 'Заезды и контроль выхода на смену'}
                    </span>
                  </span>
                  <span className="font-mono text-amber-900 tabular-nums">
                    {todayArrivals.length}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {todayArrivals.slice(0, 5).map(({ payout: p, checkShift }) => {
                    const checkText = buildShiftCheckText(p);
                    const taskKey = `shift-${p.id}`;
                    return (
                      <div
                        key={p.id}
                        className="flex flex-col gap-2 rounded-xl border border-amber-300/80 bg-[#FAF0D7]/95 px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            p.candidateId ? onOpenCandidate(p.candidateId) : onGoToPayouts()
                          }
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-extrabold text-[#2E1065]">
                              {p.candidateName}
                            </span>
                            <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-950">
                              {checkShift
                                ? lang === 'pl'
                                  ? 'Sprawdź wyjście na zmianę'
                                  : lang === 'ua'
                                    ? 'Перевірити вихід на зміну'
                                    : 'Проверить выход на смену'
                                : lang === 'pl'
                                  ? 'Przyjazd dziś/jutro'
                                  : lang === 'ua'
                                    ? 'Заїзд сьогодні/завтра'
                                    : 'Заезд сегодня/завтра'}
                            </span>
                          </div>
                          <div className="truncate text-[11px] font-semibold text-[#5B3E82]">
                            {[
                              p.agencyName,
                              p.factoryName,
                              p.arrivalDate ? formatShortDate(p.arrivalDate, lang) : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void copyTaskMessage(
                              taskKey,
                              checkText,
                              lang === 'pl'
                                ? 'Pytanie do koordynatora skopiowane'
                                : lang === 'ua'
                                  ? 'Питання координатору скопійовано'
                                  : 'Вопрос координатору скопирован'
                            )
                          }
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-purple-300 bg-[#F3E8FF] px-2.5 py-1 text-[11px] font-extrabold text-[#6B21A8] hover:bg-[#E9D5FF] whitespace-nowrap"
                        >
                          {copiedTaskId === taskKey ? (
                            <Check className="h-3 w-3 text-emerald-700" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>
                            {lang === 'pl'
                              ? 'Zapytaj koordynatora'
                              : lang === 'ua'
                                ? 'Уточнити у координатора'
                                : 'Уточнить у координатора'}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Queue 4: Unanswered New Applications */}
            {(todayFilter === 'all' || todayFilter === 'new') &&
              unansweredNewCandidates.length > 0 && (
                <div className="space-y-2 rounded-2xl border border-purple-300/80 bg-[#F3E8FF]/65 p-3.5">
                  <div className="flex items-center justify-between text-xs font-extrabold text-[#2E1065]">
                    <span className="inline-flex items-center gap-1.5">
                      <BellRing className="h-4 w-4 text-[#7E22CE]" />
                      <span>
                        {lang === 'pl'
                          ? 'Nowe ankiety bez odpowiedzi'
                          : lang === 'ua'
                            ? 'Нові анкети без відповіді'
                            : 'Новые анкеты без ответа'}
                      </span>
                    </span>
                    <span className="font-mono text-[#7E22CE] tabular-nums">
                      {unansweredNewCandidates.length}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {unansweredNewCandidates.slice(0, 5).map(({ candidate: c, hoursAgo }) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onOpenCandidate(c.id)}
                        className="flex w-full items-center justify-between gap-2 rounded-xl border border-purple-200 bg-[#FAF0D7]/95 px-3 py-2 text-left text-xs transition-colors hover:border-[#9333EA]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-extrabold text-[#2E1065]">{c.fullName}</div>
                          <div className="truncate text-[11px] font-semibold text-[#6B4C8A]">
                            {c.vacancyTitleSnapshot || dict.admin.candidatesTab.generalBase}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-[10px] font-extrabold tabular-nums ${
                            hoursAgo >= 2
                              ? 'border border-amber-400 bg-amber-100 text-amber-950'
                              : 'border border-purple-200 bg-[#F3E8FF] text-[#6B21A8]'
                          }`}
                        >
                          {hoursAgo >= 24
                            ? `${Math.floor(hoursAgo / 24)}${lang === 'pl' ? 'd' : 'д'}`
                            : hoursAgo >= 1
                              ? `${hoursAgo}${lang === 'pl' ? 'h' : 'ч'}`
                              : lang === 'pl'
                                ? 'nowe'
                                : 'только что'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
          </div>
        )}
      </section>

      {/* KPI Stat Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={onGoToVacancies}
          className="glass-panel rounded-2xl p-5 text-left transition-colors hover:border-[#9333EA]"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#6B4C8A]">{d.activeVacancies}</span>
            <Briefcase className="h-4 w-4 text-[#9333EA]" />
          </div>
          <div className="mt-3 font-mono text-3xl font-extrabold text-[#2E1065] tabular-nums">
            {activeVacanciesCount}
          </div>
        </button>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#6B4C8A]">{d.totalCandidates}</span>
            <Users className="h-4 w-4 text-[#9333EA]" />
          </div>
          <div className="mt-3 font-mono text-3xl font-extrabold text-[#2E1065] tabular-nums">
            {totalCandidatesCount}
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#6B4C8A]">{d.newToday}</span>
            <UserPlus className="h-4 w-4 text-[#A855F7]" />
          </div>
          <div className="mt-3 font-mono text-3xl font-extrabold text-[#9333EA] tabular-nums">
            {newTodayCount}
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#6B4C8A]">{d.expiringDocs}</span>
            <CalendarClock
              className={`h-4 w-4 ${expiringCandidates.length > 0 ? 'text-rose-600' : 'text-[#9333EA]'}`}
            />
          </div>
          <div
            className={`mt-3 font-mono text-3xl font-extrabold tabular-nums ${
              expiringCandidates.length > 0 ? 'text-rose-700' : 'text-[#2E1065]'
            }`}
          >
            {expiringCandidates.length}
          </div>
        </div>
      </div>

      {/* Private Payouts & Agency Commissions Snapshot */}
      <section className="glass-panel rounded-2xl border border-amber-400/70 p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-900">
                <Wallet className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-extrabold text-[#2E1065]">
                    {lang === 'ua'
                      ? 'Облік виплат від агентств (тільки для вас)'
                      : lang === 'pl'
                        ? 'Rozliczenia z agencjami (tylko dla Ciebie)'
                        : 'Учёт выплат от агентств (только для вас)'}
                  </span>
                  {dueNowPayoutsCount > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-rose-100 px-2 py-0.5 font-mono text-[10px] font-extrabold text-rose-800">
                      <AlertTriangle className="h-3 w-3" />
                      {lang === 'ua'
                        ? `Час оплатити: ${dueNowPayoutsCount}`
                        : lang === 'pl'
                          ? `Do zapłaty dziś/po terminie: ${dueNowPayoutsCount}`
                          : `Пора оплатить: ${dueNowPayoutsCount}`}
                    </span>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                  <span className="inline-flex items-center gap-1 font-bold text-amber-950">
                    <Clock className="h-3.5 w-3.5 text-amber-700" />
                    <span>
                      {lang === 'ua'
                        ? 'Винні:'
                        : lang === 'pl'
                          ? 'Do zapłaty:'
                          : 'Должны:'}
                    </span>
                    <strong className="font-mono tabular-nums">
                      {formatPayoutSums(unpaidPayouts)}
                    </strong>
                    <span className="font-mono text-[11px] text-amber-800">
                      ({unpaidPayouts.length})
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 font-bold text-emerald-900">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                    <span>
                      {lang === 'ua'
                        ? 'Оплачено:'
                        : lang === 'pl'
                          ? 'Opłacono:'
                          : 'Оплачено:'}
                    </span>
                    <strong className="font-mono tabular-nums">
                      {formatPayoutSums(paidPayouts)}
                    </strong>
                    <span className="font-mono text-[11px] text-emerald-700">
                      ({paidPayouts.length})
                    </span>
                  </span>
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onGoToPayouts}
            className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-amber-400/80 bg-[#FAF0D7] px-3.5 py-2 text-xs font-bold text-[#2E1065] transition-colors hover:border-[#9333EA] hover:bg-[#F3E8FF] whitespace-nowrap"
          >
            <span>
              {lang === 'ua'
                ? 'Відкрити виплати'
                : lang === 'pl'
                  ? 'Otwórz rozliczenia'
                  : 'Открыть выплаты'}
            </span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {urgentPayouts.length > 0 && (
          <div className="mt-4 space-y-2 border-t border-amber-400/40 pt-3.5">
            <div className="text-[11px] font-extrabold text-amber-950">
              {lang === 'ua'
                ? 'Найближчі та прострочені виплати від агентств:'
                : lang === 'pl'
                  ? 'Najbliższe i zaległe wypłaty od agencji:'
                  : 'Ближайшие и просроченные выплаты от агентств:'}
            </div>
            <div className="divide-y divide-amber-900/10">
              {urgentPayouts.slice(0, 4).map(({ payout, effectiveDue, daysLeft }) => {
                const days = daysLeft ?? 0;
                const badgeClass =
                  days < 0
                    ? 'border-rose-300 bg-rose-100 text-rose-800'
                    : days === 0
                      ? 'border-amber-400 bg-amber-200/90 text-amber-950'
                      : 'border-purple-200 bg-[#F3E8FF] text-[#7E22CE]';
                const badgeText =
                  days < 0
                    ? lang === 'ua'
                      ? `Прострочено на ${Math.abs(days)} дн.`
                      : lang === 'pl'
                        ? `Po terminie ${Math.abs(days)} dni`
                        : `Просрочено на ${Math.abs(days)} дн.`
                    : days === 0
                      ? lang === 'ua'
                        ? 'Оплата сьогодні'
                        : lang === 'pl'
                          ? 'Płatność dziś'
                          : 'Оплата сегодня'
                      : lang === 'ua'
                        ? `Через ${days} дн.`
                        : lang === 'pl'
                          ? `Za ${days} dni`
                          : `Через ${days} дн.`;

                return (
                  <div
                    key={payout.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="font-bold text-[#2E1065]">{payout.candidateName}</span>
                      {payout.agencyName && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-purple-200 bg-[#F3E8FF]/80 px-1.5 py-0.5 text-[11px] font-bold text-[#6B21A8]">
                          <Building2 className="h-3 w-3" />
                          {payout.agencyName}
                        </span>
                      )}
                      <span className="font-mono text-[11px] text-[#6B4C8A] tabular-nums">
                        {formatShortDate(effectiveDue, lang)}
                        {payout.paymentTermDays > 0 ? ` (${payout.paymentTermDays} дн.)` : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-extrabold text-[#2E1065] tabular-nums">
                        {new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(
                          payout.amount
                        )}{' '}
                        {payout.currency}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${badgeClass}`}
                      >
                        {badgeText}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Vacancy Freshness Monitor */}
      {staleVacancies.length > 0 && (
        <section className="glass-panel rounded-2xl border border-amber-400/75 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-400/35 pb-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-900">
                <Clock className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-[#2E1065]">
                  {lang === 'pl'
                    ? 'Kontrola aktualności ofert pracy'
                    : lang === 'ua'
                      ? 'Контроль актуальності вакансій'
                      : 'Контроль актуальности вакансий'}
                </h3>
                <p className="text-[11px] font-medium text-[#6B4C8A]">
                  {lang === 'pl'
                    ? 'Aktywne oferty z minioną datą przyjazdu lub nieaktualizowane ponad 14 dni'
                    : lang === 'ua'
                      ? 'Активні вакансії з минулою датою заїзду або без оновлення понад 14 днів'
                      : 'Активные вакансии с прошедшей датой заезда или без обновления более 14 дней'}
                </p>
              </div>
            </div>
            <span className="rounded-md border border-amber-400 bg-amber-100 px-2.5 py-0.5 font-mono text-xs font-extrabold text-amber-950 tabular-nums">
              {staleVacancies.length}
            </span>
          </div>

          <div className="mt-3 divide-y divide-amber-900/10">
            {staleVacancies.slice(0, 6).map(({ vacancy: v, arrivalPassed, daysSinceUpdate }) => (
              <div
                key={v.id}
                className="flex flex-col justify-between gap-2.5 py-2.5 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-extrabold text-[#2E1065]">
                    {pickLocalized(v.title, lang)}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                    {arrivalPassed && (
                      <span className="rounded-md bg-rose-100 px-1.5 py-0.5 font-bold text-rose-800">
                        {lang === 'pl'
                          ? `Data przyjazdu minęła (${formatShortDate(v.nextArrivalDate || '', lang)})`
                          : lang === 'ua'
                            ? `Дата заїзду минула (${formatShortDate(v.nextArrivalDate || '', lang)})`
                            : `Дата заезда прошла (${formatShortDate(v.nextArrivalDate || '', lang)})`}
                      </span>
                    )}
                    {daysSinceUpdate >= 14 && (
                      <span className="rounded-md bg-amber-100 px-1.5 py-0.5 font-bold text-amber-950">
                        {lang === 'pl'
                          ? `Bez zmian: ${daysSinceUpdate} dni`
                          : lang === 'ua'
                            ? `Без оновлення: ${daysSinceUpdate} дн.`
                            : `Без обновления: ${daysSinceUpdate} дн.`}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {onRefreshVacancy && (
                    <button
                      type="button"
                      onClick={() => onRefreshVacancy(v.id, arrivalPassed ? '' : v.nextArrivalDate)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-800 whitespace-nowrap"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>
                        {lang === 'pl'
                          ? 'Aktualna'
                          : lang === 'ua'
                            ? 'Оновити дату'
                            : 'Обновить дату'}
                      </span>
                    </button>
                  )}
                  {onEditVacancy && (
                    <button
                      type="button"
                      onClick={() => onEditVacancy(v.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-purple-300 bg-[#F3E8FF] px-2.5 py-1.5 text-[11px] font-bold text-[#6B21A8] hover:bg-[#E9D5FF]"
                    >
                      <Edit3 className="h-3 w-3" />
                      <span>{lang === 'pl' ? 'Edytuj' : lang === 'ua' ? 'Змінити' : 'Изменить'}</span>
                    </button>
                  )}
                  {onToggleArchiveVacancy && (
                    <button
                      type="button"
                      onClick={() => onToggleArchiveVacancy(v.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-900/20 bg-[#FAF0D7] px-2.5 py-1.5 text-[11px] font-bold text-[#5B3E82] hover:bg-rose-50 hover:text-rose-700"
                    >
                      <Archive className="h-3 w-3" />
                      <span>{lang === 'pl' ? 'Archiwum' : lang === 'ua' ? 'В архів' : 'В архив'}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Prominent Document Expiry Reminder Widget */}
      <section className="glass-panel-strong rounded-3xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-purple-200/80 pb-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-[#2E1065]">{d.reminderTitle}</h2>
              <p className="mt-0.5 text-xs text-[#6B4C8A]">{d.reminderSubtitle}</p>
            </div>
          </div>
          <span className="rounded-lg border border-purple-200 bg-white/80 px-3 py-1 font-mono text-xs font-bold text-[#7E22CE] tabular-nums">
            {expiringCandidates.length}
          </span>
        </div>

        {expiringCandidates.length === 0 ? (
          <p className="py-6 text-sm text-[#5B3E82]">{d.reminderEmpty}</p>
        ) : (
          <div className="mt-4 divide-y divide-purple-200/60">
            {expiringCandidates.map(({ candidate, expiry }) => {
              const isCritical = expiry.severity === 'critical' || expiry.severity === 'expired';
              const days = expiry.daysRemaining ?? 0;

              return (
                <div
                  key={candidate.id}
                  className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#2E1065]">{candidate.fullName}</span>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                          STATUS_CHIP_STYLES[candidate.status]
                        }`}
                      >
                        {dict.candidateStatuses[candidate.status]}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                          isCritical
                            ? 'border-rose-300 bg-rose-100 text-rose-800'
                            : 'border-amber-300 bg-amber-100 text-amber-900'
                        }`}
                      >
                        {formatDaysBadge(days)}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#6B4C8A]">
                      <span>{dict.documentExpiryTypes[candidate.documentExpiryType]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatShortDate(candidate.documentExpiryDate, lang)}
                      </span>
                      {candidate.currentCity && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{candidate.currentCity}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenCandidate(candidate.id)}
                    className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-purple-200 bg-white px-3.5 py-1.5 text-xs font-bold text-[#7E22CE] transition-colors hover:border-[#9333EA] hover:bg-[#F3E8FF] whitespace-nowrap"
                  >
                    <span>{d.openCard}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Scheduled Follow-up Calls Widget */}
      <section className="glass-panel rounded-3xl p-6">
        <div className="flex items-center justify-between gap-3 border-b border-purple-200/75 pb-3.5">
          <div className="flex items-center gap-2.5">
            <PhoneCall className="h-5 w-5 text-[#9333EA]" />
            <h3 className="text-base font-extrabold text-[#2E1065]">{d.upcomingCallsTitle}</h3>
          </div>
          <span className="font-mono text-xs font-bold text-[#7E22CE] tabular-nums">
            {upcomingCalls.length}
          </span>
        </div>

        {upcomingCalls.length === 0 ? (
          <p className="pt-4 text-xs text-[#5B3E82]">{d.upcomingCallsEmpty}</p>
        ) : (
          <div className="mt-3 divide-y divide-purple-200/60">
            {upcomingCalls.map(({ candidate, callInfo }) => {
              const days = callInfo.daysRemaining ?? 0;
              const isDueOrOverdue = days <= 0;
              return (
                <div
                  key={candidate.id}
                  className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#2E1065]">{candidate.fullName}</span>
                      <span className="font-mono text-xs text-[#6B4C8A] tabular-nums">
                        {candidate.phone}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                          isDueOrOverdue
                            ? 'border-rose-300 bg-rose-100 text-rose-800'
                            : 'border-purple-200 bg-[#F3E8FF] text-[#7E22CE]'
                        }`}
                      >
                        {formatShortDate(candidate.nextCallDate, lang)}
                      </span>
                    </div>
                    {candidate.recruiterNotes && (
                      <p className="mt-1 truncate text-xs text-[#5B3E82]">
                        {candidate.recruiterNotes}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenCandidate(candidate.id)}
                    className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[#9333EA] hover:text-[#7E22CE]"
                  >
                    <span>{d.openCard}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Bottom 2-column split: Status distribution + Recent applications */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="glass-panel rounded-3xl p-6">
          <h3 className="text-base font-extrabold text-[#2E1065]">{d.statusBreakdown}</h3>
          <div className="mt-5 space-y-4">
            {statusCounts.map(({ status, count, pct }) => (
              <div key={status}>
                <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
                  <span className="text-[#2E1065]">{dict.candidateStatuses[status]}</span>
                  <span className="font-mono text-[#6B4C8A] tabular-nums">
                    {count} ({pct}%)
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-purple-100">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${STATUS_BAR_STYLES[status]}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="glass-panel rounded-3xl p-6">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-extrabold text-[#2E1065]">{d.recentCandidates}</h3>
            <button
              type="button"
              onClick={onGoToCandidates}
              className="text-xs font-bold text-[#9333EA] hover:text-[#7E22CE]"
            >
              {dict.admin.tabs.candidates} →
            </button>
          </div>

          <div className="mt-4 divide-y divide-purple-200/60">
            {recentCandidates.map((c) => {
              const cat = categories.find((item) => item.id === c.categoryId);
              const sphere = c.customSphere || (cat ? pickLocalized(cat.name, lang) : '—');
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onOpenCandidate(c.id)}
                  className="-mx-2 flex w-full items-center justify-between gap-3 rounded-lg px-2 py-3 text-left transition-colors hover:bg-[#F3E8FF]/50"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-[#2E1065]">{c.fullName}</div>
                    <div className="mt-0.5 truncate text-xs text-[#6B4C8A]">
                      {sphere} · {c.currentCity || '—'} ·{' '}
                      <span className="font-mono tabular-nums">
                        {formatShortDate(c.createdAt, lang)}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                      STATUS_CHIP_STYLES[c.status]
                    }`}
                  >
                    {dict.candidateStatuses[c.status]}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Lead Source Channel Analytics */}
      {channelStats.length > 0 && (
        <section className="glass-panel rounded-3xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-purple-200/75 pb-3.5">
            <div className="flex items-center gap-2.5">
              <BarChart3 className="h-5 w-5 text-[#9333EA]" />
              <div>
                <h3 className="text-base font-extrabold text-[#2E1065]">
                  {lang === 'pl'
                    ? 'Źródła zgłoszeń (kanały reklamy)'
                    : lang === 'ua'
                      ? 'Джерела заявок (аналітика каналів)'
                      : 'Источники заявок (аналитика каналов)'}
                </h3>
                <p className="text-xs text-[#6B4C8A]">
                  {lang === 'pl'
                    ? 'Skąd przychodzą kandydaci i jaki kanał daje najwięcej zatrudnień'
                    : lang === 'ua'
                      ? 'Звідки приходять кандидати та який канал дає найбільше працевлаштувань'
                      : 'Откуда приходят кандидаты и какой канал даёт больше всего выходов на работу'}
                </p>
              </div>
            </div>
            <span className="font-mono text-xs font-bold text-[#7E22CE] tabular-nums">
              {totalCandidatesCount}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {channelStats.map((row) => {
              const sharePct =
                totalCandidatesCount > 0 ? Math.round((row.total / totalCandidatesCount) * 100) : 0;
              const convPct = row.total > 0 ? Math.round((row.employed / row.total) * 100) : 0;
              return (
                <div
                  key={row.code}
                  className="rounded-2xl border border-amber-900/15 bg-[#EFE1B8]/60 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-extrabold text-[#2E1065]">
                      {getLeadSourceLabel(row.code, lang)}
                    </span>
                    <span className="font-mono font-bold text-[#5B3E82] tabular-nums">
                      {row.total} ({sharePct}%)
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-purple-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#9333EA] to-[#C084FC]"
                      style={{ width: `${Math.max(sharePct, 4)}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] font-semibold text-[#6B4C8A]">
                    <span>
                      {lang === 'pl'
                        ? `Zatrudnieni: ${row.employed}`
                        : lang === 'ua'
                          ? `Працевлаштовано: ${row.employed}`
                          : `Трудоустроено: ${row.employed}`}
                    </span>
                    <span className="font-mono font-bold text-emerald-800 tabular-nums">
                      {lang === 'pl'
                        ? `Konwersja: ${convPct}%`
                        : lang === 'ua'
                          ? `Конверсія: ${convPct}%`
                          : `Конверсия: ${convPct}%`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
