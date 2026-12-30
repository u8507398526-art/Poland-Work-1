import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  MessageCircle,
  Phone,
  Send,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { pickLocalized, translations } from '../../i18n/translations';
import { getCityCountryCode, getCountryByCode } from '../../services/storageService';
import { buildTelegramLink, buildWhatsAppLink, sanitizePhoneE164 } from '../../services/telegramService';
import {
  Candidate,
  Category,
  City,
  Language,
  PolishLevel,
  Vacancy,
  VacancyPolishRequirement,
  VacancyPrivateNote,
} from '../../types';
import {
  checkCitizenshipCompatibility,
  formatCandidateCitizenship,
} from '../../utils/citizenship';
import { formatDayMonth, formatSpotsLeft, getExpiryInfo } from '../../utils/dateUtils';
import { buildVacancyDirectUrl } from '../../utils/postGenerator';

export interface CandidateMatchReason {
  label: string;
  tone: 'positive' | 'warning';
}

export interface CandidateMatchResult {
  candidate: Candidate;
  score: number;
  matchPercent: number;
  reasons: CandidateMatchReason[];
}

const COUPLE_REGEX = /(пар[аеуы]|вдво[её]м|сімейн|семейн|муж и жен|чоловік і дружин|pary|małżeństw)/i;
const WOMAN_REGEX = /(женщин|девушк|жінк|дівчин|kobiet)/i;
const MAN_REGEX = /(мужчин|парен|чоловік|хлопец|mężczyzn)/i;

const POLISH_RANK: Record<PolishLevel | VacancyPolishRequirement, number> = {
  none: 0,
  basic: 1,
  conversational: 2,
  fluent: 3,
};

