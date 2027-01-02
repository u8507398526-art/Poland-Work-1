import React, { useMemo } from 'react';
import { MapPin, RotateCcw } from 'lucide-react';
import { pickLocalized } from '../i18n/translations';
import { EUROPEAN_COUNTRIES } from '../services/storageService';
import { CountryCode, Language } from '../types';

interface EuropeVacancyMapProps {
  countryCounts: Record<string, number>;
  selectedCountry: CountryCode | '';
  onSelectCountry: (code: CountryCode | '') => void;
  lang: Language;
}

interface CountryPinCoord {
  code: CountryCode;
  x: number;
  y: number;
  hubLabel: Record<Language, string>;
}

const PIN_COORDS: CountryPinCoord[] = [
  { code: 'ES', x: 112, y: 238, hubLabel: { ru: 'Испания', ua: 'Іспанія', pl: 'Hiszpania' } },
  { code: 'FR', x: 184, y: 188, hubLabel: { ru: 'Франция', ua: 'Франція', pl: 'Francja' } },
  { code: 'BE', x: 224, y: 146, hubLabel: { ru: 'Бельгия', ua: 'Бельгія', pl: 'Belgia' } },
  { code: 'NL', x: 244, y: 118, hubLabel: { ru: 'Нидерланды', ua: 'Нідерланди', pl: 'Holandia' } },
  { code: 'DE', x: 298, y: 140, hubLabel: { ru: 'Германия', ua: 'Німеччина', pl: 'Niemcy' } },
  { code: 'CZ', x: 356, y: 164, hubLabel: { ru: 'Чехия', ua: 'Чехія', pl: 'Czechy' } },
  { code: 'PL', x: 410, y: 122, hubLabel: { ru: 'Польша', ua: 'Польща', pl: 'Polska' } },
  { code: 'LT', x: 468, y: 80, hubLabel: { ru: 'Литва', ua: 'Литва', pl: 'Litwa' } },
];

const COPY: Record<
  Language,
  {
    eyebrow: string;
    title: string;
    hint: string;
    allCountries: string;
    vacanciesShort: string;
  }
> = {
  ru: {
    eyebrow: 'Интерактивная карта маршрутов',
    title: 'Нажмите на страну на карте — покажем её вакансии',
    hint: 'кликни на булавку ↘',
    allCountries: 'Вся Европа',
    vacanciesShort: 'вак.',
  },
  ua: {
    eyebrow: 'Інтерактивна карта маршрутів',
    title: 'Натисніть на країну на карті — покажемо її вакансії',
    hint: 'клікни на шпильку ↘',
    allCountries: 'Уся Європа',
    vacanciesShort: 'вак.',
  },
  pl: {
    eyebrow: 'Interaktywna mapa kierunków',
    title: 'Kliknij kraj na mapie — pokażemy dostępne oferty',
    hint: 'kliknij pinezkę ↘',
    allCountries: 'Cała Europa',
    vacanciesShort: 'ofert',
  },
};

