import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Building2,
  Check,
  ClipboardList,
  Copy,
  Lock,
  MessageCircle,
  Phone,
  Save,
  Send,
  User,
  X,
} from 'lucide-react';
import { pickLocalized } from '../../i18n/translations';
import {
  Candidate,
  City,
  Language,
  PartnerAgency,
  Vacancy,
  VacancyPrivateNote,
} from '../../types';
import {
  buildCandidateDocsMessage,
  buildTelegramShareLink,
  buildViberShareLink,
  buildWhatsAppTextLink,
  CATALOG_COMPANY_PRESETS,
  DEFAULT_CHECKLIST_PLACEHOLDER,
  extractCompanyFromNote,
  findMatchingAgency,
} from '../../utils/handoverTemplates';

interface VacancyHandoverModalProps {
  vacancy: Vacancy | null;
  privateNote?: VacancyPrivateNote;
  agencies: PartnerAgency[];
  candidates: Candidate[];
  cities: City[];
  handoverIntro?: string;
  lang: Language;
  onClose: () => void;
  onSaveVacancyNote: (
    vacancyId: string,
    factoryName: string,
    note: string,
    maxAgeLimit?: number | null,
    agencyName?: string
  ) => void;
  onSaveAgency: (agency: PartnerAgency) => Promise<void> | void;
  onShowToast: (msg: string) => void;
}

