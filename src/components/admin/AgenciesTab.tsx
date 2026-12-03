import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Edit3,
  Factory,
  Lock,
  MessageCircle,
  Phone,
  Plus,
  Save,
  Search,
  Send,
  Trash2,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  CandidatePayout,
  Language,
  PartnerAgency,
  PayoutCurrency,
} from '../../types';
import {
  buildTelegramLink,
  buildWhatsAppLink,
  sanitizePhoneE164,
} from '../../services/telegramService';

interface AgenciesTabProps {
  lang: Language;
  agencies: PartnerAgency[];
  payouts: CandidatePayout[];
  onSaveAgency: (agency: PartnerAgency) => Promise<void> | void;
  onDeleteAgency: (agencyId: string) => Promise<void> | void;
  onOpenAgencyPayouts: (agencyName: string) => void;
  onShowToast: (msg: string) => void;
}

const CURRENCIES: PayoutCurrency[] = ['PLN', 'EUR', 'USD', 'UAH'];
const AMOUNT_PRESETS = [300, 400, 500, 600];
const TERM_PRESETS = [7, 14, 30, 45];

function formatMoney(amount: number, currency: PayoutCurrency): string {
  const formatted = new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `${formatted} ${currency}`;
}

function sumByCurrency(items: CandidatePayout[]): string {
  const map = new Map<PayoutCurrency, number>();
  items.forEach((p) => map.set(p.currency, (map.get(p.currency) || 0) + (p.amount || 0)));
  if (map.size === 0) return '0 PLN';
  return CURRENCIES.filter((c) => map.has(c))
    .map((c) => formatMoney(Math.round((map.get(c) || 0) * 100) / 100, c))
    .join(' + ');
}

