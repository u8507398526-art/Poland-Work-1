import React, { useMemo } from 'react';
import { pickLocalized } from '../i18n/translations';
import { getCityCountryCode, getCountryByCode } from '../services/storageService';
import { City, Language, Vacancy } from '../types';

interface TravelMarqueeTapeProps {
  vacancies: Vacancy[];
  cities: City[];
  lang: Language;
  onSelectVacancy: (vacancy: Vacancy) => void;
}

/**
 * Tilted airport baggage-tag marquee tape displaying live cities & real salary rates
 * from the active catalog. Pauses cleanly on hover and respects prefers-reduced-motion.
 */
export const TravelMarqueeTape = React.memo(function TravelMarqueeTape({
  vacancies,
  cities,
  lang,
  onSelectVacancy,
}: TravelMarqueeTapeProps) {
  const items = useMemo(() => {
    const cityMap = new Map(cities.map((c) => [c.id, c]));
    const picked: Array<{
      id: string;
      vacancy: Vacancy;
      flag: string;
      cityName: string;
      salary: string;
      badge?: string;
    }> = [];
    const seenCities = new Set<string>();

    // Prefer diverse cities with real salaries first
    for (const v of vacancies) {
      if (picked.length >= 12) break;
      const city = cityMap.get(v.cityId);
      const cityName = city ? pickLocalized(city.name, lang) : '';
      const salary = pickLocalized(v.salary, lang);
      if (!cityName || !salary) continue;
      if (seenCities.has(cityName) && vacancies.length > 14) continue;
      seenCities.add(cityName);
      const country = getCountryByCode(getCityCountryCode(city));
      picked.push({
        id: v.id,
        vacancy: v,
        flag: country.flag,
        cityName,
        salary,
        badge: v.tags.includes('urgent')
          ? lang === 'pl'
            ? 'PILNE'
            : lang === 'ua'
              ? 'ТЕРМІНОВО'
              : 'СРОЧНО'
          : v.tags.includes('noExperience')
            ? lang === 'pl'
              ? 'BEZ DOŚW.'
              : lang === 'ua'
                ? 'БЕЗ ДОСВІДУ'
                : 'БЕЗ ОПЫТА'
            : undefined,
      });
    }

    // Backfill if fewer than 6 unique cities
    if (picked.length < 6) {
      for (const v of vacancies) {
        if (picked.length >= 8) break;
        if (picked.some((p) => p.id === v.id)) continue;
        const city = cityMap.get(v.cityId);
        const cityName = city ? pickLocalized(city.name, lang) : '';
        const salary = pickLocalized(v.salary, lang);
        if (!salary) continue;
        const country = getCountryByCode(getCityCountryCode(city));
        picked.push({
          id: v.id,
          vacancy: v,
          flag: country.flag,
          cityName: cityName || pickLocalized(country.name, lang),
          salary,
        });
      }
    }

    return picked;
  }, [vacancies, cities, lang]);

  if (items.length === 0) return null;

  return (
    <div
      className="relative -mx-4 my-6 overflow-hidden py-2 sm:-mx-6 lg:-mx-8"
      aria-label={
        lang === 'pl'
          ? 'Aktualne stawki i miasta'
          : lang === 'ua'
            ? 'Актуальні ставки та міста'
            : 'Актуальные ставки и города'
      }
    >
      <div className="-rotate-[0.65deg] border-y-2 border-dashed border-[#FFC837]/70 bg-[#4C1D95] py-2.5 shadow-md shadow-[#4C1D95]/15">
        <div className="travel-marquee-track flex w-max items-center">
          {[0, 1].map((dup) => (
            <div
              key={dup}
              aria-hidden={dup === 1 ? true : undefined}
              className="flex shrink-0 items-center gap-3 pr-3"
            >
              {items.map((item) => (
                <React.Fragment key={`${dup}-${item.id}`}>
                  <button
                    type="button"
                    tabIndex={dup === 1 ? -1 : 0}
                    onClick={() => onSelectVacancy(item.vacancy)}
                    className="group inline-flex items-center gap-2 rounded-xl bg-white/[0.08] px-3 py-1 text-xs font-extrabold text-[#FFFBF2] transition-colors hover:bg-white/[0.18]"
                  >
                    <span aria-hidden="true">{item.flag}</span>
                    <span className="whitespace-nowrap">{item.cityName}</span>
                    <span className="text-[#FFC837]" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono text-[#FFD56B] tabular-nums whitespace-nowrap">
                      {item.salary}
                    </span>
                    {item.badge && (
                      <span className="rounded bg-[#FF6B35] px-1.5 py-0.5 text-[10px] font-black tracking-wide text-white whitespace-nowrap">
                        {item.badge}
                      </span>
                    )}
                  </button>
                  <span className="text-xs text-[#2EC4B6]" aria-hidden="true">
                    ✦
                  </span>
                </React.Fragment>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
});
