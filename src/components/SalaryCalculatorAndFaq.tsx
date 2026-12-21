import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, Calculator, ChevronDown, HelpCircle, X } from 'lucide-react';
import { translations } from '../i18n/translations';
import { Language, Vacancy } from '../types';
import { CalculatorVacancyPreset } from '../utils/vacancySalaryParser';

export interface CurrencyRates {
  plnToEur: number;
  plnToUah: number;
}

interface SalaryCalculatorAndFaqProps {
  lang: Language;
  preset?: CalculatorVacancyPreset | null;
  currencyRates?: CurrencyRates;
  onClearPreset?: () => void;
  onOpenApplication: (vacancy?: Vacancy | null) => void;
}

const HOUR_PRESETS = [168, 200, 220, 240, 260];
const HOUSING_PRESETS = [0, 450, 600, 700, 800];
const DEFAULT_RATES: CurrencyRates = { plnToEur: 0.2247, plnToUah: 10.89 };

export function SalaryCalculatorAndFaq({
  lang,
  preset = null,
  currencyRates = DEFAULT_RATES,
  onClearPreset,
  onOpenApplication,
}: SalaryCalculatorAndFaqProps) {
  const dict = translations[lang];
  const calc = dict.calculator;
  const faq = dict.faq;

  const [hourlyRate, setHourlyRate] = useState(29);
  const [hours, setHours] = useState(220);
  const [isUnder26, setIsUnder26] = useState(false);
  const [usesEmployerHousing, setUsesEmployerHousing] = useState(true);
  const [housingCostInput, setHousingCostInput] = useState('450');

  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  useEffect(() => {
    if (!preset) return;
    setHourlyRate(preset.hourlyRate);
    setUsesEmployerHousing(preset.usesEmployerHousing);
    setHousingCostInput(String(preset.housingCost));
  }, [preset]);

  const parsedHousing = Number.parseInt(housingCostInput, 10);
  const housingCost = Number.isFinite(parsedHousing) && parsedHousing > 0 ? Math.min(parsedHousing, 5000) : 0;

  const effectiveRate = isUnder26 ? Number((hourlyRate * 1.136).toFixed(2)) : hourlyRate;
  const grossNetBeforeHousing = Math.round(effectiveRate * hours);
  const deduction = usesEmployerHousing ? housingCost : 0;
  const monthlyPln = Math.max(0, grossNetBeforeHousing - deduction);
  const monthlyEur = Math.round(monthlyPln * currencyRates.plnToEur);
  const monthlyUah = Math.round(monthlyPln * currencyRates.plnToUah);

  const formatNum = (n: number) =>
    new Intl.NumberFormat(lang === 'pl' ? 'pl-PL' : 'ru-RU').format(n);

  return (
    <div className="mt-20 space-y-20">
      {/* Net Salary Calculator */}
      <section id="calculator" className="scroll-mt-20 border-t border-purple-400/35 pt-14">
        <div className="paper-ink-shadow max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold text-[#7E22CE]">
            <Calculator className="h-4 w-4" />
            <span>PIT-0 · PLN / EUR / UAH</span>
          </div>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#2E1065] sm:text-3xl">
            {calc.sectionTitle}
          </h2>
          <p className="mt-2 text-sm leading-relaxed font-semibold text-[#3B1F60]">{calc.subtitle}</p>
        </div>

        <div className="mt-8 grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
          {/* Controls Panel */}
          <div className="glass-panel space-y-6 rounded-3xl p-6 lg:col-span-7 sm:p-7">
            {preset && (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-purple-400/50 bg-[#F3E8FF]/95 px-4 py-3 text-xs">
                <div className="min-w-0">
                  <span className="block font-bold text-[#7E22CE]">
                    {calc.calculatingForVacancy}:
                  </span>
                  <span className="mt-0.5 block truncate font-extrabold text-[#2E1065]">
                    {preset.vacancyTitle}
                  </span>
                </div>
                {onClearPreset && (
                  <button
                    type="button"
                    onClick={onClearPreset}
                    aria-label={dict.vacancy.close}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-purple-300 bg-[#FAF0D7] text-[#5B3E82] hover:bg-purple-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* Hourly Rate */}
            <div>
              <div className="flex items-center justify-between gap-4">
                <label htmlFor="calc-rate" className="text-sm font-bold text-[#2E1065]">
                  {calc.hourlyRate}
                </label>
                <span className="font-mono text-lg font-extrabold text-[#9333EA] tabular-nums">
                  {hourlyRate} zł/h
                </span>
              </div>
              <input
                id="calc-rate"
                type="range"
                min={24}
                max={55}
                step={0.5}
                value={hourlyRate}
                onChange={(e) => setHourlyRate(Number(e.target.value))}
                className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-full bg-purple-200 accent-[#9333EA]"
              />
              <div className="mt-1.5 flex justify-between font-mono text-[11px] text-[#8E73B0] tabular-nums">
                <span>24 zł</span>
                <span>39 zł</span>
                <span>55 zł</span>
              </div>
            </div>

            {/* Hours Per Month */}
            <div>
              <div className="flex items-center justify-between gap-4">
                <label htmlFor="calc-hours" className="text-sm font-bold text-[#2E1065]">
                  {calc.hoursPerMonth}
                </label>
                <span className="font-mono text-lg font-extrabold text-[#9333EA] tabular-nums">
                  {hours} h
                </span>
              </div>
              <input
                id="calc-hours"
                type="range"
                min={140}
                max={280}
                step={4}
                value={hours}
                onChange={(e) => setHours(Number(e.target.value))}
                className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-full bg-purple-200 accent-[#9333EA]"
              />
              <div className="mt-3 flex flex-wrap gap-2">
                {HOUR_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setHours(preset)}
                    className={`rounded-xl border px-3 py-1.5 font-mono text-xs font-bold tabular-nums transition-colors ${
                      hours === preset
                        ? 'border-[#9333EA] bg-[#9333EA] text-white'
                        : 'border-amber-900/20 bg-[#FAF0D7]/90 text-[#3B1F60] hover:border-[#A855F7] hover:bg-[#F3E8FF]'
                    }`}
                  >
                    {preset} h
                  </button>
                ))}
              </div>
            </div>

            {/* PIT-0 & Housing Toggles */}
            <div className="space-y-3 border-t border-amber-900/15 pt-5">
              <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-amber-900/20 bg-[#FAF0D7]/85 p-4 transition-colors hover:border-[#A855F7]">
                <input
                  type="checkbox"
                  checked={isUnder26}
                  onChange={(e) => setIsUnder26(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#9333EA]"
                />
                <div>
                  <span className="block text-sm font-bold text-[#2E1065]">
                    {calc.pitZeroToggle}
                  </span>
                  <span className="mt-0.5 block text-xs text-[#5B3E82]">{calc.pitZeroHint}</span>
                </div>
              </label>

              <div className="rounded-2xl border border-amber-900/20 bg-[#FAF0D7]/85 p-4">
                <label className="flex cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={usesEmployerHousing}
                    onChange={(e) => setUsesEmployerHousing(e.target.checked)}
                    className="h-4 w-4 shrink-0 accent-[#9333EA]"
                  />
                  <span className="text-sm font-bold text-[#2E1065]">
                    {usesEmployerHousing ? calc.housingToggle : calc.ownHousingBonus}
                  </span>
                </label>

                {usesEmployerHousing && (
                  <div className="mt-3 space-y-3 border-t border-amber-900/15 pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label
                        htmlFor="calc-housing-cost"
                        className="text-xs font-semibold text-[#5B3E82]"
                      >
                        {calc.housingDeduction}
                      </label>
                      <div className="relative flex items-center">
                        <input
                          id="calc-housing-cost"
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={4}
                          value={housingCostInput}
                          onChange={(e) => {
                            const digitsOnly = e.target.value.replace(/[^\d]/g, '');
                            if (digitsOnly === '') {
                              setHousingCostInput('');
                              return;
                            }
                            const clamped = Math.min(5000, Number.parseInt(digitsOnly, 10));
                            setHousingCostInput(String(clamped));
                          }}
                          placeholder={calc.housingCustomPlaceholder}
                          aria-label={calc.housingDeduction}
                          className="w-32 rounded-xl border border-amber-900/25 bg-[#FFF8E6] py-1.5 pr-9 pl-3 font-mono text-sm font-extrabold text-[#2E1065] tabular-nums placeholder:font-sans placeholder:text-xs placeholder:font-medium placeholder:text-[#8E73B0] focus:border-[#9333EA] focus:outline-none focus:ring-2 focus:ring-[#E9D5FF]"
                        />
                        <span className="pointer-events-none absolute right-3 font-mono text-xs font-bold text-[#7E22CE]">
                          zł
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {HOUSING_PRESETS.map((cost) => (
                        <button
                          key={cost}
                          type="button"
                          onClick={() => setHousingCostInput(String(cost))}
                          className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-bold tabular-nums transition-colors ${
                            housingCost === cost && housingCostInput !== ''
                              ? 'border-[#9333EA] bg-[#9333EA] text-white'
                              : 'border-amber-900/20 bg-[#F3E4BE] text-[#4A2B73] hover:border-[#A855F7] hover:bg-[#F3E8FF]'
                          }`}
                        >
                          {cost === 0 ? '0 zł' : `-${cost} zł`}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Result Summary Panel */}
          <div className="neon-card flex flex-col justify-between rounded-3xl bg-gradient-to-br from-[#2E1065] via-[#4C1D95] to-[#7E22CE] p-7 text-white lg:col-span-5">
            <div>
              <span className="text-xs font-semibold text-purple-200">{calc.monthlyNetPln}</span>
              <div className="mt-2 font-mono text-4xl font-extrabold tracking-tight tabular-nums sm:text-5xl">
                {formatNum(monthlyPln)} <span className="text-2xl text-[#E9D5FF]">zł</span>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-3 border-t border-white/15 pt-5">
                <div>
                  <span className="text-xs text-purple-200">{calc.approxEur}</span>
                  <div className="mt-1 font-mono text-xl font-bold tabular-nums">
                    ~{formatNum(monthlyEur)} €
                  </div>
                </div>
                <div>
                  <span className="text-xs text-purple-200">{calc.approxUah}</span>
                  <div className="mt-1 font-mono text-xl font-bold tabular-nums">
                    ~{formatNum(monthlyUah)} ₴
                  </div>
                </div>
              </div>

              <div className="mt-5 space-y-2 rounded-2xl bg-white/10 px-4 py-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-purple-100">{calc.effectiveRate}</span>
                  <span className="font-mono text-sm font-bold text-white tabular-nums">
                    {effectiveRate} zł/h netto
                  </span>
                </div>
                {usesEmployerHousing && deduction > 0 && (
                  <div className="flex items-center justify-between gap-2 border-t border-white/15 pt-2">
                    <span className="text-purple-200">{calc.housingDeductedSummary}</span>
                    <span className="font-mono text-xs font-bold text-[#FDE047] tabular-nums">
                      -{formatNum(deduction)} zł
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-6 space-y-3">
              <button
                type="button"
                onClick={() => onOpenApplication(preset?.vacancy ?? null)}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-[#FAF0D7] px-5 py-3 text-sm font-extrabold text-[#2E1065] shadow-md transition-transform hover:scale-[1.01] hover:bg-[#F3E8FF]"
              >
                <span>{preset ? dict.vacancy.apply : calc.findVacanciesCta}</span>
                <ArrowUpRight className="h-4 w-4 text-[#9333EA]" />
              </button>
              <p className="text-[11px] leading-relaxed text-purple-200/85">{calc.disclaimer}</p>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ Accordion Section */}
      <section id="faq" className="scroll-mt-20 border-t border-purple-400/35 pt-14">
        <div className="paper-ink-shadow max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold text-[#7E22CE]">
            <HelpCircle className="h-4 w-4" />
            <span>Help Work FAQ</span>
          </div>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#2E1065] sm:text-3xl">
            {faq.sectionTitle}
          </h2>
          <p className="mt-2 text-sm leading-relaxed font-semibold text-[#3B1F60]">{faq.subtitle}</p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-3 md:grid-cols-2">
          {faq.items.map((item, idx) => {
            const isOpen = openFaqIdx === idx;
            return (
              <div
                key={idx}
                className="glass-panel self-start overflow-hidden rounded-2xl transition-colors"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                >
                  <span className="text-sm font-bold text-[#2E1065]">{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#9333EA] transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="border-t border-purple-200/60 px-5 py-4 text-sm leading-relaxed text-[#5B3E82]">
                        {item.a}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
