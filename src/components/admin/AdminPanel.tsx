import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  Building2,
  Check,
  LayoutDashboard,
  Link2,
  LogOut,
  Settings,
  Users,
  Wallet,
} from 'lucide-react';
import { translations } from '../../i18n/translations';
import {
  AgencyContacts,
  AppDatabase,
  Candidate,
  CandidatePayout,
  Category,
  City,
  CountryCode,
  Language,
  PartnerAgency,
  RecruiterMessageTemplate,
  TelegramSettings,
  Vacancy,
  VacancyPrivateNote,
} from '../../types';
import { getExpiryInfo } from '../../utils/dateUtils';
import { buildDirectFormUrl } from '../../utils/leadSource';
import { PWAInstallButton } from '../PWAInstallButton';
import { DashboardTab } from './DashboardTab';
import { VacanciesTab } from './VacanciesTab';
import { CandidatesTab } from './CandidatesTab';
import { AgenciesTab } from './AgenciesTab';
import { PayoutsTab } from './PayoutsTab';
import { SettingsTab } from './SettingsTab';
import { CurrencyRates } from '../SalaryCalculatorAndFaq';

type AdminTabId = 'dashboard' | 'vacancies' | 'candidates' | 'agencies' | 'payouts' | 'settings';

interface AdminPanelProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  adminEmail: string;
  db: AppDatabase;
  vacancyNotes: Record<string, VacancyPrivateNote>;
  agencies: PartnerAgency[];
  payouts: CandidatePayout[];
  messageTemplates: RecruiterMessageTemplate[];
  handoverIntro: string;
  currencyRates: CurrencyRates;
  onSaveCurrencyRates: (rates: CurrencyRates) => void;
  onExitToSite: () => void;
  onPreviewDirectForm?: (countryCode?: CountryCode) => void;
  onLogout: () => void;
  onSaveVacancy: (
    vacancy: Vacancy,
    privateNote?: {
      factoryName: string;
      note: string;
      maxAgeLimit?: number | null;
      agencyName?: string;
    },
    options?: { silent?: boolean }
  ) => Promise<void> | void;
  onSaveVacancyNote: (
    vacancyId: string,
    factoryName: string,
    note: string,
    maxAgeLimit?: number | null,
    agencyName?: string
  ) => void;
  onDuplicateVacancy: (vacancy: Vacancy) => void;
  onToggleArchive: (vacancyId: string) => void;
  onRefreshVacancy?: (vacancyId: string, nextArrivalDate?: string) => void;
  onDecrementVacancySpots?: (vacancyId: string) => void;
  onDeleteVacancy: (vacancyId: string) => void;
  onCreateCandidate: (candidate: Candidate) => Promise<void> | void;
  onUpdateCandidate: (candidate: Candidate) => Promise<void> | void;
  onDeleteCandidate: (candidateId: string) => void;
  onSaveAgency: (agency: PartnerAgency) => Promise<void> | void;
  onDeleteAgency: (agencyId: string) => Promise<void> | void;
  onSavePayout: (payout: CandidatePayout) => Promise<void> | void;
  onDeletePayout: (payoutId: string) => Promise<void> | void;
  onSaveContacts: (contacts: AgencyContacts) => void;
  onUpdateTelegram: (telegram: TelegramSettings) => void;
  onSaveMessageTemplates: (templates: RecruiterMessageTemplate[]) => Promise<void> | void;
  onSaveHandoverIntro: (intro: string) => Promise<void> | void;
  onSaveCities: (cities: City[]) => Promise<void> | void;
  onSaveCategories: (categories: Category[]) => void;
  onImportDatabase: (newDb: AppDatabase) => void;
  onResetDemo: () => void;
  initialMatchCandidateId?: string | null;
  onClearInitialMatch?: () => void;
  onShowToast: (msg: string) => void;
}

