import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Archive,
  Building2,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  Languages,
  Link2,
  Loader2,
  Lock,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { pickLocalized, translations } from '../../i18n/translations';
import {
  Category,
  City,
  CountryCode,
  Language,
  LocalizedText,
  Vacancy,
  VacancyPrivateNote,
  VacancyStatus,
  VacancyTag,
} from '../../types';
import {
  EUROPEAN_COUNTRIES,
  getCityCountryCode,
  getCountryByCode,
} from '../../services/storageService';
import { translateVacancyFields } from '../../services/translationService';
import { buildVacancyDirectUrl } from '../../utils/postGenerator';
import { SocialPostModal } from './SocialPostModal';

interface VacanciesTabProps {
  lang: Language;
  vacancies: Vacancy[];
  vacancyNotes: Record<string, VacancyPrivateNote>;
  cities: City[];
  categories: Category[];
  autoOpenCreate?: boolean;
  onConsumeAutoOpenCreate?: () => void;
  onSaveVacancy: (
    vacancy: Vacancy,
    privateNote?: { factoryName: string; note: string }
  ) => void;
  onSaveVacancyNote: (vacancyId: string, factoryName: string, note: string) => void;
  onDuplicateVacancy: (vacancy: Vacancy) => void;
  onToggleArchive: (vacancyId: string) => void;
  onDeleteVacancy: (vacancyId: string) => void;
  onShowToast: (msg: string) => void;
}

const ALL_TAGS: VacancyTag[] = [
  'housing',
  'noExperience',
  'forMen',
  'forWomen',
  'forCouples',
  'urgent',
];

function emptyLocalized(): LocalizedText {
  return { ru: '', ua: '', pl: '' };
}

