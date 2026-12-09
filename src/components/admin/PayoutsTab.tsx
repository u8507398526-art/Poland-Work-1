import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Briefcase,
  Building2,
  Calendar,
  CalendarCheck2,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Factory,
  FileSpreadsheet,
  Lock,
  MessageCircle,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { pickLocalized } from '../../i18n/translations';
import { buildWhatsAppLink } from '../../services/telegramService';
import {
  Candidate,
  CandidatePayout,
  Language,
  PartnerAgency,
  PayoutCurrency,
  PayoutWorkStage,
  Vacancy,
  VacancyPrivateNote,
} from '../../types';
import { addDaysToIsoDate, formatShortDate, getExpiryInfo } from '../../utils/dateUtils';

interface PayoutsTabProps {
  lang: Language;
  payouts: CandidatePayout[];
  agencies: PartnerAgency[];
  candidates: Candidate[];
  vacancies: Vacancy[];
  vacancyNotes: Record<string, VacancyPrivateNote>;
  initialAgencyFilter?: string;
  onClearInitialAgencyFilter?: () => void;
  onSavePayout: (payout: CandidatePayout) => Promise<void> | void;
  onDeletePayout: (payoutId: string) => Promise<void> | void;
  onOpenCandidate: (candidateId: string) => void;
  onShowToast: (msg: string) => void;
}

const WORK_STAGES: PayoutWorkStage[] = ['departed', 'started', 'completed', 'left_early'];

const WORK_STAGE_STYLES: Record<PayoutWorkStage, { badge: string; activeBtn: string }> = {
  departed: {
    badge: 'border-purple-300 bg-[#F3E8FF] text-[#6B21A8]',
    activeBtn: 'border-[#9333EA] bg-[#9333EA] text-white',
  },
  started: {
    badge: 'border-amber-400 bg-amber-100 text-amber-950',
    activeBtn: 'border-amber-600 bg-amber-600 text-white',
  },
  completed: {
    badge: 'border-emerald-400 bg-emerald-100 text-emerald-950',
    activeBtn: 'border-emerald-700 bg-emerald-700 text-white',
  },
  left_early: {
    badge: 'border-rose-400 bg-rose-100 text-rose-900',
    activeBtn: 'border-rose-600 bg-rose-600 text-white',
  },
};

const CURRENCIES: PayoutCurrency[] = ['PLN', 'EUR', 'USD', 'UAH'];
const AMOUNT_PRESETS = [300, 400, 500, 600];
const TERM_DAY_PRESETS = [7, 14, 30, 45];

function getTodayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatMoney(amount: number, currency: PayoutCurrency): string {
  const formatted = new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `${formatted} ${currency}`;
}

function sumByCurrency(items: CandidatePayout[]): { currency: PayoutCurrency; total: number }[] {
  const totals = new Map<PayoutCurrency, number>();
  for (const item of items) {
    totals.set(item.currency, (totals.get(item.currency) || 0) + (item.amount || 0));
  }
  if (totals.size === 0) {
    return [{ currency: 'PLN', total: 0 }];
  }
  return CURRENCIES.filter((c) => totals.has(c)).map((c) => ({
    currency: c,
    total: Math.round((totals.get(c) || 0) * 100) / 100,
  }));
}

function getEffectiveDueDate(payout: CandidatePayout): string {
  if (payout.dueDate) return payout.dueDate;
  const baseDate = payout.employmentDate || payout.arrivalDate;
  if (baseDate && payout.paymentTermDays > 0) {
    return addDaysToIsoDate(baseDate, payout.paymentTermDays);
  }
  return '';
}

function getMonthKey(payout: CandidatePayout): string {
  const refDate = payout.employmentDate || payout.arrivalDate || payout.createdAt;
  return refDate && refDate.length >= 7 ? refDate.slice(0, 7) : '';
}

