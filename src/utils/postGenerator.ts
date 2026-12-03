import { pickLocalized, translations } from '../i18n/translations';
import { Category, City, Language, Vacancy } from '../types';

export type SocialPlatform = 'facebook' | 'telegram';

export function buildVacancyDirectUrl(vacancyId: string): string {
  if (typeof window === 'undefined') return `?vacancy=${encodeURIComponent(vacancyId)}`;
  const url = new URL(window.location.href);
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
  const cityName = city ? pickLocalized(city.name, lang) : '';
  const categoryName = category ? pickLocalized(category.name, lang) : '';
  const salary = pickLocalized(vacancy.salary, lang);
  const shortDesc = pickLocalized(vacancy.shortDescription, lang);
  const tagsLine = vacancy.tags.map((t) => `• ${dict.tags[t]}`).join('  ');
  const directUrl = buildVacancyDirectUrl(vacancy.id);

  const lines = [
    `💜 ${numberedTitle}`,
    cityName ? `📍 ${dict.filters.cityLabel}: ${cityName}` : '',
    categoryName ? `💼 ${dict.filters.categoryLabel}: ${categoryName}` : '',
    `💰 ${salary}`,
    tagsLine ? `✨ ${tagsLine}` : '',
    '',
    shortDesc,
    '',
    `🔗 ${directUrl}`,
    `Poland Work · ${dict.brandTagline}`,
  ].filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''));

  return lines.join('\n').trim();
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
  const cityName = city ? pickLocalized(city.name, lang) : 'Polska';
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

  const copy = {
    ru: {
      urgentBadge: '🔥 СРОЧНЫЙ НАБОР В ПОЛЬШЕ!',
      normalBadge: '💜 АКТУАЛЬНАЯ ВАКАНСИЯ В ПОЛЬШЕ',
      city: 'Город',
      sphere: 'Сфера',
      rate: 'Ставка',
      housingYes: 'Жильё: предоставляется работодателем',
      housingNo: 'Жильё: самостоятельно / поможем с подбором',
      conditions: 'Условия и детали:',
      extras: [
        audiencePartsRu.length > 0 ? `👥 Подходит для: ${audiencePartsRu.join(', ')}` : '',
        hasNoExp ? '✅ Можно без опыта — проводим обучение на месте' : '',
        '📄 Полностью официальное трудоустройство (Umowa)',
      ].filter(Boolean),
      ctaFb: `📩 Подробнее и быстрая анкета по ссылке: ${directUrl}\nИли напишите "+" в комментариях — свяжемся в Telegram / WhatsApp / Viber!`,
      ctaTg: `👉 Откликнуться на вакансию прямо сейчас:\n${directUrl}`,
      hashtags: `#работавпольше #вакансиипольша #${cityName.replace(/\s+/g, '')} #PolandWork`,
    },
    ua: {
      urgentBadge: '🔥 ТЕРМІНОВИЙ НАБІР У ПОЛЬЩІ!',
      normalBadge: '💜 АКТУАЛЬНА ВАКАНСІЯ В ПОЛЬЩІ',
      city: 'Місто',
      sphere: 'Сфера',
      rate: 'Ставка',
      housingYes: 'Житло: надається роботодавцем',
      housingNo: 'Житло: самостійно / допоможемо з пошуком',
      conditions: 'Умови та деталі:',
      extras: [
        audiencePartsUa.length > 0 ? `👥 Підходить для: ${audiencePartsUa.join(', ')}` : '',
        hasNoExp ? '✅ Можна без досвіду — навчаємо на місці' : '',
        '📄 Повністю офіційне працевлаштування (Umowa)',
      ].filter(Boolean),
      ctaFb: `📩 Деталі та швидка анкета за посиланням: ${directUrl}\nАбо ставте "+" у коментарях — зв’яжемося у Telegram / WhatsApp / Viber!`,
      ctaTg: `👉 Відгукнутися на вакансію просто зараз:\n${directUrl}`,
      hashtags: `#роботавпольщі #вакансіїпольща #${cityName.replace(/\s+/g, '')} #PolandWork`,
    },
    pl: {
      urgentBadge: '🔥 PILNA REKRUTACJA W POLSCE!',
      normalBadge: '💜 AKTUALNA OFERTA PRACY W POLSCE',
      city: 'Miasto',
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
      hashtags: `#pracawpolsce #ofertypracy #${cityName.replace(/\s+/g, '')} #PolandWork`,
    },
  }[lang];

  const header = hasUrgent ? copy.urgentBadge : copy.normalBadge;
  const formattedTitle = platform === 'telegram' ? `**${title}**` : title.toUpperCase();

  const sections = [
    header,
    '',
    `📌 ${formattedTitle}`,
    '',
    `📍 ${copy.city}: ${cityName}`,
    categoryName ? `💼 ${copy.sphere}: ${categoryName}` : '',
    `💰 ${copy.rate}: ${salary}`,
    `🏠 ${hasHousing ? copy.housingYes : copy.housingNo}`,
    ...copy.extras,
    '',
    `📝 ${copy.conditions}`,
    fullDesc,
    '',
    platform === 'facebook' ? copy.ctaFb : copy.ctaTg,
    '',
    platform === 'facebook'
      ? copy.hashtags
      : `${copy.hashtags} #${dict.tags.housing.replace(/\s+/g, '')}`,
  ].filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''));

  return sections.join('\n').trim();
}