function renderNoteWithSafeLinks(text: string): React.ReactNode {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return parts.map((part, idx) => {
    if (/^https?:\/\/[^\s]+$/i.test(part)) {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-0.5 font-bold text-[#7E22CE] underline decoration-purple-400 underline-offset-2 hover:text-[#2E1065]"
        >
          <span>{part}</span>
          <ExternalLink className="h-3 w-3 shrink-0" />
        </a>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function VacanciesTab({
  lang,
  vacancies,
  vacancyNotes,
  cities,
  categories,
  autoOpenCreate,
  onConsumeAutoOpenCreate,
  onSaveVacancy,
  onSaveVacancyNote,
  onDuplicateVacancy,
  onToggleArchive,
  onDeleteVacancy,
  onShowToast,
}: VacanciesTabProps) {
  const dict = translations[lang];
  const vt = dict.admin.vacanciesTab;

  const [search, setSearch] = useState('');
  const [countryFilter, setCountryFilter] = useState<'' | CountryCode>('');
  const [statusFilter, setStatusFilter] = useState<'all' | VacancyStatus>('all');
  const [factoryFilter, setFactoryFilter] = useState('');
  const [postVacancy, setPostVacancy] = useState<Vacancy | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);

  // Quick inline private note editor state (right on a CRM vacancy row)
  const [inlineNoteVacancyId, setInlineNoteVacancyId] = useState<string | null>(null);
  const [inlineFactoryDraft, setInlineFactoryDraft] = useState('');
  const [inlineNoteDraft, setInlineNoteDraft] = useState('');

  // Editor modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [multiLang, setMultiLang] = useState(false);
  const [editorLangTab, setEditorLangTab] = useState<Language>(lang);
  const [autoTranslateOnSave, setAutoTranslateOnSave] = useState(true);
  const [translating, setTranslating] = useState(false);
  const [translateError, setTranslateError] = useState<string | null>(null);

  const [title, setTitle] = useState<LocalizedText>(emptyLocalized());
  const [salary, setSalary] = useState<LocalizedText>(emptyLocalized());
  const [shortDesc, setShortDesc] = useState<LocalizedText>(emptyLocalized());
  const [fullDesc, setFullDesc] = useState<LocalizedText>(emptyLocalized());
  const [editorCountryCode, setEditorCountryCode] = useState<CountryCode>('PL');
  const [cityId, setCityId] = useState(cities[0]?.id || '');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || '');
  const [tags, setTags] = useState<VacancyTag[]>(['housing']);
  const [status, setStatus] = useState<VacancyStatus>('active');
  const [privateFactoryName, setPrivateFactoryName] = useState('');
  const [privateNote, setPrivateNote] = useState('');

  const activeVacancyNumberMap = useMemo(() => {
    const map: Record<string, number> = {};
    let counter = 1;
    vacancies.forEach((v) => {
      if (v.status === 'active') {
        map[v.id] = counter++;
      }
    });
    return map;
  }, [vacancies]);

  const factoryOptions = useMemo(() => {
    const counts = new Map<string, number>();
    vacancies.forEach((v) => {
      const fName = vacancyNotes[v.id]?.factoryName?.trim();
      if (fName) {
        counts.set(fName, (counts.get(fName) || 0) + 1);
      }
    });
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [vacancies, vacancyNotes]);

  const filteredVacancies = useMemo(() => {
    const q = search.trim().toLowerCase();
    const numericQuery = q.replace(/^[#№\s]+/, '');
    const isPureNumber = /^\d+$/.test(numericQuery);

    return vacancies.filter((v) => {
      if (statusFilter !== 'all' && v.status !== statusFilter) return false;
      const city = cities.find((c) => c.id === v.cityId);
      const cCode = getCityCountryCode(city);
      if (countryFilter && cCode !== countryFilter) return false;
      const pNote = vacancyNotes[v.id];
      if (factoryFilter && (pNote?.factoryName?.trim() || '') !== factoryFilter) return false;
      if (!q) return true;
      const num = activeVacancyNumberMap[v.id];
      if (isPureNumber && num !== undefined && String(num) === numericQuery) {
        return true;
      }
      const country = getCountryByCode(cCode);
      const haystack = [
        num !== undefined ? `№${num} #${num} № ${num}` : '',
        v.title.ru,
        v.title.ua,
        v.title.pl,
        v.salary.ru,
        v.shortDescription.ru,
        country.name.ru,
        country.name.ua,
        country.name.pl,
        city?.name.ru || '',
        city?.name.ua || '',
        city?.name.pl || '',
        pNote?.factoryName || '',
        pNote?.note || '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [
    vacancies,
    cities,
    vacancyNotes,
    activeVacancyNumberMap,
    search,
    countryFilter,
    statusFilter,
    factoryFilter,
  ]);

  const editorCitiesForCountry = useMemo(() => {
    const list = cities.filter((c) => getCityCountryCode(c) === editorCountryCode);
    return list.length > 0 ? list : cities;
  }, [cities, editorCountryCode]);

  const handleEditorCountryChange = (nextCountry: CountryCode) => {
    setEditorCountryCode(nextCountry);
    const matchingCities = cities.filter((c) => getCityCountryCode(c) === nextCountry);
    if (matchingCities.length > 0) {
      setCityId(matchingCities[0].id);
    }
  };

  const openInlineNote = (vId: string) => {
    const existing = vacancyNotes[vId];
    setInlineNoteVacancyId(vId);
    setInlineFactoryDraft(existing?.factoryName || '');
    setInlineNoteDraft(existing?.note || '');
  };

  const handleSaveInlineNote = (vId: string) => {
    onSaveVacancyNote(vId, inlineFactoryDraft.trim(), inlineNoteDraft.trim());
    setInlineNoteVacancyId(null);
  };

  const handleCopyDirectLink = async (vacancyId: string) => {
    const url = buildVacancyDirectUrl(vacancyId);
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
    setCopiedLinkId(vacancyId);
    onShowToast(vt.linkCopied);
    window.setTimeout(() => setCopiedLinkId((prev) => (prev === vacancyId ? null : prev)), 2000);
  };

  const openCreate = () => {
    setEditingId(null);
    setMultiLang(false);
    setAutoTranslateOnSave(true);
    setTranslateError(null);
    setEditorLangTab(lang);
    setTitle(emptyLocalized());
    setSalary(emptyLocalized());
    setShortDesc(emptyLocalized());
    setFullDesc(emptyLocalized());
    const defaultCountry: CountryCode = countryFilter || getCityCountryCode(cities[0]);
    const matchingCities = cities.filter((c) => getCityCountryCode(c) === defaultCountry);
    setEditorCountryCode(defaultCountry);
    setCityId(matchingCities[0]?.id || cities[0]?.id || '');
    setCategoryId(categories[0]?.id || '');
    setTags(['housing']);
    setStatus('active');
    setPrivateFactoryName('');
    setPrivateNote('');
    setEditorOpen(true);
  };

  useEffect(() => {
    if (autoOpenCreate) {
      openCreate();
      onConsumeAutoOpenCreate?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenCreate]);

  const openEdit = (v: Vacancy) => {
    setEditingId(v.id);
    const hasDistinctTranslations =
      v.title.ru !== v.title.ua || v.title.ru !== v.title.pl;
    setMultiLang(hasDistinctTranslations);
    setAutoTranslateOnSave(!hasDistinctTranslations);
    setTranslateError(null);
    setEditorLangTab(lang);
    setTitle({ ...v.title });
    setSalary({ ...v.salary });
    setShortDesc({ ...v.shortDescription });
    setFullDesc({ ...v.fullDescription });
    const matchedCity = cities.find((c) => c.id === v.cityId);
    setEditorCountryCode(getCityCountryCode(matchedCity));
    setCityId(v.cityId);
    setCategoryId(v.categoryId);
    setTags([...v.tags]);
    setStatus(v.status);
    setPrivateFactoryName(vacancyNotes[v.id]?.factoryName || '');
    setPrivateNote(vacancyNotes[v.id]?.note || '');
    setEditorOpen(true);
  };

  const updateLocalizedField = (
    setter: React.Dispatch<React.SetStateAction<LocalizedText>>,
    value: string
  ) => {
    if (!multiLang) {
      setter({ ru: value, ua: value, pl: value });
    } else {
      setter((prev) => ({ ...prev, [editorLangTab]: value }));
    }
  };

  const currentFieldValue = (obj: LocalizedText): string => {
    return multiLang ? obj[editorLangTab] : obj[lang] || obj.ru || obj.ua || obj.pl;
  };

  const toggleTag = (tag: VacancyTag) => {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  };

  const handleTranslateNow = async () => {
    const srcTitle = currentFieldValue(title).trim();
    const srcSalary = currentFieldValue(salary).trim();
    const srcShort = currentFieldValue(shortDesc).trim();
    const srcFull = currentFieldValue(fullDesc).trim();

    if (!srcTitle && !srcShort && !srcFull) {
      setTranslateError(
        lang === 'pl'
          ? 'Wpisz najpierw tytuł lub opis oferty, aby przetłumaczyć.'
          : lang === 'ua'
            ? 'Спочатку введіть назву або опис вакансії для перекладу.'
            : 'Сначала введите название или описание вакансии для перевода.'
      );
      return;
    }

    setTranslateError(null);
    setTranslating(true);
    try {
      const translated = await translateVacancyFields({
        title: srcTitle,
        salary: srcSalary,
        shortDescription: srcShort,
        fullDescription: srcFull,
        sourceLang: multiLang ? editorLangTab : undefined,
      });
      setTitle(translated.title);
      setSalary(translated.salary);
      setShortDesc(translated.shortDescription);
      setFullDesc(translated.fullDescription);
      setMultiLang(true);
      setAutoTranslateOnSave(false);
      onShowToast(
        lang === 'pl'
          ? 'Przetłumaczono na UA / PL / RU'
          : lang === 'ua'
            ? 'Перекладено на UA / PL / RU'
            : 'Переведено на UA / PL / RU'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Translation error';
      setTranslateError(
        lang === 'pl'
          ? `Błąd automatycznego tłumaczenia: ${msg}`
          : lang === 'ua'
            ? `Помилка автоперекладу: ${msg}`
            : `Ошибка автоперевода: ${msg}`
      );
    } finally {
      setTranslating(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const fallbackTitle = title.ru || title.ua || title.pl;
    if (!fallbackTitle.trim() || translating) return;

    const normalize = (loc: LocalizedText): LocalizedText => {
      const fb = loc[lang]?.trim() || loc.ru.trim() || loc.ua.trim() || loc.pl.trim();
      return {
        ru: loc.ru.trim() || fb,
        ua: loc.ua.trim() || fb,
        pl: loc.pl.trim() || fb,
      };
    };

    let finalTitle = normalize(title);
    let finalSalary = normalize(salary);
    let finalShort = normalize(shortDesc);
    let finalFull = normalize(fullDesc);

    // Auto-translate to UA / PL / RU when saving in single-language mode
    if (!multiLang && autoTranslateOnSave) {
      setTranslateError(null);
      setTranslating(true);
      try {
        const translated = await translateVacancyFields({
          title: currentFieldValue(title).trim(),
          salary: currentFieldValue(salary).trim(),
          shortDescription: currentFieldValue(shortDesc).trim(),
          fullDescription: currentFieldValue(fullDesc).trim(),
        });
        finalTitle = translated.title;
        finalSalary = translated.salary;
        finalShort = translated.shortDescription;
        finalFull = translated.fullDescription;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Translation error';
        setTranslateError(
          lang === 'pl'
            ? `Nie udało się przetłumaczyć (${msg}). Możesz spróbować ponownie lub kliknąć «Zapisz» jeszcze raz bez tłumaczenia.`
            : lang === 'ua'
              ? `Не вдалося перекласти (${msg}). Спробуйте ще раз або натисніть «Зберегти» повторно без перекладу.`
              : `Не удалось перевести (${msg}). Попробуйте ещё раз или нажмите «Сохранить» повторно без перевода.`
        );
        setAutoTranslateOnSave(false);
        setTranslating(false);
        return;
      } finally {
        setTranslating(false);
      }
    }

    const existing = editingId ? vacancies.find((v) => v.id === editingId) : undefined;

    onSaveVacancy(
      {
        id: editingId || `vac-${Date.now()}`,
        title: finalTitle,
        cityId,
        categoryId,
        salary: finalSalary,
        tags,
        shortDescription: finalShort,
        fullDescription: finalFull,
        status,
        createdAt: existing?.createdAt || new Date().toISOString(),
      },
      {
        factoryName: privateFactoryName.trim(),
        note: privateNote.trim(),
      }
    );
    setEditorOpen(false);
  };

  const inputBase =
    'w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 px-3.5 py-2.5 text-sm font-medium text-[#2E1065] placeholder:text-[#6B4C8A]/85 focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none focus:ring-2 focus:ring-[#E9D5FF]';

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="glass-panel flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6B4C8A]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                lang === 'pl'
                  ? 'Szukaj po numerze (np. 2), ofercie lub zakładzie...'
                  : lang === 'ua'
                    ? 'Пошук за номером (напр. 2), вакансією або заводом...'
                    : 'Поиск по номеру (напр. 2), вакансии или заводу...'
              }
              className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 py-2 pr-3.5 pl-10 text-sm text-[#2E1065] placeholder:text-[#6B4C8A]/85 focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
            />
          </div>

          {factoryOptions.length > 0 && (
            <select
              value={factoryFilter}
              onChange={(e) => setFactoryFilter(e.target.value)}
              className="rounded-xl border border-purple-300/80 bg-[#F3E8FF]/95 px-3.5 py-2 text-sm font-bold text-[#6B21A8] focus:border-[#9333EA] focus:outline-none"
            >
              <option value="">
                {lang === 'pl'
                  ? '🔒 Wszystkie zakłady'
                  : lang === 'ua'
                    ? '🔒 Усі заводи'
                    : '🔒 Все заводы'}
              </option>
              {factoryOptions.map(([name, count]) => (
                <option key={name} value={name}>
                  {name} ({count})
                </option>
              ))}
            </select>
          )}

          <select
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value as '' | CountryCode)}
            className="rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 px-3 py-2 text-sm font-semibold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
          >
            <option value="">🌍 {dict.filters.allCountries}</option>
            {EUROPEAN_COUNTRIES.map((country) => (
              <option key={country.code} value={country.code}>
                {country.flag} {pickLocalized(country.name, lang)}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | VacancyStatus)}
            className="rounded-xl border border-amber-900/20 bg-[#FAF0D7]/95 px-3.5 py-2 text-sm font-semibold text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
          >
            <option value="all">{vt.allStatuses}</option>
            <option value="active">{dict.vacancy.active}</option>
            <option value="archived">{dict.vacancy.archived}</option>
          </select>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-4 py-2 text-sm font-bold text-white shadow-sm shadow-purple-500/25 hover:from-[#7E22CE] hover:to-[#9333EA] whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>{vt.addNew}</span>
        </button>
      </div>

      {/* Vacancy List */}
      <div className="space-y-3">
        {filteredVacancies.map((v) => {
          const city = cities.find((c) => c.id === v.cityId);
          const category = categories.find((c) => c.id === v.categoryId);
          const pNote = vacancyNotes[v.id];
          const isEditingInlineNote = inlineNoteVacancyId === v.id;
          const activeNumber = activeVacancyNumberMap[v.id];

          return (
            <div
              key={v.id}
              className={`glass-panel rounded-2xl p-5 transition-opacity ${
                v.status === 'archived' ? 'opacity-75' : ''
              }`}
            >
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B4C8A]">
                    {v.status === 'active' && activeNumber !== undefined && (
                      <span className="rounded-md border border-purple-300/90 bg-[#F3E8FF] px-2 py-0.5 font-mono text-[11px] font-extrabold text-[#6B21A8] tabular-nums">
                        № {activeNumber}
                      </span>
                    )}
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                        v.status === 'active'
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                          : 'border-purple-200 bg-purple-50 text-[#6B4C8A]'
                      }`}
                    >
                      {v.status === 'active' ? dict.vacancy.active : dict.vacancy.archived}
                    </span>

                    {/* Confidential Admin-Only Factory Badge right next to Active/Archived */}
                    {pNote?.factoryName ? (
                      <button
                        type="button"
                        onClick={() =>
                          setFactoryFilter((prev) =>
                            prev === pNote.factoryName ? '' : pNote.factoryName
                          )
                        }
                        title={
                          lang === 'pl'
                            ? 'Tylko w CRM (niewidoczne na stronie) — kliknij, aby filtrować zakład'
                            : lang === 'ua'
                              ? 'Тільки в CRM (не видно на сайті) — натисніть, щоб показати всі вакансії цього заводу'
                              : 'Только в CRM (не видно на сайте) — нажмите, чтобы показать все вакансии этого завода'
                        }
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-extrabold transition-colors ${
                          factoryFilter === pNote.factoryName
                            ? 'border-[#9333EA] bg-[#9333EA] text-white'
                            : 'border-amber-600/40 bg-amber-100/90 text-amber-950 hover:border-[#9333EA] hover:bg-[#F3E8FF] hover:text-[#6B21A8]'
                        }`}
                      >
                        <Lock className="h-3 w-3 shrink-0" />
                        <span>{pNote.factoryName}</span>
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={() =>
                        isEditingInlineNote ? setInlineNoteVacancyId(null) : openInlineNote(v.id)
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-purple-300/70 bg-[#FAF0D7]/90 px-2 py-0.5 text-[11px] font-bold text-[#6B21A8] transition-colors hover:border-[#9333EA] hover:bg-[#F3E8FF]"
                    >
                      <Building2 className="h-3 w-3 shrink-0" />
                      <span>
                        {pNote?.factoryName || pNote?.note
                          ? lang === 'pl'
                            ? 'Edytuj notatkę'
                            : lang === 'ua'
                              ? 'Змінити нотатку'
                              : 'Изм. заметку'
                          : lang === 'pl'
                            ? '+ Zakład / notatka'
                            : lang === 'ua'
                              ? '+ Завод / нотатка'
                              : '+ Завод / заметка'}
                      </span>
                    </button>

                    <span className="font-semibold text-[#7E22CE]">
                      {(() => {
                        const cInfo = getCountryByCode(getCityCountryCode(city));
                        return `${cInfo.flag} ${city ? pickLocalized(city.name, lang) : pickLocalized(cInfo.name, lang)}`;
                      })()}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{category ? pickLocalized(category.name, lang) : '—'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono font-bold text-[#9333EA] tabular-nums">
                      {pickLocalized(v.salary, lang)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => openEdit(v)}
                    className="mt-1.5 block text-left text-base font-extrabold text-[#2E1065] transition-colors hover:text-[#7E22CE]"
                  >
                    {pickLocalized(v.title, lang)}
                  </button>

                  <p className="mt-1 line-clamp-1 text-xs text-[#5B3E82]">
                    {pickLocalized(v.shortDescription, lang)}
                  </p>

                  {/* Private Recruiter Note Preview (never visible on public site) */}
                  {pNote?.note && !isEditingInlineNote && (
                    <div className="mt-2 flex items-start gap-1.5 rounded-xl border border-amber-700/25 bg-amber-100/65 px-3 py-2 text-xs leading-relaxed font-medium text-[#2E1065]">
                      <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7E22CE]" />
                      <div className="min-w-0 break-words whitespace-pre-line">
                        {renderNoteWithSafeLinks(pNote.note)}
                      </div>
                    </div>
                  )}

                  {/* Quick Inline Factory / Private Note Editor */}
                  {isEditingInlineNote && (
                    <div className="mt-3 space-y-2.5 rounded-2xl border border-purple-400/50 bg-[#F3E8FF]/75 p-3.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold text-[#6B21A8]">
                        <span className="inline-flex items-center gap-1.5">
                          <Lock className="h-3.5 w-3.5" />
                          <span>
                            {lang === 'pl'
                              ? 'Tylko dla Ciebie w CRM — nie publikuje się na stronie'
                              : lang === 'ua'
                                ? 'Тільки для вас у CRM — не публікується на сайті'
                                : 'Только для вас в CRM — не публикуется на сайте'}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setInlineNoteVacancyId(null)}
                          className="text-[#5B3E82] hover:text-[#2E1065]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <input
                        type="text"
                        maxLength={200}
                        value={inlineFactoryDraft}
                        onChange={(e) => setInlineFactoryDraft(e.target.value)}
                        placeholder={
                          lang === 'pl'
                            ? 'Nazwa zakładu / pracodawcy (np. LG Energy Solution)'
                            : lang === 'ua'
                              ? 'Назва заводу / роботодавця (напр. LG Energy Solution)'
                              : 'Название завода / работодателя (напр. LG Energy Solution)'
                        }
                        className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 text-xs font-bold text-[#2E1065] placeholder:font-normal placeholder:text-[#6B4C8A]/80 focus:border-[#9333EA] focus:outline-none"
                      />

                      <textarea
                        rows={2}
                        maxLength={1500}
                        value={inlineNoteDraft}
                        onChange={(e) => setInlineNoteDraft(e.target.value)}
                        placeholder={
                          lang === 'pl'
                            ? 'Komentarz lub link dla siebie (np. koordynator, stawka partnera, https://...)'
                            : lang === 'ua'
                              ? 'Коментар або посилання для себе (напр. координатор, умови, https://...)'
                              : 'Комментарий или ссылка для себя (напр. координатор, условия партнёра, https://...)'
                        }
                        className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 text-xs font-medium text-[#2E1065] placeholder:text-[#6B4C8A]/80 focus:border-[#9333EA] focus:outline-none"
                      />

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setInlineNoteVacancyId(null)}
                          className="rounded-lg border border-amber-900/20 bg-[#FAF0D7] px-3 py-1.5 text-xs font-semibold text-[#5B3E82]"
                        >
                          {vt.cancel}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveInlineNote(v.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#9333EA] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#7E22CE]"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>{vt.save}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Actions — explicit readable labels for Edit, Delete, Link & Post */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(v)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-purple-300 bg-[#F3E8FF] px-3 py-1.5 text-xs font-bold text-[#6B21A8] transition-colors hover:border-[#9333EA] hover:bg-[#E9D5FF] hover:text-[#2E1065] whitespace-nowrap"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>{lang === 'ua' ? 'Редагувати' : lang === 'pl' ? 'Edytuj' : 'Редактировать'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopyDirectLink(v.id)}
                    title={vt.copyDirectLink}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-purple-200 bg-white/95 px-3 py-1.5 text-xs font-bold text-[#7E22CE] hover:border-[#C084FC] hover:bg-[#F3E8FF] whitespace-nowrap"
                  >
                    {copiedLinkId === v.id ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Link2 className="h-3.5 w-3.5" />
                    )}
                    <span>{vt.copyDirectLink}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPostVacancy(v)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#C084FC] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#A855F7] whitespace-nowrap"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{vt.createPost}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDuplicateVacancy(v)}
                    title={vt.duplicate}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-purple-200 bg-white/90 text-[#5B3E82] hover:border-[#C084FC] hover:bg-[#F3E8FF] hover:text-[#2E1065]"
                  >
                    <Copy className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleArchive(v.id)}
                    title={v.status === 'active' ? vt.archive : vt.restore}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-purple-200 bg-white/90 text-[#5B3E82] hover:border-[#C084FC] hover:bg-[#F3E8FF] hover:text-[#2E1065]"
                  >
                    {v.status === 'active' ? (
                      <Archive className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>

                  {confirmDeleteId === v.id ? (
                    <div className="flex items-center gap-1 rounded-xl border border-rose-300 bg-rose-50 px-2 py-1">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteVacancy(v.id);
                          setConfirmDeleteId(null);
                        }}
                        className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-bold text-white"
                      >
                        {vt.delete}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-lg px-2 py-1 text-xs font-semibold text-rose-800"
                      >
                        ✕
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(v.id)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-200 bg-white/95 px-3 py-1.5 text-xs font-bold text-rose-700 hover:border-rose-300 hover:bg-rose-50 whitespace-nowrap"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{vt.delete}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Create / Edit Vacancy Modal */}
      <AnimatePresence>
        {editorOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setEditorOpen(false)}
              className="fixed inset-0 bg-[#2E1065]/45 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.97 }}
              className="glass-panel-strong relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl"
            >
              <div className="flex items-center justify-between border-b border-purple-200/80 px-6 py-4">
                <h2 className="text-lg font-extrabold text-[#2E1065]">
                  {editingId ? vt.editVacancy : vt.createVacancy}
                </h2>
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSave} className="flex flex-1 flex-col overflow-hidden">
                <div className="space-y-4 overflow-y-auto p-6">
                  <div className="space-y-3 rounded-2xl border border-amber-900/20 bg-[#F3E4BE]/90 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex rounded-xl border border-amber-900/20 bg-[#FAF0D7] p-1">
                        <button
                          type="button"
                          onClick={() => setMultiLang(false)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                            !multiLang ? 'bg-[#9333EA] text-white' : 'text-[#5B3E82]'
                          }`}
                        >
                          {vt.singleLangMode}
                        </button>
                        <button
                          type="button"
                          onClick={() => setMultiLang(true)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                            multiLang ? 'bg-[#9333EA] text-white' : 'text-[#5B3E82]'
                          }`}
                        >
                          {vt.multiLangMode}
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {multiLang && (
                          <div className="inline-flex rounded-xl border border-amber-900/20 bg-[#FAF0D7] p-1">
                            {(['ua', 'pl', 'ru'] as Language[]).map((l) => (
                              <button
                                key={l}
                                type="button"
                                onClick={() => setEditorLangTab(l)}
                                className={`rounded-lg px-3 py-1 text-xs font-bold uppercase ${
                                  editorLangTab === l
                                    ? 'bg-[#9333EA] text-white'
                                    : 'text-[#5B3E82]'
                                }`}
                              >
                                {l}
                              </button>
                            ))}
                          </div>
                        )}

                        <button
                          type="button"
                          disabled={translating}
                          onClick={handleTranslateNow}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-purple-400/60 bg-[#F3E8FF] px-3 py-1.5 text-xs font-bold text-[#6B21A8] transition-colors hover:border-[#9333EA] hover:bg-[#E9D5FF] disabled:opacity-60 whitespace-nowrap"
                        >
                          {translating ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Languages className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {translating
                              ? lang === 'pl'
                                ? 'Tłumaczenie...'
                                : lang === 'ua'
                                  ? 'Перекладаємо...'
                                  : 'Переводим...'
                              : lang === 'pl'
                                ? 'Przetłumacz UA/PL/RU'
                                : lang === 'ua'
                                  ? 'Перекласти UA/PL/RU'
                                  : 'Перевести UA/PL/RU'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {!multiLang && (
                      <label className="flex cursor-pointer items-center gap-2.5 border-t border-amber-900/15 pt-2.5 text-xs font-bold text-[#2E1065]">
                        <input
                          type="checkbox"
                          checked={autoTranslateOnSave}
                          onChange={(e) => setAutoTranslateOnSave(e.target.checked)}
                          className="h-4 w-4 shrink-0 accent-[#9333EA]"
                        />
                        <span>
                          {lang === 'pl'
                            ? 'Automatycznie przetłumacz na UA, PL i RU przy zapisie'
                            : lang === 'ua'
                              ? 'Автоматично перекладати на UA, PL та RU під час збереження'
                              : 'Автоматически переводить на UA, PL и RU при сохранении'}
                        </span>
                      </label>
                    )}

                    {translateError && (
                      <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                        {translateError}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                      {vt.titleLabel} {multiLang ? `(${editorLangTab.toUpperCase()})` : ''} *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={200}
                      value={currentFieldValue(title)}
                      onChange={(e) => updateLocalizedField(setTitle, e.target.value)}
                      className={inputBase}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                        {dict.filters.countryLabel}
                      </label>
                      <select
                        value={editorCountryCode}
                        onChange={(e) => handleEditorCountryChange(e.target.value as CountryCode)}
                        className={inputBase}
                      >
                        {EUROPEAN_COUNTRIES.map((country) => (
                          <option key={country.code} value={country.code}>
                            {country.flag} {pickLocalized(country.name, lang)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                        {vt.cityLabel}
                      </label>
                      <select
                        value={cityId}
                        onChange={(e) => setCityId(e.target.value)}
                        className={inputBase}
                      >
                        {editorCitiesForCountry.map((c) => (
                          <option key={c.id} value={c.id}>
                            {pickLocalized(c.name, lang)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                        {vt.categoryLabel}
                      </label>
                      <select
                        value={categoryId}
                        onChange={(e) => setCategoryId(e.target.value)}
                        className={inputBase}
                      >
                        {categories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {pickLocalized(cat.name, lang)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                        {vt.salaryLabel} {multiLang ? `(${editorLangTab.toUpperCase()})` : ''}
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={120}
                        value={currentFieldValue(salary)}
                        onChange={(e) => updateLocalizedField(setSalary, e.target.value)}
                        className={inputBase}
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                        {vt.statusLabel}
                      </label>
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value as VacancyStatus)}
                        className={inputBase}
                      >
                        <option value="active">{dict.vacancy.active}</option>
                        <option value="archived">{dict.vacancy.archived}</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <span className="mb-2 block text-xs font-bold text-[#2E1065]">
                      {vt.tagsLabel}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {ALL_TAGS.map((t) => {
                        const active = tags.includes(t);
                        return (
                          <button
                            key={t}
                            type="button"
                            onClick={() => toggleTag(t)}
                            className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                              active
                                ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                : 'border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82]'
                            }`}
                          >
                            {dict.tags[t]}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                      {vt.shortDescLabel} {multiLang ? `(${editorLangTab.toUpperCase()})` : ''}
                    </label>
                    <textarea
                      rows={2}
                      maxLength={600}
                      value={currentFieldValue(shortDesc)}
                      onChange={(e) => updateLocalizedField(setShortDesc, e.target.value)}
                      className={inputBase}
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                      {vt.fullDescLabel} {multiLang ? `(${editorLangTab.toUpperCase()})` : ''}
                    </label>
                    <textarea
                      rows={5}
                      maxLength={4000}
                      value={currentFieldValue(fullDesc)}
                      onChange={(e) => updateLocalizedField(setFullDesc, e.target.value)}
                      className={inputBase}
                    />
                  </div>

                  {/* Strictly Private Admin-Only Factory & Note Box */}
                  <div className="space-y-3 rounded-2xl border border-purple-400/50 bg-[#F3E8FF]/70 p-4">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-[#6B21A8]">
                      <Lock className="h-4 w-4 shrink-0" />
                      <span>
                        {lang === 'pl'
                          ? 'Tylko dla Ciebie w CRM (NIE publikuje się na stronie)'
                          : lang === 'ua'
                            ? 'Тільки для вас у CRM (НЕ публікується на сайті)'
                            : 'Только для вас в CRM (НЕ публикуется на сайте)'}
                      </span>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                        {lang === 'pl'
                          ? 'Nazwa zakładu / pracodawcy (wewnętrzna)'
                          : lang === 'ua'
                            ? 'Назва заводу / роботодавця (внутрішня)'
                            : 'Название завода / работодателя (внутреннее)'}
                      </label>
                      <input
                        type="text"
                        maxLength={200}
                        value={privateFactoryName}
                        onChange={(e) => setPrivateFactoryName(e.target.value)}
                        placeholder={
                          lang === 'pl'
                            ? 'Np. LG Energy Solution, Biskupice'
                            : lang === 'ua'
                              ? 'Напр. LG Energy Solution, Biskupice'
                              : 'Напр. LG Energy Solution, Biskupice'
                        }
                        className={inputBase}
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                        {lang === 'pl'
                          ? 'Prywatny komentarz / link dla rekrutera'
                          : lang === 'ua'
                            ? 'Особистий коментар / посилання для рекрутера'
                            : 'Личный комментарий / ссылка для рекрутера'}
                      </label>
                      <textarea
                        rows={3}
                        maxLength={1500}
                        value={privateNote}
                        onChange={(e) => setPrivateNote(e.target.value)}
                        placeholder={
                          lang === 'pl'
                            ? 'Koordynator, stawka partnera, link do tabeli (https://...) — widoczne wyłącznie w CRM'
                            : lang === 'ua'
                              ? 'Координатор, умови партнера, посилання на таблицю (https://...) — видно лише в CRM'
                              : 'Координатор, условия партнёра, ссылка на таблицу (https://...) — видно только в CRM'
                        }
                        className={inputBase}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 border-t border-amber-900/20 bg-[#EFE1B8]/90 px-6 py-4">
                  <button
                    type="button"
                    disabled={translating}
                    onClick={() => setEditorOpen(false)}
                    className="min-h-[42px] rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-4 py-2 text-sm font-semibold text-[#5B3E82] disabled:opacity-60"
                  >
                    {vt.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={translating}
                    className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-6 py-2 text-sm font-bold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#9333EA] disabled:opacity-70"
                  >
                    {translating && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>
                      {translating
                        ? lang === 'pl'
                          ? 'Tłumaczenie i zapis...'
                          : lang === 'ua'
                            ? 'Перекладаємо й зберігаємо...'
                            : 'Переводим и сохраняем...'
                        : vt.save}
                    </span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Social Media Post Generator Modal */}
      <SocialPostModal
        vacancy={postVacancy}
        cities={cities}
        categories={categories}
        uiLang={lang}
        onClose={() => setPostVacancy(null)}
      />
    </div>
  );
}