export function AdminPanel({
  lang,
  onChangeLang,
  adminEmail,
  db,
  vacancyNotes,
  agencies,
  payouts,
  messageTemplates,
  handoverIntro,
  currencyRates,
  onSaveCurrencyRates,
  onExitToSite,
  onPreviewDirectForm,
  onLogout,
  onSaveVacancy,
  onSaveVacancyNote,
  onDuplicateVacancy,
  onToggleArchive,
  onRefreshVacancy,
  onDecrementVacancySpots,
  onDeleteVacancy,
  onCreateCandidate,
  onUpdateCandidate,
  onDeleteCandidate,
  onSaveAgency,
  onDeleteAgency,
  onSavePayout,
  onDeletePayout,
  onSaveContacts,
  onUpdateTelegram,
  onSaveMessageTemplates,
  onSaveHandoverIntro,
  onSaveCities,
  onSaveCategories,
  onImportDatabase,
  onResetDemo,
  initialMatchCandidateId,
  onClearInitialMatch,
  onShowToast,
}: AdminPanelProps) {
  const dict = translations[lang];
  const [activeTab, setActiveTab] = useState<AdminTabId>('dashboard');
  const [jumpCandidateId, setJumpCandidateId] = useState<string | null>(null);
  const [jumpEditVacancyId, setJumpEditVacancyId] = useState<string | null>(null);
  const [jumpAgencyFilter, setJumpAgencyFilter] = useState<string>('');
  const [autoOpenCreateVacancy, setAutoOpenCreateVacancy] = useState(false);
  const [copiedFormLink, setCopiedFormLink] = useState(false);

  const handleCopyDirectFormLink = async () => {
    const url = buildDirectFormUrl();
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const area = document.createElement('textarea');
      area.value = url;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
    }
    setCopiedFormLink(true);
    onShowToast(
      lang === 'pl'
        ? `Skopiowano link do ankiety: ${url}`
        : lang === 'ua'
          ? `Скопійовано посилання на анкету: ${url}`
          : `Ссылка на анкету скопирована: ${url}`
    );
    window.setTimeout(() => setCopiedFormLink(false), 2600);
  };

  useEffect(() => {
    if (initialMatchCandidateId) {
      setActiveTab('candidates');
    }
  }, [initialMatchCandidateId]);

  const expiringCount = db.candidates.filter(
    (c) => getExpiryInfo(c.documentExpiryDate).needsAttention
  ).length;
  const unpaidPayoutsCount = payouts.filter(
    (p) => !p.isPaid && p.workStage !== 'left_early'
  ).length;

  const handleOpenCandidate = (id: string) => {
    setJumpCandidateId(id);
    setActiveTab('candidates');
  };

  const handleOpenAgencyPayouts = (agencyName: string) => {
    setJumpAgencyFilter(agencyName);
    setActiveTab('payouts');
  };

  const agenciesTabLabel =
    lang === 'pl'
      ? 'Agencje / Ankiety'
      : lang === 'ua'
        ? 'Агентства / Передача'
        : 'Агентства / Передача';

  const navItems: { id: AdminTabId; label: string; icon: typeof LayoutDashboard; count?: number }[] = [
    {
      id: 'dashboard',
      label: dict.admin.tabs.dashboard,
      icon: LayoutDashboard,
      count: expiringCount || undefined,
    },
    { id: 'vacancies', label: dict.admin.tabs.vacancies, icon: Briefcase, count: db.vacancies.length },
    { id: 'candidates', label: dict.admin.tabs.candidates, icon: Users, count: db.candidates.length },
    {
      id: 'agencies',
      label: agenciesTabLabel,
      icon: Building2,
      count: agencies.length || undefined,
    },
    {
      id: 'payouts',
      label: dict.admin.tabs.payouts,
      icon: Wallet,
      count: unpaidPayoutsCount || payouts.length || undefined,
    },
    { id: 'settings', label: dict.admin.tabs.settings, icon: Settings },
  ];

  return (
    <div className="min-h-screen pb-12">
      {/* Top Admin Header */}
      <header className="sticky top-0 z-30 border-b border-purple-400/35 bg-[#F7EDD8]/84 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-lg font-extrabold tracking-tight text-[#2E1065] whitespace-nowrap">
              {dict.admin.panelTitle}
            </span>
            {adminEmail && (
              <span className="hidden truncate font-mono text-xs text-[#6B4C8A] md:inline">
                · {adminEmail}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="inline-flex rounded-xl border border-amber-900/20 bg-[#FAF0D7]/90 p-0.5">
              {(['ua', 'pl', 'ru'] as Language[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => onChangeLang(code)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold uppercase transition-colors ${
                    lang === code
                      ? 'bg-[#9333EA] text-white'
                      : 'text-[#6B4C8A] hover:text-[#2E1065]'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void handleCopyDirectFormLink()}
              title={
                lang === 'pl'
                  ? 'Kopiuj uniwersalny link prosto do ankiety'
                  : lang === 'ua'
                    ? 'Скопіювати універсальне посилання одразу на анкету'
                    : 'Скопировать универсальную ссылку сразу на анкету'
              }
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-purple-400/60 bg-[#F3E8FF] px-3 py-1.5 text-xs font-extrabold text-[#6B21A8] transition-colors hover:bg-[#E9D5FF] whitespace-nowrap"
            >
              {copiedFormLink ? (
                <Check className="h-3.5 w-3.5 text-emerald-700" />
              ) : (
                <Link2 className="h-3.5 w-3.5" />
              )}
              <span className="hidden md:inline">
                {copiedFormLink
                  ? lang === 'pl'
                    ? 'Skopiowano!'
                    : lang === 'ua'
                      ? 'Скопійовано!'
                      : 'Скопировано!'
                  : lang === 'pl'
                    ? 'Link do ankiety'
                    : lang === 'ua'
                      ? 'Посилання на анкету'
                      : 'Ссылка на анкету'}
              </span>
            </button>

            <PWAInstallButton lang={lang} compact alwaysShowGuideFallback />

            <button
              type="button"
              onClick={onExitToSite}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 px-3 py-1.5 text-xs font-bold text-[#5B3E82] hover:bg-[#F3E8FF] hover:text-[#2E1065] whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{dict.nav.backToSite}</span>
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-rose-300/70 bg-[#FAF0D7]/95 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50 whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{dict.admin.logout}</span>
            </button>
          </div>
        </div>

        {/* Mobile Tab Strip */}
        <div className="flex gap-1.5 overflow-x-auto border-t border-amber-900/15 px-4 py-2 lg:hidden">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#9333EA] text-white shadow-sm'
                    : 'bg-[#FAF0D7]/90 text-[#5B3E82] hover:bg-[#F3E8FF]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Workspace Layout */}
      <div className="mx-auto flex max-w-[1440px] gap-6 px-4 pt-6 sm:px-6 lg:px-8">
        <aside className="hidden w-64 shrink-0 lg:block">
          <nav className="glass-panel sticky top-20 space-y-1.5 rounded-3xl p-3">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex w-full items-center justify-between rounded-2xl px-4 py-3 text-sm font-bold transition-all whitespace-nowrap ${
                    active
                      ? 'bg-gradient-to-r from-[#9333EA] to-[#A855F7] text-white shadow-md shadow-purple-500/20'
                      : 'text-[#5B3E82] hover:bg-[#F3E8FF] hover:text-[#2E1065]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.count !== undefined && (
                    <span
                      className={`rounded-md px-2 py-0.5 font-mono text-xs tabular-nums ${
                        active
                          ? 'bg-white/20 text-white'
                          : item.id === 'dashboard' && expiringCount > 0
                            ? 'bg-rose-100 text-rose-800'
                            : item.id === 'payouts' && unpaidPayoutsCount > 0
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-purple-100 text-[#6B21A8]'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        <main className="min-w-0 flex-1">
          {activeTab === 'dashboard' && (
            <DashboardTab
              lang={lang}
              vacancies={db.vacancies}
              candidates={db.candidates}
              categories={db.categories}
              payouts={payouts}
              agencies={agencies}
              onOpenCandidate={handleOpenCandidate}
              onGoToCandidates={() => setActiveTab('candidates')}
              onGoToVacancies={() => setActiveTab('vacancies')}
              onGoToPayouts={() => setActiveTab('payouts')}
              onCreateVacancy={() => {
                setAutoOpenCreateVacancy(true);
                setActiveTab('vacancies');
              }}
              onEditVacancy={(vacancyId) => {
                setJumpEditVacancyId(vacancyId);
                setActiveTab('vacancies');
              }}
              onRefreshVacancy={onRefreshVacancy}
              onToggleArchiveVacancy={onToggleArchive}
              onUpdateCandidate={onUpdateCandidate}
              onShowToast={onShowToast}
            />
          )}

          {activeTab === 'vacancies' && (
            <VacanciesTab
              lang={lang}
              vacancies={db.vacancies}
              candidates={db.candidates}
              vacancyNotes={vacancyNotes}
              agencies={agencies}
              handoverIntro={handoverIntro}
              cities={db.cities}
              categories={db.categories}
              autoOpenCreate={autoOpenCreateVacancy}
              onConsumeAutoOpenCreate={() => setAutoOpenCreateVacancy(false)}
              initialEditVacancyId={jumpEditVacancyId}
              onClearInitialEditVacancy={() => setJumpEditVacancyId(null)}
              onSaveVacancy={onSaveVacancy}
              onSaveVacancyNote={onSaveVacancyNote}
              onSaveAgency={onSaveAgency}
              onSaveCities={onSaveCities}
              onDuplicateVacancy={onDuplicateVacancy}
              onToggleArchive={onToggleArchive}
              onRefreshVacancy={onRefreshVacancy}
              onDeleteVacancy={onDeleteVacancy}
              onOpenCandidate={handleOpenCandidate}
              onShowToast={onShowToast}
            />
          )}

          {activeTab === 'candidates' && (
            <CandidatesTab
              lang={lang}
              candidates={db.candidates}
              vacancies={db.vacancies}
              vacancyNotes={vacancyNotes}
              agencies={agencies}
              payouts={payouts}
              messageTemplates={messageTemplates}
              handoverIntro={handoverIntro}
              cities={db.cities}
              categories={db.categories}
              initialSelectedCandidateId={jumpCandidateId}
              onClearInitialSelected={() => setJumpCandidateId(null)}
              initialMatchCandidateId={initialMatchCandidateId}
              onClearInitialMatch={onClearInitialMatch}
              onCreateCandidate={onCreateCandidate}
              onUpdateCandidate={onUpdateCandidate}
              onDeleteCandidate={onDeleteCandidate}
              onDecrementVacancySpots={onDecrementVacancySpots}
              onSavePayout={onSavePayout}
              onDeletePayout={onDeletePayout}
              onShowToast={onShowToast}
            />
          )}

          {activeTab === 'agencies' && (
            <AgenciesTab
              lang={lang}
              agencies={agencies}
              payouts={payouts}
              vacancyNotes={vacancyNotes}
              handoverIntro={handoverIntro}
              onSaveAgency={onSaveAgency}
              onDeleteAgency={onDeleteAgency}
              onOpenAgencyPayouts={handleOpenAgencyPayouts}
              onShowToast={onShowToast}
            />
          )}

          {activeTab === 'payouts' && (
            <PayoutsTab
              lang={lang}
              payouts={payouts}
              agencies={agencies}
              candidates={db.candidates}
              vacancies={db.vacancies}
              vacancyNotes={vacancyNotes}
              initialAgencyFilter={jumpAgencyFilter}
              onClearInitialAgencyFilter={() => setJumpAgencyFilter('')}
              onSavePayout={onSavePayout}
              onDeletePayout={onDeletePayout}
              onOpenCandidate={handleOpenCandidate}
              onShowToast={onShowToast}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsTab
              lang={lang}
              db={db}
              messageTemplates={messageTemplates}
              handoverIntro={handoverIntro}
              currencyRates={currencyRates}
              onSaveCurrencyRates={onSaveCurrencyRates}
              onSaveContacts={onSaveContacts}
              onUpdateTelegram={onUpdateTelegram}
              onSaveMessageTemplates={onSaveMessageTemplates}
              onSaveHandoverIntro={onSaveHandoverIntro}
              onSaveCities={onSaveCities}
              onSaveCategories={onSaveCategories}
              onImportDatabase={onImportDatabase}
              onResetDemo={onResetDemo}
              onPreviewDirectForm={onPreviewDirectForm}
              onShowToast={onShowToast}
            />
          )}
        </main>
      </div>
    </div>
  );
}
