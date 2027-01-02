import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Calculator, Compass, Heart, Plane, Sparkles } from 'lucide-react';
import { Language } from '../types';

export interface PassportStampsState {
  routeChosen: boolean;
  savedFavorite: boolean;
  salaryCalculated: boolean;
  readyToDepart: boolean;
}

interface PassportStampBookProps {
  stamps: PassportStampsState;
  lang: Language;
  onJumpToFilters: () => void;
  onJumpToVacancies: () => void;
  onJumpToCalculator: () => void;
  onOpenQuiz: () => void;
}

interface StampMeta {
  key: keyof PassportStampsState;
  icon: React.ReactNode;
  code: string;
  label: Record<Language, string>;
  hint: Record<Language, string>;
  inkColor: string;
  rot: number;
}

const STAMPS: StampMeta[] = [
  {
    key: 'routeChosen',
    icon: <Compass className="h-3.5 w-3.5" />,
    code: '01',
    label: {
      ru: 'Маршрут выбран',
      ua: 'Маршрут обрано',
      pl: 'Kierunek wybrany',
    },
    hint: {
      ru: 'Выбери страну или фильтр',
      ua: 'Обери країну або фільтр',
      pl: 'Wybierz kraj lub filtr',
    },
    inkColor: 'border-[#4C1D95] text-[#4C1D95] bg-[#4C1D95]/[0.07]',
    rot: -2.2,
  },
  {
    key: 'savedFavorite',
    icon: <Heart className="h-3.5 w-3.5" />,
    code: '02',
    label: {
      ru: 'В закладках',
      ua: 'У закладках',
      pl: 'W ulubionych',
    },
    hint: {
      ru: 'Сохрани вакансию ♥',
      ua: 'Збережи вакансію ♥',
      pl: 'Zapisz ofertę ♥',
    },
    inkColor: 'border-rose-600 text-rose-700 bg-rose-500/[0.08]',
    rot: 1.8,
  },
  {
    key: 'salaryCalculated',
    icon: <Calculator className="h-3.5 w-3.5" />,
    code: '03',
    label: {
      ru: 'Доход посчитан',
      ua: 'Дохід пораховано',
      pl: 'Zarobki policzone',
    },
    hint: {
      ru: 'Проверь калькулятор',
      ua: 'Перевір калькулятор',
      pl: 'Sprawdź kalkulator',
    },
    inkColor: 'border-[#C84312] text-[#C84312] bg-[#FF6B35]/[0.08]',
    rot: -1.6,
  },
  {
    key: 'readyToDepart',
    icon: <Plane className="h-3.5 w-3.5" />,
    code: '04',
    label: {
      ru: 'Готов к выезду',
      ua: 'Готовий до виїзду',
      pl: 'Gotowy do wyjazdu',
    },
    hint: {
      ru: 'Пройди подбор или анкету',
      ua: 'Пройди підбір або анкету',
      pl: 'Zrób test lub ankietę',
    },
    inkColor: 'border-[#0F6B62] text-[#0F6B62] bg-[#2EC4B6]/[0.12]',
    rot: 2.3,
  },
];

export const PassportStampBook = React.memo(function PassportStampBook({
  stamps,
  lang,
  onJumpToFilters,
  onJumpToVacancies,
  onJumpToCalculator,
  onOpenQuiz,
}: PassportStampBookProps) {
  const prefersReducedMotion = useReducedMotion();
  const earnedCount = Object.values(stamps).filter(Boolean).length;
  const allEarned = earnedCount === STAMPS.length;

  const handleClick = (key: keyof PassportStampsState) => {
    if (key === 'routeChosen') onJumpToFilters();
    else if (key === 'savedFavorite') onJumpToVacancies();
    else if (key === 'salaryCalculated') onJumpToCalculator();
    else onOpenQuiz();
  };

  return (
    <div className="passport-paper-grain mt-5 rounded-3xl border border-[#4C1D95]/15 bg-white/95 px-4 py-3.5 shadow-sm shadow-[#4C1D95]/[0.05] sm:px-5 sm:py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-black tracking-wide text-[#4C1D95] uppercase">
            <Sparkles className="h-3.5 w-3.5 text-[#FF6B35]" />
            <span>
              {lang === 'pl'
                ? 'Pieczątki w paszporcie'
                : lang === 'ua'
                  ? 'Штампи у твоєму паспорті'
                  : 'Штампы в твоём паспорте'}
            </span>
          </span>
          <span className="font-hand text-xl leading-none font-bold text-[#0F6B62]">
            {allEarned
              ? lang === 'pl'
                ? '— wszystkie zebrane! 🎉'
                : lang === 'ua'
                  ? '— усі зібрано! 🎉'
                  : '— все собраны! 🎉'
              : lang === 'pl'
                ? 'zbierz przed wyjazdem'
                : lang === 'ua'
                  ? 'збери перед виїздом'
                  : 'собери перед выездом'}
          </span>
        </div>

        <span className="rounded-lg bg-[#4C1D95]/10 px-2.5 py-1 font-mono text-xs font-black text-[#4C1D95] tabular-nums">
          {earnedCount} / {STAMPS.length}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {STAMPS.map((s) => {
          const earned = stamps[s.key];
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => handleClick(s.key)}
              className={`group relative flex min-h-[56px] items-center gap-2.5 rounded-2xl border-2 px-3 py-2 text-left transition-all ${
                earned
                  ? `${s.inkColor} border-double shadow-xs`
                  : 'border-dashed border-[#4C1D95]/22 bg-[#FFFBF2]/75 text-[#563C7A] hover:border-[#4C1D95]/45 hover:bg-[#F5F0FF]/70'
              }`}
              style={
                earned
                  ? { transform: `rotate(${s.rot}deg)` }
                  : undefined
              }
            >
              <motion.span
                key={earned ? 'earned' : 'locked'}
                initial={
                  earned && !prefersReducedMotion
                    ? { scale: 1.55, opacity: 0, rotate: -14 }
                    : false
                }
                animate={{ scale: 1, opacity: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 420, damping: 18 }}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
                  earned
                    ? 'border-current bg-white/80'
                    : 'border-dashed border-[#4C1D95]/25 bg-white text-[#563C7A]/70'
                }`}
              >
                {s.icon}
              </motion.span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[11px] font-black tracking-wide uppercase">
                  {earned ? `✓ ${s.label[lang]}` : s.label[lang]}
                </div>
                <div className="truncate text-[11px] font-semibold opacity-80">
                  {earned
                    ? lang === 'pl'
                      ? 'Zaliczone'
                      : lang === 'ua'
                        ? 'Поставлено'
                        : 'Поставлен'
                    : s.hint[lang]}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
});
