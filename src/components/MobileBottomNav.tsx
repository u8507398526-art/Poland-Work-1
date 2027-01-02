import React from 'react';
import { Briefcase, Calculator, MessageCircle, Sparkles, UserPlus } from 'lucide-react';
import { Language } from '../types';

interface MobileBottomNavProps {
  lang: Language;
  contactsOpen: boolean;
  onOpenQuiz: () => void;
  onOpenApplication: () => void;
  onToggleContacts: () => void;
}

const LABELS: Record<
  Language,
  { vacancies: string; quiz: string; form: string; calc: string; contact: string }
> = {
  ru: {
    vacancies: 'Вакансии',
    quiz: 'Подбор',
    form: 'Анкета',
    calc: 'Кальк.',
    contact: 'Связь',
  },
  ua: {
    vacancies: 'Вакансії',
    quiz: 'Підбір',
    form: 'Анкета',
    calc: 'Кальк.',
    contact: 'Зв’язок',
  },
  pl: {
    vacancies: 'Oferty',
    quiz: 'Dopasuj',
    form: 'Ankieta',
    calc: 'Kalk.',
    contact: 'Kontakt',
  },
};

export const MobileBottomNav = React.memo(function MobileBottomNav({
  lang,
  contactsOpen,
  onOpenQuiz,
  onOpenApplication,
  onToggleContacts,
}: MobileBottomNavProps) {
  const l = LABELS[lang];

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-[#4C1D95]/15 bg-[#FFFBF2]/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_24px_-12px_rgba(46,16,101,0.18)] backdrop-blur-md md:hidden"
    >
      <div className="mx-auto grid max-w-lg grid-cols-5 items-stretch px-1 py-1">
        <a
          href="#vacancies"
          className="flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10.5px] font-extrabold text-[#4C1D95] transition-colors active:bg-[#F5F0FF]"
        >
          <Briefcase className="h-4 w-4 text-[#4C1D95]" />
          <span className="truncate">{l.vacancies}</span>
        </a>

        <button
          type="button"
          onClick={onOpenQuiz}
          className="flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10.5px] font-extrabold text-[#4C1D95] transition-colors active:bg-[#F5F0FF]"
        >
          <Sparkles className="h-4 w-4 text-[#FF6B35]" />
          <span className="truncate">{l.quiz}</span>
        </button>

        <button
          type="button"
          onClick={onOpenApplication}
          className="flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl bg-gradient-to-r from-[#E8521D] to-[#FF6B35] px-1 text-[10.5px] font-extrabold text-white shadow-sm"
        >
          <UserPlus className="h-4 w-4 text-white" />
          <span className="truncate">{l.form}</span>
        </button>

        <a
          href="#calculator"
          className="flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10.5px] font-extrabold text-[#4C1D95] transition-colors active:bg-[#F5F0FF]"
        >
          <Calculator className="h-4 w-4 text-[#4C1D95]" />
          <span className="truncate">{l.calc}</span>
        </a>

        <button
          type="button"
          onClick={onToggleContacts}
          className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10.5px] font-extrabold transition-colors ${
            contactsOpen
              ? 'bg-[#2EC4B6]/20 text-[#0F6B62]'
              : 'text-[#4C1D95] active:bg-[#F5F0FF]'
          }`}
        >
          <MessageCircle
            className={`h-4 w-4 ${contactsOpen ? 'text-[#0F6B62]' : 'text-[#2EC4B6]'}`}
          />
          <span className="truncate">{l.contact}</span>
        </button>
      </div>
    </nav>
  );
});
