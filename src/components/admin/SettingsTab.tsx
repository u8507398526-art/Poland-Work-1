import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ClipboardList,
  Coins,
  Copy,
  Database,
  Download,
  Edit3,
  Link2,
  MessageSquareText,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import { pickLocalized, translations } from '../../i18n/translations';
import {
  AgencyContacts,
  AppDatabase,
  Category,
  City,
  CountryCode,
  Language,
  LocalizedText,
  RecruiterMessageTemplate,
  TelegramSettings,
} from '../../types';
import {
  EUROPEAN_COUNTRIES,
  getCityCountryCode,
  getCountryByCode,
  storageService,
} from '../../services/storageService';
import { sendTestTelegramMessage } from '../../services/telegramService';
import {
  buildDirectFormUrl,
  buildTrackingUrl,
  getPublicSiteBaseUrl,
  LEAD_CHANNELS,
  savePublicSiteBaseUrl,
} from '../../utils/leadSource';
import { getDefaultMessageTemplates } from '../../utils/messageTemplates';
import {
  buildCandidateDocsMessage,
  DEFAULT_HANDOVER_INTRO,
} from '../../utils/handoverTemplates';
import { CurrencyRates } from '../SalaryCalculatorAndFaq';

interface SettingsTabProps {
  lang: Language;
  db: AppDatabase;
  messageTemplates: RecruiterMessageTemplate[];
  handoverIntro: string;
  currencyRates: CurrencyRates;
  onSaveCurrencyRates: (rates: CurrencyRates) => void;
  onSaveContacts: (contacts: AgencyContacts) => void;
  onUpdateTelegram: (telegram: TelegramSettings) => void;
  onSaveMessageTemplates: (templates: RecruiterMessageTemplate[]) => Promise<void> | void;
  onSaveHandoverIntro: (intro: string) => Promise<void> | void;
  onSaveCities: (cities: City[]) => void;
  onSaveCategories: (categories: Category[]) => void;
  onImportDatabase: (newDb: AppDatabase) => void;
  onResetDemo: () => void;
  onPreviewDirectForm?: (countryCode?: CountryCode) => void;
  onShowToast: (msg: string) => void;
}

