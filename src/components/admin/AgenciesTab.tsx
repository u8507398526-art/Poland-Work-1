import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  Edit3,
  Factory,
  FileSpreadsheet,
  Link2,
  Loader2,
  Lock,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  Trash2,
  Upload,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  auth,
  clearGoogleSheetsAccessToken,
  getGoogleSheetsAccessToken,
  getGoogleSheetsTokenEmail,
  requestGoogleSheetsAccessToken,
} from '../../firebase';
import {
  extractGoogleSpreadsheetTarget,
  fetchGoogleSpreadsheetTabs,
  GoogleSheetsReadError,
} from '../../services/googleSheetsService';
import { GoogleConnectButton } from '../GoogleConnectButton';
import { GOOGLE_SHEET_URL_STORAGE_KEY } from './VacancyBulkImportModal';
import {
  CandidatePayout,
  Language,
  PartnerAgency,
  PayoutCurrency,
  VacancyPrivateNote,
} from '../../types';
import {
  buildTelegramLink,
  buildWhatsAppLink,
  sanitizePhoneE164,
} from '../../services/telegramService';
import readXlsxFile from 'read-excel-file/browser';
import {
  buildCandidateDocsMessage,
  buildTelegramShareLink,
  buildViberShareLink,
  buildWhatsAppTextLink,
  CATALOG_COMPANY_PRESETS,
  DEFAULT_CHECKLIST_PLACEHOLDER,
  extractCompanyFromNote,
  findMatchingAgency,
  isLikelyVacanciesSheet,
  isLikelyVacanciesText,
  parseHandoverImportText,
  parseHandoverMatrix,
  ParsedHandoverEntry,
  pickBestHandoverSheetIndex,
} from '../../utils/handoverTemplates';

interface HandoverSheet {
  name: string;
  matrix: string[][];
  isVacancySheet: boolean;
}