export function matchCandidatesForVacancy(
  vacancy: Vacancy,
  candidates: Candidate[],
  cities: City[],
  categories: Category[],
  lang: Language,
  privateNote?: VacancyPrivateNote
): CandidateMatchResult[] {
  const dict = translations[lang];
  const vacancyCity = cities.find((c) => c.id === vacancy.cityId);
  const vacancyCountryCode = getCityCountryCode(vacancyCity);
  const vacancyCountry = getCountryByCode(vacancyCountryCode);
  const vacancyCategory = categories.find((c) => c.id === vacancy.categoryId);

  const cityTokens = vacancyCity
    ? [vacancyCity.name.ru, vacancyCity.name.ua, vacancyCity.name.pl]
        .map((s) => s.trim().toLowerCase())
        .filter((s) => s.length >= 3)
    : [];

  const sameCountryCityTokens = cities
    .filter((c) => getCityCountryCode(c) === vacancyCountryCode)
    .flatMap((c) => [c.name.ru, c.name.ua, c.name.pl])
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length >= 3);

  const countryTokens = [
    vacancyCountry.name.ru,
    vacancyCountry.name.ua,
    vacancyCountry.name.pl,
  ]
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length >= 3);

  const categoryTokens = vacancyCategory
    ? [vacancyCategory.name.ru, vacancyCategory.name.ua, vacancyCategory.name.pl]
        .map((s) => s.trim().toLowerCase())
        .filter((s) => s.length >= 3)
    : [];

  const hasHousing = vacancy.tags.includes('housing');
  const forCouples = vacancy.tags.includes('forCouples');
  const forMen = vacancy.tags.includes('forMen');
  const forWomen = vacancy.tags.includes('forWomen');
  const noExperience = vacancy.tags.includes('noExperience');
  const maxAgeLimit =
    typeof privateNote?.maxAgeLimit === 'number' && privateNote.maxAgeLimit > 0
      ? privateNote.maxAgeLimit
      : null;

  const labels = {
    ru: {
      reserve: 'Из «Резерва»',
      cityMatch: 'Город совпадает',
      countryMatch: 'Подходит страна',
      localOnlyGap: 'Без переезда',
      sphereMatch: 'Подходит сфера',
      housingYes: 'Есть жильё',
      housingNotNeeded: 'Жильё не нужно',
      housingGap: 'Нужно жильё',
      docExpired: 'Документ просрочен',
      couplesMatch: 'Подходит для пары',
      couplesGap: 'Ищет для пары',
      genderMatch: 'Подходит по полу',
      genderGap: 'Не подходит по полу',
      inPolandOk: 'Уже в Польше',
      inPolandGap: 'Не в Польше',
      asap: 'Готов срочно',
      noExpOk: 'Без опыта подходит',
      ownCar: 'Своё авто',
      sanepidHas: 'Есть санпин',
      sanepidWilling: 'Готов сделать санпин',
      dayOnlyOk: 'Только дневные',
      nightGap: 'Не готов к ночным',
      coldGap: 'Не готов к холоду',
      polishOk: 'Польский подходит',
      polishGap: 'Нужен польский',
      driverOk: 'Права/UDT есть',
      driverGap: 'Нет нужных прав',
      pit0: 'До 26 лет (PIT-0)',
      ageLimitGap: 'Старше лимита',
    },
    ua: {
      reserve: 'З «Резерву»',
      cityMatch: 'Місто збігається',
      countryMatch: 'Підходить країна',
      localOnlyGap: 'Без переїзду',
      sphereMatch: 'Підходить сфера',
      housingYes: 'Є житло',
      housingNotNeeded: 'Житло не потрібне',
      housingGap: 'Потрібне житло',
      docExpired: 'Документ прострочений',
      couplesMatch: 'Підходить для пари',
      couplesGap: 'Шукає для пари',
      genderMatch: 'Підходить за статтю',
      genderGap: 'Не підходить за статтю',
      inPolandOk: 'Вже у Польщі',
      inPolandGap: 'Не у Польщі',
      asap: 'Готовий терміново',
      noExpOk: 'Без досвіду підходить',
      ownCar: 'Власне авто',
      sanepidHas: 'Є санпін',
      sanepidWilling: 'Готовий оформити санпін',
      dayOnlyOk: 'Тільки денні',
      nightGap: 'Без нічних змін',
      coldGap: 'Не готовий до холоду',
      polishOk: 'Польська підходить',
      polishGap: 'Потрібна польська',
      driverOk: 'Права/UDT є',
      driverGap: 'Немає потрібних прав',
      pit0: 'До 26 років (PIT-0)',
      ageLimitGap: 'Старший за ліміт',
    },
    pl: {
      reserve: 'Z «Rezerwy»',
      cityMatch: 'Miasto pasuje',
      countryMatch: 'Kraj pasuje',
      localOnlyGap: 'Bez relokacji',
      sphereMatch: 'Branża pasuje',
      housingYes: 'Jest zakwaterowanie',
      housingNotNeeded: 'Bez zakwaterowania',
      housingGap: 'Wymaga zakwaterowania',
      docExpired: 'Dokument wygasł',
      couplesMatch: 'Dla pary',
      couplesGap: 'Szuka dla pary',
      genderMatch: 'Zgodność płci',
      genderGap: 'Niezgodność płci',
      inPolandOk: 'Już w Polsce',
      inPolandGap: 'Poza Polską',
      asap: 'Gotowy pilnie',
      noExpOk: 'Bez doświadczenia OK',
      ownCar: 'Własne auto',
      sanepidHas: 'Ma sanepid',
      sanepidWilling: 'Gotowy wyrobić sanepid',
      dayOnlyOk: 'Tylko dzienne',
      nightGap: 'Bez zmian nocnych',
      coldGap: 'Nie chce chłodu',
      polishOk: 'Język polski OK',
      polishGap: 'Wymagany polski',
      driverOk: 'Ma uprawnienia',
      driverGap: 'Brak uprawnień',
      pit0: 'Do 26 lat (PIT-0)',
      ageLimitGap: 'Powyżej limitu',
    },
  }[lang];

  const results: CandidateMatchResult[] = [];

  for (const candidate of candidates) {
    if (candidate.status === 'employed' || candidate.status === 'rejected') continue;

    let score = 0;
    const reasons: CandidateMatchReason[] = [];

    // Status priority
    if (candidate.status === 'reserve') {
      score += 20;
      reasons.push({ label: labels.reserve, tone: 'positive' });
    } else if (candidate.status === 'new') {
      score += 10;
    } else {
      score += 5;
    }

    // Location & relocation match
    const candCityNorm = (candidate.currentCity || '').trim().toLowerCase();
    const isExactCity =
      candCityNorm.length > 0 &&
      cityTokens.some((tok) => candCityNorm.includes(tok) || tok.includes(candCityNorm));

    if (isExactCity) {
      score += 35;
      reasons.push({ label: `📍 ${labels.cityMatch}`, tone: 'positive' });
    } else if (candidate.relocationReadiness === 'local_only' && candCityNorm.length > 0) {
      score -= 20;
      reasons.push({ label: labels.localOnlyGap, tone: 'warning' });
    } else if (
      candidate.relocationReadiness === 'eu_wide' &&
      Array.isArray(candidate.preferredCountries) &&
      candidate.preferredCountries.includes(vacancyCountryCode)
    ) {
      score += 18;
      reasons.push({ label: `🌍 ${labels.countryMatch}`, tone: 'positive' });
    } else if (
      candCityNorm.length > 0 &&
      (countryTokens.some((tok) => candCityNorm.includes(tok)) ||
        sameCountryCityTokens.some((tok) => candCityNorm.includes(tok)))
    ) {
      score += 15;
      reasons.push({ label: `🌍 ${labels.countryMatch}`, tone: 'positive' });
    }

    // Current location vs vacancy location requirement + ASAP urgency
    if (vacancy.locationRequirement === 'in_poland_only') {
      if (candidate.currentLocation === 'in_poland') {
        score += 12;
        reasons.push({ label: `🇵🇱 ${labels.inPolandOk}`, tone: 'positive' });
      } else if (candidate.currentLocation) {
        score -= 30;
        reasons.push({ label: labels.inPolandGap, tone: 'warning' });
      }
    }
    if (candidate.startUrgency === 'asap') {
      score += 10;
      reasons.push({ label: `⚡ ${labels.asap}`, tone: 'positive' });
    }

    // Multi-sphere / category match
    const candSpheres = Array.isArray(candidate.categoryIds) ? [...candidate.categoryIds] : [];
    if (candidate.categoryId && !candSpheres.includes(candidate.categoryId)) {
      candSpheres.push(candidate.categoryId);
    }
    const candSphereText = `${candidate.customSphere || ''} ${candidate.experience || ''}`.toLowerCase();
    const isSphereMatch =
      candSpheres.includes(vacancy.categoryId) ||
      categoryTokens.some((tok) => candSphereText.includes(tok));
    if (isSphereMatch) {
      score += 25;
      reasons.push({ label: `💼 ${labels.sphereMatch}`, tone: 'positive' });
    }

    // Housing match
    if (candidate.needsHousing && hasHousing) {
      score += 20;
      reasons.push({ label: `🏠 ${labels.housingYes}`, tone: 'positive' });
    } else if (!candidate.needsHousing) {
      score += 12;
      reasons.push({ label: `🏠 ${labels.housingNotNeeded}`, tone: 'positive' });
    } else if (candidate.needsHousing && !hasHousing) {
      score -= 15;
      reasons.push({ label: labels.housingGap, tone: 'warning' });
    }

    // Documents check
    const expiry = getExpiryInfo(candidate.documentExpiryDate);
    if (expiry.severity === 'expired') {
      score -= 20;
      reasons.push({ label: labels.docExpired, tone: 'warning' });
    } else if (candidate.documentStatus && candidate.documentStatus !== 'other') {
      score += 15;
      const docLabel = dict.documentStatuses[candidate.documentStatus] || candidate.documentStatus;
      reasons.push({ label: `📄 ${docLabel}`, tone: 'positive' });
    }

    // Citizenship compatibility
    const citCompat = checkCitizenshipCompatibility(
      candidate.citizenship,
      vacancy.acceptedCitizenships
    );
    if (citCompat === 'exact') {
      score += 28;
      const citText = formatCandidateCitizenship(
        candidate.citizenship,
        candidate.citizenshipOther,
        lang
      );
      reasons.push({ label: citText, tone: 'positive' });
    } else if (citCompat === 'mismatch') {
      score -= 40;
      const citText = formatCandidateCitizenship(
        candidate.citizenship,
        candidate.citizenshipOther,
        lang
      );
      reasons.push({
        label:
          lang === 'pl'
            ? `Inne obywatelstwo: ${citText}`
            : lang === 'ua'
              ? `Інше громадянство: ${citText}`
              : `Другое гражданство: ${citText}`,
        tone: 'warning',
      });
    }

    // Explicit applicantType (or legacy comment regex fallback) vs gender/couple tags
    const textPool = `${candidate.comment || ''} ${candidate.recruiterNotes || ''}`;
    if (candidate.applicantType === 'couple' || candidate.applicantType === 'two_people') {
      if (forCouples) {
        score += 24;
        reasons.push({ label: `👫 ${labels.couplesMatch}`, tone: 'positive' });
      } else {
        score -= 30;
        reasons.push({ label: labels.couplesGap, tone: 'warning' });
      }
    } else if (candidate.applicantType === 'man') {
      if (forWomen && !forMen && !forCouples) {
        score -= 35;
        reasons.push({ label: labels.genderGap, tone: 'warning' });
      } else if (forMen) {
        score += 12;
        reasons.push({ label: `👤 ${labels.genderMatch}`, tone: 'positive' });
      }
    } else if (candidate.applicantType === 'woman') {
      if (forMen && !forWomen && !forCouples) {
        score -= 35;
        reasons.push({ label: labels.genderGap, tone: 'warning' });
      } else if (forWomen) {
        score += 12;
        reasons.push({ label: `👤 ${labels.genderMatch}`, tone: 'positive' });
      }
    } else if (forCouples && COUPLE_REGEX.test(textPool)) {
      score += 20;
      reasons.push({ label: `👫 ${labels.couplesMatch}`, tone: 'positive' });
    } else if (
      (forWomen && !forMen && WOMAN_REGEX.test(textPool)) ||
      (forMen && !forWomen && MAN_REGEX.test(textPool))
    ) {
      score += 12;
      reasons.push({ label: `👤 ${labels.genderMatch}`, tone: 'positive' });
    }

    // Night shifts & cold environment
    if (candidate.nightShiftsOk === false) {
      if (vacancy.shiftType === 'day_only') {
        score += 10;
        reasons.push({ label: `☀️ ${labels.dayOnlyOk}`, tone: 'positive' });
      } else {
        score -= 18;
        reasons.push({ label: labels.nightGap, tone: 'warning' });
      }
    }
    if (candidate.coldEnvironmentOk === false && vacancy.temperatureType === 'cool') {
      score -= 22;
      reasons.push({ label: labels.coldGap, tone: 'warning' });
    }

    // Polish requirement
    const polReq = vacancy.polishRequirement || 'none';
    if (polReq !== 'none') {
      const candRank = POLISH_RANK[candidate.polishLevel] ?? 0;
      const reqRank = POLISH_RANK[polReq] ?? 0;
      if (candRank >= reqRank) {
        score += 14;
        reasons.push({ label: `🗣️ ${labels.polishOk}`, tone: 'positive' });
      } else {
        score -= 20;
        reasons.push({ label: `${labels.polishGap}: ${dict.polishLevels[polReq]}`, tone: 'warning' });
      }
    }

    // Driver license / UDT requirement
    const reqDrivers = vacancy.requiredDriverCategories || [];
    if (reqDrivers.length > 0) {
      const hasMatch = reqDrivers.some((d) => candidate.driverCategories.includes(d));
      if (hasMatch) {
        score += 22;
        reasons.push({ label: `🚗 ${labels.driverOk}`, tone: 'positive' });
      } else {
        score -= 30;
        reasons.push({ label: `${labels.driverGap} (${reqDrivers.join(', ')})`, tone: 'warning' });
      }
    }

    // PIT-0 bonus for under-26 candidates
    if (candidate.age !== null && candidate.age < 26 && vacancy.hasPit0Bonus) {
      score += 10;
      reasons.push({ label: `✨ ${labels.pit0}`, tone: 'positive' });
    }

    // Strictly private agency maxAgeLimit check
    if (candidate.age !== null && maxAgeLimit !== null && candidate.age > maxAgeLimit) {
      score -= 40;
      reasons.push({
        label: `🔒 ${labels.ageLimitGap} (≤${maxAgeLimit})`,
        tone: 'warning',
      });
    }

    if (noExperience && (!candidate.experience || candidate.experience.trim().length < 5)) {
      score += 8;
      reasons.push({ label: `✅ ${labels.noExpOk}`, tone: 'positive' });
    }

    if (candidate.hasOwnCar) {
      score += 5;
      reasons.push({ label: `🚗 ${labels.ownCar}`, tone: 'positive' });
    }

    // Sanepid prioritization: always include candidates, putting Sanepid holders first
    if (vacancy.requiresSanepid) {
      if (candidate.sanepid === 'has') {
        score += 30;
        reasons.push({ label: `🩺 ${labels.sanepidHas}`, tone: 'positive' });
      } else if (candidate.sanepid === 'willing') {
        score += 10;
        reasons.push({ label: `🩺 ${labels.sanepidWilling}`, tone: 'positive' });
      }
    } else if (candidate.sanepid === 'has') {
      score += 6;
      reasons.push({ label: `🩺 ${labels.sanepidHas}`, tone: 'positive' });
    }

    // Only keep candidates with a meaningful positive fit
    if (score >= 25) {
      const matchPercent = Math.min(99, Math.max(40, Math.round((score / 135) * 100)));
      results.push({ candidate, score, matchPercent, reasons });
    }
  }

  return results.sort((a, b) => {
    if (vacancy.requiresSanepid) {
      const sanA = a.candidate.sanepid === 'has' ? 2 : a.candidate.sanepid === 'willing' ? 1 : 0;
      const sanB = b.candidate.sanepid === 'has' ? 2 : b.candidate.sanepid === 'willing' ? 1 : 0;
      if (sanB !== sanA) return sanB - sanA;
    }
    if (b.score !== a.score) return b.score - a.score;
    if (a.candidate.status === 'reserve' && b.candidate.status !== 'reserve') return -1;
    if (b.candidate.status === 'reserve' && a.candidate.status !== 'reserve') return 1;
    return b.candidate.createdAt.localeCompare(a.candidate.createdAt);
  });
}