export function VacancyHandoverModal({
  vacancy,
  privateNote,
  agencies,
  candidates,
  cities,
  handoverIntro,
  lang,
  onClose,
  onSaveVacancyNote,
  onSaveAgency,
  onShowToast,
}: VacancyHandoverModalProps) {
  const [companyInput, setCompanyInput] = useState('');
  const [checklistDraft, setChecklistDraft] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [candidateSearch, setCandidateSearch] = useState('');
  const [copied, setCopied] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);

  const companySuggestions = useMemo(() => {
    const map = new Map<string, string>();
    agencies.forEach((a) => {
      const clean = a.name.trim();
      if (clean) map.set(clean.toLowerCase(), clean);
    });
    CATALOG_COMPANY_PRESETS.forEach((p) => {
      if (!map.has(p.toLowerCase())) map.set(p.toLowerCase(), p);
    });
    return Array.from(map.values()).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true })
    );
  }, [agencies]);

  const matchedAgency = useMemo(
    () => findMatchingAgency(companyInput, agencies),
    [companyInput, agencies]
  );

  // Sync modal state when opening a vacancy
  useEffect(() => {
    if (!vacancy) return;
    const initialCompany = extractCompanyFromNote(privateNote);
    setCompanyInput(initialCompany);
    const ag = findMatchingAgency(initialCompany, agencies);
    setChecklistDraft(ag?.candidateChecklist || '');
    setRecipientPhone('');
    setRecipientName('');
    setCandidateSearch('');
    setCopied(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vacancy?.id]);

  // When user picks another existing agency in the input/chips, load its saved checklist
  const handleSelectCompany = (name: string) => {
    setCompanyInput(name);
    const ag = findMatchingAgency(name, agencies);
    if (ag) {
      setChecklistDraft(ag.candidateChecklist || '');
    }
  };

  const filteredCandidates = useMemo(() => {
    const q = candidateSearch.trim().toLowerCase();
    const base = candidates.filter((c) => c.phone.trim().length >= 7);
    if (!q) return base.slice(0, 8);
    return base
      .filter((c) =>
        [c.fullName, c.phone, c.currentCity].join(' ').toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [candidates, candidateSearch]);

  if (!vacancy) return null;

  const city = cities.find((c) => c.id === vacancy.cityId);
  const cityName = city ? pickLocalized(city.name, lang) : '';
  const vacancyTitle = pickLocalized(vacancy.title, lang);

  const formattedMessage = checklistDraft.trim()
    ? buildCandidateDocsMessage({
        checklist: checklistDraft,
        vacancyTitle,
        cityName,
        candidateName: recipientName,
        customIntro: handoverIntro,
        lang,
      })
    : '';

  const currentSavedCompany = extractCompanyFromNote(privateNote);
  const companyChanged =
    companyInput.trim().toLowerCase() !== currentSavedCompany.trim().toLowerCase();
  const checklistChanged =
    checklistDraft.trim() !== (matchedAgency?.candidateChecklist || '').trim();

  const handleSaveCompanyAndChecklist = async () => {
    const cleanCompany = companyInput.trim();
    const cleanChecklist = checklistDraft.trim();
    setSavingTemplate(true);
    try {
      // 1. Link company to this vacancy's private note
      onSaveVacancyNote(
        vacancy.id,
        privateNote?.factoryName || cleanCompany,
        privateNote?.note || '',
        privateNote?.maxAgeLimit ?? null,
        cleanCompany
      );

      // 2. Save or update checklist on the PartnerAgency record if company name is set
      if (cleanCompany && (cleanChecklist || matchedAgency)) {
        const nowIso = new Date().toISOString();
        const agencyPayload: PartnerAgency = matchedAgency
          ? {
              ...matchedAgency,
              candidateChecklist: cleanChecklist,
              updatedAt: nowIso,
            }
          : {
              id: `ag-${Date.now()}`,
              name: cleanCompany,
              coordinatorName: '',
              phone: '',
              messenger: '',
              defaultAmount: 0,
              defaultCurrency: 'PLN',
              defaultPaymentTermDays: 14,
              factories: '',
              notes: '',
              candidateChecklist: cleanChecklist,
              createdAt: nowIso,
              updatedAt: nowIso,
            };
        await onSaveAgency(agencyPayload);
      }

      onShowToast(
        lang === 'pl'
          ? 'Zapisano firmę i listę dokumentów!'
          : lang === 'ua'
            ? 'Компанію та список документів збережено!'
            : 'Компания и список документов сохранены!'
      );
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleCopyMessage = async () => {
    if (!formattedMessage) return;
    try {
      await navigator.clipboard.writeText(formattedMessage);
    } catch {
      const area = document.createElement('textarea');
      area.value = formattedMessage;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
    }
    setCopied(true);
    onShowToast(
      lang === 'pl'
        ? 'Skopiowano wiadomość z dokumentami!'
        : lang === 'ua'
          ? 'Повідомлення з документами скопійовано!'
          : 'Текст со списком документов скопирован!'
    );
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
      >
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-[#2E1065]/45 backdrop-blur-sm"
        />

        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 14 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 14 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="glass-panel-strong relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-3 border-b border-amber-900/15 px-6 py-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <ClipboardList className="h-5 w-5 shrink-0 text-[#9333EA]" />
                <h2 className="text-base font-extrabold text-[#2E1065] sm:text-lg">
                  {lang === 'pl'
                    ? 'Dokumenty / Ankieta do wysłania kandydatowi'
                    : lang === 'ua'
                      ? 'Документи / Анкета для кандидата'
                      : 'Документы / Анкета для кандидата'}
                </h2>
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/70 bg-amber-100/90 px-2 py-0.5 text-[10px] font-bold text-amber-950">
                  <Lock className="h-2.5 w-2.5" />
                  CRM
                </span>
              </div>
              <p className="mt-1 truncate text-xs font-semibold text-[#5B3E82]">
                {vacancyTitle}
                {cityName ? ` · ${cityName}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82] hover:bg-[#F3E8FF]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-4 overflow-y-auto p-6">
            {/* 1. Partner Company Selector */}
            <div className="space-y-2 rounded-2xl border border-purple-300/80 bg-[#F3E8FF]/70 p-4">
              <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#2E1065]">
                <Building2 className="h-4 w-4 text-[#7E22CE]" />
                <span>
                  {lang === 'pl'
                    ? 'Firma partnerska (np. Компания 5) — tylko w CRM'
                    : lang === 'ua'
                      ? 'Компанія-партнер (напр. Компания 5) — тільки в CRM'
                      : 'Компания-партнёр (напр. Компания 5) — только в CRM'}
                </span>
              </label>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  list="handover-company-list"
                  maxLength={200}
                  value={companyInput}
                  onChange={(e) => handleSelectCompany(e.target.value)}
                  placeholder="Компания 5"
                  className="min-w-[180px] flex-1 rounded-xl border border-purple-300 bg-[#FFF8E6] px-3 py-2 text-sm font-bold text-[#2E1065] placeholder:font-normal placeholder:text-[#8E73B0] focus:border-[#9333EA] focus:outline-none"
                />
                <datalist id="handover-company-list">
                  {companySuggestions.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>

              {/* Quick chips of agencies that already have checklists */}
              {agencies.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {agencies.slice(0, 14).map((ag) => {
                    const active =
                      ag.name.trim().toLowerCase() === companyInput.trim().toLowerCase();
                    const hasDocs = Boolean(ag.candidateChecklist?.trim());
                    return (
                      <button
                        key={ag.id}
                        type="button"
                        onClick={() => handleSelectCompany(ag.name)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors ${
                          active
                            ? 'border-[#9333EA] bg-[#9333EA] text-white'
                            : hasDocs
                              ? 'border-emerald-400/70 bg-emerald-50 text-emerald-950 hover:border-[#9333EA]'
                              : 'border-amber-900/20 bg-[#FAF0D7] text-[#4A2B73] hover:border-[#9333EA]'
                        }`}
                      >
                        <span>{ag.name}</span>
                        {hasDocs && <span className="text-[10px]">✓</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 2. Checklist Editor / Preview */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-extrabold text-[#2E1065]">
                  {companyInput.trim()
                    ? lang === 'pl'
                      ? `Lista dokumentów / ankieta dla «${companyInput.trim()}»`
                      : lang === 'ua'
                        ? `Список документів / анкета для «${companyInput.trim()}»`
                        : `Список документов / анкета для «${companyInput.trim()}»`
                    : lang === 'pl'
                      ? 'Jakie dokumenty i dane potrzebne od kandydata'
                      : lang === 'ua'
                        ? 'Які документи та дані потрібні від кандидата'
                        : 'Какие документы и данные нужны от кандидата'}
                </label>

                {(companyChanged || checklistChanged) && companyInput.trim() && (
                  <button
                    type="button"
                    disabled={savingTemplate}
                    onClick={handleSaveCompanyAndChecklist}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#9333EA] px-2.5 py-1 text-[11px] font-extrabold text-white shadow-xs hover:bg-[#7E22CE] disabled:opacity-60"
                  >
                    <Save className="h-3 w-3" />
                    <span>
                      {lang === 'pl'
                        ? 'Zapisz w bazie'
                        : lang === 'ua'
                          ? 'Зберегти в базі'
                          : 'Сохранить для компании'}
                    </span>
                  </button>
                )}
              </div>

              <textarea
                rows={6}
                maxLength={4000}
                value={checklistDraft}
                onChange={(e) => setChecklistDraft(e.target.value)}
                placeholder={DEFAULT_CHECKLIST_PLACEHOLDER[lang]}
                className="w-full rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3.5 py-2.5 text-xs leading-relaxed text-[#2E1065] placeholder:text-[#8E73B0] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
              />
            </div>

            {/* 3. Optional Recipient Phone / Candidate Quick Picker */}
            <div className="space-y-2 rounded-2xl border border-amber-900/15 bg-[#EFE1B8]/65 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#2E1065]">
                <Phone className="h-3.5 w-3.5 text-[#7E22CE]" />
                <span>
                  {lang === 'pl'
                    ? 'Komu wysłać na telefon (opcjonalnie — do bezpośredniego WhatsApp)'
                    : lang === 'ua'
                      ? 'Кому відправити на телефон (необовʼязково — для прямого WhatsApp)'
                      : 'Кому отправить на телефон (необязательно — сразу откроет чат WhatsApp)'}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={recipientPhone}
                  onChange={(e) => setRecipientPhone(e.target.value)}
                  placeholder="+48 500 000 000 / +380..."
                  className="rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 font-mono text-xs font-bold text-[#2E1065] placeholder:font-sans placeholder:font-normal placeholder:text-[#8E73B0] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                />
                <input
                  type="text"
                  value={candidateSearch}
                  onChange={(e) => setCandidateSearch(e.target.value)}
                  placeholder={
                    lang === 'pl'
                      ? 'Lub wybierz kandydata z bazy...'
                      : lang === 'ua'
                        ? 'Або знайдіть кандидата в базі...'
                        : 'Или найдите кандидата в базе...'
                  }
                  className="rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2 text-xs font-medium text-[#2E1065] placeholder:text-[#8E73B0] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none"
                />
              </div>

              {filteredCandidates.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {filteredCandidates.map((c) => {
                    const selected = recipientPhone === c.phone && recipientName === c.fullName;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setRecipientPhone(c.phone);
                          setRecipientName(c.fullName);
                        }}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors ${
                          selected
                            ? 'border-[#9333EA] bg-[#9333EA] text-white'
                            : 'border-amber-900/20 bg-[#FAF0D7] text-[#3B1F60] hover:border-[#9333EA]'
                        }`}
                      >
                        <User className="h-3 w-3 shrink-0" />
                        <span className="max-w-[140px] truncate">{c.fullName}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 4. Ready Message Preview */}
            {formattedMessage && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-[#6B4C8A]">
                  <span>
                    {lang === 'pl'
                      ? 'Gotowa wiadomość (bez nazwy firmy-partnera):'
                      : lang === 'ua'
                        ? 'Готове повідомлення (без внутрішньої назви компанії):'
                        : 'Готовое сообщение для кандидата (без секретного номера компании):'}
                  </span>
                </div>
                <pre className="max-h-40 overflow-y-auto rounded-xl border border-purple-200 bg-[#FFF8E6] p-3 font-sans text-xs leading-relaxed whitespace-pre-wrap text-[#2E1065]">
                  {formattedMessage}
                </pre>
              </div>
            )}
          </div>

          {/* Footer 1-Click Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-900/15 bg-[#EFE1B8]/90 px-6 py-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!formattedMessage}
                onClick={handleCopyMessage}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#2E1065] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#4C1D95] disabled:opacity-40"
              >
                {copied ? (
                  <Check className="h-4 w-4 text-emerald-300" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                <span>
                  {lang === 'pl'
                    ? 'Kopiuj tekst'
                    : lang === 'ua'
                      ? 'Скопіювати текст'
                      : 'Скопировать текст'}
                </span>
              </button>

              {formattedMessage && (
                <>
                  <a
                    href={buildWhatsAppTextLink(recipientPhone, formattedMessage)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#166534] px-3.5 py-2 text-xs font-extrabold text-white hover:opacity-90"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>WhatsApp</span>
                  </a>
                  <a
                    href={buildViberShareLink(formattedMessage)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#9333EA] px-3.5 py-2 text-xs font-extrabold text-white hover:opacity-90"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>Viber</span>
                  </a>
                  <a
                    href={buildTelegramShareLink(formattedMessage)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#7E22CE] px-3.5 py-2 text-xs font-extrabold text-white hover:opacity-90"
                  >
                    <Send className="h-4 w-4" />
                    <span>Telegram</span>
                  </a>
                </>
              )}
            </div>

            {(companyChanged || checklistChanged) && companyInput.trim() ? (
              <button
                type="button"
                disabled={savingTemplate}
                onClick={handleSaveCompanyAndChecklist}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#9333EA] disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                <span>
                  {lang === 'pl' ? 'Zapisz' : lang === 'ua' ? 'Зберегти' : 'Сохранить'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-4 py-2 text-xs font-bold text-[#5B3E82]"
              >
                {lang === 'pl' ? 'Zamknij' : lang === 'ua' ? 'Закрити' : 'Закрыть'}
              </button>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
