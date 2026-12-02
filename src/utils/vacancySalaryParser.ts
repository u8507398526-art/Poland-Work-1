import { pickLocalized } from '../i18n/translations';
import { Language, Vacancy } from '../types';

export interface CalculatorVacancyPreset {
  vacancy: Vacancy;
  vacancyTitle: string;
  hourlyRate: number;
  usesEmployerHousing: boolean;
  housingCost: number;
  nonce: number;
}

function parseNumericToken(raw: string): number {
  return Number.parseFloat(raw.replace(/\s+/g, '').replace(',', '.'));
}

/**
 * Extracts hourly net rate (PLN/h) and housing deduction (PLN/month) from a vacancy's
 * salary string, descriptions, and tags so candidates can calculate earnings in 1 click.
 */
export function extractVacancyCalculatorPreset(
  vacancy: Vacancy,
  lang: Language
): CalculatorVacancyPreset {
  const title = pickLocalized(vacancy.title, lang);
  const salaryText = pickLocalized(vacancy.salary, lang);
  const combinedText = [
    salaryText,
    pickLocalized(vacancy.shortDescription, lang),
    pickLocalized(vacancy.fullDescription, lang),
    vacancy.salary.ru,
    vacancy.salary.ua,
    vacancy.salary.pl,
  ]
    .filter(Boolean)
    .join(' \n ');

  // 1. Extract hourly rate (prefer explicit hourly rates like "28-32 zł/h" or "29,50 зл/час")
  let hourlyRate = 29;
  const hourlyRangeMatch = salaryText.match(
    /(\d{2}(?:[.,]\d{1,2})?)\s*[-–—]\s*(\d{2}(?:[.,]\d{1,2})?)/
  );
  if (hourlyRangeMatch) {
    const low = parseNumericToken(hourlyRangeMatch[1]);
    const high = parseNumericToken(hourlyRangeMatch[2]);
    if (low >= 18 && high <= 80) {
      hourlyRate = Math.round(((low + high) / 2) * 2) / 2;
    }
  } else {
    const singleHourlyMatch = salaryText.match(
      /(\d{2}(?:[.,]\d{1,2})?)\s*(?:zł|zl|зл|pln)?\s*(?:\/\s*(?:h|час|год)|нетто|netto)/i
    );
    if (singleHourlyMatch) {
      const val = parseNumericToken(singleHourlyMatch[1]);
      if (val >= 18 && val <= 80) {
        hourlyRate = Math.round(val * 2) / 2;
      }
    } else {
      // Fallback: check if monthly salary (e.g., 5500 - 7000 zł/mies) is listed
      const monthlyMatch = salaryText.match(/(\d[\d\s]{3,5})/);
      if (monthlyMatch) {
        const monthly = parseNumericToken(monthlyMatch[1]);
        if (monthly >= 3500 && monthly <= 15000) {
          hourlyRate = Math.round((monthly / 220) * 2) / 2;
        }
      } else {
        // Any standalone 2-digit rate in salary string
        const anyTwoDigit = salaryText.match(/\b(\d{2}(?:[.,]\d{1,2})?)\b/);
        if (anyTwoDigit) {
          const val = parseNumericToken(anyTwoDigit[1]);
          if (val >= 18 && val <= 80) {
            hourlyRate = Math.round(val * 2) / 2;
          }
        }
      }
    }
  }

  // Clamp cleanly into calculator slider bounds (24..55 zł/h)
  hourlyRate = Math.max(24, Math.min(55, hourlyRate));

  // 2. Extract housing info (free housing vs specific deduction amount like 450, 700, 800 zł)
  const lowerAll = combinedText.toLowerCase();
  const hasFreeHousing =
    /(бесплатн\w*\s+жиль|жиль\w*\s+бесплат|безкоштовн\w*\s+житл|житл\w*\s+безкоштов|darmow\w*\s+(?:mieszkan|zakwaterow)|bezpłatn\w*\s+(?:mieszkan|zakwaterow)|(?:mieszkan|zakwaterow)\w*\s+(?:gratis|za darmo|bezpłatn|darmow))/i.test(
      lowerAll
    );

  // Look for housing cost near housing keywords (up to ~45 chars apart)
  const housingAmountMatch =
    combinedText.match(
      /(?:жиль[ёея]|проживан\w*|житл[оа]|mieszkan\w*|zakwaterow\w*|хостел\w*|кварт\w*)[^.\n]{0,45}?(\d{3,4})\s*(?:zł|zl|зл|pln)/i
    ) ||
    combinedText.match(
      /(\d{3,4})\s*(?:zł|zl|зл|pln)[^.\n]{0,30}?(?:жиль[ёея]|проживан\w*|житл[оа]|mieszkan\w*|zakwaterow\w*)/i
    );

  let usesEmployerHousing = vacancy.tags.includes('housing') || hasFreeHousing || Boolean(housingAmountMatch);
  let housingCost = 450;

  if (housingAmountMatch) {
    const parsed = Number.parseInt(housingAmountMatch[1], 10);
    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 3000) {
      housingCost = parsed;
      usesEmployerHousing = true;
    }
  } else if (hasFreeHousing) {
    housingCost = 0;
    usesEmployerHousing = true;
  } else if (!usesEmployerHousing) {
    housingCost = 0;
  }

  return {
    vacancy,
    vacancyTitle: title,
    hourlyRate,
    usesEmployerHousing,
    housingCost,
    nonce: Date.now(),
  };
}
