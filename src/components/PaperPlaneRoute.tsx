import React, { useEffect, useState } from 'react';
import { Language } from '../types';

const ROUTE_CITIES: Record<Language, string[]> = {
  ru: ['Варшава', 'Краков', 'Берлин', 'Прага'],
  ua: ['Варшава', 'Краків', 'Берлін', 'Прага'],
  pl: ['Warszawa', 'Kraków', 'Berlin', 'Praga'],
};

const START_HERE_LABEL: Record<Language, string> = {
  ru: 'начни здесь',
  ua: 'почни тут',
  pl: 'zacznij tutaj',
};

function PaperPlaneSvg({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M34 3L2 13.5L13.2 16.8L34 3Z"
        fill="#FFFFFF"
        stroke="#4C1D95"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M34 3L13.2 16.8L16.5 25L21 19.2L34 3Z"
        fill="#F3E8FF"
        stroke="#4C1D95"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M34 3L21 19.2L29.5 22.8L34 3Z"
        fill="#FFFFFF"
        stroke="#4C1D95"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export const HeroPaperPlaneRoute = React.memo(function HeroPaperPlaneRoute({
  lang,
}: {
  lang: Language;
}) {
  const cities = ROUTE_CITIES[lang];

  return (
    <div className="relative mb-3 select-none overflow-hidden py-1" aria-hidden="true">
      {/* Curved dashed SVG flight route + pure CSS offset-path flying white paper plane */}
      <div className="relative h-12 w-full max-w-[460px]">
        <svg
          viewBox="0 0 460 54"
          fill="none"
          className="h-full w-full overflow-visible"
          preserveAspectRatio="none"
        >
          <path
            d="M 10 38 Q 120 4, 230 24 T 448 16"
            stroke="#4C1D95"
            strokeOpacity="0.34"
            strokeWidth="2"
            strokeDasharray="6 6"
            strokeLinecap="round"
          />
          {/* City dots along the dashed curve */}
          <circle cx="14" cy="36" r="4" fill="#FF6B35" stroke="#FFFBF2" strokeWidth="2" />
          <circle cx="152" cy="16" r="4" fill="#FFC837" stroke="#FFFBF2" strokeWidth="2" />
          <circle cx="298" cy="28" r="4" fill="#2EC4B6" stroke="#FFFBF2" strokeWidth="2" />
          <circle cx="444" cy="16" r="4.5" fill="#4C1D95" stroke="#FFFBF2" strokeWidth="2" />
        </svg>

        {/* Flying white paper plane gliding along the arc */}
        <div
          className="paper-plane-flyer pointer-events-none absolute top-0 left-0 drop-shadow-[0_4px_6px_rgba(76,29,149,0.22)]"
          style={{
            offsetPath: 'path("M 10 38 Q 120 4, 230 24 T 448 16")',
          }}
        >
          <div className="paper-plane-bob">
            <PaperPlaneSvg className="h-7 w-7" />
          </div>
        </div>
      </div>

      {/* City route labels */}
      <div className="flex max-w-[460px] flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] font-extrabold tracking-wide text-[#563C7A]">
        {cities.map((city, idx) => (
          <React.Fragment key={city}>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span className="text-[#4C1D95]">{city}</span>
            </span>
            {idx < cities.length - 1 && (
              <span className="text-[#FF6B35]/80" aria-hidden="true">
                →
              </span>
            )}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
});

/**
 * Scroll-driven paper plane gliding down a subtle dashed route rail along the right margin
 * toward the vacancies section (compositor-only transform, zero layout thrash, reduced-motion safe).
 */
export const ScrollPaperPlaneTrack = React.memo(function ScrollPaperPlaneTrack() {
  const [progress, setProgress] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onMqChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onMqChange);

    if (mq.matches) {
      return () => mq.removeEventListener?.('change', onMqChange);
    }

    let rafId = 0;
    const update = () => {
      rafId = 0;
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      const next = Math.min(1, Math.max(0, window.scrollY / Math.min(maxScroll, 1800)));
      setProgress(next);
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      mq.removeEventListener?.('change', onMqChange);
    };
  }, []);

  if (reducedMotion) return null;

  const travelPx = Math.round(progress * 210);
  const tiltDeg = 78 + Math.sin(progress * Math.PI * 3) * 8;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed top-28 right-3 z-20 hidden xl:flex flex-col items-center"
    >
      <div className="relative h-[230px] w-7">
        <div
          className="mx-auto h-full w-0 border-r-2 border-dashed border-[#4C1D95]/25"
        />
        <div
          className="absolute top-0 left-1/2 -ml-3.5 will-change-transform drop-shadow-[0_3px_5px_rgba(76,29,149,0.22)]"
          style={{
            transform: `translate3d(0, ${travelPx}px, 0) rotate(${tiltDeg}deg)`,
          }}
        >
          <PaperPlaneSvg className="h-6 w-6" />
        </div>
      </div>
    </div>
  );
});

/**
 * Handwritten Caveat arrow from Hero directly to the first vacancy
 */
export const HandwrittenStartArrow = React.memo(function HandwrittenStartArrow({
  lang,
}: {
  lang: Language;
}) {
  return (
    <div className="mt-7 flex justify-center sm:mt-8">
      <a
        href="#vacancies"
        className="group inline-flex items-center gap-2 rounded-2xl px-3 py-1 text-[#4C1D95] transition-colors hover:text-[#FF6B35]"
      >
        <span className="font-hand text-2xl font-bold tracking-wide sm:text-3xl">
          {START_HERE_LABEL[lang]} ↓
        </span>
        <svg
          viewBox="0 0 46 36"
          fill="none"
          className="h-8 w-10 text-[#FF6B35] transition-transform duration-200 group-hover:translate-y-1"
          aria-hidden="true"
        >
          <path
            d="M4 5 C 18 4, 30 10, 32 28"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeDasharray="4 4"
          />
          <path
            d="M24 23 L 32 30 L 39 22"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </a>
    </div>
  );
});

const FILTER_HINT_MOBILE: Record<Language, string> = {
  ru: 'нажми, чтобы выставить фильтры',
  ua: 'натисни, щоб виставити фільтри',
  pl: 'kliknij, aby ustawić filtry',
};

const FILTER_HINT_DESKTOP: Record<Language, string> = {
  ru: 'выстави фильтры под себя — страна, город, возраст, условия',
  ua: 'вистав фільтри під себе — країна, місто, вік, умови',
  pl: 'ustaw filtry pod siebie — kraj, miasto, wiek, warunki',
};

/**
 * Curved hand-drawn coral arrow cue pointing directly to the Filter button (mobile)
 * or down into the filter controls (desktop) so candidates immediately spot how to filter.
 */
export const HandwrittenFilterPointer = React.memo(function HandwrittenFilterPointer({
  lang,
  variant,
  onClick,
}: {
  lang: Language;
  variant: 'mobile' | 'desktop';
  onClick?: () => void;
}) {
  if (variant === 'mobile') {
    return (
      <div className="mb-1 flex items-end justify-end pr-2">
        <button
          type="button"
          onClick={onClick}
          className="group inline-flex items-end gap-1.5 text-right focus-visible:outline-2 focus-visible:outline-[#4C1D95]"
        >
          <span className="font-hand text-[19px] leading-none font-bold text-[#C84312]">
            {FILTER_HINT_MOBILE[lang]}
          </span>
          <svg
            viewBox="0 0 38 30"
            fill="none"
            className="h-6 w-8 shrink-0 text-[#FF6B35] transition-transform duration-200 group-hover:translate-y-0.5"
            aria-hidden="true"
          >
            <path
              d="M3 6 C 18 5, 28 11, 29 24"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path
              d="M22 19 L 29 26 L 35 18"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
    );
  }

  return (
    <div className="hidden md:flex items-center gap-2 border-b border-[#4C1D95]/10 pb-2.5">
      <svg
        viewBox="0 0 36 28"
        fill="none"
        className="h-6 w-8 shrink-0 text-[#FF6B35]"
        aria-hidden="true"
      >
        <path
          d="M4 5 C 12 4, 17 11, 18 23"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M11 18 L 18 25 L 25 18"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="font-hand text-2xl leading-none font-bold text-[#C84312]">
        {FILTER_HINT_DESKTOP[lang]}
      </span>
    </div>
  );
});