export function SettingsTab({
  lang,
  db,
  messageTemplates,
  handoverIntro,
  currencyRates,
  onSaveCurrencyRates,
  onSaveContacts,
  onUpdateTelegram,
  onSaveMessageTemplates,
  onSaveHandoverIntro,
  onSaveCities,
  onSaveCategories,
  onImportDatabase,
  onResetDemo,
  onPreviewDirectForm,
  onShowToast,
}: SettingsTabProps) {
  const dict = translations[lang];
  const st = dict.admin.settingsTab;
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Direct Agency Contacts state
  const [phone, setPhone] = useState(db.contacts.phone);
  const [tgHandle, setTgHandle] = useState(db.contacts.telegram);
  const [waNumber, setWaNumber] = useState(db.contacts.whatsapp);
  const [viberNumber, setViberNumber] = useState(db.contacts.viber);
  const [hoursRu, setHoursRu] = useState(db.contacts.workingHours.ru);
  const [hoursUa, setHoursUa] = useState(db.contacts.workingHours.ua);
  const [hoursPl, setHoursPl] = useState(db.contacts.workingHours.pl);

  // Telegram Bot settings state
  const [botToken, setBotToken] = useState(db.adminConfig.telegram.botToken);
  const [chatId, setChatId] = useState(db.adminConfig.telegram.chatId);
  const [tgEnabled, setTgEnabled] = useState(db.adminConfig.telegram.enabled);
  const [testingTg, setTestingTg] = useState(false);
  const [tgStatus, setTgStatus] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    setPhone(db.contacts.phone);
    setTgHandle(db.contacts.telegram);
    setWaNumber(db.contacts.whatsapp);
    setViberNumber(db.contacts.viber);
    setHoursRu(db.contacts.workingHours.ru);
    setHoursUa(db.contacts.workingHours.ua);
    setHoursPl(db.contacts.workingHours.pl);
  }, [db.contacts]);

  useEffect(() => {
    setBotToken(db.adminConfig.telegram.botToken);
    setChatId(db.adminConfig.telegram.chatId);
    setTgEnabled(db.adminConfig.telegram.enabled);
  }, [db.adminConfig.telegram]);

  // Calculator Currency Rates state
  const [eurRateInput, setEurRateInput] = useState(String(currencyRates.plnToEur));
  const [uahRateInput, setUahRateInput] = useState(String(currencyRates.plnToUah));
  const [fetchingNbp, setFetchingNbp] = useState(false);

  useEffect(() => {
    setEurRateInput(String(currencyRates.plnToEur));
    setUahRateInput(String(currencyRates.plnToUah));
  }, [currencyRates]);

  const handleSaveRates = (e: React.FormEvent) => {
    e.preventDefault();
    const eur = Number.parseFloat(eurRateInput.replace(',', '.'));
    const uah = Number.parseFloat(uahRateInput.replace(',', '.'));
    if (!Number.isFinite(eur) || eur <= 0 || !Number.isFinite(uah) || uah <= 0) return;
    onSaveCurrencyRates({
      plnToEur: Number(eur.toFixed(4)),
      plnToUah: Number(uah.toFixed(3)),
    });
    onShowToast(st.saved);
  };

  const handleFetchNbpRates = async () => {
    setFetchingNbp(true);
    try {
      const res = await fetch('https://api.nbp.pl/api/exchangerates/tables/a/?format=json');
      if (!res.ok) throw new Error('NBP request failed');
      const data = await res.json();
      const rates: Array<{ code: string; mid: number }> = data?.[0]?.rates || [];
      const eurMid = rates.find((r) => r.code === 'EUR')?.mid;
      const uahMid = rates.find((r) => r.code === 'UAH')?.mid;
      if (eurMid && uahMid) {
        const nextRates: CurrencyRates = {
          plnToEur: Number((1 / eurMid).toFixed(4)),
          plnToUah: Number((1 / uahMid).toFixed(3)),
        };
        setEurRateInput(String(nextRates.plnToEur));
        setUahRateInput(String(nextRates.plnToUah));
        onSaveCurrencyRates(nextRates);
        onShowToast(
          lang === 'pl'
            ? 'Kursy NBP zaktualizowane'
            : lang === 'ua'
              ? 'Курси НБП оновлено'
              : 'Курсы НБП обновлены'
        );
      }
    } catch {
      onShowToast(
        lang === 'pl'
          ? 'Nie udało się pobrać kursów NBP — wpisz ręcznie'
          : lang === 'ua'
            ? 'Не вдалося завантажити курс НБП — введіть вручну'
            : 'Не удалось загрузить курс НБП — введите вручную'
      );
    } finally {
      setFetchingNbp(false);
    }
  };

  // Cities & Categories forms
  const [cityListCountryFilter, setCityListCountryFilter] = useState<'' | CountryCode>('');
  const [newCityCountry, setNewCityCountry] = useState<CountryCode>('PL');
  const [newCity, setNewCity] = useState<LocalizedText>({ ru: '', ua: '', pl: '' });
  const [editingCityId, setEditingCityId] = useState<string | null>(null);
  const [editCityCountry, setEditCityCountry] = useState<CountryCode>('PL');
  const [editCityDraft, setEditCityDraft] = useState<LocalizedText>({ ru: '', ua: '', pl: '' });

  const [newCategory, setNewCategory] = useState<LocalizedText>({ ru: '', ua: '', pl: '' });
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editCategoryDraft, setEditCategoryDraft] = useState<LocalizedText>({
    ru: '',
    ua: '',
    pl: '',
  });

  // Demo reset inline confirmation
  const [confirmReset, setConfirmReset] = useState(false);

  // UTM / Tracking links generator state
  const [publicSiteUrl, setPublicSiteUrl] = useState<string>(() => getPublicSiteBaseUrl());
  const [utmOpenForm, setUtmOpenForm] = useState(true);
  const [utmCountry, setUtmCountry] = useState<'' | CountryCode>('');
  const [utmVacancyId, setUtmVacancyId] = useState('');
  const [utmRefName, setUtmRefName] = useState('');
  const [utmCustomChannel, setUtmCustomChannel] = useState('');
  const [copiedUtmCode, setCopiedUtmCode] = useState<string | null>(null);

  // Editable Message Templates state
  const [templatesDraft, setTemplatesDraft] = useState<RecruiterMessageTemplate[]>(messageTemplates);
  const [savingTemplates, setSavingTemplates] = useState(false);

  // Editable Candidate Handover Intro Text ("Передача кандидатов")
  const [handoverIntroDraft, setHandoverIntroDraft] = useState<string>(
    handoverIntro.trim() || DEFAULT_HANDOVER_INTRO[lang]
  );
  const [savingHandoverIntro, setSavingHandoverIntro] = useState(false);

  useEffect(() => {
    setTemplatesDraft(messageTemplates);
  }, [messageTemplates]);

  useEffect(() => {
    setHandoverIntroDraft(handoverIntro.trim() || DEFAULT_HANDOVER_INTRO[lang]);
  }, [handoverIntro, lang]);

  const handleSaveHandoverIntroClick = async () => {
    const cleaned = handoverIntroDraft.trim().slice(0, 1500);
    setSavingHandoverIntro(true);
    try {
      await onSaveHandoverIntro(cleaned);
    } finally {
      setSavingHandoverIntro(false);
    }
  };

  const handleResetHandoverIntro = () => {
    setHandoverIntroDraft(DEFAULT_HANDOVER_INTRO[lang]);
  };

  const handoverPreviewMessage = useMemo(
    () =>
      buildCandidateDocsMessage({
        checklist:
          lang === 'pl'
            ? '1. Imię i nazwisko (jak w paszporcie)\n2. Data urodzenia\n3. Obywatelstwo i dokument (PESEL / wiza / karta pobytu)'
            : lang === 'ua'
              ? '1. ПІБ (як у закордонному паспорті)\n2. Дата народження\n3. Громадянство та документ (PESEL / віза / карта побиту)'
              : '1. ФИО (как в загранпаспорте)\n2. Дата рождения\n3. Гражданство и документ (PESEL / виза / карта побыту)',
        customIntro: handoverIntroDraft,
        lang,
      }),
    [handoverIntroDraft, lang]
  );

  const resolvedPublicBase = useMemo(() => {
    const trimmed = publicSiteUrl.trim();
    if (!trimmed) return getPublicSiteBaseUrl();
    try {
      const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      return new URL(normalized).origin;
    } catch {
      return getPublicSiteBaseUrl();
    }
  }, [publicSiteUrl]);

  const handleCopyTrackingLink = async (code: string) => {
    const clean = code.trim();
    const url = buildTrackingUrl(
      clean,
      utmRefName.trim() || undefined,
      utmOpenForm ? undefined : utmVacancyId || undefined,
      {
        openForm: utmOpenForm,
        country: utmOpenForm && utmCountry ? utmCountry : undefined,
        baseUrl: resolvedPublicBase,
      }
    );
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
    const toastKey = clean || '__universal__';
    setCopiedUtmCode(toastKey);
    onShowToast(
      lang === 'pl'
        ? 'Link skopiowany'
        : lang === 'ua'
          ? 'Посилання скопійовано'
          : 'Ссылка скопирована'
    );
    window.setTimeout(() => setCopiedUtmCode((prev) => (prev === toastKey ? null : prev)), 2000);
  };

  const handleAddTemplate = () => {
    setTemplatesDraft((prev) => [
      ...prev,
      {
        id: `tpl-${Date.now()}`,
        title:
          lang === 'pl'
            ? 'Nowy szablon'
            : lang === 'ua'
              ? 'Новий шаблон'
              : 'Новый шаблон',
        body:
          lang === 'pl'
            ? 'Dzień dobry, {name}! '
            : lang === 'ua'
              ? 'Доброго дня, {name}! '
              : 'Здравствуйте, {name}! ',
      },
    ]);
  };

  const handleSaveTemplatesClick = async () => {
    const cleaned = templatesDraft
      .map((tpl) => ({
        id: tpl.id || `tpl-${Date.now()}`,
        title: tpl.title.trim().slice(0, 120),
        body: tpl.body.trim().slice(0, 2000),
      }))
      .filter((tpl) => tpl.title && tpl.body);
    setSavingTemplates(true);
    try {
      await onSaveMessageTemplates(cleaned);
      onShowToast(st.saved);
    } finally {
      setSavingTemplates(false);
    }
  };

  const handleSaveContactsForm = (e: React.FormEvent) => {
    e.preventDefault();
    const fallbackHours = hoursRu.trim() || hoursUa.trim() || hoursPl.trim();
    onSaveContacts({
      phone: phone.trim(),
      telegram: tgHandle.trim(),
      whatsapp: waNumber.trim(),
      viber: viberNumber.trim(),
      workingHours: {
        ru: hoursRu.trim() || fallbackHours,
        ua: hoursUa.trim() || fallbackHours,
        pl: hoursPl.trim() || fallbackHours,
      },
    });
    onShowToast(st.saved);
  };

  const handleSaveTelegram = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateTelegram({
      botToken: botToken.trim(),
      chatId: chatId.trim(),
      enabled: tgEnabled,
    });
    onShowToast(st.saved);
  };

  const handleTestTelegram = async () => {
    setTestingTg(true);
    setTgStatus(null);
    const res = await sendTestTelegramMessage(botToken, chatId);
    setTestingTg(false);
    if (res.ok) {
      setTgStatus({ ok: true, message: st.testSuccess });
    } else {
      setTgStatus({
        ok: false,
        message: `${st.testFailed} ${res.error ? `(${res.error})` : ''}`,
      });
    }
  };

  const handleAddCity = (e: React.FormEvent) => {
    e.preventDefault();
    const fallback = newCity.ru.trim() || newCity.ua.trim() || newCity.pl.trim();
    if (!fallback) return;
    const item: City = {
      id: `city-${newCityCountry.toLowerCase()}-${Date.now()}`,
      countryCode: newCityCountry,
      name: {
        ru: newCity.ru.trim() || fallback,
        ua: newCity.ua.trim() || fallback,
        pl: newCity.pl.trim() || fallback,
      },
    };
    onSaveCities([...db.cities, item]);
    setNewCity({ ru: '', ua: '', pl: '' });
    onShowToast(st.saved);
  };

  const handleSaveCityEdit = (id: string) => {
    const fallback = editCityDraft.ru.trim() || editCityDraft.ua.trim() || editCityDraft.pl.trim();
    if (!fallback) return;
    onSaveCities(
      db.cities.map((c) =>
        c.id === id
          ? {
              ...c,
              countryCode: editCityCountry,
              name: {
                ru: editCityDraft.ru.trim() || fallback,
                ua: editCityDraft.ua.trim() || fallback,
                pl: editCityDraft.pl.trim() || fallback,
              },
            }
          : c
      )
    );
    setEditingCityId(null);
    onShowToast(st.saved);
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const fallback = newCategory.ru.trim() || newCategory.ua.trim() || newCategory.pl.trim();
    if (!fallback) return;
    const item: Category = {
      id: `cat-${Date.now()}`,
      name: {
        ru: newCategory.ru.trim() || fallback,
        ua: newCategory.ua.trim() || fallback,
        pl: newCategory.pl.trim() || fallback,
      },
    };
    onSaveCategories([...db.categories, item]);
    setNewCategory({ ru: '', ua: '', pl: '' });
    onShowToast(st.saved);
  };

  const handleSaveCategoryEdit = (id: string) => {
    const fallback =
      editCategoryDraft.ru.trim() || editCategoryDraft.ua.trim() || editCategoryDraft.pl.trim();
    if (!fallback) return;
    onSaveCategories(
      db.categories.map((cat) =>
        cat.id === id
          ? {
              ...cat,
              name: {
                ru: editCategoryDraft.ru.trim() || fallback,
                ua: editCategoryDraft.ua.trim() || fallback,
                pl: editCategoryDraft.pl.trim() || fallback,
              },
            }
          : cat
      )
    );
    setEditingCategoryId(null);
    onShowToast(st.saved);
  };

  const handleExportJson = () => {
    const raw = storageService.exportBackupJson(db);
    const blob = new Blob([raw], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `helpwork_backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = storageService.parseBackupJson(String(reader.result || ''));
      if (parsed) {
        onImportDatabase(parsed);
        onShowToast(st.importSuccess);
      } else {
        onShowToast(st.importError);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const inputBase =
    'w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 px-3.5 py-2 text-sm font-medium text-[#2E1065] placeholder:text-[#6B4C8A]/85 focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none focus:ring-2 focus:ring-[#E9D5FF]';

  return (
    <div className="space-y-6">
      {/* Editable Candidate Handover Intro Message (Передача кандидатов) */}
      <section className="glass-panel rounded-3xl border-2 border-emerald-400/60 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-purple-200/80 pb-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <ClipboardList className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-[#2E1065]">
                {lang === 'pl'
                  ? 'Tekst wstępny przy wysyłaniu dokumentów kandydatowi'
                  : lang === 'ua'
                    ? 'Вступний текст при відправці документів / анкети кандидату'
                    : 'Вступительный текст при отправке документов / анкеты кандидату'}
              </h2>
              <p className="mt-0.5 text-xs text-[#6B4C8A]">
                {lang === 'pl'
                  ? 'Ten tekst automatycznie dodaje się na początku wiadomości przed listą dokumentów firmy (Компания 1, 2, 5...) w WhatsApp, Viber i Telegram.'
                  : lang === 'ua'
                    ? 'Цей текст автоматично додається на початку повідомлення перед списком документів компанії (Компания 1, 2, 5...) при відправці у WhatsApp, Viber чи Telegram.'
                    : 'Этот текст автоматически подставляется в начале сообщения перед списком документов компании (Компания 1, 2, 5...) при отправке в WhatsApp, Viber или Telegram.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetHandoverIntro}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-1.5 text-xs font-bold text-[#5B3E82] hover:bg-[#F3E8FF]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>
              {lang === 'pl'
                ? 'Domyślny tekst'
                : lang === 'ua'
                  ? 'Стандартний текст'
                  : 'Сбросить к стандартному'}
            </span>
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-7">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                {lang === 'pl'
                  ? 'Twój tekst powitalny (możesz go dowolnie edytować):'
                  : lang === 'ua'
                    ? 'Ваш вступний текст (можете редагувати як завгодно):'
                    : 'Ваш вступительный текст (можно редактировать как угодно):'}
              </label>
              <textarea
                rows={4}
                maxLength={1500}
                value={handoverIntroDraft}
                onChange={(e) => setHandoverIntroDraft(e.target.value)}
                placeholder={DEFAULT_HANDOVER_INTRO[lang]}
                className={`${inputBase} text-sm leading-relaxed`}
              />
              <p className="mt-1.5 text-[11px] font-medium text-[#6B4C8A]">
                {lang === 'pl'
                  ? 'Wskazówka: możesz użyć słowa «koordynatorowi» lub zmienić na «opiekunowi» / «kuratorowi».'
                  : lang === 'ua'
                    ? 'Підказка: слово «координатору» можна залишити або замінити на «куратору» — нижче список документів компанії додасться сам.'
                    : 'Подсказка: слово «координатору» можно оставить или заменить на «куратору» — список документов компании добавится ниже автоматически.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={savingHandoverIntro}
                onClick={() => void handleSaveHandoverIntroClick()}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-5 py-2 text-xs font-extrabold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#9333EA] disabled:opacity-60"
              >
                <Check className="h-4 w-4" />
                <span>
                  {lang === 'pl'
                    ? 'Zapisz tekst wstępny'
                    : lang === 'ua'
                      ? 'Зберегти вступний текст'
                      : 'Сохранить вступительный текст'}
                </span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-300/80 bg-emerald-50/75 p-4 lg:col-span-5">
            <div className="text-xs font-extrabold text-emerald-950">
              {lang === 'pl'
                ? 'Podgląd gotowej wiadomości dla kandydata:'
                : lang === 'ua'
                  ? 'Як виглядатиме повідомлення для кандидата:'
                  : 'Так будет выглядеть сообщение для кандидата:'}
            </div>
            <pre className="mt-2.5 max-h-48 overflow-y-auto rounded-xl border border-emerald-200 bg-white/90 p-3 font-sans text-xs leading-relaxed whitespace-pre-wrap text-[#2E1065]">
              {handoverPreviewMessage}
            </pre>
          </div>
        </div>
      </section>

      {/* Direct Public Agency Contacts */}
      <section className="glass-panel rounded-3xl p-6">
        <div className="flex items-start gap-3 border-b border-purple-200/80 pb-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3E8FF] text-[#9333EA]">
            <Phone className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-[#2E1065]">{st.contactsTitle}</h2>
            <p className="mt-0.5 text-xs text-[#6B4C8A]">{st.contactsSubtitle}</p>
          </div>
        </div>

        <form onSubmit={handleSaveContactsForm} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                {st.agencyPhone}
              </label>
              <input
                type="text"
                maxLength={40}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+48 500 842 190"
                className={`${inputBase} font-mono`}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                {st.agencyTelegram}
              </label>
              <input
                type="text"
                maxLength={100}
                value={tgHandle}
                onChange={(e) => setTgHandle(e.target.value)}
                placeholder="@helpwork_hr"
                className={inputBase}
              />
              {/^[\d+\s()-]{7,}$/.test(tgHandle.trim()) && (
                <p className="mt-1 text-[11px] leading-snug font-semibold text-amber-900">
                  {lang === 'pl'
                    ? 'Lepiej podać @username — link t.me/+telefon może nie otwierać czatu przy ukrytym numerze.'
                    : lang === 'ua'
                      ? 'Краще вказати @username — посилання t.me/+телефон може не відкриватися, якщо номер прихований.'
                      : 'Лучше указать @username — ссылка t.me/+телефон может не открываться, если номер скрыт в настройках Telegram.'}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                {st.agencyWhatsapp}
              </label>
              <input
                type="text"
                maxLength={40}
                value={waNumber}
                onChange={(e) => setWaNumber(e.target.value)}
                placeholder="+48 500 842 190"
                className={`${inputBase} font-mono`}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                {st.agencyViber}
              </label>
              <input
                type="text"
                maxLength={40}
                value={viberNumber}
                onChange={(e) => setViberNumber(e.target.value)}
                placeholder="+48 500 842 190"
                className={`${inputBase} font-mono`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                {st.workingHoursRu}
              </label>
              <input
                type="text"
                maxLength={120}
                value={hoursRu}
                onChange={(e) => setHoursRu(e.target.value)}
                className={inputBase}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                {st.workingHoursUa}
              </label>
              <input
                type="text"
                maxLength={120}
                value={hoursUa}
                onChange={(e) => setHoursUa(e.target.value)}
                className={inputBase}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                {st.workingHoursPl}
              </label>
              <input
                type="text"
                maxLength={120}
                value={hoursPl}
                onChange={(e) => setHoursPl(e.target.value)}
                className={inputBase}
              />
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-5 py-2 text-xs font-bold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#9333EA]"
          >
            <Check className="h-4 w-4" />
            <span>{st.saveContacts}</span>
          </button>
        </form>
      </section>

      {/* Calculator Currency Rates (PLN -> EUR / UAH) */}
      <section className="glass-panel rounded-3xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-amber-900/15 pb-4">
          <div className="flex items-start gap-2.5">
            <Coins className="mt-0.5 h-5 w-5 text-[#9333EA]" />
            <div>
              <h2 className="text-lg font-extrabold text-[#2E1065]">
                {lang === 'pl'
                  ? 'Kursy walut w kalkulatorze (PLN → EUR / UAH)'
                  : lang === 'ua'
                    ? 'Курси валют у калькуляторі (PLN → EUR / UAH)'
                    : 'Курсы валют в калькуляторе (PLN → EUR / UAH)'}
              </h2>
              <p className="mt-0.5 text-xs text-[#6B4C8A]">
                {lang === 'pl'
                  ? 'Możesz wpisać własne kursy albo pobrać aktualny kurs średni NBP jednym kliknięciem.'
                  : lang === 'ua'
                    ? 'Можна ввести власні курси або завантажити актуальний курс НБП в 1 клік.'
                    : 'Можно ввести свои курсы или загрузить актуальный официальный курс НБП в 1 клик.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={fetchingNbp}
            onClick={handleFetchNbpRates}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-purple-400/50 bg-[#F3E8FF] px-3.5 py-2 text-xs font-bold text-[#6B21A8] transition-colors hover:bg-[#E9D5FF] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${fetchingNbp ? 'animate-spin' : ''}`} />
            <span>
              {lang === 'pl'
                ? 'Pobierz kurs NBP'
                : lang === 'ua'
                  ? 'Оновити курс НБП'
                  : 'Обновить по курсу НБП'}
            </span>
          </button>
        </div>

        <form onSubmit={handleSaveRates} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3 sm:items-end">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
              1 PLN = EUR (€)
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={eurRateInput}
              onChange={(e) => setEurRateInput(e.target.value)}
              className={`${inputBase} font-mono`}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
              1 PLN = UAH (₴)
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={uahRateInput}
              onChange={(e) => setUahRateInput(e.target.value)}
              className={`${inputBase} font-mono`}
            />
          </div>
          <div>
            <button
              type="submit"
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-5 py-2 text-xs font-bold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#9333EA]"
            >
              <Check className="h-4 w-4" />
              <span>{st.saved.replace('!', '')}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Telegram Bot Integration */}
      <section className="glass-panel rounded-3xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-purple-200/80 pb-4">
          <div>
            <h2 className="text-lg font-extrabold text-[#2E1065]">{st.telegramTitle}</h2>
            <p className="mt-0.5 text-xs text-[#6B4C8A]">{st.telegramSubtitle}</p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2.5 rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3.5 py-2 text-xs font-bold text-[#2E1065]">
            <input
              type="checkbox"
              checked={tgEnabled}
              onChange={(e) => setTgEnabled(e.target.checked)}
              className="h-4 w-4 accent-[#9333EA]"
            />
            {st.enableNotifications}
          </label>
        </div>

        <form onSubmit={handleSaveTelegram} className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                {st.botToken}
              </label>
              <input
                type="text"
                maxLength={200}
                value={botToken}
                onChange={(e) => setBotToken(e.target.value)}
                placeholder="123456789:AAHxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                className={`${inputBase} font-mono text-xs`}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">{st.chatId}</label>
              <input
                type="text"
                maxLength={80}
                value={chatId}
                onChange={(e) => setChatId(e.target.value)}
                placeholder="-1001234567890"
                className={`${inputBase} font-mono text-xs`}
              />
            </div>

            {tgStatus && (
              <div
                className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
                  tgStatus.ok
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                    : 'border-rose-300 bg-rose-50 text-rose-800'
                }`}
              >
                {tgStatus.message}
              </div>
            )}

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="submit"
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-5 py-2 text-xs font-bold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#9333EA]"
              >
                <Check className="h-4 w-4" />
                <span>{st.saveTelegram}</span>
              </button>

              <button
                type="button"
                disabled={testingTg}
                onClick={handleTestTelegram}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-purple-300 bg-[#FAF0D7] px-4 py-2 text-xs font-bold text-[#7E22CE] hover:bg-[#F3E8FF] disabled:opacity-60"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{testingTg ? st.sendingTest : st.sendTest}</span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-amber-900/15 bg-[#EFE1B8]/70 p-4 lg:col-span-5">
            <h3 className="text-xs font-extrabold text-[#2E1065]">{st.botGuideTitle}</h3>
            <ol className="mt-2.5 list-decimal space-y-2 pl-4 text-xs leading-relaxed text-[#3B1F60]">
              {st.botGuideSteps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
            <p className="mt-3 rounded-xl border border-purple-300/60 bg-[#FAF0D7]/90 px-3 py-2 text-[11px] leading-relaxed font-semibold text-[#5B3E82]">
              {lang === 'pl'
                ? 'Dla publikacji na Vercel dodaj także TELEGRAM_BOT_TOKEN oraz TELEGRAM_CHAT_ID w Vercel → Settings → Environment Variables, aby powiadomienia przychodziły od wszystkich kandydatów.'
                : lang === 'ua'
                  ? 'Для публікації на Vercel також додайте TELEGRAM_BOT_TOKEN та TELEGRAM_CHAT_ID у Vercel → Settings → Environment Variables, щоб сповіщення приходили від усіх кандидатів.'
                  : 'Для публикации на Vercel также добавьте TELEGRAM_BOT_TOKEN и TELEGRAM_CHAT_ID в Vercel → Settings → Environment Variables, чтобы уведомления приходили от всех кандидатов.'}
            </p>
          </div>
        </form>
      </section>

      {/* Editable Quick Message Templates Library */}
      <section className="glass-panel rounded-3xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-purple-200/80 pb-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3E8FF] text-[#9333EA]">
              <MessageSquareText className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-[#2E1065]">
                {lang === 'pl'
                  ? 'Szybkie szablony wiadomości dla kandydatów'
                  : lang === 'ua'
                    ? 'Швидкі шаблони повідомлень для кандидатів'
                    : 'Быстрые шаблоны сообщений для кандидатов'}
              </h2>
              <p className="mt-0.5 text-xs text-[#6B4C8A]">
                {lang === 'pl'
                  ? 'Używaj zmiennych {name}, {vacancy}, {city} — zostaną automatycznie podstawione w karcie kandydata.'
                  : lang === 'ua'
                    ? 'Використовуйте змінні {name}, {vacancy}, {city} — CRM автоматично підставить дані кандидата.'
                    : 'Используйте подстановки {name}, {vacancy}, {city} — CRM сама подставит данные кандидата.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTemplatesDraft(getDefaultMessageTemplates(lang))}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-1.5 text-xs font-bold text-[#5B3E82] hover:bg-[#F3E8FF]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>
                {lang === 'pl'
                  ? 'Domyślne'
                  : lang === 'ua'
                    ? 'Стандартні'
                    : 'Сбросить к базовым'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleAddTemplate}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-purple-300 bg-[#F3E8FF] px-3 py-1.5 text-xs font-extrabold text-[#6B21A8] hover:bg-[#E9D5FF]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>
                {lang === 'pl'
                  ? 'Dodaj szablon'
                  : lang === 'ua'
                    ? 'Додати шаблон'
                    : 'Добавить шаблон'}
              </span>
            </button>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          {templatesDraft.map((tpl, idx) => (
            <div
              key={tpl.id}
              className="space-y-2 rounded-2xl border border-amber-900/15 bg-[#EFE1B8]/65 p-3.5"
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={120}
                  value={tpl.title}
                  onChange={(e) =>
                    setTemplatesDraft((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, title: e.target.value } : item))
                    )
                  }
                  placeholder={
                    lang === 'pl'
                      ? 'Nazwa szablonu'
                      : lang === 'ua'
                        ? 'Назва шаблону'
                        : 'Название шаблона'
                  }
                  className={`${inputBase} font-bold`}
                />
                <button
                  type="button"
                  onClick={() => setTemplatesDraft((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label="Delete template"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <textarea
                rows={3}
                maxLength={2000}
                value={tpl.body}
                onChange={(e) =>
                  setTemplatesDraft((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, body: e.target.value } : item))
                  )
                }
                className={`${inputBase} text-xs leading-relaxed`}
              />
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-[#6B4C8A]">
            <span className="rounded-md border border-purple-200 bg-[#F3E8FF] px-2 py-0.5 font-bold text-[#6B21A8]">
              {'{name}'}
            </span>
            <span className="rounded-md border border-purple-200 bg-[#F3E8FF] px-2 py-0.5 font-bold text-[#6B21A8]">
              {'{vacancy}'}
            </span>
            <span className="rounded-md border border-purple-200 bg-[#F3E8FF] px-2 py-0.5 font-bold text-[#6B21A8]">
              {'{city}'}
            </span>
          </div>

          <button
            type="button"
            disabled={savingTemplates}
            onClick={handleSaveTemplatesClick}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-5 py-2 text-xs font-bold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#9333EA] disabled:opacity-60"
          >
            <Check className="h-4 w-4" />
            <span>
              {lang === 'pl'
                ? 'Zapisz szablony'
                : lang === 'ua'
                  ? 'Зберегти шаблони'
                  : 'Сохранить шаблоны'}
            </span>
          </button>
        </div>
      </section>

      {/* UTM / Lead Source Tracking Link Generator */}
      <section className="glass-panel rounded-3xl p-6">
        <div className="flex items-start gap-3 border-b border-purple-200/80 pb-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3E8FF] text-[#9333EA]">
            <Link2 className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-[#2E1065]">
              {lang === 'pl'
                ? 'Linki z oznaczaniem źródeł (TikTok, Facebook, Telegram)'
                : lang === 'ua'
                  ? 'Посилання для реклами та соцмереж (UTM)'
                  : 'Ссылки для рекламы и соцсетей (UTM-метки)'}
            </h2>
            <p className="mt-0.5 text-xs text-[#6B4C8A]">
              {lang === 'pl'
                ? 'Wklej te linki w TikTok, Instagramie lub na grupach FB — CRM automatycznie zapisze, skąd przyszedł kandydat.'
                : lang === 'ua'
                  ? 'Вставте ці посилання в TikTok, Instagram чи Facebook — CRM автоматично покаже, з якого каналу прийшла анкета.'
                  : 'Вставьте эти ссылки в TikTok, Instagram, Telegram или Facebook — CRM сама запишет, откуда пришёл кандидат.'}
            </p>
          </div>
        </div>

        {/* Universal Direct Application Form Link (works anywhere, no platform lock) */}
        <div className="mt-4 rounded-2xl border border-purple-300/90 bg-[#F3E8FF]/80 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="text-xs font-extrabold uppercase tracking-wide text-[#7E22CE]">
                {lang === 'pl'
                  ? 'Uniwersalny link prosto do ankiety (działa wszędzie)'
                  : lang === 'ua'
                    ? 'Універсальне посилання одразу на анкету (працює всюди)'
                    : 'Универсальная прямая ссылка на анкету (работает везде)'}
              </div>
              <p className="mt-0.5 text-xs font-medium text-[#5B3E82]">
                {lang === 'pl'
                  ? 'Wklej w Facebooku, Viberze, Telegramie, WhatsAppie lub SMS — od razu otworzy się czysta ankieta.'
                  : lang === 'ua'
                    ? 'Вставляйте у Facebook, Viber, Telegram, WhatsApp чи SMS — одразу відкриється анкета.'
                    : 'Можно отправлять куда угодно (Facebook, Viber, Telegram, WhatsApp, SMS) — сразу откроется анкета.'}
              </p>
              <div className="mt-2 truncate rounded-xl border border-purple-200 bg-white/90 px-3 py-2 font-mono text-xs font-semibold text-[#2E1065]">
                {buildDirectFormUrl(
                  '',
                  utmOpenForm && utmCountry ? utmCountry : undefined,
                  utmRefName.trim() || undefined,
                  resolvedPublicBase
                )}
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyTrackingLink('')}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#9333EA]"
              >
                {copiedUtmCode === '__universal__' ? (
                  <Check className="h-4 w-4 text-emerald-200" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                <span>
                  {copiedUtmCode === '__universal__'
                    ? lang === 'pl'
                      ? 'Skopiowano!'
                      : lang === 'ua'
                        ? 'Скопійовано!'
                        : 'Скопировано!'
                    : lang === 'pl'
                      ? 'Kopiuj link'
                      : lang === 'ua'
                        ? 'Скопіювати посилання'
                        : 'Копировать ссылку'}
                </span>
              </button>
              {onPreviewDirectForm && (
                <button
                  type="button"
                  onClick={() => onPreviewDirectForm(utmOpenForm && utmCountry ? utmCountry : undefined)}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-purple-300 bg-white/95 px-3.5 py-2 text-xs font-extrabold text-[#6B21A8] hover:bg-[#FAF0D7]"
                >
                  <span>
                    {lang === 'pl'
                      ? 'Podgląd ankiety'
                      : lang === 'ua'
                        ? 'Перевірити анкету'
                        : 'Проверить анкету'}
                  </span>
                </button>
              )}
            </div>
          </div>

          <div className="mt-3 flex flex-col gap-1.5 border-t border-purple-200/80 pt-3 sm:flex-row sm:items-center">
            <label className="text-[11px] font-bold text-[#5B3E82] whitespace-nowrap">
              {lang === 'pl'
                ? 'Adres Twojej strony:'
                : lang === 'ua'
                  ? 'Адреса вашого сайту:'
                  : 'Адрес вашего рабочего сайта:'}
            </label>
            <input
              type="url"
              value={publicSiteUrl}
              onChange={(e) => setPublicSiteUrl(e.target.value)}
              onBlur={() => setPublicSiteUrl(savePublicSiteBaseUrl(publicSiteUrl))}
              placeholder="https://poland-work-1-puot.vercel.app"
              className="w-full rounded-lg border border-purple-200 bg-white/85 px-2.5 py-1.5 font-mono text-xs text-[#2E1065] focus:border-[#9333EA] focus:outline-none sm:max-w-sm"
            />
          </div>
        </div>

        {/* Target Destination Toggle: Direct Application Form vs Main Catalog */}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setUtmOpenForm(true)}
            className={`min-h-[38px] rounded-xl border px-3.5 py-2 text-xs font-extrabold transition-colors ${
              utmOpenForm
                ? 'border-[#9333EA] bg-[#9333EA] text-white shadow-xs'
                : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:bg-[#F3E8FF]'
            }`}
          >
            {lang === 'pl'
              ? '📝 Otwieraj od razu ankietę'
              : lang === 'ua'
                ? '📝 Відкривати одразу анкету'
                : '📝 Сразу открывать анкету'}
          </button>
          <button
            type="button"
            onClick={() => setUtmOpenForm(false)}
            className={`min-h-[38px] rounded-xl border px-3.5 py-2 text-xs font-extrabold transition-colors ${
              !utmOpenForm
                ? 'border-[#9333EA] bg-[#9333EA] text-white shadow-xs'
                : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:bg-[#F3E8FF]'
            }`}
          >
            {lang === 'pl'
              ? '📋 Otwieraj stronę z ofertami'
              : lang === 'ua'
                ? '📋 Відкривати сайт з вакансіями'
                : '📋 Открывать сайт с вакансиями'}
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {utmOpenForm ? (
            <div>
              <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                {lang === 'pl'
                  ? 'Opcjonalnie: wstępnie zaznaczony kraj w ankiecie'
                  : lang === 'ua'
                    ? 'Необовʼязково: країна одразу обрана в анкеті'
                    : 'Необязательно: заранее отметить страну в анкете'}
              </label>
              <select
                value={utmCountry}
                onChange={(e) => setUtmCountry(e.target.value as '' | CountryCode)}
                className={inputBase}
              >
                <option value="">
                  {lang === 'pl'
                    ? '— Dowolny kraj (kandydat wybierze sam) —'
                    : lang === 'ua'
                      ? '— Будь-яка країна (кандидат обере сам) —'
                      : '— Любая страна (кандидат выберет сам) —'}
                </option>
                {EUROPEAN_COUNTRIES.map((country) => (
                  <option key={country.code} value={country.code}>
                    {country.flag} {pickLocalized(country.name, lang)}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="mb-1 block text-xs font-bold text-[#2E1065]">
                {lang === 'pl'
                  ? 'Opcjonalnie: konkretna oferta'
                  : lang === 'ua'
                    ? 'Необовʼязково: конкретна вакансія'
                    : 'Необязательно: конкретная вакансия'}
              </label>
              <select
                value={utmVacancyId}
                onChange={(e) => setUtmVacancyId(e.target.value)}
                className={inputBase}
              >
                <option value="">
                  {lang === 'pl'
                    ? '— Główna strona (wszystkie oferty) —'
                    : lang === 'ua'
                      ? '— Головна сторінка (усі вакансії) —'
                      : '— Главная страница (все вакансии) —'}
                </option>
                {db.vacancies
                  .filter((v) => v.status === 'active')
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {pickLocalized(v.title, lang)}
                    </option>
                  ))}
              </select>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-bold text-[#2E1065]">
              {lang === 'pl'
                ? 'Opcjonalnie: polecający / kampania (ref)'
                : lang === 'ua'
                  ? 'Необовʼязково: хто рекомендує / назва кампанії'
                  : 'Необязательно: кто рекомендует / название кампании'}
            </label>
            <input
              type="text"
              maxLength={60}
              value={utmRefName}
              onChange={(e) => setUtmRefName(e.target.value)}
              placeholder={
                lang === 'pl'
                  ? 'Np.: grupa_warszawa lub Marek'
                  : lang === 'ua'
                    ? 'Напр.: група_варшава або Іван'
                    : 'Напр.: группа_варшава или Иван'
              }
              className={inputBase}
            />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {LEAD_CHANNELS.filter((ch) => ch.code !== 'direct').map((ch) => {
            const url = buildTrackingUrl(
              ch.code,
              utmRefName.trim() || undefined,
              utmOpenForm ? undefined : utmVacancyId || undefined,
              {
                openForm: utmOpenForm,
                country: utmOpenForm && utmCountry ? utmCountry : undefined,
                baseUrl: resolvedPublicBase,
              }
            );
            const copied = copiedUtmCode === ch.code;
            return (
              <div
                key={ch.code}
                className="flex flex-col justify-between gap-2 rounded-2xl border border-amber-900/15 bg-[#EFE1B8]/70 p-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-[#2E1065]">
                    {ch.emoji} {ch.label[lang]}
                  </div>
                  <div className="mt-1 truncate font-mono text-[11px] text-[#5B3E82]" title={url}>
                    {url}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyTrackingLink(ch.code)}
                  className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-xl bg-[#2E1065] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#4C1D95]"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-300" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {copied
                      ? lang === 'pl'
                        ? 'Skopiowano'
                        : lang === 'ua'
                          ? 'Скопійовано'
                          : 'Скопировано'
                      : lang === 'pl'
                        ? 'Kopiuj link'
                        : lang === 'ua'
                          ? 'Копіювати посилання'
                          : 'Копировать ссылку'}
                  </span>
                </button>
              </div>
            );
          })}
        </div>

        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            type="text"
            maxLength={32}
            value={utmCustomChannel}
            onChange={(e) => setUtmCustomChannel(e.target.value)}
            placeholder={
              lang === 'pl'
                ? 'Własny kanał (np. olx, youtube, ulotka)...'
                : lang === 'ua'
                  ? 'Свій канал (напр.: olx, youtube, візитівка)...'
                  : 'Свой канал (напр.: olx, youtube, визитка)...'
            }
            className={`${inputBase} sm:max-w-xs`}
          />
          <button
            type="button"
            disabled={!utmCustomChannel.trim()}
            onClick={() => void handleCopyTrackingLink(utmCustomChannel)}
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-purple-300 bg-[#F3E8FF] px-4 py-2 text-xs font-extrabold text-[#6B21A8] hover:bg-[#E9D5FF] disabled:opacity-50"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>
              {lang === 'pl'
                ? 'Kopiuj własny link'
                : lang === 'ua'
                  ? 'Копіювати свою мітку'
                  : 'Копировать свою метку'}
            </span>
          </button>
        </div>
      </section>

      {/* Dictionaries: Categories & Cities */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section className="glass-panel rounded-3xl p-6">
          <h2 className="text-base font-extrabold text-[#2E1065]">{st.categoriesTitle}</h2>

          <form onSubmit={handleAddCategory} className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              type="text"
              value={newCategory.ru}
              onChange={(e) => setNewCategory((p) => ({ ...p, ru: e.target.value }))}
              placeholder={st.nameRu}
              className={inputBase}
            />
            <input
              type="text"
              value={newCategory.ua}
              onChange={(e) => setNewCategory((p) => ({ ...p, ua: e.target.value }))}
              placeholder={st.nameUa}
              className={inputBase}
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={newCategory.pl}
                onChange={(e) => setNewCategory((p) => ({ ...p, pl: e.target.value }))}
                placeholder={st.namePl}
                className={inputBase}
              />
              <button
                type="submit"
                aria-label={st.addItem}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#9333EA] text-white hover:bg-[#7E22CE]"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </form>

          <div className="mt-4 divide-y divide-purple-200/60">
            {db.categories.map((cat) => (
              <div key={cat.id} className="py-2.5">
                {editingCategoryId === cat.id ? (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                    <input
                      type="text"
                      value={editCategoryDraft.ru}
                      onChange={(e) =>
                        setEditCategoryDraft((p) => ({ ...p, ru: e.target.value }))
                      }
                      className={inputBase}
                    />
                    <input
                      type="text"
                      value={editCategoryDraft.ua}
                      onChange={(e) =>
                        setEditCategoryDraft((p) => ({ ...p, ua: e.target.value }))
                      }
                      className={inputBase}
                    />
                    <input
                      type="text"
                      value={editCategoryDraft.pl}
                      onChange={(e) =>
                        setEditCategoryDraft((p) => ({ ...p, pl: e.target.value }))
                      }
                      className={inputBase}
                    />
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSaveCategoryEdit(cat.id)}
                        className="flex-1 rounded-xl bg-[#9333EA] px-3 py-2 text-xs font-bold text-white"
                      >
                        OK
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingCategoryId(null)}
                        className="rounded-xl border border-purple-200 px-2.5 py-2 text-xs text-[#5B3E82]"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 text-xs">
                      <span className="font-bold text-[#2E1065]">{cat.name.ru}</span>
                      <span className="mx-1.5 text-[#A855F7]">·</span>
                      <span className="text-[#5B3E82]">{cat.name.ua}</span>
                      <span className="mx-1.5 text-[#A855F7]">·</span>
                      <span className="text-[#5B3E82]">{cat.name.pl}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCategoryId(cat.id);
                          setEditCategoryDraft({ ...cat.name });
                        }}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5B3E82] hover:bg-[#F3E8FF]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSaveCategories(db.categories.filter((item) => item.id !== cat.id))
                        }
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="glass-panel rounded-3xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-[#2E1065]">{st.citiesTitle}</h2>
            <select
              value={cityListCountryFilter}
              onChange={(e) => {
                const next = e.target.value as '' | CountryCode;
                setCityListCountryFilter(next);
                if (next) setNewCityCountry(next);
              }}
              className="rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-1.5 text-xs font-bold text-[#2E1065] focus:border-[#9333EA] focus:outline-none"
            >
              <option value="">🌍 {dict.filters.allCountries}</option>
              {EUROPEAN_COUNTRIES.map((country) => (
                <option key={country.code} value={country.code}>
                  {country.flag} {pickLocalized(country.name, lang)}
                </option>
              ))}
            </select>
          </div>

          <form onSubmit={handleAddCity} className="mt-4 space-y-2">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
              <select
                value={newCityCountry}
                onChange={(e) => setNewCityCountry(e.target.value as CountryCode)}
                className={inputBase}
              >
                {EUROPEAN_COUNTRIES.map((country) => (
                  <option key={country.code} value={country.code}>
                    {country.flag} {pickLocalized(country.name, lang)}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={newCity.ru}
                onChange={(e) => setNewCity((p) => ({ ...p, ru: e.target.value }))}
                placeholder={st.nameRu}
                className={inputBase}
              />
              <input
                type="text"
                value={newCity.ua}
                onChange={(e) => setNewCity((p) => ({ ...p, ua: e.target.value }))}
                placeholder={st.nameUa}
                className={inputBase}
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newCity.pl}
                  onChange={(e) => setNewCity((p) => ({ ...p, pl: e.target.value }))}
                  placeholder={st.namePl}
                  className={inputBase}
                />
                <button
                  type="submit"
                  aria-label={st.addItem}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#9333EA] text-white hover:bg-[#7E22CE]"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>
          </form>

          <div className="mt-4 max-h-[380px] divide-y divide-purple-200/60 overflow-y-auto pr-1">
            {db.cities
              .filter(
                (city) => !cityListCountryFilter || getCityCountryCode(city) === cityListCountryFilter
              )
              .map((city) => {
                const countryInfo = getCountryByCode(getCityCountryCode(city));
                return (
                  <div key={city.id} className="py-2.5">
                    {editingCityId === city.id ? (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
                        <select
                          value={editCityCountry}
                          onChange={(e) => setEditCityCountry(e.target.value as CountryCode)}
                          className={inputBase}
                        >
                          {EUROPEAN_COUNTRIES.map((country) => (
                            <option key={country.code} value={country.code}>
                              {country.flag} {pickLocalized(country.name, lang)}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={editCityDraft.ru}
                          onChange={(e) => setEditCityDraft((p) => ({ ...p, ru: e.target.value }))}
                          className={inputBase}
                        />
                        <input
                          type="text"
                          value={editCityDraft.ua}
                          onChange={(e) => setEditCityDraft((p) => ({ ...p, ua: e.target.value }))}
                          className={inputBase}
                        />
                        <input
                          type="text"
                          value={editCityDraft.pl}
                          onChange={(e) => setEditCityDraft((p) => ({ ...p, pl: e.target.value }))}
                          className={inputBase}
                        />
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSaveCityEdit(city.id)}
                            className="flex-1 rounded-xl bg-[#9333EA] px-3 py-2 text-xs font-bold text-white"
                          >
                            OK
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCityId(null)}
                            className="rounded-xl border border-purple-200 px-2.5 py-2 text-xs text-[#5B3E82]"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs">
                          <span className="inline-flex shrink-0 items-center rounded-md border border-purple-200/90 bg-[#F3E8FF] px-1.5 py-0.5 text-[11px] font-bold text-[#6B21A8]">
                            {countryInfo.flag} {countryInfo.code}
                          </span>
                          <span className="font-bold text-[#2E1065]">{city.name.ru}</span>
                          <span className="text-[#A855F7]">·</span>
                          <span className="text-[#5B3E82]">{city.name.ua}</span>
                          <span className="text-[#A855F7]">·</span>
                          <span className="text-[#5B3E82]">{city.name.pl}</span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCityId(city.id);
                              setEditCityCountry(getCityCountryCode(city));
                              setEditCityDraft({ ...city.name });
                            }}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5B3E82] hover:bg-[#F3E8FF]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onSaveCities(db.cities.filter((item) => item.id !== city.id))
                            }
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </section>
      </div>

      {/* Cloud Backup & Import */}
      <section className="glass-panel rounded-3xl p-6">
        <div className="flex items-center gap-2.5">
          <Database className="h-5 w-5 text-[#9333EA]" />
          <h2 className="text-base font-extrabold text-[#2E1065]">{st.backupTitle}</h2>
        </div>
        <p className="mt-2 max-w-2xl text-xs leading-relaxed text-[#5B3E82]">{st.backupDesc}</p>

        <div className="mt-5 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-4 py-2 text-xs font-bold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#9333EA]"
          >
            <Download className="h-4 w-4" />
            <span>{st.exportJson}</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-purple-300 bg-white px-4 py-2 text-xs font-bold text-[#7E22CE] hover:bg-[#F3E8FF]"
          >
            <Upload className="h-4 w-4" />
            <span>{st.importJson}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>

        <div className="mt-5 border-t border-purple-200/70 pt-4">
          {confirmReset ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-rose-700">{st.resetConfirm}</span>
              <button
                type="button"
                onClick={() => {
                  onResetDemo();
                  setConfirmReset(false);
                }}
                className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white"
              >
                {dict.form.yes}
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-lg border border-purple-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#5B3E82]"
              >
                {dict.form.no}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6B4C8A] hover:text-rose-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{st.resetDemo}</span>
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
