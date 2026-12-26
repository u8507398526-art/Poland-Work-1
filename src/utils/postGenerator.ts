import { pickLocalized, translations } from '../i18n/translations';
import { getCityCountryCode, getCountryByCode } from '../services/storageService';
import { Category, City, CountryCode, Language, Vacancy } from '../types';
import { formatDayMonth, formatSpotsLeft } from './dateUtils';
import { getPublicSiteBaseUrl } from './leadSource';

export type SocialPlatform = 'telegram' | 'viber' | 'facebook';

const COUNTRY_PREPOSITIONAL: Record<CountryCode, Record<Language, string>> = {
  PL: { ru: 'в Польше', ua: 'у Польщі', pl: 'w Polsce' },
  CZ: { ru: 'в Чехии', ua: 'у Чехії', pl: 'w Czechach' },
  LT: { ru: 'в Литве', ua: 'у Литві', pl: 'na Litwie' },
  BE: { ru: 'в Бельгии', ua: 'у Бельгії', pl: 'w Belgii' },
  NL: { ru: 'в Нидерландах', ua: 'у Нідерландах', pl: 'w Holandii' },
  DE: { ru: 'в Германии', ua: 'у Німеччині', pl: 'w Niemczech' },
  ES: { ru: 'в Испании', ua: 'в Іспанії', pl: 'w Hiszpanii' },
  FR: { ru: 'во Франции', ua: 'у Франції', pl: 'we Francji' },
};

const COUNTRY_HASHTAG: Record<CountryCode, Record<Language, string>> = {
  PL: { ru: '#работавпольше #вакансиипольша', ua: '#роботавпольщі #вакансіїпольща', pl: '#pracawpolsce #ofertypracy' },
  CZ: { ru: '#работавчехии #вакансиичехия', ua: '#роботавчехії #вакансіїчехія', pl: '#pracawczechach #ofertypracy' },
  LT: { ru: '#работавлитве #вакансиилитва', ua: '#роботавлитві #вакансіїлитва', pl: '#pracanalitwie #ofertypracy' },
  BE: { ru: '#работавбельгии #вакансиибельгия', ua: '#роботавбельгії #вакансіїбельгія', pl: '#pracawbelgii #ofertypracy' },
  NL: { ru: '#работавнидерландах #вакансиинидерланды #работавголландии', ua: '#роботавнідерландах #вакансіїнідерланди', pl: '#pracawholandii #ofertypracy' },
  DE: { ru: '#работавгермании #вакансиигермания', ua: '#роботавнімеччині #вакансіїнімеччина', pl: '#pracawniemczech #ofertypracy' },
  ES: { ru: '#работависпании #вакансиииспания', ua: '#роботавіспанії #вакансіїіспанія', pl: '#pracawhiszpanii #ofertypracy' },
  FR: { ru: '#работавофранции #вакансиифранция', ua: '#роботауфранції #вакансіїфранція', pl: '#pracawefrancji #ofertypracy' },
};

function buildArrivalLine(vacancy: Vacancy, lang: Language): string {
  const arrivalDateLabel = vacancy.nextArrivalDate
    ? formatDayMonth(vacancy.nextArrivalDate, lang)
    : '';
  const spotsLabel =
    typeof vacancy.spotsLeft === 'number' && vacancy.spotsLeft > 0
      ? formatSpotsLeft(vacancy.spotsLeft, lang)
      : '';
  const prefix = lang === 'pl' ? 'Przyjazd' : lang === 'ua' ? 'Заїзд' : 'Заезд';
  const parts = [arrivalDateLabel ? `${prefix} ${arrivalDateLabel}` : '', spotsLabel].filter(Boolean);
  return parts.length > 0 ? `📅 ${parts.join(' · ')}` : '';
}

export function buildVacancyDirectUrl(vacancyId: string): string {
  const url = new URL(getPublicSiteBaseUrl());
  url.searchParams.set('vacancy', vacancyId);
  url.hash = '';
  return url.toString();
}