interface ReserveMatchModalProps {
  vacancy: Vacancy | null;
  privateNote?: VacancyPrivateNote;
  candidates: Candidate[];
  cities: City[];
  categories: Category[];
  lang: Language;
  onClose: () => void;
  onOpenCandidate: (candidateId: string) => void;
  onShowToast: (msg: string) => void;
}

export function ReserveMatchModal({
  vacancy,
  privateNote,
  candidates,
  cities,
  categories,
  lang,
  onClose,
  onOpenCandidate,
  onShowToast,
}: ReserveMatchModalProps) {
  const dict = translations[lang];
  const [onlyReserve, setOnlyReserve] = useState(false);
  const [onlyWithinAgeLimit, setOnlyWithinAgeLimit] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!vacancy || typeof document === 'undefined') return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [vacancy]);

  const ui = {
    ru: {
      title: 'Умный подбор из базы кандидатов',
      subtitle: 'Подобранные кандидаты по полу/паре, локации, сферам, графику, языку, правам и лимитам',
      allAvailable: 'Все свободные',
      onlyReserve: 'Только «Резерв»',
      openCard: 'Карточка',
      copyInvite: 'Копировать приглашение',
      copiedInvite: 'Приглашение скопировано',
      empty: 'Подходящих свободных кандидатов пока не найдено.',
      emptyHint: 'Попробуйте переключить фильтр на «Все свободные» или добавьте кандидатов в «Резерв».',
      matchLabel: 'совпадение',
    },
    ua: {
      title: 'Розумний підбір із бази кандидатів',
      subtitle: 'Підібрані кандидати за статтю/парою, локацією, сферами, графіком, мовою та правами',
      allAvailable: 'Усі вільні',
      onlyReserve: 'Тільки «Резерв»',
      openCard: 'Картка',
      copyInvite: 'Копіювати запрошення',
      copiedInvite: 'Запрошення скопійовано',
      empty: 'Відповідних вільних кандидатів поки не знайдено.',
      emptyHint: 'Спробуйте перемкнути фільтр на «Усі вільні» або додайте кандидатів у «Резерв».',
      matchLabel: 'збіг',
    },
    pl: {
      title: 'Inteligentny dobór z bazy kandydatów',
      subtitle: 'Dopasowani kandydaci wg płci/par, lokalizacji, branż, grafiku, języka i uprawnień',
      allAvailable: 'Wszyscy dostępni',
      onlyReserve: 'Tylko «Rezerwa»',
      openCard: 'Karta',
      copyInvite: 'Kopiuj zaproszenie',
      copiedInvite: 'Zaproszenie skopiowane',
      matchLabel: 'dopasowanie',
      empty: 'Nie znaleziono pasujących dostępnych kandydatów.',
      emptyHint: 'Przełącz filtr na «Wszyscy dostępni» lub dodaj kandydatów do «Rezerwy».',
    },
  }[lang];

  const allMatches = useMemo(() => {
    if (!vacancy) return [];
    return matchCandidatesForVacancy(vacancy, candidates, cities, categories, lang, privateNote);
  }, [vacancy, privateNote, candidates, cities, categories, lang]);

  const privateAgeLimit =
    typeof privateNote?.maxAgeLimit === 'number' && privateNote.maxAgeLimit > 0
      ? privateNote.maxAgeLimit
      : null;

  const visibleMatches = useMemo(() => {
    return allMatches.filter((m) => {
      if (onlyReserve && m.candidate.status !== 'reserve') return false;
      if (
        onlyWithinAgeLimit &&
        privateAgeLimit !== null &&
        m.candidate.age !== null &&
        m.candidate.age > privateAgeLimit
      ) {
        return false;
      }
      return true;
    });
  }, [allMatches, onlyReserve, onlyWithinAgeLimit, privateAgeLimit]);

  const withinAgeCount = useMemo(() => {
    if (privateAgeLimit === null) return 0;
    return allMatches.filter(
      (m) => m.candidate.age === null || m.candidate.age <= privateAgeLimit
    ).length;
  }, [allMatches, privateAgeLimit]);

  const reserveCount = useMemo(
    () => allMatches.filter((m) => m.candidate.status === 'reserve').length,
    [allMatches]
  );

  const buildInviteText = (candidate: Candidate, targetVacancy: Vacancy): string => {
    const firstName = candidate.fullName.trim().split(/\s+/)[0] || '';
    const vTitle = pickLocalized(targetVacancy.title, lang);
    const vSalary = pickLocalized(targetVacancy.salary, lang);
    const vCity = cities.find((c) => c.id === targetVacancy.cityId);
    const cityName = vCity ? pickLocalized(vCity.name, lang) : '';
    const directUrl = buildVacancyDirectUrl(targetVacancy.id);
    const arrivalPart = targetVacancy.nextArrivalDate
      ? formatDayMonth(targetVacancy.nextArrivalDate, lang)
      : '';
    const spotsPart =
      typeof targetVacancy.spotsLeft === 'number' && targetVacancy.spotsLeft > 0
        ? formatSpotsLeft(targetVacancy.spotsLeft, lang)
        : '';

    if (lang === 'pl') {
      const arrivalLine = [
        arrivalPart ? `Najbliższy przyjazd: ${arrivalPart}` : '',
        spotsPart,
      ]
        .filter(Boolean)
        .join(' · ');
      return [
        `Dzień dobry${firstName ? `, ${firstName}` : ''}! Pojawiła się aktualna oferta pracy, która może Pani/Panu pasować:`,
        `📌 ${vTitle}${cityName ? ` (${cityName})` : ''}`,
        `💰 ${vSalary}`,
        arrivalLine ? `📅 ${arrivalLine}` : '',
        `🔗 Szczegóły: ${directUrl}`,
        'Czy jest Pani/Pan zainteresowana/y? Chętnie opowiem o szczegółach!',
      ]
        .filter(Boolean)
        .join('\n');
    }

    if (lang === 'ua') {
      const arrivalLine = [
        arrivalPart ? `Найближчий заїзд: ${arrivalPart}` : '',
        spotsPart,
      ]
        .filter(Boolean)
        .join(' · ');
      return [
        `Доброго дня${firstName ? `, ${firstName}` : ''}! З’явилася актуальна вакансія, яка вам підходить:`,
        `📌 ${vTitle}${cityName ? ` (${cityName})` : ''}`,
        `💰 ${vSalary}`,
        arrivalLine ? `📅 ${arrivalLine}` : '',
        `🔗 Деталі: ${directUrl}`,
        'Чи актуально для вас зараз? Напишіть, і я розкажу деталі!',
      ]
        .filter(Boolean)
        .join('\n');
    }

    const arrivalLine = [
      arrivalPart ? `Ближайший заезд: ${arrivalPart}` : '',
      spotsPart,
    ]
      .filter(Boolean)
      .join(' · ');
    return [
      `Здравствуйте${firstName ? `, ${firstName}` : ''}! Появилась актуальная вакансия, которая вам подходит:`,
      `📌 ${vTitle}${cityName ? ` (${cityName})` : ''}`,
      `💰 ${vSalary}`,
      arrivalLine ? `📅 ${arrivalLine}` : '',
      `🔗 Подробнее: ${directUrl}`,
      'Вам актуально сейчас? Напишите, и я расскажу детали!',
    ]
      .filter(Boolean)
      .join('\n');
  };

  const handleCopyInvite = async (candidate: Candidate, targetVacancy: Vacancy) => {
    const text = buildInviteText(candidate, targetVacancy);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
    }
    setCopiedId(candidate.id);
    onShowToast(ui.copiedInvite);
    window.setTimeout(() => setCopiedId((prev) => (prev === candidate.id ? null : prev)), 2000);
  };

  return (
    <AnimatePresence>
      {vacancy && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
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
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.97 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="glass-panel-strong relative z-10 flex h-[92dvh] max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl sm:h-auto sm:max-h-[90dvh] sm:rounded-3xl"
          >
            {/* Header */}
            <div className="flex shrink-0 items-start justify-between gap-4 border-b border-purple-200/80 px-4 py-3.5 sm:px-6 sm:py-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-extrabold text-[#7E22CE]">
                  <Sparkles className="h-4 w-4 shrink-0" />
                  <span>{ui.title}</span>
                </div>
                <h2 className="mt-1 truncate text-base font-extrabold text-[#2E1065] sm:text-lg">
                  {pickLocalized(vacancy.title, lang)}
                </h2>
                <p className="mt-0.5 hidden text-xs font-medium text-[#6B4C8A] sm:block">{ui.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82] hover:bg-[#F3E8FF]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Filter bar */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-amber-900/15 bg-[#EFE1B8]/65 px-4 py-2.5 sm:px-6 sm:py-3">
              <div className="inline-flex rounded-xl border border-amber-900/20 bg-[#FAF0D7] p-1">
                <button
                  type="button"
                  onClick={() => setOnlyReserve(false)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                    !onlyReserve ? 'bg-[#9333EA] text-white' : 'text-[#5B3E82] hover:text-[#2E1065]'
                  }`}
                >
                  {ui.allAvailable} ({allMatches.length})
                </button>
                <button
                  type="button"
                  onClick={() => setOnlyReserve(true)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                    onlyReserve ? 'bg-[#9333EA] text-white' : 'text-[#5B3E82] hover:text-[#2E1065]'
                  }`}
                >
                  {ui.onlyReserve} ({reserveCount})
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {privateAgeLimit !== null && (
                  <button
                    type="button"
                    onClick={() => setOnlyWithinAgeLimit((prev) => !prev)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                      onlyWithinAgeLimit
                        ? 'border-amber-700 bg-amber-700 text-white'
                        : 'border-amber-400/70 bg-amber-50 text-amber-950 hover:bg-amber-100'
                    }`}
                  >
                    🔒 {lang === 'pl' ? `≤${privateAgeLimit} lat` : lang === 'ua' ? `≤${privateAgeLimit} р.` : `≤${privateAgeLimit} лет`} ({withinAgeCount})
                  </button>
                )}
                <span className="font-mono text-xs font-bold text-[#7E22CE] tabular-nums">
                  {pickLocalized(vacancy.salary, lang)}
                </span>
              </div>
            </div>

            {/* Candidate matches list */}
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-6">
              {visibleMatches.length === 0 ? (
                <div className="rounded-2xl border border-amber-900/15 bg-[#FAF0D7]/90 px-6 py-10 text-center">
                  <Users className="mx-auto h-9 w-9 text-[#9333EA]/50" />
                  <p className="mt-3 text-sm font-extrabold text-[#2E1065]">{ui.empty}</p>
                  <p className="mt-1 text-xs font-medium text-[#6B4C8A]">{ui.emptyHint}</p>
                </div>
              ) : (
                visibleMatches.map(({ candidate, matchPercent, reasons }) => {
                  const waBase = buildWhatsAppLink(candidate.phone);
                  const inviteText = buildInviteText(candidate, vacancy);
                  const waHref = waBase
                    ? `${waBase}?text=${encodeURIComponent(inviteText)}`
                    : '';
                  const tgHref = buildTelegramLink(candidate.telegramUsername, candidate.phone);
                  const telHref = candidate.phone
                    ? `tel:${sanitizePhoneE164(candidate.phone)}`
                    : '';

                  return (
                    <div
                      key={candidate.id}
                      className="rounded-2xl border border-amber-900/15 bg-[#FAF0D7]/95 p-4 shadow-xs"
                    >
                      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-base font-extrabold text-[#2E1065]">
                              {candidate.fullName}
                            </span>
                            <span
                              className={`rounded-lg border px-2 py-0.5 text-[11px] font-extrabold ${
                                candidate.status === 'reserve'
                                  ? 'border-purple-300 bg-[#F3E8FF] text-[#6B21A8]'
                                  : candidate.status === 'new'
                                    ? 'border-fuchsia-300 bg-fuchsia-50 text-fuchsia-900'
                                    : 'border-amber-400/60 bg-amber-100 text-amber-950'
                              }`}
                            >
                              {dict.candidateStatuses[candidate.status]}
                            </span>
                            <span className="rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-extrabold text-emerald-800 tabular-nums">
                              {matchPercent}% {ui.matchLabel}
                            </span>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-[#5B3E82]">
                            {candidate.currentCity && <span>📍 {candidate.currentCity}</span>}
                            {candidate.phone && (
                              <a
                                href={telHref}
                                className="inline-flex items-center gap-1 font-mono text-[#7E22CE] hover:underline tabular-nums"
                              >
                                <Phone className="h-3 w-3" />
                                <span>{candidate.phone}</span>
                              </a>
                            )}
                            {candidate.age && <span>· {candidate.age}</span>}
                          </div>

                          {/* Match reason chips */}
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {reasons.map((r, idx) => (
                              <span
                                key={`${candidate.id}-r-${idx}`}
                                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-bold ${
                                  r.tone === 'warning'
                                    ? 'border-amber-500/50 bg-amber-100/90 text-amber-950'
                                    : 'border-emerald-300/80 bg-emerald-50/95 text-emerald-900'
                                }`}
                              >
                                {r.tone === 'warning' && (
                                  <AlertTriangle className="h-3 w-3 shrink-0" />
                                )}
                                <span>{r.label}</span>
                              </span>
                            ))}
                          </div>

                          {(candidate.recruiterNotes || candidate.comment) && (
                            <p className="mt-2 line-clamp-2 rounded-xl border border-amber-900/10 bg-[#EFE1B8]/60 px-2.5 py-1.5 text-xs font-medium text-[#4A2B73]">
                              {candidate.recruiterNotes || candidate.comment}
                            </p>
                          )}
                        </div>

                        {/* Quick contact & CRM card actions */}
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0 sm:flex-col sm:items-stretch">
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenCandidate(candidate.id);
                            }}
                            className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-xl border border-purple-300 bg-[#F3E8FF] px-3 py-1.5 text-xs font-extrabold text-[#6B21A8] hover:border-[#9333EA] hover:bg-[#E9D5FF] whitespace-nowrap"
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                            <span>{ui.openCard}</span>
                            <ExternalLink className="h-3 w-3" />
                          </button>

                          <div className="flex items-center gap-1.5">
                            {waHref && (
                              <a
                                href={waHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-xl bg-[#166534] px-2.5 py-1.5 text-xs font-bold text-white hover:opacity-90 whitespace-nowrap"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                <span>WhatsApp</span>
                              </a>
                            )}
                            {tgHref && (
                              <a
                                href={tgHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-xl bg-[#7E22CE] px-2.5 py-1.5 text-xs font-bold text-white hover:opacity-90 whitespace-nowrap"
                              >
                                <Send className="h-3.5 w-3.5" />
                                <span>TG</span>
                              </a>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => handleCopyInvite(candidate, vacancy)}
                            className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-xl border border-amber-900/20 bg-[#EFE1B8]/90 px-3 py-1.5 text-xs font-bold text-[#2E1065] hover:border-[#9333EA] hover:bg-[#F3E8FF] whitespace-nowrap"
                          >
                            {copiedId === candidate.id ? (
                              <Check className="h-3.5 w-3.5 text-emerald-700" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            <span>{ui.copyInvite}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
