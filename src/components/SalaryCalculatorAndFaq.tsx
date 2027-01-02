import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowUpRight,
  Calculator,
  CheckCircle2,
  ChevronDown,
  HelpCircle,
  Plane,
  X,
} from 'lucide-react';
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
  onInteract?: () => void;
}

const HOUR_PRESETS = [168, 200, 220, 240, 260];
const HOUSING_PRESETS = [0, 450, 600, 700, 800];
const DEFAULT_RATES: CurrencyRates = { plnToEur: 0.2247, plnToUah: 10.89 };

/**
 * Lightweight airport split-flap / departure board number roller.
 * Rapidly cycles intermediate numbers toward the target and lands crisply on the final value.
 * Snaps immediately when prefers-reduced-motion is enabled.
 */
function useAirportFlapNumber(target: number, reducedMotion: boolean): number {
  const [display, setDisplay] = useState(target);
  const currentRef = useRef(target);

  useEffect(() => {
    if (reducedMotion) {
      currentRef.current = target;
      setDisplay(target);
      return;
    }

    const startVal = currentRef.current;
    if (startVal === target) return;

    const durationMs = 260;
    const startTime = performance.now();
    let rafId = 0;

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      // Ease-out cubic with a subtle split-flap intermediate flicker before final settle
      const eased = 1 - Math.pow(1 - t, 3);
      const next =
        t < 1
          ? Math.round(startVal + (target - startVal) * eased)
          : target;
      currentRef.current = next;
      setDisplay(next);
      if (t < 1) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [target, reducedMotion]);

  return display;
}

export function SalaryCalculatorAndFaq({
  lang,
  preset = null,
  currencyRates = DEFAULT_RATES,
  onClearPreset,
  onOpenApplication,
  onInteract,
}: SalaryCalculatorAndFaqProps) {
  const dict = translations[lang];
  const calc = dict.calculator;
  const faq = dict.faq;
  const prefersReducedMotion = Boolean(useReducedMotion());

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
  const housingCost =
    Number.isFinite(parsedHousing) && parsedHousing > 0 ? Math.min(parsedHousing, 5000) : 0;

  const effectiveRate = isUnder26 ? Number((hourlyRate * 1.136).toFixed(2)) : hourlyRate;
  const grossNetBeforeHousing = Math.round(effectiveRate * hours);
  const deduction = usesEmployerHousing ? housingCost : 0;
  const monthlyPln = Math.max(0, grossNetBeforeHousing - deduction);
  const monthlyEur = Math.round(monthlyPln * currencyRates.plnToEur);
  const monthlyUah = Math.round(monthlyPln * currencyRates.plnToUah);

  const animatedPln = useAirportFlapNumber(monthlyPln, prefersReducedMotion);
  const animatedEur = useAirportFlapNumber(monthlyEur, prefersReducedMotion);
  const animatedUah = useAirportFlapNumber(monthlyUah, prefersReducedMotion);

  const formatNum = (n: number) =>
    new Intl.NumberFormat(lang === 'pl' ? 'pl-PL' : 'ru-RU').format(n);

  return (
    <div className="mt-20 space-y-20">
      {/* Boarding Pass Net Salary Calculator */}
      <motion.section
        id="calculator"
        onChangeCapture={() => onInteract?.()}
        onPointerDownCapture={() => onInteract?.()}
        initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.08 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="scroll-mt-20 border-t border-dashed border-[#4C1D95]/20 pt-14"
      >
        <div className="paper-ink-shadow max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold text-[#4C1D95]">
            <Calculator className="h-4 w-4 text-[#FF6B35]" />
            <span>BOARDING PASS · PIT-0 · PLN / EUR / UAH</span>
          </div>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-[#2E1065] sm:text-3xl">
            {calc.sectionTitle}
          </h2>
          <p className="mt-2 text-sm leading-relaxed font-semibold text-[#563C7A]">
            {calc.subtitle}
          </p>
        </div>

        {/* Unified Boarding Pass Ticket Shell */}
        <div className="relative mt-8 overflow-hidden rounded-3xl border-2 border-[#4C1D95]/20 bg-[#FFFDF7] shadow-xl shadow-[#4C1D95]/10">
          {/* Top Boarding Pass Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#4C1D95] px-5 py-3 text-white sm:px-7">
            <div className="flex items-center gap-2.5">
              <Plane className="h-4 w-4 text-[#FFC837]" />
              <span className="font-mono text-xs font-bold tracking-widest uppercase">
                HELP WORK · EU FLIGHT TO INCOME
              </span>
            </div>
            <span className="font-hand text-lg font-bold text-[#FFC837] sm:text-xl">
              {lang === 'pl'
                ? 'przesuń suwaki — zobacz kwotę na rękę!'
                : lang === 'ua'
                  ? 'посуньте повзунки — побачите суму на руки!'
                  : 'двигайте ползунки — итог на руки сразу!'}
            </span>
          </div>

          <div className="relative grid grid-cols-1 items-stretch lg:grid-cols-12">
            {/* Left Boarding Pass Body: Rate, Hours, PIT-0, Housing */}
            <div className="passport-paper-grain space-y-6 p-6 sm:p-7 lg:col-span-7">
              {preset && (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#4C1D95]/25 bg-[#F5F0FF] px-4 py-3 text-xs">
                  <div className="min-w-0">
                    <span className="block font-bold text-[#4C1D95]">
                      {calc.calculatingForVacancy}:
                    </span>
                    <span className="mt-0.5 block truncate font-black text-[#2E1065]">
                      {preset.vacancyTitle}
                    </span>
                  </div>
                  {onClearPreset && (
                    <button
                      type="button"
                      onClick={onClearPreset}
                      aria-label={dict.vacancy.close}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#4C1D95]/20 bg-white text-[#4C1D95] hover:bg-[#EDE9FE]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}

              {/* Hourly Rate */}
              <div>
                <div className="flex items-center justify-between gap-4">
                  <label htmlFor="calc-rate" className="text-sm font-extrabold text-[#2E1065]">
                    {calc.hourlyRate}
                  </label>
                  <span className="rounded-xl bg-[#FF6B35]/12 px-3 py-1 font-mono text-lg font-extrabold text-[#C84312] tabular-nums">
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
                  className="mt-3 h-2.5 w-full cursor-pointer appearance-none rounded-full bg-[#4C1D95]/15 accent-[#FF6B35]"
                />
                <div className="mt-1.5 flex justify-between font-mono text-[11px] font-bold text-[#563C7A] tabular-nums">
                  <span>24 zł</span>
                  <span>39 zł</span>
                  <span>55 zł</span>
                </div>
              </div>

              {/* Hours Per Month */}
              <div>
                <div className="flex items-center justify-between gap-4">
                  <label htmlFor="calc-hours" className="text-sm font-extrabold text-[#2E1065]">
                    {calc.hoursPerMonth}
                  </label>
                  <span className="rounded-xl bg-[#4C1D95]/10 px-3 py-1 font-mono text-lg font-extrabold text-[#4C1D95] tabular-nums">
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
                  className="mt-3 h-2.5 w-full cursor-pointer appearance-none rounded-full bg-[#4C1D95]/15 accent-[#4C1D95]"
                />
                <div className="mt-3 flex flex-wrap gap-2">
                  {HOUR_PRESETS.map((presetHours) => (
                    <button
                      key={presetHours}
                      type="button"
                      onClick={() => setHours(presetHours)}
                      className={`btn-sticker min-h-[38px] rounded-xl border px-3 py-1.5 font-mono text-xs font-extrabold tabular-nums transition-colors ${
                        hours === presetHours
                          ? 'border-[#4C1D95] bg-[#4C1D95] text-white shadow-xs'
                          : 'border-[#4C1D95]/20 bg-white text-[#2E1065] hover:border-[#4C1D95] hover:bg-[#F5F0FF]'
                      }`}
                    >
                      {presetHours} h
                    </button>
                  ))}
                </div>
              </div>

              {/* PIT-0 & Housing Toggles */}
              <div className="space-y-3 border-t border-dashed border-[#4C1D95]/20 pt-5">
                <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#2EC4B6]/40 bg-[#2EC4B6]/[0.08] p-4 transition-colors hover:border-[#2EC4B6]">
                  <input
                    type="checkbox"
                    checked={isUnder26}
                    onChange={(e) => setIsUnder26(e.target.checked)}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-[#4C1D95]"
                  />
                  <div>
                    <span className="flex flex-wrap items-center gap-2 text-sm font-extrabold text-[#2E1065]">
                      <span>{calc.pitZeroToggle}</span>
                      <span className="sticker-badge rotate-1 bg-[#FFC837] text-[#2E1065]">
                        +13,6%
                      </span>
                    </span>
                    <span className="mt-0.5 block text-xs font-semibold text-[#563C7A]">
                      {calc.pitZeroHint}
                    </span>
                  </div>
                </label>

                <div className="rounded-2xl border border-[#4C1D95]/15 bg-[#FFF7E6]/85 p-4">
                  <label className="flex cursor-pointer items-center gap-3">
                    <input
                      type="checkbox"
                      checked={usesEmployerHousing}
                      onChange={(e) => setUsesEmployerHousing(e.target.checked)}
                      className="h-5 w-5 shrink-0 accent-[#4C1D95]"
                    />
                    <span className="text-sm font-extrabold text-[#2E1065]">
                      {usesEmployerHousing ? calc.housingToggle : calc.ownHousingBonus}
                    </span>
                  </label>

                  {usesEmployerHousing && (
                    <div className="mt-3 space-y-3 border-t border-dashed border-[#4C1D95]/20 pt-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <label
                          htmlFor="calc-housing-cost"
                          className="text-xs font-bold text-[#563C7A]"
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
                            className="w-32 rounded-xl border border-[#4C1D95]/25 bg-white py-1.5 pr-9 pl-3 font-mono text-sm font-extrabold text-[#2E1065] tabular-nums placeholder:font-sans placeholder:text-xs placeholder:font-medium placeholder:text-[#563C7A]/60 focus:border-[#4C1D95] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]/20"
                          />
                          <span className="pointer-events-none absolute right-3 font-mono text-xs font-bold text-[#4C1D95]">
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
                            className={`min-h-[34px] rounded-lg border px-2.5 py-1 font-mono text-xs font-extrabold tabular-nums transition-colors ${
                              housingCost === cost && housingCostInput !== ''
                                ? 'border-[#4C1D95] bg-[#4C1D95] text-white'
                                : 'border-[#4C1D95]/20 bg-white text-[#2E1065] hover:border-[#4C1D95] hover:bg-[#F5F0FF]'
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

            {/* Tear-Off Boarding Pass Stub (Right Side) with Perforated Divider & Airport Flap Numbers */}
            <div className="relative flex flex-col justify-between border-t-2 border-dashed border-[#4C1D95]/30 bg-gradient-to-br from-[#2E1065] via-[#4C1D95] to-[#3B1578] p-6 text-white sm:p-7 lg:col-span-5 lg:border-t-0 lg:border-l-2 lg:border-dashed lg:border-white/30">
              {/* Ticket Punch Cutout Notches on Desktop Tear Line */}
              <span
                aria-hidden="true"
                className="ticket-notch-top -top-3 -left-3 hidden lg:block"
              />
              <span
                aria-hidden="true"
                className="ticket-notch-bottom -bottom-3 -left-3 hidden lg:block"
              />

              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-bold tracking-wider text-[#FFC837] uppercase">
                    {calc.monthlyNetPln}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#2EC4B6]/20 px-2 py-0.5 text-[11px] font-extrabold text-[#5EEAD4]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>NETTO</span>
                  </span>
                </div>

                {/* Airport Split-Flap Main PLN Display */}
                <div className="mt-3 rounded-2xl border border-white/15 bg-black/25 px-4 py-3.5 shadow-inner">
                  <div className="font-mono text-4xl font-extrabold tracking-tight text-white tabular-nums sm:text-5xl">
                    {formatNum(animatedPln)}{' '}
                    <span className="text-2xl text-[#FFC837]">zł</span>
                  </div>
                </div>

                {/* EUR & UAH Departure-Board Tiles */}
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-white/15 bg-white/10 px-3.5 py-2.5">
                    <span className="text-[11px] font-bold text-purple-200">{calc.approxEur}</span>
                    <div className="mt-0.5 font-mono text-xl font-extrabold text-white tabular-nums">
                      ~{formatNum(animatedEur)} €
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/15 bg-white/10 px-3.5 py-2.5">
                    <span className="text-[11px] font-bold text-purple-200">{calc.approxUah}</span>
                    <div className="mt-0.5 font-mono text-xl font-extrabold text-white tabular-nums">
                      ~{formatNum(animatedUah)} ₴
                    </div>
                  </div>
                </div>

                <div className="mt-4 space-y-2 rounded-2xl border border-white/15 bg-white/10 px-4 py-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-purple-100">{calc.effectiveRate}</span>
                    <span className="font-mono text-sm font-extrabold text-[#5EEAD4] tabular-nums">
                      {effectiveRate} zł/h netto
                    </span>
                  </div>
                  {usesEmployerHousing && deduction > 0 && (
                    <div className="flex items-center justify-between gap-2 border-t border-white/15 pt-2">
                      <span className="text-purple-200">{calc.housingDeductedSummary}</span>
                      <span className="font-mono text-xs font-extrabold text-[#FFC837] tabular-nums">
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
                  className="btn-sticker inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#E8521D] to-[#FF6B35] px-5 py-3 text-sm font-extrabold text-white shadow-lg shadow-black/25 hover:brightness-105"
                >
                  <span>{preset ? dict.vacancy.apply : calc.findVacanciesCta}</span>
                  <ArrowUpRight className="h-4 w-4" />
                </button>

                {/* Decorative Boarding Pass Barcode */}
                <div
                  aria-hidden="true"
                  className="flex h-6 items-end justify-between gap-[2px] opacity-35"
                >
                  {[3, 1, 2, 1, 4, 2, 1, 3, 2, 1, 3, 1, 2, 4, 1, 2, 3, 1, 2, 1, 3, 2, 1, 2, 3, 1].map(
                    (w, i) => (
                      <span
                        key={i}
                        className="h-full rounded-[1px] bg-white"
                        style={{ width: `${w * 2}px` }}
                      />
                    )
                  )}
                </div>

                <p className="text-[11px] leading-relaxed text-purple-200/90">{calc.disclaimer}</p>
              </div>
            </div>
          </div>
        </div>
      </motion.section>

      {/* FAQ Accordion Section */}
      <motion.section
        id="faq"
        initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.08 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="scroll-mt-20 border-t border-dashed border-[#4C1D95]/20 pt-14"
      >
        <div className="paper-ink-shadow max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold text-[#4C1D95]">
            <HelpCircle className="h-4 w-4 text-[#2EC4B6]" />
            <span>Help Work FAQ</span>
          </div>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-[#2E1065] sm:text-3xl">
            {faq.sectionTitle}
          </h2>
          <p className="mt-2 text-sm leading-relaxed font-semibold text-[#563C7A]">
            {faq.subtitle}
          </p>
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
                  className="flex min-h-[54px] w-full items-center justify-between gap-4 px-5 py-4 text-left"
                >
                  <span className="text-sm font-extrabold text-[#2E1065]">{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#4C1D95] transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-[#FF6B35]' : ''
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
                      <div className="border-t border-dashed border-[#4C1D95]/15 px-5 py-4 text-sm leading-relaxed font-semibold text-[#563C7A]">
                        {item.a}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </motion.section>
    </div>
  );
}