export function AgenciesTab({
  lang,
  agencies,
  payouts,
  onSaveAgency,
  onDeleteAgency,
  onOpenAgencyPayouts,
  onShowToast,
}: AgenciesTabProps) {
  const t = useMemo(() => {
    if (lang === 'ua') {
      return {
        title: 'Партнерські агентства та координатори',
        subtitle:
          'Зберігайте контакти координаторів, стандартні ставки (400 / 500 зл), терміни оплати (14 або 30 днів) та заводи — при додаванні кандидата умови підставляться автоматично.',
        privateBadge: 'Тільки в CRM',
        addAgency: 'Додати агентство',
        searchPlaceholder: 'Пошук за назвою агентства, координатором або заводом...',
        discoveredHint: 'Знайдено в «Виплатах» без картки — створити одним кліком:',
        emptyTitle: 'Довідник партнерських агентств порожній',
        emptyDesc:
          'Додайте агентства, з якими ви співпрацюєте: вкажіть координатора, стандартну комісію (400 або 500 PLN) і термін оплати (14 або 30 днів).',
        termsLabel: 'Стандартні умови',
        daysShort: 'дн.',
        coordinator: 'Координатор',
        factories: 'Заводи та обʼєкти',
        peopleSent: 'Передано',
        completedCount: 'Відпрацювали',
        leftEarlyCount: 'Поїхали раніше',
        unpaidDebt: 'Винні зараз',
        paidTotal: 'Вже оплачено',
        viewPayouts: 'Виплати агентства',
        edit: 'Редагувати',
        delete: 'Видалити',
        confirmDelete: 'Видалити?',
        cancel: 'Скасувати',
        save: 'Зберегти',
        modalCreateTitle: 'Нове партнерське агентство',
        modalEditTitle: 'Редагувати агентство',
        nameLabel: 'Назва агентства',
        namePlaceholder: 'Напр.: EWL / WorkService / Otto...',
        coordLabel: 'Імʼя координатора / менеджера',
        coordPlaceholder: 'Напр.: Анна Ковальська',
        phoneLabel: 'Телефон',
        messengerLabel: 'Telegram / WhatsApp / Viber',
        messengerPlaceholder: '@coordinator або коментар',
        defaultAmountLabel: 'Стандартна комісія за працівника',
        currencyLabel: 'Валюта',
        defaultTermLabel: 'Стандартний термін оплати (днів)',
        factoriesLabel: 'Список заводів / проєктів',
        factoriesPlaceholder: 'Напр.: LG Biskupice, Склад Biedronka, Познань упаковка...',
        notesLabel: 'Умови співпраці та нотатки',
        notesPlaceholder: 'Гарантійний строк, умови заміни, реквізити для фактури...',
        nameRequired: 'Вкажіть назву агентства',
        savedToast: 'Агентство збережено',
        deletedToast: 'Агентство видалено',
      };
    }
    if (lang === 'pl') {
      return {
        title: 'Agencje partnerskie i koordynatorzy',
        subtitle:
          'Zapisuj kontakty do koordynatorów, standardowe stawki (400 / 500 zł), terminy płatności (14 lub 30 dni) i zakłady — przy rozliczaniu pracownika warunki uzupełnią się automatycznie.',
        privateBadge: 'Tylko w CRM',
        addAgency: 'Dodaj agencję',
        searchPlaceholder: 'Szukaj po nazwie agencji, koordynatorze lub zakładzie...',
        discoveredHint: 'Znaleziono w «Rozliczeniach» bez karty — dodaj jednym kliknięciem:',
        emptyTitle: 'Katalog agencji partnerskich jest pusty',
        emptyDesc:
          'Dodaj agencje, z którymi współpracujesz: wpisz koordynatora, domyślną prowizję (400 lub 500 PLN) oraz termin płatności (14 lub 30 dni).',
        termsLabel: 'Standardowe warunki',
        daysShort: 'dni',
        coordinator: 'Koordynator',
        factories: 'Zakłady i projekty',
        peopleSent: 'Przekazano',
        completedCount: 'Przepracowali',
        leftEarlyCount: 'Wyjechali wcześniej',
        unpaidDebt: 'Do zapłaty',
        paidTotal: 'Opłacono',
        viewPayouts: 'Rozliczenia agencji',
        edit: 'Edytuj',
        delete: 'Usuń',
        confirmDelete: 'Usunąć?',
        cancel: 'Anuluj',
        save: 'Zapisz',
        modalCreateTitle: 'Nowa agencja partnerska',
        modalEditTitle: 'Edytuj agencję',
        nameLabel: 'Nazwa agencji',
        namePlaceholder: 'Np. EWL / WorkService / Otto...',
        coordLabel: 'Imię koordynatora / opiekuna',
        coordPlaceholder: 'Np. Anna Kowalska',
        phoneLabel: 'Telefon',
        messengerLabel: 'Telegram / WhatsApp / Viber',
        messengerPlaceholder: '@koordynator lub uwaga',
        defaultAmountLabel: 'Domyślna prowizja za osobę',
        currencyLabel: 'Waluta',
        defaultTermLabel: 'Domyślny termin płatności (dni)',
        factoriesLabel: 'Lista zakładów / projektów',
        factoriesPlaceholder: 'Np. LG Biskupice, Magazyn Biedronka, Poznań...',
        notesLabel: 'Warunki współpracy i notatki',
        notesPlaceholder: 'Okres gwarancyjny, zasady zastępstwa, dane do faktury...',
        nameRequired: 'Podaj nazwę agencji',
        savedToast: 'Agencja została zapisana',
        deletedToast: 'Agencja została usunięta',
      };
    }
    return {
      title: 'Справочник партнёрских агентств и координаторов',
      subtitle:
        'Храните контакты координаторов, стандартные ставки (400 / 500 зл), сроки оплаты (14 или 30 дней) и заводы — при передаче кандидата сумма и срок подставятся автоматически.',
      privateBadge: 'Только в CRM',
      addAgency: 'Добавить агентство',
      searchPlaceholder: 'Поиск по названию агентства, координатору или заводу...',
      discoveredHint: 'Найдены в «Выплатах» без карточки — добавить в справочник:',
      emptyTitle: 'Справочник агентств пока пуст',
      emptyDesc:
        'Добавьте агентства, с которыми вы работаете: укажите координатора, стандартную оплату (400 или 500 PLN) и срок (14 или 30 дней).',
      termsLabel: 'Стандартные условия',
      daysShort: 'дн.',
      coordinator: 'Координатор',
      factories: 'Заводы и объекты',
      peopleSent: 'Передано',
      completedCount: 'Отработали срок',
      leftEarlyCount: 'Уехали раньше',
      unpaidDebt: 'Должны сейчас',
      paidTotal: 'Уже оплачено',
      viewPayouts: 'Выплаты агентства',
      edit: 'Редактировать',
      delete: 'Удалить',
      confirmDelete: 'Удалить?',
      cancel: 'Отмена',
      save: 'Сохранить',
      modalCreateTitle: 'Новое партнёрское агентство',
      modalEditTitle: 'Редактировать агентство',
      nameLabel: 'Название агентства',
      namePlaceholder: 'Напр.: EWL / WorkService / Otto...',
      coordLabel: 'Имя координатора / менеджера',
      coordPlaceholder: 'Напр.: Анна Ковальская',
      phoneLabel: 'Телефон',
      messengerLabel: 'Telegram / WhatsApp / Viber',
      messengerPlaceholder: '@coordinator или контакт',
      defaultAmountLabel: 'Стандартная оплата за сотрудника',
      currencyLabel: 'Валюта',
      defaultTermLabel: 'Стандартный срок оплаты (дней)',
      factoriesLabel: 'Список заводов / объектов',
      factoriesPlaceholder: 'Напр.: Завод LG, Склад Biedronka, упаковка Познань...',
      notesLabel: 'Условия работы и заметки',
      notesPlaceholder: 'Гарантийный срок, условия замены, реквизиты и др.',
      nameRequired: 'Укажите название агентства',
      savedToast: 'Агентство сохранено',
      deletedToast: 'Агентство удалено',
    };
  }, [lang]);

  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingCreatedAt, setEditingCreatedAt] = useState('');
  const [draftName, setDraftName] = useState('');
  const [draftCoordinator, setDraftCoordinator] = useState('');
  const [draftPhone, setDraftPhone] = useState('');
  const [draftMessenger, setDraftMessenger] = useState('');
  const [draftAmount, setDraftAmount] = useState('400');
  const [draftCurrency, setDraftCurrency] = useState<PayoutCurrency>('PLN');
  const [draftTermDays, setDraftTermDays] = useState('14');
  const [draftFactories, setDraftFactories] = useState('');
  const [draftNotes, setDraftNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Agencies mentioned in payouts that aren't in partner_agencies yet
  const uncatalogedAgencies = useMemo(() => {
    const existingLower = new Set(agencies.map((a) => a.name.trim().toLowerCase()));
    const discovered = new Map<string, CandidatePayout>();
    payouts.forEach((p) => {
      const name = p.agencyName.trim();
      if (name && !existingLower.has(name.toLowerCase()) && !discovered.has(name.toLowerCase())) {
        discovered.set(name.toLowerCase(), p);
      }
    });
    return Array.from(discovered.values());
  }, [agencies, payouts]);

  const filteredAgencies = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return agencies;
    return agencies.filter((a) =>
      [a.name, a.coordinatorName, a.phone, a.messenger, a.factories, a.notes]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [agencies, search]);

  const openCreateModal = (prefill?: {
    name?: string;
    amount?: number;
    currency?: PayoutCurrency;
    termDays?: number;
    factories?: string;
  }) => {
    setEditingId(null);
    setEditingCreatedAt('');
    setDraftName(prefill?.name || '');
    setDraftCoordinator('');
    setDraftPhone('');
    setDraftMessenger('');
    setDraftAmount(prefill?.amount && prefill.amount > 0 ? String(prefill.amount) : '400');
    setDraftCurrency(prefill?.currency || 'PLN');
    setDraftTermDays(prefill?.termDays && prefill.termDays > 0 ? String(prefill.termDays) : '14');
    setDraftFactories(prefill?.factories || '');
    setDraftNotes('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (agency: PartnerAgency) => {
    setEditingId(agency.id);
    setEditingCreatedAt(agency.createdAt);
    setDraftName(agency.name);
    setDraftCoordinator(agency.coordinatorName);
    setDraftPhone(agency.phone);
    setDraftMessenger(agency.messenger);
    setDraftAmount(agency.defaultAmount > 0 ? String(agency.defaultAmount) : '');
    setDraftCurrency(agency.defaultCurrency);
    setDraftTermDays(agency.defaultPaymentTermDays > 0 ? String(agency.defaultPaymentTermDays) : '14');
    setDraftFactories(agency.factories);
    setDraftNotes(agency.notes);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = draftName.trim();
    if (!cleanName) {
      setFormError(t.nameRequired);
      return;
    }
    const parsedAmount = parseFloat(draftAmount.replace(',', '.'));
    const safeAmount =
      Number.isFinite(parsedAmount) && parsedAmount >= 0
        ? Math.round(parsedAmount * 100) / 100
        : 0;
    const parsedTerm = parseInt(draftTermDays, 10);
    const safeTerm =
      Number.isFinite(parsedTerm) && parsedTerm >= 0 ? Math.min(365, parsedTerm) : 14;
    const nowIso = new Date().toISOString();

    const payload: PartnerAgency = {
      id: editingId || `ag-${Date.now()}`,
      name: cleanName,
      coordinatorName: draftCoordinator.trim(),
      phone: draftPhone.trim(),
      messenger: draftMessenger.trim(),
      defaultAmount: safeAmount,
      defaultCurrency: draftCurrency,
      defaultPaymentTermDays: safeTerm,
      factories: draftFactories.trim(),
      notes: draftNotes.trim(),
      createdAt: editingCreatedAt || nowIso,
      updatedAt: nowIso,
    };

    setSaving(true);
    try {
      await onSaveAgency(payload);
      setModalOpen(false);
      onShowToast(t.savedToast);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="glass-panel flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Building2 className="h-5 w-5 text-[#9333EA]" />
            <h1 className="text-lg font-extrabold text-[#2E1065] sm:text-xl">{t.title}</h1>
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/70 bg-amber-100/90 px-2 py-0.5 text-[11px] font-bold text-amber-950">
              <Lock className="h-3 w-3" />
              {t.privateBadge}
            </span>
          </div>
          <p className="mt-1 text-xs font-medium text-[#5B3E82]">{t.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => openCreateModal()}
          className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-4 py-2 text-xs font-bold text-white shadow-sm shadow-purple-500/25 hover:from-[#7E22CE] hover:to-[#9333EA] whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>{t.addAgency}</span>
        </button>
      </div>

      {/* Quick Import Banner for agencies already used in Payouts */}
      {uncatalogedAgencies.length > 0 && (
        <div className="glass-panel flex flex-wrap items-center gap-2 rounded-2xl border border-purple-300/80 bg-[#F3E8FF]/65 px-4 py-3">
          <span className="text-xs font-extrabold text-[#6B21A8]">{t.discoveredHint}</span>
          {uncatalogedAgencies.map((p) => (
            <button
              key={p.agencyName}
              type="button"
              onClick={() =>
                openCreateModal({
                  name: p.agencyName,
                  amount: p.amount || 400,
                  currency: p.currency,
                  termDays: p.paymentTermDays || 14,
                  factories: p.factoryName || '',
                })
              }
              className="inline-flex items-center gap-1 rounded-xl border border-purple-300 bg-[#FAF0D7] px-3 py-1 text-xs font-bold text-[#2E1065] transition-colors hover:border-[#9333EA] hover:bg-[#9333EA] hover:text-white"
            >
              <Plus className="h-3 w-3" />
              <span>{p.agencyName}</span>
            </button>
          ))}
        </div>
      )}

      {/* Search Bar */}
      {agencies.length > 0 && (
        <div className="glass-panel rounded-2xl p-3.5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6B4C8A]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 py-2.5 pr-3.5 pl-10 text-sm text-[#2E1065] placeholder:text-[#6B4C8A]/85 focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* Agency Cards */}
      {filteredAgencies.length === 0 ? (
        <div className="glass-panel flex flex-col items-center rounded-2xl px-6 py-12 text-center">
          <Building2 className="h-10 w-10 text-[#9333EA]/70" />
          <h3 className="mt-3 text-base font-extrabold text-[#2E1065]">{t.emptyTitle}</h3>
          <p className="mt-1.5 max-w-md text-xs font-medium text-[#5B3E82]">{t.emptyDesc}</p>
          <button
            type="button"
            onClick={() => openCreateModal()}
            className="mt-5 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-4 py-2 text-xs font-bold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#9333EA]"
          >
            <Plus className="h-4 w-4" />
            <span>{t.addAgency}</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {filteredAgencies.map((agency) => {
            const agencyPayouts = payouts.filter(
              (p) => p.agencyName.trim().toLowerCase() === agency.name.trim().toLowerCase()
            );
            const unpaidActive = agencyPayouts.filter(
              (p) => !p.isPaid && p.workStage !== 'left_early'
            );
            const paidList = agencyPayouts.filter((p) => p.isPaid);
            const completedCount = agencyPayouts.filter((p) => p.workStage === 'completed').length;
            const leftEarlyCount = agencyPayouts.filter((p) => p.workStage === 'left_early').length;

            const telHref = agency.phone ? `tel:${sanitizePhoneE164(agency.phone)}` : '';
            const waHref = agency.phone ? buildWhatsAppLink(agency.phone) : '';
            const tgHref = agency.messenger.startsWith('@')
              ? buildTelegramLink(agency.messenger, agency.phone)
              : '';

            const factoryChips = agency.factories
              .split(/[,\n]+/)
              .map((s) => s.trim())
              .filter(Boolean);

            return (
              <div
                key={agency.id}
                className="glass-panel flex flex-col justify-between gap-4 rounded-2xl p-5"
              >
                <div className="space-y-3">
                  {/* Top Row: Name + Default Terms */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-extrabold text-[#2E1065]">{agency.name}</h3>
                      {agency.coordinatorName && (
                        <p className="mt-0.5 text-xs font-semibold text-[#5B3E82]">
                          {t.coordinator}:{' '}
                          <strong className="text-[#2E1065]">{agency.coordinatorName}</strong>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {agency.defaultAmount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-purple-300 bg-[#F3E8FF] px-2.5 py-1 font-mono text-xs font-extrabold text-[#6B21A8] tabular-nums">
                          <Wallet className="h-3.5 w-3.5" />
                          {formatMoney(agency.defaultAmount, agency.defaultCurrency)}
                        </span>
                      )}
                      {agency.defaultPaymentTermDays > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/80 bg-amber-100/90 px-2.5 py-1 font-mono text-xs font-extrabold text-amber-950 tabular-nums">
                          <CalendarClock className="h-3.5 w-3.5" />
                          {agency.defaultPaymentTermDays} {t.daysShort}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Direct Coordinator Contact Strip */}
                  {(agency.phone || agency.messenger) && (
                    <div className="flex flex-wrap items-center gap-2">
                      {telHref && (
                        <a
                          href={telHref}
                          className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg bg-[#4C1D95] px-2.5 py-1 font-mono text-xs font-bold text-white hover:opacity-90"
                        >
                          <Phone className="h-3 w-3" />
                          <span>{agency.phone}</span>
                        </a>
                      )}
                      {waHref && (
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#166534] px-2.5 py-1 text-xs font-bold text-white hover:opacity-90"
                        >
                          <MessageCircle className="h-3 w-3" />
                          <span>WhatsApp</span>
                        </a>
                      )}
                      {tgHref ? (
                        <a
                          href={tgHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#7E22CE] px-2.5 py-1 text-xs font-bold text-white hover:opacity-90"
                        >
                          <Send className="h-3 w-3" />
                          <span>{agency.messenger}</span>
                        </a>
                      ) : agency.messenger ? (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-amber-900/20 bg-[#FAF0D7] px-2.5 py-1 text-xs font-semibold text-[#3B1F60]">
                          <Send className="h-3 w-3 text-[#7E22CE]" />
                          {agency.messenger}
                        </span>
                      ) : null}
                    </div>
                  )}

                  {/* Factories */}
                  {factoryChips.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Factory className="h-3.5 w-3.5 shrink-0 text-amber-800" />
                      {factoryChips.map((f, idx) => (
                        <span
                          key={`${f}-${idx}`}
                          className="rounded-md border border-amber-400/70 bg-amber-100/75 px-2 py-0.5 text-[11px] font-bold text-amber-950"
                        >
                          {f}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Live Agency Stats Strip */}
                  <div className="grid grid-cols-2 gap-2 rounded-xl border border-amber-900/15 bg-[#EFE1B8]/65 p-3 sm:grid-cols-4">
                    <div>
                      <div className="text-[10px] font-bold text-[#6B4C8A]">{t.peopleSent}</div>
                      <div className="mt-0.5 flex items-center gap-1 font-mono text-sm font-extrabold text-[#2E1065] tabular-nums">
                        <Users className="h-3.5 w-3.5 text-[#9333EA]" />
                        {agencyPayouts.length}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold text-[#6B4C8A]">{t.completedCount}</div>
                      <div className="mt-0.5 flex items-center gap-1 font-mono text-sm font-extrabold text-emerald-800 tabular-nums">
                        <UserCheck className="h-3.5 w-3.5 text-emerald-700" />
                        {completedCount}
                        {leftEarlyCount > 0 && (
                          <span className="text-[10px] text-rose-700">(-{leftEarlyCount})</span>
                        )}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold text-amber-900">{t.unpaidDebt}</div>
                      <div className="mt-0.5 flex items-center gap-1 font-mono text-xs font-extrabold text-amber-950 tabular-nums">
                        <Clock className="h-3 w-3 shrink-0 text-amber-700" />
                        <span className="truncate">{sumByCurrency(unpaidActive)}</span>
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold text-emerald-900">{t.paidTotal}</div>
                      <div className="mt-0.5 flex items-center gap-1 font-mono text-xs font-extrabold text-emerald-900 tabular-nums">
                        <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-700" />
                        <span className="truncate">{sumByCurrency(paidList)}</span>
                      </div>
                    </div>
                  </div>

                  {agency.notes && (
                    <p className="rounded-xl border border-amber-900/15 bg-[#FAF0D7]/90 px-3 py-2 text-xs leading-relaxed text-[#3B1F60] whitespace-pre-line">
                      {agency.notes}
                    </p>
                  )}
                </div>

                {/* Card Footer Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-900/15 pt-3">
                  <button
                    type="button"
                    onClick={() => onOpenAgencyPayouts(agency.name)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-purple-300 bg-[#F3E8FF] px-3 py-1.5 text-xs font-bold text-[#6B21A8] transition-colors hover:border-[#9333EA] hover:bg-[#E9D5FF]"
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    <span>
                      {t.viewPayouts} ({agencyPayouts.length})
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(agency)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-amber-900/20 bg-[#FAF0D7] px-2.5 py-1.5 text-xs font-bold text-[#5B3E82] hover:border-[#C084FC] hover:bg-[#F3E8FF]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>{t.edit}</span>
                    </button>

                    {confirmDeleteId === agency.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteAgency(agency.id);
                            setConfirmDeleteId(null);
                            onShowToast(t.deletedToast);
                          }}
                          className="min-h-[34px] rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-bold text-white"
                        >
                          {t.confirmDelete}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[34px] rounded-lg border border-amber-900/20 bg-[#FAF0D7] px-2 py-1.5 text-xs font-bold text-[#5B3E82]"
                        >
                          ✕
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(agency.id)}
                        aria-label={t.delete}
                        className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-rose-200 bg-[#FAF0D7] px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Partner Agency Modal */}
      <AnimatePresence>
        {modalOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setModalOpen(false)}
              className="fixed inset-0 bg-[#2E1065]/45 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 14 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="glass-panel-strong relative z-10 flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl"
            >
              <div className="flex items-center justify-between border-b border-amber-900/15 px-6 py-4">
                <div className="flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-[#9333EA]" />
                  <h2 className="text-lg font-extrabold text-[#2E1065]">
                    {editingId ? t.modalEditTitle : t.modalCreateTitle}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82] hover:bg-[#F3E8FF]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSaveModal} className="flex flex-1 flex-col overflow-hidden">
                <div className="space-y-4 overflow-y-auto p-6">
                  {formError && (
                    <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">
                      {formError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                        {t.nameLabel} *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={200}
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        placeholder={t.namePlaceholder}
                        className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3.5 py-2.5 text-sm font-semibold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                        {t.coordLabel}
                      </label>
                      <input
                        type="text"
                        maxLength={150}
                        value={draftCoordinator}
                        onChange={(e) => setDraftCoordinator(e.target.value)}
                        placeholder={t.coordPlaceholder}
                        className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3.5 py-2.5 text-sm font-semibold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                        {t.phoneLabel}
                      </label>
                      <input
                        type="text"
                        maxLength={40}
                        value={draftPhone}
                        onChange={(e) => setDraftPhone(e.target.value)}
                        placeholder="+48 ..."
                        className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3.5 py-2.5 font-mono text-sm font-semibold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                        {t.messengerLabel}
                      </label>
                      <input
                        type="text"
                        maxLength={120}
                        value={draftMessenger}
                        onChange={(e) => setDraftMessenger(e.target.value)}
                        placeholder={t.messengerPlaceholder}
                        className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3.5 py-2.5 text-sm font-semibold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Standard Commission + Payment Term Box */}
                  <div className="space-y-3 rounded-2xl border border-purple-300/75 bg-[#F3E8FF]/65 p-4">
                    <div className="text-xs font-extrabold text-[#6B21A8]">{t.termsLabel}</div>

                    <div className="grid grid-cols-3 gap-3">
                      <div className="col-span-2">
                        <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                          {t.defaultAmountLabel}
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          max="1000000"
                          value={draftAmount}
                          onChange={(e) => setDraftAmount(e.target.value)}
                          placeholder="400 / 500"
                          className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3.5 py-2 font-mono text-sm font-bold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                          {t.currencyLabel}
                        </label>
                        <select
                          value={draftCurrency}
                          onChange={(e) => setDraftCurrency(e.target.value as PayoutCurrency)}
                          className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 font-mono text-sm font-bold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                        >
                          {CURRENCIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {AMOUNT_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setDraftAmount(String(preset))}
                          className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-bold transition-colors ${
                            Number(draftAmount) === preset
                              ? 'border-[#9333EA] bg-[#9333EA] text-white'
                              : 'border-amber-900/20 bg-[#FAF0D7] text-[#4A2B73] hover:border-[#9333EA]'
                          }`}
                        >
                          {preset} {draftCurrency}
                        </button>
                      ))}
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                        {t.defaultTermLabel}
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {TERM_PRESETS.map((days) => (
                          <button
                            key={days}
                            type="button"
                            onClick={() => setDraftTermDays(String(days))}
                            className={`min-h-[34px] rounded-lg border px-2.5 py-1 font-mono text-xs font-extrabold transition-colors ${
                              Number(draftTermDays) === days
                                ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                : 'border-purple-300/80 bg-[#FAF0D7] text-[#4A2B73] hover:border-[#9333EA]'
                            }`}
                          >
                            {days} {t.daysShort}
                          </button>
                        ))}
                        <input
                          type="number"
                          min="0"
                          max="365"
                          value={draftTermDays}
                          onChange={(e) => setDraftTermDays(e.target.value)}
                          placeholder="14"
                          className="w-20 rounded-lg border border-amber-900/20 bg-[#FAF0D7] px-2.5 py-1.5 font-mono text-xs font-bold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                      {t.factoriesLabel}
                    </label>
                    <textarea
                      rows={2}
                      maxLength={1000}
                      value={draftFactories}
                      onChange={(e) => setDraftFactories(e.target.value)}
                      placeholder={t.factoriesPlaceholder}
                      className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 text-xs font-medium text-[#2E1065] placeholder:text-[#8E73B0] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                      {t.notesLabel}
                    </label>
                    <textarea
                      rows={2}
                      maxLength={1500}
                      value={draftNotes}
                      onChange={(e) => setDraftNotes(e.target.value)}
                      placeholder={t.notesPlaceholder}
                      className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 text-xs text-[#2E1065] placeholder:text-[#8E73B0] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 border-t border-amber-900/15 bg-[#EFE1B8]/90 px-6 py-4">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="min-h-[40px] rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-4 py-2 text-xs font-bold text-[#5B3E82]"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-5 py-2 text-xs font-bold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#9333EA] disabled:opacity-60"
                  >
                    <Save className="h-4 w-4" />
                    <span>{t.save}</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