export const EuropeVacancyMap = React.memo(function EuropeVacancyMap({
  countryCounts,
  selectedCountry,
  onSelectCountry,
  lang,
}: EuropeVacancyMapProps) {
  const c = COPY[lang];

  const activePins = useMemo(() => {
    return PIN_COORDS.map((pin) => {
      const info = EUROPEAN_COUNTRIES.find((co) => co.code === pin.code);
      return {
        ...pin,
        flag: info?.flag ?? '🇪🇺',
        name: info ? pickLocalized(info.name, lang) : pin.hubLabel[lang],
        count: countryCounts[pin.code] ?? 0,
      };
    });
  }, [countryCounts, lang]);

  const totalCount = useMemo(
    () => activePins.reduce((acc, item) => acc + item.count, 0),
    [activePins]
  );

  return (
    <div className="passport-paper-grain mt-5 overflow-hidden rounded-3xl border border-[#4C1D95]/15 bg-white/95 p-4 shadow-md shadow-[#4C1D95]/[0.06] sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-black tracking-wider text-[#4C1D95] uppercase">
              <MapPin className="h-3.5 w-3.5 text-[#FF6B35]" />
              {c.eyebrow}
            </span>
            <span className="font-hand hidden text-xl leading-none font-bold text-[#C84312] sm:inline">
              {c.hint}
            </span>
          </div>
          <p className="mt-0.5 text-sm font-extrabold text-[#2E1065]">{c.title}</p>
        </div>

        {selectedCountry && (
          <button
            type="button"
            onClick={() => onSelectCountry('')}
            className="btn-sticker inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#FF6B35]/40 bg-[#FF6B35]/10 px-3 py-1.5 text-xs font-extrabold text-[#C84312]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>
              {c.allCountries} ({totalCount})
            </span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 items-center gap-4 lg:grid-cols-12">
        {/* Stylized Passport Vector Map of Europe */}
        <div className="relative overflow-hidden rounded-2xl border border-[#4C1D95]/12 bg-gradient-to-br from-[#F7F2FF] via-[#FFFBF2] to-[#ECFEFF]/70 p-2 lg:col-span-7">
          <svg
            viewBox="0 0 560 280"
            className="h-auto w-full select-none"
            role="img"
            aria-label={c.eyebrow}
          >
            {/* Subtle latitude/longitude passport grid */}
            <g stroke="#4C1D95" strokeOpacity="0.08" strokeWidth="1" strokeDasharray="3 5">
              <line x1="0" y1="70" x2="560" y2="70" />
              <line x1="0" y1="140" x2="560" y2="140" />
              <line x1="0" y1="210" x2="560" y2="210" />
              <line x1="140" y1="0" x2="140" y2="280" />
              <line x1="280" y1="0" x2="280" y2="280" />
              <line x1="420" y1="0" x2="420" y2="280" />
            </g>

            {/* Stylized mainland Europe silhouette */}
            <path
              d="M 62 246 L 84 205 L 136 196 L 146 164 L 182 146 L 210 132 L 228 106 L 266 94 L 288 104 L 336 96 L 372 86 L 424 72 L 462 56 L 502 68 L 516 112 L 496 154 L 462 178 L 414 196 L 368 206 L 326 226 L 288 214 L 254 226 L 212 222 L 166 244 L 116 264 Z"
              fill="#FFFFFF"
              fillOpacity="0.9"
              stroke="#4C1D95"
              strokeOpacity="0.22"
              strokeWidth="2"
              strokeLinejoin="round"
            />

            {/* Highlight soft region patches */}
            <ellipse cx="410" cy="122" rx="46" ry="30" fill="#4C1D95" fillOpacity="0.08" />
            <ellipse cx="298" cy="140" rx="38" ry="28" fill="#2EC4B6" fillOpacity="0.08" />
            <ellipse cx="356" cy="164" rx="26" ry="16" fill="#FFC837" fillOpacity="0.12" />

            {/* Dashed flight arcs radiating from Warsaw (PL) to other EU hubs */}
            <g fill="none" stroke="#4C1D95" strokeOpacity="0.28" strokeWidth="1.6" strokeDasharray="4 5">
              <path d="M 410 122 Q 354 88 298 140" />
              <path d="M 410 122 Q 382 152 356 164" />
              <path d="M 410 122 Q 438 92 468 80" />
              <path d="M 298 140 Q 268 110 244 118" />
              <path d="M 244 118 Q 232 134 224 146" />
              <path d="M 224 146 Q 202 162 184 188" />
              <path d="M 184 188 Q 146 206 112 238" />
            </g>

            {/* Compass rose watermark bottom-right */}
            <g transform="translate(510 232)" opacity="0.28" stroke="#4C1D95" fill="none">
              <circle cx="0" cy="0" r="18" strokeWidth="1.2" strokeDasharray="2 3" />
              <path d="M 0 -14 L 3.5 0 L 0 14 L -3.5 0 Z" fill="#4C1D95" fillOpacity="0.35" />
              <path d="M -14 0 L 0 -3.5 L 14 0 L 0 3.5 Z" strokeWidth="1" />
            </g>

            {/* Interactive Country Pins */}
            {activePins.map((pin) => {
              const isSelected = selectedCountry === pin.code;
              const hasJobs = pin.count > 0;
              return (
                <g
                  key={pin.code}
                  transform={`translate(${pin.x}, ${pin.y})`}
                  onClick={() => onSelectCountry(isSelected ? '' : pin.code)}
                  className="cursor-pointer"
                  role="button"
                  tabIndex={0}
                  aria-label={`${pin.name}: ${pin.count}`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectCountry(isSelected ? '' : pin.code);
                    }
                  }}
                >
                  {/* Soft pulse halo for countries with vacancies */}
                  {hasJobs && (
                    <circle
                      r={isSelected ? 22 : 16}
                      fill={isSelected ? '#FF6B35' : '#4C1D95'}
                      fillOpacity={isSelected ? 0.22 : 0.12}
                      className={isSelected ? 'map-pin-pulse' : ''}
                    />
                  )}
                  <circle
                    r={isSelected ? 12.5 : hasJobs ? 10.5 : 7.5}
                    fill={isSelected ? '#FF6B35' : hasJobs ? '#4C1D95' : '#CBD5E1'}
                    stroke="#FFFBF2"
                    strokeWidth="2.4"
                  />
                  {/* Count inside pin */}
                  <text
                    x="0"
                    y="3.5"
                    textAnchor="middle"
                    fill={hasJobs || isSelected ? '#FFFFFF' : '#475569'}
                    fontSize={pin.count > 99 ? '8' : '9.5'}
                    fontWeight="900"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {pin.count}
                  </text>
                  {/* Country code / flag pill underneath */}
                  <g transform="translate(0, 21)">
                    <rect
                      x="-26"
                      y="-8"
                      width="52"
                      height="15"
                      rx="5"
                      fill={isSelected ? '#2E1065' : '#FFFBF2'}
                      stroke={isSelected ? '#FF6B35' : '#4C1D95'}
                      strokeOpacity={isSelected ? 1 : 0.25}
                      strokeWidth="1.2"
                    />
                    <text
                      x="0"
                      y="2.5"
                      textAnchor="middle"
                      fill={isSelected ? '#FFFFFF' : '#2E1065'}
                      fontSize="8.5"
                      fontWeight="800"
                      fontFamily="Nunito, sans-serif"
                    >
                      {pin.code} {pin.flag}
                    </text>
                  </g>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Country Passport Chips beside map for fast 1-tap mobile/desktop selection */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:col-span-5 lg:grid-cols-2">
          {activePins.map((pin) => {
            const isSelected = selectedCountry === pin.code;
            const hasJobs = pin.count > 0;
            return (
              <button
                key={pin.code}
                type="button"
                onClick={() => onSelectCountry(isSelected ? '' : pin.code)}
                className={`btn-sticker flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-all ${
                  isSelected
                    ? 'border-[#FF6B35] bg-[#4C1D95] text-white shadow-sm shadow-[#4C1D95]/20'
                    : hasJobs
                      ? 'border-[#4C1D95]/18 bg-[#FFFBF2] text-[#2E1065] hover:border-[#4C1D95]/45 hover:bg-[#F5F0FF]'
                      : 'border-[#4C1D95]/10 bg-[#FFFBF2]/60 text-[#563C7A]/70 hover:bg-[#F5F0FF]/50'
                }`}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span aria-hidden="true" className="text-base leading-none">
                    {pin.flag}
                  </span>
                  <span className="truncate text-xs font-extrabold">{pin.name}</span>
                </span>
                <span
                  className={`shrink-0 rounded-lg px-1.5 py-0.5 font-mono text-[11px] font-black tabular-nums ${
                    isSelected
                      ? 'bg-[#FF6B35] text-white'
                      : hasJobs
                        ? 'bg-[#4C1D95]/10 text-[#4C1D95]'
                        : 'bg-[#4C1D95]/5 text-[#563C7A]/60'
                  }`}
                >
                  {pin.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
});