function escapeCsvCell(val: string | number | boolean): string {
  const s = String(val ?? '');
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function PayoutsTab({
  lang,
  payouts,
  agencies,
  candidates,
  vacancies,
  vacancyNotes,
  initialAgencyFilter,
  onClearInitialAgencyFilter,
  onSavePayout,
  onDeletePayout,
  onOpenCandidate,
  onShowToast,
}: PayoutsTabProps) {
  const stageLabels: Record<PayoutWorkStage, string> = useMemo(() => {
    if (lang === 'ua') {
      return {
        departed: 'Виїхав',
        started: 'Вийшов на зміну',
        completed: 'Відпрацював строк',
        left_early: 'Поїхав раніше',
      };
    }
    if (lang === 'pl') {
      return {
        departed: 'Wyjechał',
        started: 'Rozpoczął zmianę',
        completed: 'Przepracował okres',
        left_early: 'Wyjechał wcześniej',
      };
    }
    return {
      departed: 'Выехал',
      started: 'Вышел на смену',
      completed: 'Отработал срок',
      left_early: 'Уехал раньше',
    };
  }, [lang]);
  const t = useMemo(() => {
    if (lang === 'ua') {
      return {
        title: 'Облік виплат від агентств',
        subtitle:
          'Приватний облік тільки для вас: якому агентству передали людину, яка ставка (400/500 зл), через скільки днів оплата (14 або 30) і коли настає строк.',
        addPayout: 'Додати виплату',
        exportCsv: 'Експорт CSV',
        unpaidCardTitle: 'Мені винні (Не оплачено)',
        paidCardTitle: 'Вже оплачено',
        totalCardTitle: 'Всього нараховано',
        peopleCount: 'люд.',
        searchPlaceholder: 'Пошук за ПІБ, агентством, заводом або коментарем...',
        allStatuses: 'Усі',
        unpaidOnly: 'Не оплачено',
        dueNowOnly: 'Пора оплатити',
        paidOnly: 'Оплачено',
        allAgencies: 'Усі агентства',
        allFactories: 'Усі заводи',
        allMonths: 'Усі місяці',
        reset: 'Скинути',
        agencyDebtsTitle: 'Борг за агентствами:',
        emptyTitle: 'Поки немає записів про виплати',
        emptyDesc:
          'Додайте першу передачу працівника вручну або прямо з картки кандидата: вкажіть агентство, суму (400/500 зл) і строк 14 або 30 днів — CRM сама порахує дату оплати.',
        arrivalDate: 'Дата передачі / приходу',
        employmentDate: 'Вихід на роботу',
        paymentTermLabel: 'Строк оплати (днів)',
        dueDateLabel: 'Очікувана дата оплати',
        dueDateAutoHint: 'Рахується автоматично від дати виходу (або приходу) + днів',
        paidDate: 'Фактична дата оплати',
        daysShort: 'дн.',
        overdueBadge: 'Прострочено на {n} дн.',
        dueTodayBadge: 'Оплата сьогодні!',
        dueSoonBadge: 'Через {n} дн.',
        markPaid: 'Оплачено',
        markUnpaid: 'Повернути в борг',
        statusPaid: 'Оплачено',
        statusUnpaid: 'Не оплачено',
        openCandidate: 'Картка кандидата',
        edit: 'Редагувати',
        delete: 'Видалити',
        confirmDelete: 'Видалити?',
        cancel: 'Скасувати',
        save: 'Зберегти',
        modalCreateTitle: 'Нова виплата за працівника',
        modalEditTitle: 'Редагувати виплату',
        selectCandidateLabel: 'Вибрати кандидата з CRM (необовʼязково)',
        manualCandidateOption: '— Ввести ПІБ вручну —',
        fullNameLabel: 'ПІБ працівника',
        fullNamePlaceholder: 'Напр.: Олександр Ковальчук',
        agencyLabel: 'Рекрутингове агентство (партнер)',
        agencyPlaceholder: 'Напр.: WorkService / EWL / Otto...',
        amountLabel: 'Сума до виплати',
        currencyLabel: 'Валюта',
        paymentStatusLabel: 'Статус оплати',
        statusUnpaidOption: 'Не оплачено (чекаю виплату)',
        statusPaidOption: 'Оплачено',
        vacancyLabel: 'Вакансія (необовʼязково)',
        noVacancyOption: '— Без привʼязки до вакансії —',
        factoryLabel: 'Завод / обʼєкт (приватно)',
        factoryPlaceholder: 'Напр.: Завод LG / Склад Biedronka',
        noteLabel: 'Коментар',
        notePlaceholder: 'Умови оплати, контакт координатора агентства, реквізити тощо...',
        nameRequired: 'Вкажіть ПІБ працівника',
        savedToast: 'Запис про виплату збережено',
        markedPaidToast: 'Позначено як оплачено',
        markedUnpaidToast: 'Повернуто в статус «Не оплачено»',
        deletedToast: 'Запис видалено',
        privateBadge: 'Тільки в CRM',
        notSet: 'не вказано',
      };
    }
    if (lang === 'pl') {
      return {
        title: 'Rozliczenia z agencjami',
        subtitle:
          'Prywatna ewidencja tylko dla Ciebie: której agencji przekazano pracownika, jaka stawka (400/500 zł), termin płatności (14 lub 30 dni) i automatyczna data zapłaty.',
        addPayout: 'Dodaj rozliczenie',
        exportCsv: 'Eksport CSV',
        unpaidCardTitle: 'Do zapłaty (Nieopłacone)',
        paidCardTitle: 'Już opłacone',
        totalCardTitle: 'Łącznie naliczone',
        peopleCount: 'os.',
        searchPlaceholder: 'Szukaj po imieniu, agencji, zakładzie lub komentarzu...',
        allStatuses: 'Wszystkie',
        unpaidOnly: 'Nieopłacone',
        dueNowOnly: 'Termin minął / dziś',
        paidOnly: 'Opłacone',
        allAgencies: 'Wszystkie agencje',
        allFactories: 'Wszystkie zakłady',
        allMonths: 'Wszystkie miesiące',
        reset: 'Resetuj',
        agencyDebtsTitle: 'Zaległości według agencji:',
        emptyTitle: 'Brak wpisów rozliczeniowych',
        emptyDesc:
          'Dodaj pierwszego pracownika ręcznie lub z karty kandydata: wpisz agencję, kwotę (400/500 zł) i termin 14 lub 30 dni — CRM sam wyliczy datę płatności.',
        arrivalDate: 'Data przekazania / przyjazdu',
        employmentDate: 'Start w pracy',
        paymentTermLabel: 'Termin płatności (dni)',
        dueDateLabel: 'Oczekiwana data płatności',
        dueDateAutoHint: 'Liczy się automatycznie od daty startu (lub przyjazdu) + dni',
        paidDate: 'Faktyczna data wpłaty',
        daysShort: 'dni',
        overdueBadge: 'Po terminie: {n} dni',
        dueTodayBadge: 'Płatność dzisiaj!',
        dueSoonBadge: 'Za {n} dni',
        markPaid: 'Oznacz opłacone',
        markUnpaid: 'Cofnij do nieopłac.',
        statusPaid: 'Opłacone',
        statusUnpaid: 'Nieopłacone',
        openCandidate: 'Karta kandydata',
        edit: 'Edytuj',
        delete: 'Usuń',
        confirmDelete: 'Usunąć?',
        cancel: 'Anuluj',
        save: 'Zapisz',
        modalCreateTitle: 'Nowe rozliczenie za pracownika',
        modalEditTitle: 'Edytuj rozliczenie',
        selectCandidateLabel: 'Wybierz kandydata z CRM (opcjonalnie)',
        manualCandidateOption: '— Wpisz imię i nazwisko ręcznie —',
        fullNameLabel: 'Imię i nazwisko pracownika',
        fullNamePlaceholder: 'Np. Oleksandr Kovalchuk',
        agencyLabel: 'Agencja rekrutacyjna (partner)',
        agencyPlaceholder: 'Np. WorkService / EWL / Otto...',
        amountLabel: 'Kwota prowizji',
        currencyLabel: 'Waluta',
        paymentStatusLabel: 'Status płatności',
        statusUnpaidOption: 'Nieopłacone (oczekuje)',
        statusPaidOption: 'Opłacone',
        vacancyLabel: 'Oferta pracy (opcjonalnie)',
        noVacancyOption: '— Bez powiązania z ofertą —',
        factoryLabel: 'Zakład / obiekt (prywatnie)',
        factoryPlaceholder: 'Np. Zakład LG / Magazyn Biedronka',
        noteLabel: 'Komentarz',
        notePlaceholder: 'Warunki wypłaty, kontakt do koordynatora agencji, uwagi...',
        nameRequired: 'Podaj imię i nazwisko osoby',
        savedToast: 'Rozliczenie zostało zapisane',
        markedPaidToast: 'Oznaczono jako opłacone',
        markedUnpaidToast: 'Zmieniono na nieopłacone',
        deletedToast: 'Wpis usunięty',
        privateBadge: 'Tylko w CRM',
        notSet: 'brak daty',
      };
    }
    return {
      title: 'Учёт выплат от агентств',
      subtitle:
        'Личный финансовый учёт только для вас: какому агентству передали сотрудника, сколько должны (400 / 500 зл), срок оплаты (14 или 30 дней) и автоматическая дата, когда пора получить деньги.',
      addPayout: 'Добавить выплату',
      exportCsv: 'Экспорт CSV',
      unpaidCardTitle: 'Мне должны (Не оплачено)',
      paidCardTitle: 'Уже оплачено',
      totalCardTitle: 'Всего начислено',
      peopleCount: 'чел.',
      searchPlaceholder: 'Поиск по ФИО, агентству, заводу или комментарию...',
      allStatuses: 'Все',
      unpaidOnly: 'Не оплачено',
      dueNowOnly: 'Пора оплатить',
      paidOnly: 'Оплачено',
      allAgencies: 'Все агентства',
      allFactories: 'Все заводы',
      allMonths: 'Все месяцы',
      reset: 'Сбросить',
      agencyDebtsTitle: 'Долги по агентствам:',
      emptyTitle: 'Пока нет записей по выплатам',
      emptyDesc:
        'Нажмите «Добавить выплату» или заполните блок в карточке кандидата: укажите агентство, сумму (400 / 500 зл), дату передачи и срок 14 или 30 дней — CRM сама посчитает день оплаты.',
      arrivalDate: 'Дата передачи / прихода',
      employmentDate: 'Выход на работу',
      paymentTermLabel: 'Срок оплаты от агентства (дней)',
      dueDateLabel: 'Ожидаемая дата оплаты',
      dueDateAutoHint: 'Считается автоматически от даты выхода (или передачи) + дней',
      paidDate: 'Фактическая дата оплаты',
      daysShort: 'дн.',
      overdueBadge: 'Просрочено на {n} дн.',
      dueTodayBadge: 'Оплата сегодня!',
      dueSoonBadge: 'Через {n} дн.',
      markPaid: 'Отметить оплаченным',
      markUnpaid: 'Вернуть в неоплач.',
      statusPaid: 'Оплачено',
      statusUnpaid: 'Не оплачено',
      openCandidate: 'Карточка',
      edit: 'Редактировать',
      delete: 'Удалить',
      confirmDelete: 'Удалить?',
      cancel: 'Отмена',
      save: 'Сохранить',
      modalCreateTitle: 'Новая выплата за сотрудника',
      modalEditTitle: 'Редактировать выплату',
      selectCandidateLabel: 'Выбрать человека из базы CRM (необязательно)',
      manualCandidateOption: '— Ввести ФИО вручную —',
      fullNameLabel: 'ФИО сотрудника',
      fullNamePlaceholder: 'Напр.: Александр Ковальчук',
      agencyLabel: 'Рекрутинговое агентство (партнёр)',
      agencyPlaceholder: 'Напр.: EWL / Otto / WorkService...',
      amountLabel: 'Сумма к выплате',
      currencyLabel: 'Валюта',
      paymentStatusLabel: 'Статус оплаты',
      statusUnpaidOption: 'Не оплачено (жду выплату)',
      statusPaidOption: 'Оплачено',
      vacancyLabel: 'Вакансия (необязательно)',
      noVacancyOption: '— Без привязки к вакансии —',
      factoryLabel: 'Завод / объект (только для вас)',
      factoryPlaceholder: 'Напр.: Завод LG / Склад Biedronka',
      noteLabel: 'Комментарий',
      notePlaceholder: 'Условия выплаты, контакт координатора агентства, реквизиты и т.д.',
      nameRequired: 'Укажите ФИО сотрудника',
      savedToast: 'Запись по выплате сохранена',
      markedPaidToast: 'Отмечено как оплачено',
      markedUnpaidToast: 'Возвращено в статус «Не оплачено»',
      deletedToast: 'Запись удалена',
      privateBadge: 'Только в CRM',
      notSet: 'не указана',
    };
  }, [lang]);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unpaid' | 'due' | 'paid'>('all');
  const [stageFilter, setStageFilter] = useState<'' | PayoutWorkStage>('');
  const [agencyFilter, setAgencyFilter] = useState('');
  const [factoryFilter, setFactoryFilter] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (initialAgencyFilter) {
      setAgencyFilter(initialAgencyFilter);
      onClearInitialAgencyFilter?.();
    }
  }, [initialAgencyFilter, onClearInitialAgencyFilter]);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingCreatedAt, setEditingCreatedAt] = useState<string>('');
  const [draftCandidateId, setDraftCandidateId] = useState<string>('');
  const [draftCandidateName, setDraftCandidateName] = useState('');
  const [draftVacancyId, setDraftVacancyId] = useState<string>('');
  const [draftAgencyName, setDraftAgencyName] = useState('');
  const [draftFactoryName, setDraftFactoryName] = useState('');
  const [draftAmount, setDraftAmount] = useState('');
  const [draftCurrency, setDraftCurrency] = useState<PayoutCurrency>('PLN');
  const [draftWorkStage, setDraftWorkStage] = useState<PayoutWorkStage>('departed');
  const [draftIsPaid, setDraftIsPaid] = useState(false);
  const [draftArrivalDate, setDraftArrivalDate] = useState('');
  const [draftEmploymentDate, setDraftEmploymentDate] = useState('');
  const [draftPaymentTermDays, setDraftPaymentTermDays] = useState<string>('14');
  const [draftDueDate, setDraftDueDate] = useState('');
  const [draftPaidDate, setDraftPaidDate] = useState('');
  const [draftNote, setDraftNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Reconciliation statement ("Акт сверки") modal state
  const [reconcileOpen, setReconcileOpen] = useState(false);
  const [reconcileAgency, setReconcileAgency] = useState('');
  const [reconcileMonth, setReconcileMonth] = useState('');
  const [reconcileOnlyUnpaid, setReconcileOnlyUnpaid] = useState(true);
  const [reconcileLang, setReconcileLang] = useState<Language>(lang === 'pl' ? 'pl' : lang);
  const [reconcileCopied, setReconcileCopied] = useState(false);

  // Distinct partner agencies from directory + payouts
  const agencyOptions = useMemo(() => {
    const set = new Set<string>();
    agencies.forEach((a) => {
      if (a.name.trim()) set.add(a.name.trim());
    });
    payouts.forEach((p) => {
      if (p.agencyName.trim()) set.add(p.agencyName.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [agencies, payouts]);

  // Distinct factories from both payouts & vacancyNotes
  const factoryOptions = useMemo(() => {
    const set = new Set<string>();
    payouts.forEach((p) => {
      if (p.factoryName.trim()) set.add(p.factoryName.trim());
    });
    Object.values(vacancyNotes).forEach((n) => {
      if (n.factoryName.trim()) set.add(n.factoryName.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [payouts, vacancyNotes]);

  // Distinct months (YYYY-MM)
  const monthOptions = useMemo(() => {
    const set = new Set<string>();
    payouts.forEach((p) => {
      const m = getMonthKey(p);
      if (m) set.add(m);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [payouts]);

  // Unpaid totals grouped by partner agency (excluding left_early)
  const unpaidByAgency = useMemo(() => {
    const map = new Map<string, CandidatePayout[]>();
    payouts
      .filter((p) => !p.isPaid && p.workStage !== 'left_early' && p.agencyName.trim())
      .forEach((p) => {
        const key = p.agencyName.trim();
        const arr = map.get(key) || [];
        arr.push(p);
        map.set(key, arr);
      });
    return Array.from(map.entries())
      .map(([name, list]) => ({
        name,
        count: list.length,
        totals: sumByCurrency(list),
      }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [payouts]);

  // Base filtered list (excluding statusFilter for KPI cards when month/agency/factory/search applied)
  const baseScoped = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payouts.filter((p) => {
      if (agencyFilter && p.agencyName.trim().toLowerCase() !== agencyFilter.toLowerCase()) {
        return false;
      }
      if (factoryFilter && p.factoryName.trim().toLowerCase() !== factoryFilter.toLowerCase()) {
        return false;
      }
      if (monthFilter && getMonthKey(p) !== monthFilter) {
        return false;
      }
      if (stageFilter && p.workStage !== stageFilter) {
        return false;
      }
      if (q) {
        const vac = p.vacancyId ? vacancies.find((v) => v.id === p.vacancyId) : null;
        const hay = [
          p.candidateName,
          p.agencyName,
          p.factoryName,
          p.note,
          stageLabels[p.workStage],
          vac?.title.ru,
          vac?.title.ua,
          vac?.title.pl,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [payouts, agencyFilter, factoryFilter, monthFilter, stageFilter, search, vacancies, stageLabels]);

  const dueNowItems = useMemo(() => {
    return baseScoped.filter((p) => {
      if (p.isPaid || p.workStage === 'left_early') return false;
      const due = getEffectiveDueDate(p);
      if (!due) return false;
      const info = getExpiryInfo(due);
      return info.hasDate && info.daysRemaining !== null && info.daysRemaining <= 0;
    });
  }, [baseScoped]);

  const filtered = useMemo(() => {
    return baseScoped
      .filter((p) => {
        if (statusFilter === 'unpaid') return !p.isPaid && p.workStage !== 'left_early';
        if (statusFilter === 'paid') return p.isPaid;
        if (statusFilter === 'due') {
          if (p.isPaid || p.workStage === 'left_early') return false;
          const due = getEffectiveDueDate(p);
          if (!due) return false;
          const info = getExpiryInfo(due);
          return info.hasDate && info.daysRemaining !== null && info.daysRemaining <= 0;
        }
        return true;
      })
      .sort((a, b) => {
        // Unpaid first when viewing "all"
        if (statusFilter === 'all' && a.isPaid !== b.isPaid) {
          return a.isPaid ? 1 : -1;
        }
        // For unpaid payouts, surface earliest due date (overdue/upcoming) first
        if (!a.isPaid && !b.isPaid) {
          if (a.workStage === 'left_early' && b.workStage !== 'left_early') return 1;
          if (a.workStage !== 'left_early' && b.workStage === 'left_early') return -1;
          const dueA = getEffectiveDueDate(a);
          const dueB = getEffectiveDueDate(b);
          if (dueA && dueB && dueA !== dueB) return dueA.localeCompare(dueB);
          if (dueA && !dueB) return -1;
          if (!dueA && dueB) return 1;
        }
        const dateA = a.employmentDate || a.arrivalDate || a.createdAt;
        const dateB = b.employmentDate || b.arrivalDate || b.createdAt;
        return dateB.localeCompare(dateA);
      });
  }, [baseScoped, statusFilter]);

  const unpaidItems = useMemo(
    () => baseScoped.filter((p) => !p.isPaid && p.workStage !== 'left_early'),
    [baseScoped]
  );
  const paidItems = useMemo(() => baseScoped.filter((p) => p.isPaid), [baseScoped]);
  const validScopedItems = useMemo(
    () => baseScoped.filter((p) => p.workStage !== 'left_early' || p.isPaid),
    [baseScoped]
  );

  const unpaidTotals = useMemo(() => sumByCurrency(unpaidItems), [unpaidItems]);
  const paidTotals = useMemo(() => sumByCurrency(paidItems), [paidItems]);
  const allTotals = useMemo(() => sumByCurrency(validScopedItems), [validScopedItems]);

  const hasFilters =
    Boolean(search.trim()) ||
    statusFilter !== 'all' ||
    Boolean(stageFilter) ||
    Boolean(agencyFilter) ||
    Boolean(factoryFilter) ||
    Boolean(monthFilter);

  const resetFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setStageFilter('');
    setAgencyFilter('');
    setFactoryFilter('');
    setMonthFilter('');
  };

  const recalcDueDate = (empDate: string, arrDate: string, termStr: string) => {
    const days = parseInt(termStr, 10);
    const base = empDate || arrDate;
    if (base && Number.isFinite(days) && days > 0) {
      setDraftDueDate(addDaysToIsoDate(base, days));
    } else if (!days || days <= 0) {
      setDraftDueDate('');
    }
  };

  const applyPartnerAgencyPreset = (
    agency: PartnerAgency,
    empDateOverride?: string,
    arrDateOverride?: string
  ) => {
    setDraftAgencyName(agency.name);
    if (agency.defaultAmount > 0) {
      setDraftAmount(String(agency.defaultAmount));
    }
    setDraftCurrency(agency.defaultCurrency);
    const termStr = agency.defaultPaymentTermDays > 0 ? String(agency.defaultPaymentTermDays) : '14';
    setDraftPaymentTermDays(termStr);
    recalcDueDate(
      empDateOverride !== undefined ? empDateOverride : draftEmploymentDate,
      arrDateOverride !== undefined ? arrDateOverride : draftArrivalDate,
      termStr
    );
  };

  const handleAgencyNameInputChange = (val: string) => {
    setDraftAgencyName(val);
    const matched = agencies.find((a) => a.name.trim().toLowerCase() === val.trim().toLowerCase());
    if (matched) {
      if (matched.defaultAmount > 0) setDraftAmount(String(matched.defaultAmount));
      setDraftCurrency(matched.defaultCurrency);
      if (matched.defaultPaymentTermDays > 0) {
        const termStr = String(matched.defaultPaymentTermDays);
        setDraftPaymentTermDays(termStr);
        recalcDueDate(draftEmploymentDate, draftArrivalDate, termStr);
      }
    }
  };

  const openCreateModal = () => {
    const today = getTodayIsoDate();
    const matchedFilterAgency = agencyFilter
      ? agencies.find((a) => a.name.trim().toLowerCase() === agencyFilter.trim().toLowerCase())
      : undefined;
    const initialTerm = matchedFilterAgency?.defaultPaymentTermDays || 14;

    setEditingId(null);
    setEditingCreatedAt('');
    setDraftCandidateId('');
    setDraftCandidateName('');
    setDraftVacancyId('');
    setDraftAgencyName(matchedFilterAgency?.name || agencyFilter || '');
    setDraftFactoryName('');
    setDraftAmount(
      matchedFilterAgency && matchedFilterAgency.defaultAmount > 0
        ? String(matchedFilterAgency.defaultAmount)
        : ''
    );
    setDraftCurrency(matchedFilterAgency?.defaultCurrency || 'PLN');
    setDraftWorkStage('departed');
    setDraftIsPaid(false);
    setDraftArrivalDate(today);
    setDraftEmploymentDate('');
    setDraftPaymentTermDays(String(initialTerm));
    setDraftDueDate(addDaysToIsoDate(today, initialTerm));
    setDraftPaidDate('');
    setDraftNote('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (payout: CandidatePayout) => {
    setEditingId(payout.id);
    setEditingCreatedAt(payout.createdAt);
    setDraftCandidateId(payout.candidateId || '');
    setDraftCandidateName(payout.candidateName);
    setDraftVacancyId(payout.vacancyId || '');
    setDraftAgencyName(payout.agencyName || '');
    setDraftFactoryName(payout.factoryName);
    setDraftAmount(payout.amount > 0 ? String(payout.amount) : '');
    setDraftCurrency(payout.currency);
    setDraftWorkStage(payout.workStage || 'departed');
    setDraftIsPaid(payout.isPaid);
    setDraftArrivalDate(payout.arrivalDate);
    setDraftEmploymentDate(payout.employmentDate);
    setDraftPaymentTermDays(payout.paymentTermDays > 0 ? String(payout.paymentTermDays) : '');
    setDraftDueDate(getEffectiveDueDate(payout));
    setDraftPaidDate(payout.paidDate);
    setDraftNote(payout.note);
    setFormError(null);
    setModalOpen(true);
  };

  const handleCandidateSelect = (candidateId: string) => {
    setDraftCandidateId(candidateId);
    if (!candidateId) return;
    const found = candidates.find((c) => c.id === candidateId);
    if (!found) return;
    setDraftCandidateName(found.fullName);
    if (found.vacancyId) {
      setDraftVacancyId(found.vacancyId);
      const privFactory = vacancyNotes[found.vacancyId]?.factoryName;
      if (privFactory && !draftFactoryName.trim()) {
        setDraftFactoryName(privFactory);
      }
    }
  };

  const handleVacancySelect = (vacancyId: string) => {
    setDraftVacancyId(vacancyId);
    if (!vacancyId) return;
    const privFactory = vacancyNotes[vacancyId]?.factoryName;
    if (privFactory) {
      setDraftFactoryName(privFactory);
    }
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = draftCandidateName.trim();
    if (!cleanName) {
      setFormError(t.nameRequired);
      return;
    }
    const parsed = parseFloat(draftAmount.replace(',', '.'));
    const safeAmount = Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 100) / 100 : 0;
    const parsedTerm = parseInt(draftPaymentTermDays, 10);
    const safeTermDays =
      Number.isFinite(parsedTerm) && parsedTerm > 0 ? Math.min(365, parsedTerm) : 0;
    const computedDue =
      draftDueDate ||
      (safeTermDays > 0
        ? addDaysToIsoDate(draftEmploymentDate || draftArrivalDate, safeTermDays)
        : '');
    const nowIso = new Date().toISOString();

    const payload: CandidatePayout = {
      id: editingId || `pay-${Date.now()}`,
      candidateId: draftCandidateId || null,
      candidateName: cleanName,
      vacancyId: draftVacancyId || null,
      agencyName: draftAgencyName.trim(),
      factoryName: draftFactoryName.trim(),
      amount: safeAmount,
      currency: draftCurrency,
      workStage: draftWorkStage,
      isPaid: draftIsPaid,
      arrivalDate: draftArrivalDate,
      employmentDate: draftEmploymentDate,
      paymentTermDays: safeTermDays,
      dueDate: computedDue,
      paidDate: draftIsPaid ? draftPaidDate || getTodayIsoDate() : '',
      note: draftNote.trim(),
      createdAt: editingCreatedAt || nowIso,
      updatedAt: nowIso,
    };

    setSaving(true);
    try {
      await onSavePayout(payload);
      setModalOpen(false);
      onShowToast(t.savedToast);
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStageChange = async (payout: CandidatePayout, nextStage: PayoutWorkStage) => {
    if (payout.workStage === nextStage) return;
    await onSavePayout({
      ...payout,
      workStage: nextStage,
      employmentDate:
        nextStage === 'started' && !payout.employmentDate
          ? getTodayIsoDate()
          : payout.employmentDate,
      updatedAt: new Date().toISOString(),
    });
    onShowToast(`${payout.candidateName}: ${stageLabels[nextStage]}`);
  };

  const handleTogglePaid = async (payout: CandidatePayout) => {
    const nextPaid = !payout.isPaid;
    await onSavePayout({
      ...payout,
      isPaid: nextPaid,
      workStage: nextPaid && payout.workStage !== 'left_early' ? 'completed' : payout.workStage,
      paidDate: nextPaid ? payout.paidDate || getTodayIsoDate() : '',
      updatedAt: new Date().toISOString(),
    });
    onShowToast(nextPaid ? t.markedPaidToast : t.markedUnpaidToast);
  };

  const handleExportCsv = () => {
    const headers = [
      t.fullNameLabel,
      t.agencyLabel,
      t.factoryLabel,
      lang === 'pl' ? 'Etap pracy' : lang === 'ua' ? 'Етап відпрацювання' : 'Этап отработки',
      t.amountLabel,
      t.currencyLabel,
      t.paymentStatusLabel,
      t.arrivalDate,
      t.employmentDate,
      t.paymentTermLabel,
      t.dueDateLabel,
      t.paidDate,
      t.noteLabel,
    ];
    const rows = filtered.map((p) => [
      p.candidateName,
      p.agencyName,
      p.factoryName,
      stageLabels[p.workStage],
      p.amount,
      p.currency,
      p.isPaid ? t.statusPaid : t.statusUnpaid,
      p.arrivalDate,
      p.employmentDate,
      p.paymentTermDays || '',
      getEffectiveDueDate(p),
      p.paidDate,
      p.note,
    ]);
    const csv =
      '\uFEFF' +
      [headers, ...rows].map((row) => row.map(escapeCsvCell).join(';')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `helpwork_payouts_${getTodayIsoDate()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const openReconcileModal = () => {
    setReconcileAgency(agencyFilter || agencyOptions[0] || '');
    setReconcileMonth(monthFilter || '');
    setReconcileOnlyUnpaid(true);
    setReconcileLang(lang);
    setReconcileCopied(false);
    setReconcileOpen(true);
  };

  const reconcileItems = useMemo(() => {
    return payouts
      .filter((p) => {
        if (reconcileAgency && p.agencyName.trim().toLowerCase() !== reconcileAgency.trim().toLowerCase()) {
          return false;
        }
        if (reconcileMonth && getMonthKey(p) !== reconcileMonth) {
          return false;
        }
        if (reconcileOnlyUnpaid) {
          return !p.isPaid && p.workStage !== 'left_early';
        }
        return p.workStage !== 'left_early' || p.isPaid;
      })
      .sort((a, b) => {
        const da = a.employmentDate || a.arrivalDate || a.createdAt;
        const db = b.employmentDate || b.arrivalDate || b.createdAt;
        return da.localeCompare(db);
      });
  }, [payouts, reconcileAgency, reconcileMonth, reconcileOnlyUnpaid]);

  const reconcileMatchedAgency = useMemo(() => {
    if (!reconcileAgency.trim()) return undefined;
    return agencies.find(
      (a) => a.name.trim().toLowerCase() === reconcileAgency.trim().toLowerCase()
    );
  }, [agencies, reconcileAgency]);

  const reconcileStatementText = useMemo(() => {
    const stageMap: Record<Language, Record<PayoutWorkStage, string>> = {
      ru: {
        departed: 'выехал',
        started: 'вышел на смену',
        completed: 'отработал срок',
        left_early: 'уехал раньше',
      },
      ua: {
        departed: 'виїхав',
        started: 'вийшов на зміну',
        completed: 'відпрацював строк',
        left_early: 'поїхав раніше',
      },
      pl: {
        departed: 'wyjechał',
        started: 'rozpoczął zmianę',
        completed: 'przepracował okres',
        left_early: 'wyjechał wcześniej',
      },
    };

    const agencyLabel =
      reconcileAgency ||
      (reconcileLang === 'pl'
        ? 'Wszystkie agencje'
        : reconcileLang === 'ua'
          ? 'Усі агентства'
          : 'Все агентства');
    const periodLabel =
      reconcileMonth ||
      (reconcileLang === 'pl'
        ? reconcileOnlyUnpaid
          ? 'wszystkie nieopłacone'
          : 'cały okres'
        : reconcileLang === 'ua'
          ? reconcileOnlyUnpaid
            ? 'усі неоплачені'
            : 'весь період'
          : reconcileOnlyUnpaid
            ? 'все неоплаченные'
            : 'весь период');

    const header =
      reconcileLang === 'pl'
        ? `Dzień dobry! Przesyłam zestawienie do rozliczenia (${agencyLabel} — ${periodLabel}):`
        : reconcileLang === 'ua'
          ? `Доброго дня! Надсилаю акт звірки щодо виплат (${agencyLabel} — ${periodLabel}):`
          : `Здравствуйте! Отправляю акт сверки по выплатам (${agencyLabel} — ${periodLabel}):`;

    if (reconcileItems.length === 0) {
      const emptyMsg =
        reconcileLang === 'pl'
          ? 'Brak pozycji dla wybranych filtrów.'
          : reconcileLang === 'ua'
            ? 'Немає записів за обраними параметрами.'
            : 'Нет записей по выбранным параметрам.';
      return `${header}\n\n${emptyMsg}`;
    }

    const lines = reconcileItems.map((item, idx) => {
      const refDate = item.employmentDate || item.arrivalDate;
      const dateStr = refDate ? formatShortDate(refDate, reconcileLang) : '—';
      const dueStr = getEffectiveDueDate(item);
      const factoryPart = item.factoryName ? ` · ${item.factoryName}` : '';
      const statusPart = item.isPaid
        ? reconcileLang === 'pl'
          ? ' [OPŁACONO]'
          : reconcileLang === 'ua'
            ? ' [ОПЛАЧЕНО]'
            : ' [ОПЛАЧЕНО]'
        : '';
      const duePart =
        !item.isPaid && dueStr
          ? reconcileLang === 'pl'
            ? ` (termin: ${formatShortDate(dueStr, 'pl')})`
            : reconcileLang === 'ua'
              ? ` (строк: ${formatShortDate(dueStr, 'ua')})`
              : ` (срок: ${formatShortDate(dueStr, 'ru')})`
          : '';
      const startLabel =
        reconcileLang === 'pl' ? 'start' : reconcileLang === 'ua' ? 'старт' : 'старт';
      return `${idx + 1}. ${item.candidateName}${factoryPart} — ${startLabel}: ${dateStr}, ${stageMap[reconcileLang][item.workStage]} — ${formatMoney(item.amount, item.currency)}${duePart}${statusPart}`;
    });

    const totals = sumByCurrency(reconcileItems)
      .map((row) => formatMoney(row.total, row.currency))
      .join(' + ');

    const totalLine =
      reconcileLang === 'pl'
        ? `Razem (${reconcileItems.length} os.): ${totals}`
        : reconcileLang === 'ua'
          ? `Разом (${reconcileItems.length} люд.): ${totals}`
          : `Итого (${reconcileItems.length} чел.): ${totals}`;

    const footer =
      reconcileLang === 'pl'
        ? 'Proszę o potwierdzenie zestawienia oraz informację o terminie przelewu. Dziękuję!'
        : reconcileLang === 'ua'
          ? 'Підтвердьте, будь ласка, список та зорієнтуйте щодо дати оплати. Дякую!'
          : 'Подтвердите, пожалуйста, список и сориентируйте по дате оплаты. Спасибо!';

    return `${header}\n\n${lines.join('\n')}\n\n${totalLine}\n\n${footer}`;
  }, [reconcileItems, reconcileAgency, reconcileMonth, reconcileOnlyUnpaid, reconcileLang]);

  const handleCopyReconcile = async () => {
    try {
      await navigator.clipboard.writeText(reconcileStatementText);
    } catch {
      const area = document.createElement('textarea');
      area.value = reconcileStatementText;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
    }
    setReconcileCopied(true);
    onShowToast(
      lang === 'pl'
        ? 'Zestawienie skopiowane'
        : lang === 'ua'
          ? 'Акт звірки скопійовано'
          : 'Акт сверки скопирован'
    );
    window.setTimeout(() => setReconcileCopied(false), 2200);
  };

  return (
    <div className="space-y-5">
      {/* Top Header Banner */}
      <div className="glass-panel flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Wallet className="h-5 w-5 text-[#9333EA]" />
            <h1 className="text-lg font-extrabold text-[#2E1065] sm:text-xl">{t.title}</h1>
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/70 bg-amber-100/90 px-2 py-0.5 text-[11px] font-bold text-amber-950">
              <Lock className="h-3 w-3" />
              {t.privateBadge}
            </span>
          </div>
          <p className="mt-1 text-xs font-medium text-[#5B3E82]">{t.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openReconcileModal}
            disabled={payouts.length === 0}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-purple-300 bg-[#F3E8FF] px-3.5 py-2 text-xs font-extrabold text-[#6B21A8] transition-colors hover:bg-[#E9D5FF] disabled:opacity-50 whitespace-nowrap"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>
              {lang === 'pl'
                ? 'Zestawienie dla agencji'
                : lang === 'ua'
                  ? 'Акт звірки'
                  : 'Акт сверки'}
            </span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3.5 py-2 text-xs font-bold text-[#5B3E82] transition-colors hover:border-[#C084FC] hover:bg-[#F3E8FF] disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            <span>{t.exportCsv}</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-4 py-2 text-xs font-bold text-white shadow-sm shadow-purple-500/25 hover:from-[#7E22CE] hover:to-[#9333EA] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>{t.addPayout}</span>
          </button>
        </div>
      </div>

      {/* 3 Quantitative Financial Summary Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* Unpaid / Owed */}
        <button
          type="button"
          onClick={() => setStatusFilter((prev) => (prev === 'unpaid' ? 'all' : 'unpaid'))}
          className={`rounded-2xl border p-5 text-left transition-all ${
            statusFilter === 'unpaid'
              ? 'border-amber-500 bg-amber-50/95 ring-2 ring-amber-300/70'
              : 'glass-panel-strong border-amber-400/70 hover:border-amber-500'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-amber-950">{t.unpaidCardTitle}</span>
            <Clock className="h-4 w-4 shrink-0 text-amber-700" />
          </div>
          <div className="mt-3 space-y-0.5">
            {unpaidTotals.map((row) => (
              <div
                key={row.currency}
                className="font-mono text-2xl font-extrabold text-amber-950 tabular-nums sm:text-3xl"
              >
                {formatMoney(row.total, row.currency)}
              </div>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-xs font-bold text-amber-800 tabular-nums">
            <span>
              {unpaidItems.length} {t.peopleCount}
            </span>
            {dueNowItems.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-rose-100 px-2 py-0.5 text-[11px] font-extrabold text-rose-800">
                <AlertCircle className="h-3 w-3" />
                {t.dueNowOnly}: {dueNowItems.length}
              </span>
            )}
          </div>
        </button>

        {/* Paid */}
        <button
          type="button"
          onClick={() => setStatusFilter((prev) => (prev === 'paid' ? 'all' : 'paid'))}
          className={`rounded-2xl border p-5 text-left transition-all ${
            statusFilter === 'paid'
              ? 'border-emerald-500 bg-emerald-50/95 ring-2 ring-emerald-300/70'
              : 'glass-panel border-emerald-400/60 hover:border-emerald-500'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-emerald-950">{t.paidCardTitle}</span>
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
          </div>
          <div className="mt-3 space-y-0.5">
            {paidTotals.map((row) => (
              <div
                key={row.currency}
                className="font-mono text-2xl font-extrabold text-emerald-900 tabular-nums sm:text-3xl"
              >
                {formatMoney(row.total, row.currency)}
              </div>
            ))}
          </div>
          <div className="mt-2 font-mono text-xs font-bold text-emerald-800 tabular-nums">
            {paidItems.length} {t.peopleCount}
          </div>
        </button>

        {/* Combined Total */}
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`rounded-2xl border p-5 text-left transition-all ${
            statusFilter === 'all'
              ? 'glass-panel border-[#9333EA] ring-2 ring-purple-300/50'
              : 'glass-panel hover:border-[#9333EA]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-[#5B3E82]">{t.totalCardTitle}</span>
            <Wallet className="h-4 w-4 shrink-0 text-[#9333EA]" />
          </div>
          <div className="mt-3 space-y-0.5">
            {allTotals.map((row) => (
              <div
                key={row.currency}
                className="font-mono text-2xl font-extrabold text-[#2E1065] tabular-nums sm:text-3xl"
              >
                {formatMoney(row.total, row.currency)}
              </div>
            ))}
          </div>
          <div className="mt-2 font-mono text-xs font-bold text-[#6B4C8A] tabular-nums">
            {baseScoped.length} {t.peopleCount}
          </div>
        </button>
      </div>

      {/* Unpaid Breakdown by Partner Agency (1-click filter) */}
      {unpaidByAgency.length > 0 && (
        <div className="glass-panel flex flex-wrap items-center gap-2 rounded-2xl px-4 py-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#2E1065]">
            <Building2 className="h-3.5 w-3.5 text-[#9333EA]" />
            <span>{t.agencyDebtsTitle}</span>
          </span>
          {unpaidByAgency.map((ag) => {
            const active = agencyFilter.toLowerCase() === ag.name.toLowerCase();
            return (
              <button
                key={ag.name}
                type="button"
                onClick={() => setAgencyFilter(active ? '' : ag.name)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                  active
                    ? 'border-[#9333EA] bg-[#9333EA] text-white shadow-xs'
                    : 'border-purple-300/75 bg-[#F3E8FF]/90 text-[#2E1065] hover:border-[#9333EA] hover:bg-[#E9D5FF]'
                }`}
              >
                <span>{ag.name}</span>
                <span
                  className={`font-mono tabular-nums ${
                    active ? 'text-purple-100' : 'text-[#7E22CE]'
                  }`}
                >
                  {ag.totals.map((r) => formatMoney(r.total, r.currency)).join(' + ')}
                </span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    active ? 'text-purple-200' : 'text-[#6B4C8A]'
                  }`}
                >
                  ({ag.count})
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="glass-panel flex flex-col gap-3 rounded-2xl p-4 xl:flex-row xl:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6B4C8A]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 py-2.5 pr-3.5 pl-10 text-sm text-[#2E1065] placeholder:text-[#6B4C8A]/85 focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Status segmented toggle */}
          <div className="inline-flex flex-wrap rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 p-0.5">
            {(
              [
                { id: 'all', label: t.allStatuses },
                { id: 'unpaid', label: t.unpaidOnly },
                {
                  id: 'due',
                  label:
                    dueNowItems.length > 0
                      ? `${t.dueNowOnly} (${dueNowItems.length})`
                      : t.dueNowOnly,
                },
                { id: 'paid', label: t.paidOnly },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-bold transition-colors whitespace-nowrap ${
                  statusFilter === opt.id
                    ? opt.id === 'due'
                      ? 'bg-rose-600 text-white'
                      : 'bg-[#9333EA] text-white'
                    : opt.id === 'due' && dueNowItems.length > 0
                      ? 'text-rose-700 hover:bg-rose-50'
                      : 'text-[#5B3E82] hover:text-[#2E1065]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as '' | PayoutWorkStage)}
            className="min-h-[38px] rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 px-3 py-1.5 text-xs font-bold text-[#2E1065] focus:border-[#9333EA] focus:outline-none"
          >
            <option value="">
              {lang === 'pl' ? 'Wszystkie etapy' : lang === 'ua' ? 'Усі етапи' : 'Все этапы'}
            </option>
            {WORK_STAGES.map((st) => (
              <option key={st} value={st}>
                {stageLabels[st]}
              </option>
            ))}
          </select>

          {agencyOptions.length > 0 && (
            <select
              value={agencyFilter}
              onChange={(e) => setAgencyFilter(e.target.value)}
              className="min-h-[38px] rounded-xl border border-purple-300/80 bg-[#F3E8FF]/95 px-3 py-1.5 text-xs font-bold text-[#6B21A8] focus:border-[#9333EA] focus:outline-none"
            >
              <option value="">🏢 {t.allAgencies}</option>
              {agencyOptions.map((ag) => (
                <option key={ag} value={ag}>
                  {ag}
                </option>
              ))}
            </select>
          )}

          {factoryOptions.length > 0 && (
            <select
              value={factoryFilter}
              onChange={(e) => setFactoryFilter(e.target.value)}
              className="min-h-[38px] rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 px-3 py-1.5 text-xs font-bold text-[#2E1065] focus:border-[#9333EA] focus:outline-none"
            >
              <option value="">🔒 {t.allFactories}</option>
              {factoryOptions.map((fn) => (
                <option key={fn} value={fn}>
                  {fn}
                </option>
              ))}
            </select>
          )}

          {monthOptions.length > 0 && (
            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="min-h-[38px] rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 px-3 py-1.5 font-mono text-xs font-bold text-[#2E1065] focus:border-[#9333EA] focus:outline-none"
            >
              <option value="">{t.allMonths}</option>
              {monthOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          )}

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-purple-200 bg-[#F8F4FF] px-3 py-1.5 text-xs font-bold text-[#7E22CE] hover:bg-[#F3E8FF]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t.reset}</span>
            </button>
          )}
        </div>
      </div>

      {/* Payout Ledger List */}
      {filtered.length === 0 ? (
        <div className="glass-panel flex flex-col items-center rounded-2xl px-6 py-12 text-center">
          <Wallet className="h-10 w-10 text-[#9333EA]/70" />
          <h3 className="mt-3 text-base font-extrabold text-[#2E1065]">{t.emptyTitle}</h3>
          <p className="mt-1.5 max-w-md text-xs font-medium text-[#5B3E82]">{t.emptyDesc}</p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-5 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-4 py-2 text-xs font-bold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#9333EA]"
          >
            <Plus className="h-4 w-4" />
            <span>{t.addPayout}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const linkedVacancy = item.vacancyId
              ? vacancies.find((v) => v.id === item.vacancyId)
              : null;
            const linkedCandidateExists = Boolean(
              item.candidateId && candidates.some((c) => c.id === item.candidateId)
            );
            const isLeftEarly = item.workStage === 'left_early';
            const effectiveDueDate = getEffectiveDueDate(item);
            const dueInfo =
              !item.isPaid && !isLeftEarly && effectiveDueDate
                ? getExpiryInfo(effectiveDueDate)
                : null;
            const isOverdue = Boolean(
              dueInfo?.hasDate && dueInfo.daysRemaining !== null && dueInfo.daysRemaining < 0
            );
            const isDueToday = Boolean(dueInfo?.hasDate && dueInfo.daysRemaining === 0);
            const isDueSoon = Boolean(
              dueInfo?.hasDate &&
                dueInfo.daysRemaining !== null &&
                dueInfo.daysRemaining > 0 &&
                dueInfo.daysRemaining <= 5
            );

            return (
              <div
                key={item.id}
                className={`glass-panel rounded-2xl p-4 transition-all sm:p-5 ${
                  isLeftEarly
                    ? 'border-rose-300/90 opacity-90'
                    : item.isPaid
                      ? 'border-emerald-300/70'
                      : isOverdue
                        ? 'border-rose-400/90 shadow-sm'
                        : isDueToday
                          ? 'border-amber-500 shadow-sm'
                          : 'border-amber-400/75 shadow-sm'
                }`}
              >
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                  {/* Left Info */}
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-extrabold text-[#2E1065]">
                        {item.candidateName}
                      </h3>

                      {/* Paid / Unpaid Status Badge */}
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-0.5 text-[11px] font-bold ${
                          item.isPaid
                            ? 'border-emerald-300 bg-emerald-100 text-emerald-900'
                            : isLeftEarly
                              ? 'border-rose-300 bg-rose-100 text-rose-900'
                              : 'border-amber-400 bg-amber-100 text-amber-950'
                        }`}
                      >
                        {item.isPaid ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <Clock className="h-3 w-3" />
                        )}
                        {item.isPaid
                          ? t.statusPaid
                          : isLeftEarly
                            ? stageLabels.left_early
                            : t.statusUnpaid}
                      </span>

                      {/* Payment Due Countdown Badge (Unpaid & active only) */}
                      {!item.isPaid && !isLeftEarly && dueInfo?.hasDate && dueInfo.daysRemaining !== null && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-0.5 font-mono text-[11px] font-extrabold tabular-nums ${
                            isOverdue
                              ? 'border-rose-300 bg-rose-100 text-rose-800'
                              : isDueToday
                                ? 'border-amber-500 bg-amber-200 text-amber-950'
                                : isDueSoon
                                  ? 'border-amber-300 bg-amber-100 text-amber-900'
                                  : 'border-purple-200 bg-[#F3E8FF] text-[#6B21A8]'
                          }`}
                        >
                          <CalendarClock className="h-3 w-3 shrink-0" />
                          <span>
                            {dueInfo.daysRemaining < 0
                              ? t.overdueBadge.replace('{n}', String(Math.abs(dueInfo.daysRemaining)))
                              : dueInfo.daysRemaining === 0
                                ? t.dueTodayBadge
                                : t.dueSoonBadge.replace('{n}', String(dueInfo.daysRemaining))}
                          </span>
                        </span>
                      )}

                      {/* Partner Agency Badge */}
                      {item.agencyName && (
                        <button
                          type="button"
                          onClick={() =>
                            setAgencyFilter((prev) =>
                              prev === item.agencyName ? '' : item.agencyName
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-purple-300/90 bg-[#F3E8FF] px-2.5 py-0.5 text-[11px] font-extrabold text-[#6B21A8] transition-colors hover:bg-[#E9D5FF]"
                        >
                          <Building2 className="h-3 w-3" />
                          <span>{item.agencyName}</span>
                        </button>
                      )}

                      {/* Confidential Factory Badge */}
                      {item.factoryName && (
                        <button
                          type="button"
                          onClick={() =>
                            setFactoryFilter((prev) =>
                              prev === item.factoryName ? '' : item.factoryName
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-amber-400/80 bg-amber-100/85 px-2.5 py-0.5 text-[11px] font-bold text-amber-950 transition-colors hover:bg-amber-200"
                        >
                          <Factory className="h-3 w-3" />
                          <span>{item.factoryName}</span>
                        </button>
                      )}

                      {linkedCandidateExists && item.candidateId && (
                        <button
                          type="button"
                          onClick={() => onOpenCandidate(item.candidateId!)}
                          className="inline-flex items-center gap-1 rounded-md border border-amber-900/20 bg-[#FAF0D7] px-2 py-0.5 text-[11px] font-bold text-[#4A2B73] hover:bg-[#F3E8FF]"
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span>{t.openCandidate}</span>
                        </button>
                      )}
                    </div>

                    {/* Key Dates Row */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-[#5B3E82]">
                        <Calendar className="h-3.5 w-3.5 text-[#9333EA]" />
                        <span>{t.arrivalDate}:</span>
                        <strong className="font-mono font-bold text-[#2E1065] tabular-nums">
                          {item.arrivalDate ? formatShortDate(item.arrivalDate, lang) : t.notSet}
                        </strong>
                      </span>

                      <span className="inline-flex items-center gap-1.5 text-[#5B3E82]">
                        <CalendarCheck2 className="h-3.5 w-3.5 text-emerald-700" />
                        <span>{t.employmentDate}:</span>
                        <strong className="font-mono font-bold text-[#2E1065] tabular-nums">
                          {item.employmentDate
                            ? formatShortDate(item.employmentDate, lang)
                            : t.notSet}
                        </strong>
                      </span>

                      {(item.paymentTermDays > 0 || effectiveDueDate) && (
                        <span
                          className={`inline-flex items-center gap-1.5 ${
                            isOverdue && !item.isPaid
                              ? 'text-rose-700'
                              : isDueToday && !item.isPaid
                                ? 'text-amber-900'
                                : 'text-[#5B3E82]'
                          }`}
                        >
                          <CalendarClock className="h-3.5 w-3.5 text-[#7E22CE]" />
                          <span>{t.dueDateLabel}:</span>
                          <strong className="font-mono font-bold tabular-nums">
                            {effectiveDueDate ? formatShortDate(effectiveDueDate, lang) : t.notSet}
                          </strong>
                          {item.paymentTermDays > 0 && (
                            <span className="rounded border border-purple-200 bg-[#F3E8FF]/90 px-1.5 py-0.2 font-mono text-[10px] font-bold text-[#6B21A8]">
                              +{item.paymentTermDays} {t.daysShort}
                            </span>
                          )}
                        </span>
                      )}

                      {item.isPaid && item.paidDate && (
                        <span className="inline-flex items-center gap-1.5 text-emerald-800">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>{t.paidDate}:</span>
                          <strong className="font-mono font-bold tabular-nums">
                            {formatShortDate(item.paidDate, lang)}
                          </strong>
                        </span>
                      )}
                    </div>

                    {/* 1-Click Guarantee / Work Stage Stepper */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {WORK_STAGES.map((st) => {
                        const active = item.workStage === st;
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() => handleQuickStageChange(item, st)}
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-all ${
                              active
                                ? WORK_STAGE_STYLES[st].activeBtn
                                : 'border-amber-900/15 bg-[#FAF0D7]/90 text-[#5B3E82] hover:border-[#9333EA] hover:bg-[#F3E8FF]'
                            }`}
                          >
                            {stageLabels[st]}
                          </button>
                        );
                      })}
                    </div>

                    {linkedVacancy && (
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B4C8A]">
                        <Briefcase className="h-3.5 w-3.5 text-[#9333EA]" />
                        <span>{pickLocalized(linkedVacancy.title, lang)}</span>
                      </div>
                    )}

                    {item.note && (
                      <p className="rounded-xl border border-amber-900/15 bg-[#FAF0D7]/90 px-3 py-2 text-xs leading-relaxed text-[#3B1F60]">
                        {item.note}
                      </p>
                    )}
                  </div>

                  {/* Right Amount + Actions */}
                  <div className="flex flex-col items-start gap-2.5 lg:items-end shrink-0">
                    <div
                      className={`font-mono text-xl font-extrabold tabular-nums sm:text-2xl ${
                        item.isPaid ? 'text-emerald-800' : 'text-[#2E1065]'
                      }`}
                    >
                      {formatMoney(item.amount, item.currency)}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleTogglePaid(item)}
                        className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                          item.isPaid
                            ? 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                            : 'bg-emerald-700 text-white shadow-xs hover:bg-emerald-800'
                        }`}
                      >
                        {item.isPaid ? (
                          <Clock className="h-3.5 w-3.5" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        <span>{item.isPaid ? t.markUnpaid : t.markPaid}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-amber-900/20 bg-[#FAF0D7] px-2.5 py-1.5 text-xs font-bold text-[#5B3E82] hover:border-[#C084FC] hover:bg-[#F3E8FF]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">{t.edit}</span>
                      </button>

                      {confirmDeleteId === item.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeletePayout(item.id);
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
                          onClick={() => setConfirmDeleteId(item.id)}
                          aria-label={t.delete}
                          className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-rose-200 bg-[#FAF0D7] px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Payout Modal */}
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
                  <Wallet className="h-5 w-5 text-[#9333EA]" />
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

                  {/* Optional pick from CRM Candidates */}
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                      {t.selectCandidateLabel}
                    </label>
                    <select
                      value={draftCandidateId}
                      onChange={(e) => handleCandidateSelect(e.target.value)}
                      className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 text-xs font-semibold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                    >
                      <option value="">{t.manualCandidateOption}</option>
                      {candidates.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.fullName} ({c.phone})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Person Full Name + Partner Agency */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                        {t.fullNameLabel} *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={150}
                        value={draftCandidateName}
                        onChange={(e) => setDraftCandidateName(e.target.value)}
                        placeholder={t.fullNamePlaceholder}
                        className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3.5 py-2.5 text-sm font-semibold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                        🏢 {t.agencyLabel}
                      </label>
                      <input
                        type="text"
                        list="payout-agency-suggestions"
                        maxLength={200}
                        value={draftAgencyName}
                        onChange={(e) => handleAgencyNameInputChange(e.target.value)}
                        placeholder={t.agencyPlaceholder}
                        className="w-full rounded-xl border border-purple-300/80 bg-[#FAF0D7] px-3.5 py-2.5 text-sm font-semibold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                      />
                      <datalist id="payout-agency-suggestions">
                        {agencyOptions.map((ag) => (
                          <option key={ag} value={ag} />
                        ))}
                      </datalist>
                    </div>
                  </div>

                  {/* Quick-pick chips from Partner Agencies Directory (auto-fills rate + term!) */}
                  {agencies.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {agencies.map((ag) => {
                        const active =
                          draftAgencyName.trim().toLowerCase() === ag.name.trim().toLowerCase();
                        return (
                          <button
                            key={ag.id}
                            type="button"
                            onClick={() => applyPartnerAgencyPreset(ag)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                              active
                                ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                : 'border-purple-300/80 bg-[#F3E8FF]/80 text-[#6B21A8] hover:border-[#9333EA] hover:bg-[#E9D5FF]'
                            }`}
                          >
                            <span>{ag.name}</span>
                            {ag.defaultAmount > 0 && (
                              <span className={`font-mono ${active ? 'text-purple-100' : 'text-[#7E22CE]'}`}>
                                · {ag.defaultAmount} {ag.defaultCurrency}
                              </span>
                            )}
                            {ag.defaultPaymentTermDays > 0 && (
                              <span className={`font-mono ${active ? 'text-purple-200' : 'text-[#5B3E82]'}`}>
                                / {ag.defaultPaymentTermDays}
                                {t.daysShort}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Work / Guarantee Period Stage */}
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                      {lang === 'pl'
                        ? 'Kontrola okresu gwarancyjnego (etap pracownika)'
                        : lang === 'ua'
                          ? 'Контроль відпрацювання (гарантійний строк)'
                          : 'Контроль отработки (гарантийный срок)'}
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                      {WORK_STAGES.map((st) => {
                        const active = draftWorkStage === st;
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setDraftWorkStage(st)}
                            className={`min-h-[36px] rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-all ${
                              active
                                ? WORK_STAGE_STYLES[st].activeBtn
                                : 'border-amber-900/20 bg-[#FAF0D7] text-[#4A2B73] hover:border-[#9333EA]'
                            }`}
                          >
                            {stageLabels[st]}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Amount & Currency + Quick 400 / 500 PLN Presets */}
                  <div className="space-y-2">
                    <div className="grid grid-cols-3 gap-3">
                      <div className="col-span-2">
                        <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                          {t.amountLabel} *
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          max="1000000"
                          required
                          value={draftAmount}
                          onChange={(e) => setDraftAmount(e.target.value)}
                          placeholder="400 / 500"
                          className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3.5 py-2.5 font-mono text-sm font-bold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                          {t.currencyLabel}
                        </label>
                        <select
                          value={draftCurrency}
                          onChange={(e) => setDraftCurrency(e.target.value as PayoutCurrency)}
                          className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2.5 font-mono text-sm font-bold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                        >
                          {CURRENCIES.map((cur) => (
                            <option key={cur} value={cur}>
                              {cur}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {AMOUNT_PRESETS.map((preset) => {
                        const active = Number(draftAmount) === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setDraftAmount(String(preset))}
                            className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-bold transition-colors ${
                              active
                                ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                : 'border-amber-900/20 bg-[#FAF0D7] text-[#4A2B73] hover:border-[#9333EA] hover:bg-[#F3E8FF]'
                            }`}
                          >
                            {preset} {draftCurrency}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Arrival Date & Employment Date */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                        {t.arrivalDate}
                      </label>
                      <input
                        type="date"
                        value={draftArrivalDate}
                        onChange={(e) => {
                          const next = e.target.value;
                          setDraftArrivalDate(next);
                          recalcDueDate(draftEmploymentDate, next, draftPaymentTermDays);
                        }}
                        className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 font-mono text-xs font-semibold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                        {t.employmentDate}
                      </label>
                      <input
                        type="date"
                        value={draftEmploymentDate}
                        onChange={(e) => {
                          const next = e.target.value;
                          setDraftEmploymentDate(next);
                          recalcDueDate(next, draftArrivalDate, draftPaymentTermDays);
                        }}
                        className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 font-mono text-xs font-semibold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Payment Term (14 / 30 days) + Auto-Calculated Expected Due Date */}
                  <div className="space-y-2.5 rounded-2xl border border-purple-300/70 bg-[#F3E8FF]/65 p-3.5">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                          {t.paymentTermLabel}
                        </label>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {TERM_DAY_PRESETS.map((days) => {
                            const active = Number(draftPaymentTermDays) === days;
                            return (
                              <button
                                key={days}
                                type="button"
                                onClick={() => {
                                  const str = String(days);
                                  setDraftPaymentTermDays(str);
                                  recalcDueDate(draftEmploymentDate, draftArrivalDate, str);
                                }}
                                className={`min-h-[34px] rounded-lg border px-2.5 py-1 font-mono text-xs font-extrabold transition-colors ${
                                  active
                                    ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                    : 'border-purple-300/80 bg-[#FAF0D7] text-[#4A2B73] hover:border-[#9333EA] hover:bg-white'
                                }`}
                              >
                                {days} {t.daysShort}
                              </button>
                            );
                          })}
                          <input
                            type="number"
                            min="0"
                            max="365"
                            value={draftPaymentTermDays}
                            onChange={(e) => {
                              const next = e.target.value;
                              setDraftPaymentTermDays(next);
                              recalcDueDate(draftEmploymentDate, draftArrivalDate, next);
                            }}
                            placeholder="14"
                            className="w-16 rounded-lg border border-amber-900/20 bg-[#FAF0D7] px-2 py-1.5 font-mono text-xs font-bold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                          {t.dueDateLabel}
                        </label>
                        <input
                          type="date"
                          value={draftDueDate}
                          onChange={(e) => setDraftDueDate(e.target.value)}
                          className="w-full rounded-xl border border-purple-300 bg-[#FAF0D7] px-3 py-2 font-mono text-xs font-bold text-[#6B21A8] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                        />
                      </div>
                    </div>
                    <p className="text-[11px] font-medium text-[#5B3E82]">{t.dueDateAutoHint}</p>
                  </div>

                  {/* Payment Status Toggle */}
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                      {t.paymentStatusLabel}
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setDraftIsPaid(false)}
                        className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-all ${
                          !draftIsPaid
                            ? 'border-amber-500 bg-amber-100 text-amber-950 shadow-xs'
                            : 'border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82] hover:bg-[#F3E8FF]'
                        }`}
                      >
                        <Clock className="h-3.5 w-3.5" />
                        <span>{t.statusUnpaidOption}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDraftIsPaid(true);
                          if (!draftPaidDate) setDraftPaidDate(getTodayIsoDate());
                        }}
                        className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-all ${
                          draftIsPaid
                            ? 'border-emerald-500 bg-emerald-100 text-emerald-950 shadow-xs'
                            : 'border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82] hover:bg-[#F3E8FF]'
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{t.statusPaidOption}</span>
                      </button>
                    </div>
                  </div>

                  {/* Paid Date (shown when marked Paid) */}
                  {draftIsPaid && (
                    <div>
                      <label className="mb-1 block text-xs font-bold text-emerald-900">
                        {t.paidDate}
                      </label>
                      <input
                        type="date"
                        value={draftPaidDate}
                        onChange={(e) => setDraftPaidDate(e.target.value)}
                        className="w-full rounded-xl border border-emerald-400/70 bg-emerald-50/80 px-3 py-2 font-mono text-xs font-semibold text-emerald-950 focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                  )}

                  {/* Optional Vacancy + Factory Name */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                        {t.vacancyLabel}
                      </label>
                      <select
                        value={draftVacancyId}
                        onChange={(e) => handleVacancySelect(e.target.value)}
                        className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 text-xs font-semibold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                      >
                        <option value="">{t.noVacancyOption}</option>
                        {vacancies.map((v) => (
                          <option key={v.id} value={v.id}>
                            {pickLocalized(v.title, lang)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                        🔒 {t.factoryLabel}
                      </label>
                      <input
                        type="text"
                        list="payout-factory-suggestions"
                        maxLength={200}
                        value={draftFactoryName}
                        onChange={(e) => setDraftFactoryName(e.target.value)}
                        placeholder={t.factoryPlaceholder}
                        className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 text-xs font-semibold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                      />
                      <datalist id="payout-factory-suggestions">
                        {factoryOptions.map((fn) => (
                          <option key={fn} value={fn} />
                        ))}
                      </datalist>
                    </div>
                  </div>

                  {/* Note */}
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                      {t.noteLabel}
                    </label>
                    <textarea
                      rows={2}
                      maxLength={1000}
                      value={draftNote}
                      onChange={(e) => setDraftNote(e.target.value)}
                      placeholder={t.notePlaceholder}
                      className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 text-sm text-[#2E1065] placeholder:text-[#8E73B0] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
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

      {/* Agency Reconciliation Statement ("Акт сверки") Modal */}
      <AnimatePresence>
        {reconcileOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setReconcileOpen(false)}
              className="fixed inset-0 bg-[#2E1065]/45 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="glass-panel-strong relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3 border-b border-amber-900/15 bg-[#EFE1B8]/90 px-6 py-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#9333EA] text-white">
                    <FileSpreadsheet className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-base font-extrabold text-[#2E1065]">
                      {lang === 'pl'
                        ? 'Zestawienie do rozliczenia z agencją'
                        : lang === 'ua'
                          ? 'Акт звірки для агентства в 1 клік'
                          : 'Акт сверки для агентства в 1 клик'}
                    </h2>
                    <p className="text-[11px] font-medium text-[#5B3E82]">
                      {lang === 'pl'
                        ? 'Gotowy wykaz pracowników i kwot do wysłania na WhatsApp lub e-mail'
                        : lang === 'ua'
                          ? 'Готовий список працівників і сум для відправки координатору'
                          : 'Готовый список сотрудников и сумм для отправки координатору агентства'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setReconcileOpen(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82] hover:bg-[#F3E8FF]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-4 overflow-y-auto p-6">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                      {lang === 'pl' ? 'Agencja' : lang === 'ua' ? 'Агентство' : 'Агентство'}
                    </label>
                    <select
                      value={reconcileAgency}
                      onChange={(e) => setReconcileAgency(e.target.value)}
                      className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 text-xs font-bold text-[#2E1065] focus:border-[#9333EA] focus:outline-none"
                    >
                      <option value="">{t.allAgencies}</option>
                      {agencyOptions.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                      {lang === 'pl' ? 'Okres' : lang === 'ua' ? 'Період' : 'Период'}
                    </label>
                    <select
                      value={reconcileMonth}
                      onChange={(e) => setReconcileMonth(e.target.value)}
                      className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 font-mono text-xs font-bold text-[#2E1065] focus:border-[#9333EA] focus:outline-none"
                    >
                      <option value="">{t.allMonths}</option>
                      {monthOptions.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                      {lang === 'pl'
                        ? 'Język tekstu'
                        : lang === 'ua'
                          ? 'Мова тексту'
                          : 'Язык текста'}
                    </label>
                    <div className="grid grid-cols-3 gap-1 rounded-xl border border-amber-900/20 bg-[#FAF0D7] p-1">
                      {(['ru', 'ua', 'pl'] as Language[]).map((code) => (
                        <button
                          key={code}
                          type="button"
                          onClick={() => setReconcileLang(code)}
                          className={`rounded-lg py-1.5 text-xs font-extrabold uppercase transition-colors ${
                            reconcileLang === code
                              ? 'bg-[#9333EA] text-white'
                              : 'text-[#5B3E82] hover:bg-[#F3E8FF]'
                          }`}
                        >
                          {code}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-900/15 bg-[#EFE1B8]/70 px-3.5 py-2.5 text-xs">
                  <label className="inline-flex cursor-pointer items-center gap-2 font-bold text-[#2E1065]">
                    <input
                      type="checkbox"
                      checked={reconcileOnlyUnpaid}
                      onChange={(e) => setReconcileOnlyUnpaid(e.target.checked)}
                      className="h-4 w-4 accent-[#9333EA]"
                    />
                    <span>
                      {lang === 'pl'
                        ? 'Tylko nieopłacone pozycje'
                        : lang === 'ua'
                          ? 'Тільки неоплачені позиції'
                          : 'Только неоплаченные позиции'}
                    </span>
                  </label>

                  <span className="font-mono font-extrabold text-[#6B21A8] tabular-nums">
                    {reconcileItems.length} {t.peopleCount} ·{' '}
                    {sumByCurrency(reconcileItems)
                      .map((r) => formatMoney(r.total, r.currency))
                      .join(' + ')}
                  </span>
                </div>

                <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-2xl border border-amber-900/20 bg-[#FFF8E6] p-4 font-sans text-xs leading-relaxed text-[#2E1065]">
                  {reconcileStatementText}
                </pre>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-amber-900/15 bg-[#EFE1B8]/90 px-6 py-4">
                <div className="text-[11px] font-semibold text-[#5B3E82]">
                  {reconcileMatchedAgency?.phone ? (
                    <span>
                      📞 {reconcileMatchedAgency.coordinatorName || reconcileMatchedAgency.name}:{' '}
                      <strong className="font-mono">{reconcileMatchedAgency.phone}</strong>
                    </span>
                  ) : (
                    <span>
                      {lang === 'pl'
                        ? 'Możesz zapisać telefon koordynatora w zakładce Agencje'
                        : lang === 'ua'
                          ? 'Телефон координатора можна зберегти у вкладці «Агентства»'
                          : 'Телефон координатора можно сохранить во вкладке «Агентства»'}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyReconcile}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#2E1065] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#4C1D95]"
                  >
                    {reconcileCopied ? (
                      <Check className="h-4 w-4 text-emerald-300" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                    <span>
                      {lang === 'pl'
                        ? 'Kopiuj zestawienie'
                        : lang === 'ua'
                          ? 'Копіювати акт'
                          : 'Копировать акт'}
                    </span>
                  </button>

                  <a
                    href={
                      reconcileMatchedAgency?.phone
                        ? `${buildWhatsAppLink(reconcileMatchedAgency.phone)}?text=${encodeURIComponent(reconcileStatementText)}`
                        : `https://wa.me/?text=${encodeURIComponent(reconcileStatementText)}`
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#166534] px-4 py-2 text-xs font-extrabold text-white hover:opacity-90"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>WhatsApp</span>
                  </a>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