export function buildShareableVacancyText(
  vacancy: Vacancy,
  city: City | undefined,
  category: Category | undefined,
  lang: Language,
  vacancyNumber?: number
): string {
  const dict = translations[lang];
  const title = pickLocalized(vacancy.title, lang);
  const numberedTitle = vacancyNumber ? `№${vacancyNumber} · ${title}` : title;
  const countryCode = getCityCountryCode(city);
  const country = getCountryByCode(countryCode);
  const countryName = pickLocalized(country.name, lang);
  const cityName = city ? pickLocalized(city.name, lang) : '';
  const locationLabel = cityName ? `${cityName}, ${countryName}` : countryName;
  const categoryName = category ? pickLocalized(category.name, lang) : '';
  const salary = pickLocalized(vacancy.salary, lang);
  const shortDesc = pickLocalized(vacancy.shortDescription, lang);
  const tagsLine = vacancy.tags.map((t) => `• ${dict.tags[t]}`).join('  ');
  const arrivalLine = buildArrivalLine(vacancy, lang);
  const directUrl = buildVacancyDirectUrl(vacancy.id);

  const lines = [
    `💜 ${numberedTitle}`,
    locationLabel ? `📍 ${dict.filters.cityLabel}: ${country.flag} ${locationLabel}` : '',
    categoryName ? `💼 ${dict.filters.categoryLabel}: ${categoryName}` : '',
    `💰 ${salary}`,
    arrivalLine,
    tagsLine ? `✨ ${tagsLine}` : '',
    '',
    shortDesc,
    '',
    `🔗 ${directUrl}`,
    `Help Work · ${dict.brandTagline}`,
  ].filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''));

  return lines.join('\n').trim();
}

export interface VacancyMessengerShareLinks {
  directUrl: string;
  shareText: string;
  whatsappUrl: string;
  telegramUrl: string;
  viberUrl: string;
}

export function buildVacancyMessengerShareLinks(
  vacancy: Vacancy,
  city: City | undefined,
  category: Category | undefined,
  lang: Language,
  vacancyNumber?: number
): VacancyMessengerShareLinks {
  const title = pickLocalized(vacancy.title, lang);
  const numberedTitle = vacancyNumber ? `№${vacancyNumber} · ${title}` : title;
  const countryCode = getCityCountryCode(city);
  const country = getCountryByCode(countryCode);
  const countryName = pickLocalized(country.name, lang);
  const cityName = city ? pickLocalized(city.name, lang) : '';
  const locationLabel = cityName ? `${cityName}, ${countryName}` : countryName;
  const salary = pickLocalized(vacancy.salary, lang);
  const arrivalLine = buildArrivalLine(vacancy, lang);

  const urlObj = new URL(buildVacancyDirectUrl(vacancy.id));
  urlObj.searchParams.set('src', 'referral');
  const directUrl = urlObj.toString();

  const intro =
    lang === 'pl'
      ? 'Zobacz tę ofertę pracy:'
      : lang === 'ua'
        ? 'Подивись цю вакансію:'
        : 'Посмотри эту вакансию:';

  const shortLines = [
    `${intro} ${numberedTitle}`,
    locationLabel ? `📍 ${country.flag} ${locationLabel}` : '',
    salary ? `💰 ${salary}` : '',
    arrivalLine,
  ].filter(Boolean);

  const shortMessage = shortLines.join('\n');
  const fullWithUrl = `${shortMessage}\n🔗 ${directUrl}`;
  const fullShareText = buildShareableVacancyText(vacancy, city, category, lang, vacancyNumber);

  return {
    directUrl,
    shareText: fullShareText,
    whatsappUrl: `https://wa.me/?text=${encodeURIComponent(fullWithUrl)}`,
    telegramUrl: `https://t.me/share/url?url=${encodeURIComponent(directUrl)}&text=${encodeURIComponent(shortMessage)}`,
    viberUrl: `viber://forward?text=${encodeURIComponent(fullWithUrl)}`,
  };
}

