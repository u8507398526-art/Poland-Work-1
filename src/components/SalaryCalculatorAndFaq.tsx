import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, Calculator, ChevronDown, HelpCircle } from 'lucide-react';
import { translations } from '../i18n/translations';
import { Language } from '../types';

interface SalaryCalculatorAndFaqProps {
  lang: Language;
  onOpenApplication: () => void;
}

const HOUR_PRESETS = [168, 200, 220, 240, 260];
// Approximate illustrative conversion rates (PLN -> EUR / UAH)
const PLN_TO_EUR = 0.233;
const PLN_TO_UAH = 10.4;

export function SalaryCalculatorAndFaq({
  lang,
  onOpenApplication,
}: SalaryCalculatorAndFaqProps) {
  const dict = translations[lang];
  const calc = dict.calculator;
  const faq = dict.faq;

  const [hourlyRate, setHourlyRate] = useState(29);
  const [hours, setHours] = useState(220);
  const [isUnder26, setIsUnder26] = useState(false);
  const [usesEmployerHousing, setUsesEmployerHousing] = useState(true);
  const [housingCost, setHousingCost] = useState(450);

  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const effectiveRate = isUnder26 ? Number((hourlyRate * 1.12).toFixed(2)) : hourlyRate;
  const grossNetBeforeHousing = Math.round(effectiveRate * hours);
  const deduction = usesEmployerHousing ? housingCost : 0;
  const monthlyPln = Math.max(0, grossNetBeforeHousing - deduction);
  const monthlyEur = Math.round(monthlyPln * PLN_TO_EUR);
  const monthlyUah = Math.round(monthlyPln * PLN_TO_UAH);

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
                max={48}
                step={0.5}
                value={hourlyRate}
                onChange={(e) => setHourlyRate(Number(e.target.value))}
                className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-full bg-purple-200 accent-[#9333EA]"
              />
              <div className="mt-1.5 flex justify-between font-mono text-[11px] text-[#8E73B0] tabular-nums">
                <span>24 zł</span>
                <span>36 zł</span>
                <span>48 zł</span>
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
                        : 'border-purple-200 bg-white/85 text-[#5B3E82] hover:border-[#C084FC] hover:bg-[#F3E8FF]'
                    }`}
                  >
                    {preset} h
                  </button>
                ))}
              </div>
            </div>

            {/* PIT-0 & Housing Toggles */}
            <div className="space-y-3 border-t border-purple-200/75 pt-5">
              <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-purple-200/80 bg-white/75 p-4 transition-colors hover:border-[#C084FC]">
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
                  <span className="mt-0.5 block text-xs text-[#6B4C8A]">{calc.pitZeroHint}</span>
                </div>
              </label>

              <div className="rounded-2xl border border-purple-200/80 bg-white/75 p-4">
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
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-purple-100 pt-3">
                    <span className="text-xs font-semibold text-[#6B4C8A]">
                      {calc.housingDeduction}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {[0, 350, 450, 600].map((cost) => (
                        <button
                          key={cost}
                          type="button"
                          onClick={() => setHousingCost(cost)}
                          className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-bold tabular-nums transition-colors ${
                            housingCost === cost
                              ? 'border-[#9333EA] bg-[#F3E8FF] text-[#7E22CE]'
                              : 'border-purple-200 bg-white text-[#6B4C8A]'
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
          <div className="flex flex-col justify-between rounded-3xl bg-gradient-to-br from-[#2E1065] via-[#4C1D95] to-[#7E22CE] p-7 text-white shadow-xl shadow-purple-900/20 lg:col-span-5">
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

              <div className="mt-5 flex items-center justify-between rounded-2xl bg-white/10 px-4 py-3 text-xs">
                <span className="text-purple-100">{calc.effectiveRate}</span>
                <span className="font-mono text-sm font-bold text-white tabular-nums">
                  {effectiveRate} zł/h netto
                </span>
              </div>
            </div>

            <div className="mt-6 space-y-3">
              <button
                type="button"
                onClick={onOpenApplication}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-extrabold text-[#2E1065] shadow-md transition-transform hover:scale-[1.01] hover:bg-[#F3E8FF]"
              >
                <span>{calc.findVacanciesCta}</span>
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
            <span>Poland Work FAQ</span>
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
