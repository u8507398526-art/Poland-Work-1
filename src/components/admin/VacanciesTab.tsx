import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Archive,
  Check,
  Copy,
  Edit3,
  Eye,
  Link2,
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
  Language,
  LocalizedText,
  Vacancy,
  VacancyStatus,
  VacancyTag,
} from '../../types';
import { buildVacancyDirectUrl } from '../../utils/postGenerator';
import { SocialPostModal } from './SocialPostModal';

interface VacanciesTabProps {
  lang: Language;
  vacancies: Vacancy[];
  cities: City[];
  categories: Category[];
  onSaveVacancy: (vacancy: Vacancy) => void;
  onDuplicateVacancy: (vacancy: Vacancy) => void;
  onToggleArchive: (vacancyId: string) => void;
  onDeleteVacancy: (vacancyId: string) => void;
  onShowToast: (msg: string) => void;
}

const ALL_TAGS: VacancyTag[] = ['housing', 'noExperience', 'forCouples', 'urgent'];

function emptyLocalized(): LocalizedText {
  return { ru: '', ua: '', pl: '' };
}

export function VacanciesTab({
  lang,
  vacancies,
  cities,
  categories,
  onSaveVacancy,
  onDuplicateVacancy,
  onToggleArchive,
  onDeleteVacancy,
  onShowToast,
}: VacanciesTabProps) {
  const dict = translations[lang];
  const vt = dict.admin.vacanciesTab;

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | VacancyStatus>('all');
  const [postVacancy, setPostVacancy] = useState<Vacancy | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);

  // Editor modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [multiLang, setMultiLang] = useState(false);
  const [editorLangTab, setEditorLangTab] = useState<Language>(lang);

  const [title, setTitle] = useState<LocalizedText>(emptyLocalized());
  const [salary, setSalary] = useState<LocalizedText>(emptyLocalized());
  const [shortDesc, setShortDesc] = useState<LocalizedText>(emptyLocalized());
  const [fullDesc, setFullDesc] = useState<LocalizedText>(emptyLocalized());
  const [cityId, setCityId] = useState(cities[0]?.id || '');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || '');
  const [tags, setTags] = useState<VacancyTag[]>(['housing']);
  const [status, setStatus] = useState<VacancyStatus>('active');

  const filteredVacancies = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vacancies.filter((v) => {
      if (statusFilter !== 'all' && v.status !== statusFilter) return false;
      if (!q) return true;
      const haystack = [
        v.title.ru,
        v.title.ua,
        v.title.pl,
        v.salary.ru,
        v.shortDescription.ru,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [vacancies, search, statusFilter]);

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
    setEditorLangTab(lang);
    setTitle(emptyLocalized());
    setSalary(emptyLocalized());
    setShortDesc(emptyLocalized());
    setFullDesc(emptyLocalized());
    setCityId(cities[0]?.id || '');
    setCategoryId(categories[0]?.id || '');
    setTags(['housing']);
    setStatus('active');
    setEditorOpen(true);
  };

  const openEdit = (v: Vacancy) => {
    setEditingId(v.id);
    const hasDistinctTranslations =
      v.title.ru !== v.title.ua || v.title.ru !== v.title.pl;
    setMultiLang(hasDistinctTranslations);
    setEditorLangTab(lang);
    setTitle({ ...v.title });
    setSalary({ ...v.salary });
    setShortDesc({ ...v.shortDescription });
    setFullDesc({ ...v.fullDescription });
    setCityId(v.cityId);
    setCategoryId(v.categoryId);
    setTags([...v.tags]);
    setStatus(v.status);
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

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const fallbackTitle = title.ru || title.ua || title.pl;
    if (!fallbackTitle.trim()) return;

    const normalize = (loc: LocalizedText): LocalizedText => {
      const fb = loc[lang]?.trim() || loc.ru.trim() || loc.ua.trim() || loc.pl.trim();
      return {
        ru: loc.ru.trim() || fb,
        ua: loc.ua.trim() || fb,
        pl: loc.pl.trim() || fb,
      };
    };

    const existing = editingId ? vacancies.find((v) => v.id === editingId) : undefined;

    onSaveVacancy({
      id: editingId || `vac-${Date.now()}`,
      title: normalize(title),
      cityId,
      categoryId,
      salary: normalize(salary),
      tags,
      shortDescription: normalize(shortDesc),
      fullDescription: normalize(fullDesc),
      status,
      createdAt: existing?.createdAt || new Date().toISOString(),
    });
    setEditorOpen(false);
  };

  const inputBase =
    'w-full rounded-xl border border-purple-200 bg-white/95 px-3.5 py-2.5 text-sm text-[#2E1065] placeholder:text-[#8E73B0] focus:border-[#9333EA] focus:outline-none focus:ring-2 focus:ring-[#E9D5FF]';

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="glass-panel flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#8E73B0]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={vt.searchPlaceholder}
              className="w-full rounded-xl border border-purple-200 bg-white/90 py-2 pr-3.5 pl-10 text-sm text-[#2E1065] placeholder:text-[#8E73B0] focus:border-[#9333EA] focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | VacancyStatus)}
            className="rounded-xl border border-purple-200 bg-white/90 px-3.5 py-2 text-sm font-medium text-[#2E1065] focus:border-[#9333EA] focus:outline-none"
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
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                        v.status === 'active'
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                          : 'border-purple-200 bg-purple-50 text-[#6B4C8A]'
                      }`}
                    >
                      {v.status === 'active' ? dict.vacancy.active : dict.vacancy.archived}
                    </span>
                    <span className="font-semibold text-[#7E22CE]">
                      {city ? pickLocalized(city.name, lang) : '—'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{category ? pickLocalized(category.name, lang) : '—'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono font-bold text-[#9333EA] tabular-nums">
                      {pickLocalized(v.salary, lang)}
                    </span>
                  </div>

                  <h3 className="mt-1.5 text-base font-extrabold text-[#2E1065]">
                    {pickLocalized(v.title, lang)}
                  </h3>

                  <p className="mt-1 line-clamp-1 text-xs text-[#5B3E82]">
                    {pickLocalized(v.shortDescription, lang)}
                  </p>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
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
                    onClick={() => openEdit(v)}
                    title={vt.editVacancy}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-purple-200 bg-white/90 text-[#5B3E82] hover:border-[#C084FC] hover:bg-[#F3E8FF] hover:text-[#2E1065]"
                  >
                    <Edit3 className="h-4 w-4" />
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
                      title={vt.delete}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-purple-200 bg-white/90 text-rose-600 hover:border-rose-300 hover:bg-rose-50"
                    >
                      <Trash2 className="h-4 w-4" />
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
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-purple-200 bg-white/80 text-[#5B3E82]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSave} className="flex flex-1 flex-col overflow-hidden">
                <div className="space-y-4 overflow-y-auto p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-purple-200/80 bg-[#F8F4FF] p-3">
                    <div className="inline-flex rounded-xl border border-purple-200 bg-white p-1">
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

                    {multiLang && (
                      <div className="inline-flex rounded-xl border border-purple-200 bg-white p-1">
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

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-[#2E1065]">
                        {vt.cityLabel}
                      </label>
                      <select
                        value={cityId}
                        onChange={(e) => setCityId(e.target.value)}
                        className={inputBase}
                      >
                        {cities.map((c) => (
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
                                : 'border-purple-200 bg-white text-[#5B3E82]'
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
                </div>

                <div className="flex items-center justify-end gap-3 border-t border-purple-200/80 bg-white/70 px-6 py-4">
                  <button
                    type="button"
                    onClick={() => setEditorOpen(false)}
                    className="min-h-[42px] rounded-xl border border-purple-200 bg-white px-4 py-2 text-sm font-semibold text-[#5B3E82]"
                  >
                    {vt.cancel}
                  </button>
                  <button
                    type="submit"
                    className="min-h-[42px] rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-6 py-2 text-sm font-bold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#9333EA]"
                  >
                    {vt.save}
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