export function generateSocialPost(
  vacancy: Vacancy,
  city: City | undefined,
  category: Category | undefined,
  lang: Language,
  platform: SocialPlatform
): string {
  const dict = translations[lang];
  const title = pickLocalized(vacancy.title, lang);
  const countryCode = getCityCountryCode(city);
  const country = getCountryByCode(countryCode);
  const countryName = pickLocalized(country.name, lang);
  const countryIn = COUNTRY_PREPOSITIONAL[countryCode]?.[lang] || COUNTRY_PREPOSITIONAL.PL[lang];
  const countryInUpper = countryIn.toUpperCase();
  const cityName = city ? pickLocalized(city.name, lang) : countryName;
  const locationText = city ? `${country.flag} ${cityName} (${countryName})` : `${country.flag} ${countryName}`;
  const categoryName = category ? pickLocalized(category.name, lang) : '';
  const salary = pickLocalized(vacancy.salary, lang);
  const fullDesc =
    pickLocalized(vacancy.fullDescription, lang) || pickLocalized(vacancy.shortDescription, lang);
  const hasHousing = vacancy.tags.includes('housing');
  const hasUrgent = vacancy.tags.includes('urgent');
  const hasNoExp = vacancy.tags.includes('noExperience');
  const hasMen = vacancy.tags.includes('forMen');
  const hasWomen = vacancy.tags.includes('forWomen');
  const hasCouples = vacancy.tags.includes('forCouples');
  const arrivalLine = buildArrivalLine(vacancy, lang);
  const directUrl = buildVacancyDirectUrl(vacancy.id);

  const audiencePartsRu = [
    hasMen ? 'мужчины' : '',
    hasWomen ? 'женщины' : '',
    hasCouples ? 'семейные пары' : '',
  ].filter(Boolean);
  const audiencePartsUa = [
    hasMen ? 'чоловіки' : '',
    hasWomen ? 'жінки' : '',
    hasCouples ? 'сімейні пари' : '',
  ].filter(Boolean);
  const audiencePartsPl = [
    hasMen ? 'mężczyźni' : '',
    hasWomen ? 'kobiety' : '',
    hasCouples ? 'pary' : '',
  ].filter(Boolean);

  const cityHash = cityName.replace(/[^\p{L}\p{N}]+/gu, '');
  const baseCountryTags = COUNTRY_HASHTAG[countryCode]?.[lang] || COUNTRY_HASHTAG.PL[lang];

  const copy = {
    ru: {
      urgentBadge: `🔥 СРОЧНЫЙ НАБОР ${countryInUpper}!`,
      normalBadge: `💜 АКТУАЛЬНАЯ ВАКАНСИЯ ${countryInUpper}`,
      city: 'Локация',
      sphere: 'Сфера',
      rate: 'Ставка',
      housingYes: 'Жильё: предоставляется работодателем',
      housingNo: 'Жильё: самостоятельно / поможем с подбором',
      conditions: 'Условия и детали:',
      extras: [
        audiencePartsRu.length > 0 ? `👥 Подходит для: ${audiencePartsRu.join(', ')}` : '',
        hasNoExp ? '✅ Можно без опыта — проводим обучение на месте' : '',
        '📄 Полностью официальное трудоустройство (договор)',
      ].filter(Boolean),
      ctaFb: `📩 Подробнее и быстрая анкета по ссылке: ${directUrl}\nИли напишите "+" в комментариях — свяжемся в Telegram / WhatsApp / Viber!`,
      ctaTg: `👉 Откликнуться на вакансию и уточнить актуальность:\n${directUrl}`,
      ctaViber: `📲 Чтобы записаться или уточнить актуальность — пишите в личные сообщения или заполните анкету:\n${directUrl}`,
      hashtags: `${baseCountryTags} ${cityHash ? `#${cityHash}` : ''} #HelpWork`.trim(),
    },
    ua: {
      urgentBadge: `🔥 ТЕРМІНОВИЙ НАБІР ${countryInUpper}!`,
      normalBadge: `💜 АКТУАЛЬНА ВАКАНСІЯ ${countryInUpper}`,
      city: 'Локація',
      sphere: 'Сфера',
      rate: 'Ставка',
      housingYes: 'Житло: надається роботодавцем',
      housingNo: 'Житло: самостійно / допоможемо з пошуком',
      conditions: 'Умови та деталі:',
      extras: [
        audiencePartsUa.length > 0 ? `👥 Підходить для: ${audiencePartsUa.join(', ')}` : '',
        hasNoExp ? '✅ Можна без досвіду — навчаємо на місці' : '',
        '📄 Повністю офіційне працевлаштування (договір)',
      ].filter(Boolean),
      ctaFb: `📩 Деталі та швидка анкета за посиланням: ${directUrl}\nАбо ставте "+" у коментарях — зв’яжемося у Telegram / WhatsApp / Viber!`,
      ctaTg: `👉 Відгукнутися на вакансію та уточнити актуальність:\n${directUrl}`,
      ctaViber: `📲 Щоб записатися або уточнити актуальність — пишіть в особисті або заповніть анкету:\n${directUrl}`,
      hashtags: `${baseCountryTags} ${cityHash ? `#${cityHash}` : ''} #HelpWork`.trim(),
    },
    pl: {
      urgentBadge: `🔥 PILNA REKRUTACJA ${countryInUpper}!`,
      normalBadge: `💜 AKTUALNA OFERTA PRACY ${countryInUpper}`,
      city: 'Lokalizacja',
      sphere: 'Branża',
      rate: 'Stawka',
      housingYes: 'Zakwaterowanie: zapewnione przez pracodawcę',
      housingNo: 'Zakwaterowanie: we własnym zakresie / pomoc w znalezieniu',
      conditions: 'Szczegóły i warunki:',
      extras: [
        audiencePartsPl.length > 0 ? `👥 Dla kogo: ${audiencePartsPl.join(', ')}` : '',
        hasNoExp ? '✅ Bez doświadczenia — pełne szkolenie na miejscu' : '',
        '📄 W 100% legalne zatrudnienie na podstawie umowy',
      ].filter(Boolean),
      ctaFb: `📩 Szczegóły i szybka aplikacja tutaj: ${directUrl}\nLub zostaw "+" w komentarzu — skontaktujemy się przez Telegram / WhatsApp / Viber!`,
      ctaTg: `👉 Aplikuj na tę ofertę bezpośrednio tutaj:\n${directUrl}`,
      ctaViber: `📲 Napisz wiadomość prywatną lub wypełnij szybki formularz:\n${directUrl}`,
      hashtags: `${baseCountryTags} ${cityHash ? `#${cityHash}` : ''} #HelpWork`.trim(),
    },
  }[lang];

  const header = hasUrgent ? copy.urgentBadge : copy.normalBadge;
  const formattedTitle =
    platform === 'telegram' ? `**${title}**` : platform === 'viber' ? `*${title}*` : title.toUpperCase();

  const cta =
    platform === 'facebook' ? copy.ctaFb : platform === 'viber' ? copy.ctaViber : copy.ctaTg;

  const sections = [
    header,
    '',
    `📌 ${formattedTitle}`,
    '',
    `📍 ${copy.city}: ${locationText}`,
    categoryName ? `💼 ${copy.sphere}: ${categoryName}` : '',
    `💰 ${copy.rate}: ${salary}`,
    arrivalLine,
    `🏠 ${hasHousing ? copy.housingYes : copy.housingNo}`,
    ...copy.extras,
    '',
    `📝 ${copy.conditions}`,
    fullDesc,
    '',
    cta,
    platform === 'viber' ? '' : '',
    platform === 'viber'
      ? ''
      : platform === 'facebook'
        ? copy.hashtags
        : `${copy.hashtags} #${dict.tags.housing.replace(/\s+/g, '')}`,
  ].filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''));

  return sections.join('\n').trim();
}
