import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  PhoneCall,
  Plus,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { pickLocalized, translations } from '../../i18n/translations';
import {
  Candidate,
  CandidatePayout,
  CandidateStatus,
  Category,
  Language,
  PayoutCurrency,
  Vacancy,
} from '../../types';
import {
  addDaysToIsoDate,
  formatShortDate,
  getExpiryInfo,
  isIsoToday,
} from '../../utils/dateUtils';

interface DashboardTabProps {
  lang: Language;
  vacancies: Vacancy[];
  candidates: Candidate[];
  categories: Category[];
  payouts: CandidatePayout[];
  onOpenCandidate: (candidateId: string) => void;
  onGoToCandidates: () => void;
  onGoToVacancies: () => void;
  onGoToPayouts: () => void;
  onCreateVacancy: () => void;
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
  onOpenCandidate,
  onGoToCandidates,
  onGoToVacancies,
  onGoToPayouts,
  onCreateVacancy,
}: DashboardTabProps) {
  const dict = translations[lang];
  const d = dict.admin.dashboard;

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
    </div>
  );
}