interface AgenciesTabProps {
  lang: Language;
  agencies: PartnerAgency[];
  payouts: CandidatePayout[];
  vacancyNotes?: Record<string, VacancyPrivateNote>;
  handoverIntro?: string;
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
  vacancyNotes = {},
  handoverIntro,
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
  const [copiedAgencyId, setCopiedAgencyId] = useState<string | null>(null);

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
  const [draftChecklist, setDraftChecklist] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Bulk handover import modal ("Передача кандидатов" Excel .xlsx / CSV / paste)
  const [importOpen, setImportOpen] = useState(false);
  const [importRawText, setImportRawText] = useState('');
  const [importSheets, setImportSheets] = useState<HandoverSheet[]>([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [importFileName, setImportFileName] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [googleSheetUrl, setGoogleSheetUrl] = useState<string>(() => {
    try {
      return (window.localStorage.getItem(GOOGLE_SHEET_URL_STORAGE_KEY) || '').trim();
    } catch {
      return '';
    }
  });
  const [syncingGoogleSheet, setSyncingGoogleSheet] = useState(false);
  const [needsGoogleReauth, setNeedsGoogleReauth] = useState(false);

  const isSelectedSheetVacancies = useMemo(() => {
    if (importSheets.length > 0) {
      const sheet = importSheets[activeSheetIdx] || importSheets[0];
      return Boolean(sheet?.isVacancySheet);
    }
    return isLikelyVacanciesText(importRawText);
  }, [importSheets, activeSheetIdx, importRawText]);

  const parsedImportEntries = useMemo<ParsedHandoverEntry[]>(() => {
    if (isSelectedSheetVacancies) return [];
    if (importSheets.length > 0) {
      const sheet = importSheets[activeSheetIdx] || importSheets[0];
      return sheet ? parseHandoverMatrix(sheet.matrix) : [];
    }
    return parseHandoverImportText(importRawText);
  }, [importSheets, activeSheetIdx, importRawText, isSelectedSheetVacancies]);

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

  // Always-visible quick-access list of all companies (Компания 1..31 + any companies found in vacancyNotes)
  const quickCompanies = useMemo(() => {
    const seen = new Map<string, string>();
    const addName = (raw: string) => {
      const clean = raw.trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.set(key, clean);
      }
    };

    CATALOG_COMPANY_PRESETS.forEach((preset) => addName(preset));
    Object.values(vacancyNotes).forEach((note) => {
      const extracted = extractCompanyFromNote(note);
      if (extracted) addName(extracted);
    });

    return Array.from(seen.values())
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      .map((name) => {
        const exact = agencies.find(
          (a) => a.name.trim().toLowerCase() === name.toLowerCase()
        );
        return {
          name,
          existingAgency: exact || null,
          hasChecklist: Boolean(exact?.candidateChecklist?.trim()),
        };
      });
  }, [agencies, vacancyNotes]);

  // Count how many vacancies in CRM are linked to each agency
  const vacancyCountByAgencyId = useMemo(() => {
    const counts: Record<string, number> = {};
    Object.values(vacancyNotes).forEach((note) => {
      const label = extractCompanyFromNote(note) || note.factoryName || '';
      if (!label) return;
      const matched = findMatchingAgency(label, agencies);
      if (matched) {
        counts[matched.id] = (counts[matched.id] || 0) + 1;
      }
    });
    return counts;
  }, [agencies, vacancyNotes]);

  const filteredAgencies = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return agencies;
    return agencies.filter((a) =>
      [
        a.name,
        a.coordinatorName,
        a.phone,
        a.messenger,
        a.factories,
        a.notes,
        a.candidateChecklist || '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [agencies, search]);

  const copyChecklistText = async (agency: PartnerAgency) => {
    const text = buildCandidateDocsMessage({
      checklist: agency.candidateChecklist || '',
      customIntro: handoverIntro,
      lang,
    });
    if (!text) return;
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
    setCopiedAgencyId(agency.id);
    onShowToast(
      lang === 'pl'
        ? 'Skopiowano listę dokumentów!'
        : lang === 'ua'
          ? 'Список документів скопійовано!'
          : 'Список документов скопирован!'
    );
    window.setTimeout(() => setCopiedAgencyId((prev) => (prev === agency.id ? null : prev)), 2000);
  };

  const openCreateModal = (prefill?: {
    name?: string;
    amount?: number;
    currency?: PayoutCurrency;
    termDays?: number;
    factories?: string;
    candidateChecklist?: string;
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
    setDraftChecklist(prefill?.candidateChecklist || '');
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
    setDraftChecklist(agency.candidateChecklist || '');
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
      candidateChecklist: draftChecklist.trim(),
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

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    setImportFileName(file.name);
    const lowerName = file.name.toLowerCase();

    try {
      if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xlsm')) {
        const rawSheets = await readXlsxFile(file);
        const converted: HandoverSheet[] = [];
        for (const s of rawSheets) {
          const rawData = Array.isArray(s.data) ? (s.data as unknown[][]) : [];
          const matrix = rawData
            .map((row) =>
              (Array.isArray(row) ? row : []).map((cell) => {
                if (cell === null || cell === undefined) return '';
                if (cell instanceof Date) return cell.toISOString().slice(0, 10);
                return String(cell).trim();
              })
            )
            .filter((row) => row.some((c) => c.length > 0));
          if (matrix.length > 0) {
            const name = s.sheet || `Лист ${converted.length + 1}`;
            converted.push({
              name,
              matrix,
              isVacancySheet: isLikelyVacanciesSheet(matrix, name),
            });
          }
        }
        if (converted.length === 0) {
          setImportError(
            lang === 'pl'
              ? 'Nie znaleziono danych w pliku Excel.'
              : lang === 'ua'
                ? 'У файлі Excel не знайдено даних.'
                : 'В файле Excel не найдено данных.'
          );
          return;
        }
        const bestIdx = pickBestHandoverSheetIndex(converted);
        setImportSheets(converted);
        setActiveSheetIdx(bestIdx);
        setImportRawText('');
      } else {
        const text = await file.text();
        setImportSheets([]);
        setActiveSheetIdx(0);
        setImportRawText(text);
      }
    } catch (err) {
      console.error('Excel/CSV import failed:', err);
      setImportError(
        lang === 'pl'
          ? 'Nie udało się odczytać pliku. Pobierz plik z Google Sheets jako Microsoft Excel (.xlsx) albo skopiuj i wklej zakładkę poniżej.'
          : lang === 'ua'
            ? 'Не вдалося прочитати файл. Завантажте файл із Google Таблиці як Microsoft Excel (.xlsx) або скопіюйте вкладку «Передача кандидатів» нижче.'
            : 'Не удалось прочитать файл. Скачайте таблицу как Microsoft Excel (.xlsx) или скопируйте вкладку «Передача кандидатов» (Ctrl+C → Ctrl+V) в поле ниже.'
      );
    }
  };

  const handleLoadHandoverFromGoogleSheet = async (forceConsent = false) => {
    const targetUrl = googleSheetUrl.trim();
    if (!targetUrl) {
      setImportError(
        lang === 'pl'
          ? 'Wklej link do Arkusza Google (https://docs.google.com/spreadsheets/d/...).'
          : lang === 'ua'
            ? 'Вставте посилання на Google Таблицю (https://docs.google.com/spreadsheets/d/...).'
            : 'Вставьте ссылку на Google Таблицу (https://docs.google.com/spreadsheets/d/...).'
      );
      return;
    }

    const target = extractGoogleSpreadsheetTarget(targetUrl);
    if (!target) {
      setImportError(
        lang === 'pl'
          ? 'Link musi zaczynać się od https://docs.google.com/spreadsheets/d/...'
          : lang === 'ua'
            ? 'Посилання має починатися з https://docs.google.com/spreadsheets/d/...'
            : 'Ссылка должна начинаться с https://docs.google.com/spreadsheets/d/...'
      );
      return;
    }

    setSyncingGoogleSheet(true);
    setImportError(null);
    setNeedsGoogleReauth(false);

    try {
      let accessToken = forceConsent ? null : getGoogleSheetsAccessToken();
      let connectedEmail = getGoogleSheetsTokenEmail() || auth.currentUser?.email || null;

      if (!accessToken) {
        const authRes = await requestGoogleSheetsAccessToken({ forceConsent });
        accessToken = authRes.accessToken;
        connectedEmail = authRes.email || auth.currentUser?.email || null;
      }

      const sheetData = await fetchGoogleSpreadsheetTabs(
        targetUrl,
        accessToken,
        lang,
        connectedEmail
      );

      const converted: HandoverSheet[] = sheetData.tabs
        .filter((tab) => tab.matrix.length > 0)
        .map((tab) => ({
          name: tab.name,
          matrix: tab.matrix,
          isVacancySheet: isLikelyVacanciesSheet(tab.matrix, tab.name),
        }));

      if (converted.length === 0) {
        setImportError(
          lang === 'pl'
            ? 'Nie znaleziono danych w Arkuszu Google.'
            : lang === 'ua'
              ? 'У Google Таблиці не знайдено даних.'
              : 'В Google Таблице не найдено данных.'
        );
        return;
      }

      try {
        window.localStorage.setItem(GOOGLE_SHEET_URL_STORAGE_KEY, targetUrl);
      } catch {
        // ignore storage errors
      }

      const bestIdx = pickBestHandoverSheetIndex(converted);
      setImportFileName(`${sheetData.title} (Google Sheets)`);
      setImportSheets(converted);
      setActiveSheetIdx(bestIdx);
      setImportRawText('');
      onShowToast(
        lang === 'pl'
          ? `Pobrano zakładki z Google Sheets (${converted.length})`
          : lang === 'ua'
            ? `Завантажено вкладки з Google Таблиці (${converted.length})`
            : `Загружены листы из Google Таблицы (${converted.length})`
      );
    } catch (err) {
      if (err instanceof GoogleSheetsReadError) {
        if (err.code === 'AUTH_REQUIRED') {
          clearGoogleSheetsAccessToken();
          setNeedsGoogleReauth(true);
        } else if (err.code === 'FORBIDDEN') {
          setNeedsGoogleReauth(true);
        }
        setImportError(err.message);
      } else {
        const msg = err instanceof Error ? err.message : String(err || '');
        const lower = msg.toLowerCase();
        if (lower.includes('popup-closed-by-user') || lower.includes('cancelled-popup-request')) {
          setImportError(
            lang === 'pl'
              ? 'Okno logowania Google zostało zamknięte. Spróbuj ponownie.'
              : lang === 'ua'
                ? 'Вікно входу Google було закрито. Спробуйте ще раз.'
                : 'Окно входа Google было закрыто. Попробуйте ещё раз.'
          );
        } else {
          setImportError(
            msg ||
              (lang === 'pl'
                ? 'Nie udało się pobrać Google Sheets.'
                : lang === 'ua'
                  ? 'Не вдалося завантажити Google Таблицю.'
                  : 'Не удалось загрузить Google Таблицу.')
          );
        }
      }
    } finally {
      setSyncingGoogleSheet(false);
    }
  };

  const resetImportModal = () => {
    setImportRawText('');
    setImportSheets([]);
    setActiveSheetIdx(0);
    setImportFileName('');
    setImportError(null);
    setNeedsGoogleReauth(false);
  };

  const handleApplyHandoverImport = async () => {
    if (parsedImportEntries.length === 0) return;
    setImporting(true);
    try {
      const nowIso = new Date().toISOString();
      let idx = 0;
      for (const entry of parsedImportEntries) {
        const existing = agencies.find(
          (a) => a.name.trim().toLowerCase() === entry.name.trim().toLowerCase()
        );
        const payload: PartnerAgency = existing
          ? {
              ...existing,
              candidateChecklist: entry.checklist,
              updatedAt: nowIso,
            }
          : {
              id: `ag-${Date.now()}-${idx}`,
              name: entry.name,
              coordinatorName: '',
              phone: '',
              messenger: '',
              defaultAmount: 0,
              defaultCurrency: 'PLN',
              defaultPaymentTermDays: 14,
              factories: '',
              notes: '',
              candidateChecklist: entry.checklist,
              createdAt: nowIso,
              updatedAt: nowIso,
            };
        idx++;
        await onSaveAgency(payload);
      }
      setImportOpen(false);
      resetImportModal();
      onShowToast(
        lang === 'pl'
          ? `Zapisano ankiety dla ${parsedImportEntries.length} firm!`
          : lang === 'ua'
            ? `Збережено анкети для ${parsedImportEntries.length} компаній!`
            : `Сохранены списки документов для ${parsedImportEntries.length} компаний!`
      );
    } finally {
      setImporting(false);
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

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-emerald-500/80 bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-emerald-700 whitespace-nowrap"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>
              {lang === 'pl'
                ? 'Wgraj Excel (.xlsx / CSV) — Przekazanie'
                : lang === 'ua'
                  ? 'Завантажити Excel (.xlsx / CSV) — Передача'
                  : 'Загрузить Excel (.xlsx / CSV) — Передача'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => openCreateModal()}
            className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-4 py-2 text-xs font-bold text-white shadow-sm shadow-purple-500/25 hover:from-[#7E22CE] hover:to-[#9333EA] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>{t.addAgency}</span>
          </button>
        </div>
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

      {/* Always-visible quick-access panel for companies (Компания 1, 2, 5, 25...) + Excel upload */}
      <div className="glass-panel space-y-2.5 rounded-2xl border border-amber-500/50 bg-[#FAF0D7]/85 px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#2E1065]">
            <ClipboardList className="h-4 w-4 text-[#9333EA]" />
            <span>
              {lang === 'pl'
                ? 'Szybki dostęp — Firmy z tabeli (kliknij firmę, aby wpisać lub zmienić listę dokumentów):'
                : lang === 'ua'
                  ? 'Швидкий доступ — Компанії з таблиці (натисніть, щоб вказати або змінити список документів):'
                  : 'Быстрый доступ — Компании из таблицы (нажмите на любую, чтобы указать или изменить анкету документов):'}
            </span>
          </span>
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/60 bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-emerald-900 hover:bg-emerald-100"
          >
            <Upload className="h-3 w-3" />
            <span>
              {lang === 'pl'
                ? 'Wgraj wszystkie z Excela (.xlsx)'
                : lang === 'ua'
                  ? 'Завантажити всі з Excel (.xlsx)'
                  : 'Загрузить все сразу из Excel (.xlsx)'}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {quickCompanies.map((item) => (
            <button
              key={item.name}
              type="button"
              onClick={() =>
                item.existingAgency
                  ? openEditModal(item.existingAgency)
                  : openCreateModal({
                      name: item.name,
                      amount: 0,
                      termDays: 14,
                    })
              }
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-bold transition-colors ${
                item.hasChecklist
                  ? 'border-emerald-500/80 bg-emerald-50 text-emerald-950 hover:bg-emerald-100'
                  : item.existingAgency
                    ? 'border-purple-400 bg-[#F3E8FF] text-[#6B21A8] hover:bg-[#E9D5FF]'
                    : 'border-purple-300/80 bg-white/95 text-[#2E1065] hover:border-[#9333EA] hover:bg-[#9333EA] hover:text-white'
              }`}
            >
              {item.hasChecklist ? (
                <Check className="h-3 w-3 text-emerald-700" />
              ) : (
                <Plus className="h-3 w-3" />
              )}
              <span>{item.name}</span>
            </button>
          ))}
        </div>
      </div>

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
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-extrabold text-[#2E1065]">{agency.name}</h3>
                        {(vacancyCountByAgencyId[agency.id] || 0) > 0 && (
                          <span className="rounded-md border border-purple-300 bg-[#F3E8FF] px-2 py-0.5 text-[11px] font-extrabold text-[#6B21A8]">
                            {lang === 'pl'
                              ? `Ofert: ${vacancyCountByAgencyId[agency.id]}`
                              : lang === 'ua'
                                ? `Вакансій: ${vacancyCountByAgencyId[agency.id]}`
                                : `Вакансий: ${vacancyCountByAgencyId[agency.id]}`}
                          </span>
                        )}
                      </div>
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

                  {/* Candidate Handover Checklist ("Передача кандидатов") */}
                  {agency.candidateChecklist?.trim() ? (
                    (() => {
                      const shareText = buildCandidateDocsMessage({
                        checklist: agency.candidateChecklist || '',
                        customIntro: handoverIntro,
                        lang,
                      });
                      return (
                        <div className="space-y-2 rounded-xl border border-purple-300/90 bg-[#F3E8FF]/70 p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#6B21A8]">
                              <ClipboardList className="h-3.5 w-3.5" />
                              <span>
                                {lang === 'pl'
                                  ? 'Dokumenty / Ankieta dla kandydata'
                                  : lang === 'ua'
                                    ? 'Передача кандидатів — документи / анкета'
                                    : 'Передача кандидатов — документы / анкета'}
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => openEditModal(agency)}
                              className="text-[11px] font-bold text-[#7E22CE] underline-offset-2 hover:underline"
                            >
                              {t.edit}
                            </button>
                          </div>

                          <div className="max-h-32 overflow-y-auto rounded-lg border border-purple-200/80 bg-[#FFF8E6]/90 px-2.5 py-2 text-xs leading-relaxed whitespace-pre-line text-[#2E1065]">
                            {agency.candidateChecklist}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => copyChecklistText(agency)}
                              className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-[#2E1065] px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-[#4C1D95]"
                            >
                              {copiedAgencyId === agency.id ? (
                                <Check className="h-3 w-3 text-emerald-300" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                              <span>
                                {lang === 'pl'
                                  ? 'Kopiuj'
                                  : lang === 'ua'
                                    ? 'Скопіювати'
                                    : 'Скопировать'}
                              </span>
                            </button>
                            <a
                              href={buildWhatsAppTextLink(undefined, shareText)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-[#166534] px-2.5 py-1 text-[11px] font-bold text-white hover:opacity-90"
                            >
                              <MessageCircle className="h-3 w-3" />
                              <span>WhatsApp</span>
                            </a>
                            <a
                              href={buildViberShareLink(shareText)}
                              className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-[#9333EA] px-2.5 py-1 text-[11px] font-bold text-white hover:opacity-90"
                            >
                              <MessageCircle className="h-3 w-3" />
                              <span>Viber</span>
                            </a>
                            <a
                              href={buildTelegramShareLink(shareText)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-[#7E22CE] px-2.5 py-1 text-[11px] font-bold text-white hover:opacity-90"
                            >
                              <Send className="h-3 w-3" />
                              <span>Telegram</span>
                            </a>
                          </div>
                        </div>
                      );
                    })()
                  ) : (
                    <button
                      type="button"
                      onClick={() => openEditModal(agency)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-purple-400/80 bg-[#F3E8FF]/45 px-3 py-2 text-xs font-bold text-[#6B21A8] transition-colors hover:border-[#9333EA] hover:bg-[#F3E8FF]"
                    >
                      <ClipboardList className="h-3.5 w-3.5" />
                      <span>
                        {lang === 'pl'
                          ? '+ Dodaj listę dokumentów / ankietę dla tej firmy'
                          : lang === 'ua'
                            ? '+ Додати список документів / анкету для цієї компанії'
                            : '+ Добавить список документов / анкету (Передача кандидатов)'}
                      </span>
                    </button>
                  )}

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

                  {/* Candidate Handover Documents / Questionnaire Checklist */}
                  <div className="space-y-2 rounded-2xl border border-purple-400/75 bg-[#F3E8FF]/80 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#2E1065]">
                        <ClipboardList className="h-4 w-4 text-[#7E22CE]" />
                        <span>
                          {lang === 'pl'
                            ? 'Przekazanie kandydatów — jakie dokumenty i dane potrzebne'
                            : lang === 'ua'
                              ? 'Передача кандидатів — які документи й дані потрібні від людини'
                              : 'Передача кандидатов — какие документы и анкета нужны от человека'}
                        </span>
                      </label>
                      <span className="font-mono text-[10px] font-bold text-[#6B4C8A]">
                        {draftChecklist.length}/4000
                      </span>
                    </div>
                    <p className="text-[11px] font-medium text-[#5B3E82]">
                      {lang === 'pl'
                        ? 'Ten tekst będziesz mogła 1 kliknięciem skopiować i wysłać kandydatowi na WhatsApp / Viber bezpośrednio z każdej oferty tej firmy.'
                        : lang === 'ua'
                          ? 'Цей список можна буде в 1 клік скопіювати й відправити кандидату на WhatsApp / Viber прямо з картки будь-якої вакансії цієї компанії.'
                          : 'Этот список можно будет в 1 клик скопировать и отправить кандидату в WhatsApp / Viber прямо из карточки любой вакансии этой компании.'}
                    </p>
                    <textarea
                      rows={6}
                      maxLength={4000}
                      value={draftChecklist}
                      onChange={(e) => setDraftChecklist(e.target.value)}
                      placeholder={DEFAULT_CHECKLIST_PLACEHOLDER[lang]}
                      className="w-full rounded-xl border border-purple-300 bg-[#FFF8E6] px-3 py-2.5 text-xs leading-relaxed text-[#2E1065] placeholder:text-[#8E73B0] focus:border-[#9333EA] focus:outline-none"
                    />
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

      {/* Bulk Import Modal for "Передача кандидатов" (CSV or Copy-Paste from Excel/Google Sheets) */}
      <AnimatePresence>
        {importOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setImportOpen(false)}
              className="fixed inset-0 bg-[#2E1065]/45 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 14 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="glass-panel-strong relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl"
            >
              <div className="flex items-center justify-between border-b border-amber-900/15 px-6 py-4">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="h-5 w-5 text-[#9333EA]" />
                  <h2 className="text-base font-extrabold text-[#2E1065] sm:text-lg">
                    {lang === 'pl'
                      ? 'Importuj zakładkę „Przekazanie kandydatów”'
                      : lang === 'ua'
                        ? 'Завантажити вкладку «Передача кандидатів»'
                        : 'Загрузить вкладку «Передача кандидатов»'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82] hover:bg-[#F3E8FF]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-4 overflow-y-auto p-6">
                <div className="rounded-2xl border border-purple-300/80 bg-[#F3E8FF]/70 p-3.5 text-xs leading-relaxed text-[#3B1F60]">
                  <p className="font-bold text-[#2E1065]">
                    {lang === 'pl'
                      ? '2 proste sposoby:'
                      : lang === 'ua'
                        ? '2 простих способи завантажити анкети всіх компаній одразу:'
                        : '2 простых способа загрузить анкеты всех компаний сразу:'}
                  </p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    <li>
                      {lang === 'pl'
                        ? 'Wgraj bezpośrednio swój plik Excel (.xlsx) lub CSV — program sam znajdzie zakładkę «Передача кандидатов».'
                        : lang === 'ua'
                          ? 'Завантажте прямо ваш файл Excel (.xlsx) або CSV — програма сама знайде вкладку «Передача кандидатів».'
                          : 'Загрузите прямо ваш файл Excel (.xlsx) или CSV кнопкой ниже — система сама покажет все листы и найдёт «Передача кандидатов».'}
                    </li>
                    <li>
                      {lang === 'pl'
                        ? 'Albo zaznacz tabelę w Excelu / Google Sheets (Ctrl+C) i wklej w pole poniżej (Ctrl+V).'
                        : lang === 'ua'
                          ? 'Або виділіть таблицю в Excel / Google Таблиці (Ctrl+C) і вставте в поле нижче (Ctrl+V).'
                          : 'Или просто скопируйте таблицу из Excel / Google Таблицы (Ctrl+C) и вставьте в поле ниже (Ctrl+V).'}
                    </li>
                  </ul>
                </div>

                {/* Direct Google Sheets Link Loader (works for private "View only" sheets too) */}
                <div className="space-y-2.5 rounded-2xl border-2 border-emerald-400/70 bg-emerald-50/80 p-3.5">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-950">
                    <Link2 className="h-4 w-4 text-emerald-700" />
                    <span>
                      {lang === 'pl'
                        ? 'Pobierz zakładkę „Передача кандидатов” prosto z Google Sheets'
                        : lang === 'ua'
                          ? 'Завантажити вкладку «Передача кандидатів» прямо з Google Таблиці'
                          : 'Загрузить вкладку «Передача кандидатов» прямо из Google Таблицы'}
                    </span>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="url"
                      value={googleSheetUrl}
                      disabled={syncingGoogleSheet}
                      onChange={(e) => setGoogleSheetUrl(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleLoadHandoverFromGoogleSheet(false);
                        }
                      }}
                      placeholder="https://docs.google.com/spreadsheets/d/..."
                      className="min-h-[40px] flex-1 rounded-xl border border-emerald-500/45 bg-white px-3 py-2 text-xs font-semibold text-[#2E1065] placeholder:text-[#8E73A8] focus:border-emerald-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={syncingGoogleSheet || !googleSheetUrl.trim()}
                      onClick={() => void handleLoadHandoverFromGoogleSheet(false)}
                      className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap"
                    >
                      {syncingGoogleSheet ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <RefreshCw className="h-4 w-4" />
                      )}
                      <span>
                        {lang === 'pl'
                          ? 'Pobierz z Google'
                          : lang === 'ua'
                            ? 'Завантажити з Google'
                            : 'Загрузить из Google'}
                      </span>
                    </button>
                  </div>
                </div>

                {importError && (
                  <div className="space-y-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700">
                    <div>{importError}</div>
                    {needsGoogleReauth && (
                      <GoogleConnectButton
                        loading={syncingGoogleSheet}
                        onClick={() => void handleLoadHandoverFromGoogleSheet(true)}
                        label={
                          lang === 'pl'
                            ? 'Połącz Google Sheets i pobierz ponownie'
                            : lang === 'ua'
                              ? 'Підключити Google Таблиці та повторити'
                              : 'Подключить Google Таблицы и повторить'
                        }
                      />
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-emerald-700">
                    <Upload className="h-4 w-4" />
                    <span>
                      {lang === 'pl'
                        ? 'Wybierz plik Excel (.xlsx / CSV)'
                        : lang === 'ua'
                          ? 'Вибрати файл Excel (.xlsx / CSV)'
                          : 'Выбрать файл Excel (.xlsx / CSV)'}
                    </span>
                    <input
                      type="file"
                      accept=".xlsx,.xlsm,.csv,.tsv,.txt"
                      onChange={(e) => void handleImportFileChange(e)}
                      className="hidden"
                    />
                  </label>
                  {importFileName && (
                    <span className="rounded-lg border border-purple-300 bg-[#F3E8FF] px-2.5 py-1 text-xs font-bold text-[#6B21A8]">
                      📄 {importFileName}
                    </span>
                  )}
                  {(importRawText || importSheets.length > 0) && (
                    <button
                      type="button"
                      onClick={resetImportModal}
                      className="rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 text-xs font-bold text-[#5B3E82]"
                    >
                      {lang === 'pl' ? 'Wyczyść' : lang === 'ua' ? 'Очистити' : 'Очистить'}
                    </button>
                  )}
                </div>

                {/* Sheet Switcher when an Excel (.xlsx) workbook with multiple tabs is uploaded */}
                {importSheets.length > 0 && (
                  <div className="space-y-1.5 rounded-2xl border border-emerald-400/70 bg-emerald-50/75 p-3">
                    <div className="text-xs font-extrabold text-emerald-950">
                      {lang === 'pl'
                        ? 'Wybierz zakładkę «Передача кандидатов» z pliku Excel:'
                        : lang === 'ua'
                          ? 'Виберіть вкладку «Передача кандидатів» із файлу Excel:'
                          : 'Выберите лист «Передача кандидатов» из вашего файла Excel:'}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {importSheets.map((s, idx) => {
                        const active = idx === activeSheetIdx;
                        const foundCount = s.isVacancySheet
                          ? 0
                          : parseHandoverMatrix(s.matrix).length;
                        return (
                          <button
                            key={`${s.name}-${idx}`}
                            type="button"
                            onClick={() => setActiveSheetIdx(idx)}
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                              active
                                ? s.isVacancySheet
                                  ? 'border-amber-600 bg-amber-600 text-white'
                                  : 'border-emerald-700 bg-emerald-700 text-white'
                                : s.isVacancySheet
                                  ? 'border-amber-300 bg-amber-50/90 text-amber-900 opacity-75 hover:opacity-100'
                                  : 'border-emerald-300 bg-white text-emerald-950 hover:border-emerald-600'
                            }`}
                          >
                            <span>{s.name}</span>
                            {s.isVacancySheet ? (
                              <span
                                className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                                  active
                                    ? 'bg-white/20 text-white'
                                    : 'bg-amber-200/80 text-amber-950'
                                }`}
                              >
                                вакансии
                              </span>
                            ) : foundCount > 0 ? (
                              <span
                                className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${
                                  active
                                    ? 'bg-white/20 text-white'
                                    : 'bg-emerald-100 text-emerald-900'
                                }`}
                              >
                                {foundCount}
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Clear Guard Warning when user accidentally uploaded a Vacancies sheet (.csv or #Польша tab) */}
                {isSelectedSheetVacancies && (
                  <div className="space-y-2 rounded-2xl border border-rose-400/80 bg-rose-50 p-4 text-xs leading-relaxed text-rose-950">
                    <div className="font-extrabold text-rose-800">
                      ⚠️{' '}
                      {lang === 'pl'
                        ? 'To jest arkusz z ofertami pracy (np. #Польша), a NIE zakładka «Передача кандидатов»!'
                        : lang === 'ua'
                          ? 'Це лист із вакансіями (напр. #Польша, швея тощо), а НЕ лист «Передача кандидатів»!'
                          : 'Вы загрузили лист с вакансиями (где «Швея», ставки, жильё), а НЕ лист «Передача кандидатов»!'}
                    </div>
                    <p className="whitespace-pre-line font-medium text-rose-900">
                      {importSheets.length > 1
                        ? lang === 'pl'
                          ? 'Kliknij powyżej zakładkę «Передача кандидатов» z Twojego pliku Excel.'
                          : lang === 'ua'
                            ? 'Натисніть вище кнопку з вкладкою «Передача кандидатів» із вашого файлу Excel.'
                            : 'Нажмите выше на кнопку с листом «Передача кандидатов» из вашего файла Excel.'
                        : lang === 'pl'
                          ? 'Plik CSV zapisuje tylko jedną aktywną zakładkę. Pobierz plik z Excel / Google Sheets jako Microsoft Excel (.xlsx) — wtedy pojawią się wszystkie zakładki — albo przejdź na zakładkę «Передача кандидатов» i pobierz CSV z niej.'
                          : lang === 'ua'
                            ? 'Файл CSV зберігає лише один лист (у вас зберігся лист із вакансіями). Завантажте весь файл у форматі Microsoft Excel (.xlsx) — тоді зʼявляться всі листи і лист «Передача кандидатів» вибереться автоматично — або відкрийте в Google Таблиці вкладку «Передача кандидатів» і скопіюйте її сюди.'
                            : 'Файл CSV сохраняет только один лист (у вас сохранился лист «#Польша» с вакансиями). Чтобы загрузить именно документы по компаниям:\n• Загрузите весь файл как Microsoft Excel (.xlsx) — тогда появятся все листы и лист «Передача кандидатов» откроется сам;\n• Или в Google Таблице / Excel сначала переключитесь на вкладку «Передача кандидатов», и уже потом скачайте CSV или скопируйте её (Ctrl+C → Ctrl+V) сюда.'}
                    </p>
                  </div>
                )}

                {importSheets.length === 0 && (
                  <textarea
                    rows={7}
                    value={importRawText}
                    onChange={(e) => {
                      setImportSheets([]);
                      setImportRawText(e.target.value);
                    }}
                    placeholder={`Или откройте вкладку «Передача кандидатов» в Excel / Google Таблице, скопируйте (Ctrl+C) и вставьте сюда (Ctrl+V):\n\nКомпания 1\nФИО, дата рождения, фото паспорта...\n\nКомпания 5\nФИО латиницей, PESEL, дата приезда...`}
                    className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3.5 py-2.5 text-xs leading-relaxed text-[#2E1065] placeholder:text-[#8E73B0] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                  />
                )}

                {parsedImportEntries.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-extrabold text-emerald-900">
                      ✅{' '}
                      {lang === 'pl'
                        ? `Rozpoznano firm: ${parsedImportEntries.length}`
                        : lang === 'ua'
                          ? `Розпізнано компаній: ${parsedImportEntries.length}`
                          : `Распознано компаний: ${parsedImportEntries.length}`}
                    </div>
                    <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                      {parsedImportEntries.map((entry, idx) => {
                        const exists = agencies.some(
                          (a) => a.name.trim().toLowerCase() === entry.name.trim().toLowerCase()
                        );
                        return (
                          <div
                            key={`${entry.name}-${idx}`}
                            className="rounded-xl border border-purple-200 bg-[#FFF8E6] p-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-extrabold text-[#2E1065]">
                                {entry.name}
                              </span>
                              <span
                                className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                  exists
                                    ? 'bg-purple-100 text-[#6B21A8]'
                                    : 'bg-emerald-100 text-emerald-900'
                                }`}
                              >
                                {exists ? 'Обновит анкету' : 'Создаст карточку'}
                              </span>
                            </div>
                            <p className="mt-1 line-clamp-2 text-[11px] whitespace-pre-line text-[#5B3E82]">
                              {entry.checklist}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-amber-900/15 bg-[#EFE1B8]/90 px-6 py-4">
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  className="min-h-[40px] rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-4 py-2 text-xs font-bold text-[#5B3E82]"
                >
                  {t.cancel}
                </button>
                <button
                  type="button"
                  disabled={importing || parsedImportEntries.length === 0}
                  onClick={handleApplyHandoverImport}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-5 py-2 text-xs font-bold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#9333EA] disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  <span>
                    {lang === 'pl'
                      ? `Zapisz (${parsedImportEntries.length})`
                      : lang === 'ua'
                        ? `Зберегти (${parsedImportEntries.length})`
                        : `Сохранить в базу (${parsedImportEntries.length})`}
                  </span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
