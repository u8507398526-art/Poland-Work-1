import { pickLocalized, translations } from '../i18n/translations';
import { Candidate, Category, Language, TelegramSettings } from '../types';
import { formatCandidateCitizenship } from '../utils/citizenship';
import {
  formatCandidateDocuments,
  formatStudentStatusBadge,
  formatStudentStatusSummary,
} from '../utils/documents';
import { getLeadSourceLabel } from '../utils/leadSource';

export function sanitizePhoneDigits(phone: string): string {
  return phone.replace(/[^\d]/g, '');
}

export function sanitizePhoneE164(phone: string): string {
  const digits = sanitizePhoneDigits(phone);
  if (!digits) return '';
  return `+${digits}`;
}

export function buildWhatsAppLink(phone: string): string {
  const digits = sanitizePhoneDigits(phone);
  return digits ? `https://wa.me/${digits}` : '';
}

export function buildViberLink(phone: string): string {
  const digits = sanitizePhoneDigits(phone);
  return digits ? `viber://chat?number=%2B${digits}` : '';
}

export function buildTelegramLink(username: string, phone: string): string {
  const trimmed = username.trim();
  if (trimmed) {
    if (/^https?:\/\/t\.me\//i.test(trimmed)) {
      return trimmed;
    }
    // If a phone number was provided in the Telegram field (e.g. +38 097 508 90 11)
    if (/^[\d+\s()-]{7,}$/.test(trimmed)) {
      const digits = sanitizePhoneDigits(trimmed);
      return digits ? `https://t.me/+${digits}` : '';
    }
    const cleanedUser = trimmed.replace(/^@+/, '');
    if (cleanedUser) {
      return `https://t.me/${encodeURIComponent(cleanedUser)}`;
    }
  }
  const digits = sanitizePhoneDigits(phone);
  return digits ? `https://t.me/+${digits}` : '';
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const TG_COUNTRY_NAMES: Record<string, string> = {
  PL: '🇵🇱 Польша',
  CZ: '🇨🇿 Чехия',
  LT: '🇱🇹 Литва',
  BE: '🇧🇪 Бельгия',
  DE: '🇩🇪 Германия',
  ES: '🇪🇸 Испания',
  FR: '🇫🇷 Франция',
};

function buildCandidateTelegramLabels(
  candidate: Candidate,
  category: Category | undefined,
  lang: Language,
  allCategories?: Category[]
) {
  const catList = allCategories && allCategories.length > 0 ? allCategories : category ? [category] : [];
  const chosenIds =
    Array.isArray(candidate.categoryIds) && candidate.categoryIds.length > 0
      ? candidate.categoryIds
      : candidate.categoryId
        ? [candidate.categoryId]
        : [];
  const sphereNames = chosenIds
    .map((id) => {
      const found = catList.find((c) => c.id === id);
      return found ? pickLocalized(found.name, lang) : '';
    })
    .filter(Boolean);
  if (candidate.customSphere && !sphereNames.includes(candidate.customSphere)) {
    sphereNames.push(candidate.customSphere);
  }
  const sphereLabel = sphereNames.length > 0 ? sphereNames.join(', ') : '—';

  const applicantTypeLabel = candidate.applicantType
    ? {
        man: 'Мужчина',
        woman: 'Женщина',
        couple: 'Семейная пара',
        two_people: '2 человека вместе',
      }[candidate.applicantType] || ''
    : '';

  const locationLabel = candidate.currentLocation
    ? {
        in_poland: 'Уже в Польше',
        in_eu: 'В другой стране ЕС',
        in_ukraine: 'В Украине',
      }[candidate.currentLocation] || ''
    : '';

  const urgencyLabel = candidate.startUrgency
    ? {
        asap: 'Срочно (1–3 дня)',
        '1_2_weeks': 'Через 1–2 недели',
        month: 'Через месяц',
        browsing: 'Пока присматриваюсь',
      }[candidate.startUrgency] || ''
    : '';

  let relocationLabel = '';
  const countriesList = (candidate.preferredCountries || [])
    .map((cc) => TG_COUNTRY_NAMES[cc] || cc)
    .join(', ');
  if (candidate.relocationReadiness === 'local_only') {
    relocationLabel = countriesList ? `Только свой город (${countriesList})` : 'Только свой город';
  } else if (candidate.relocationReadiness === 'poland_wide') {
    relocationLabel = countriesList
      ? `Готов к переезду (${countriesList})`
      : 'Готов к переезду по Польше';
  } else if (candidate.relocationReadiness === 'eu_wide') {
    relocationLabel = countriesList ? `Страны работы: ${countriesList}` : 'Другие страны ЕС';
  } else if (countriesList) {
    relocationLabel = `Страны работы: ${countriesList}`;
  }

  const condParts: string[] = [];
  if (candidate.nightShiftsOk === true) condParts.push('Ночные смены: да');
  else if (candidate.nightShiftsOk === false) condParts.push('Только дневные смены');
  if (candidate.preferredHours === '8h') condParts.push('8 ч/день');
  else if (candidate.preferredHours === '10_12h') condParts.push('10–12 ч/день');
  else if (candidate.preferredHours === 'any') condParts.push('Любой график часов');
  if (candidate.coldEnvironmentOk === true) condParts.push('Прохладный цех: ок');
  else if (candidate.coldEnvironmentOk === false) condParts.push('Только тёплое помещение');
  const workConditionsLabel = condParts.join(' · ');

  const citizenshipLabel = formatCandidateCitizenship(
    candidate.citizenship,
    candidate.citizenshipOther,
    lang
  );

  return {
    sphereLabel,
    applicantTypeLabel,
    citizenshipLabel,
    locationLabel,
    urgencyLabel,
    relocationLabel,
    workConditionsLabel,
  };
}

export function formatCandidateTelegramMessage(
  candidate: Candidate,
  category: Category | undefined,
  lang: Language = 'ru',
  allCategories?: Category[]
): string {
  const dict = translations[lang];
  const vacancyLabel = candidate.vacancyTitleSnapshot || dict.admin.candidatesTab.generalBase;
  const {
    sphereLabel,
    applicantTypeLabel,
    citizenshipLabel,
    locationLabel,
    urgencyLabel,
    relocationLabel,
    workConditionsLabel,
  } = buildCandidateTelegramLabels(candidate, category, lang, allCategories);

  const waUrl = buildWhatsAppLink(candidate.phone);
  const viberUrl = buildViberLink(candidate.phone);
  const tgUrl = buildTelegramLink(candidate.telegramUsername, candidate.phone);

  const activeMessengers = [
    candidate.messengers.telegram ? 'Telegram' : '',
    candidate.messengers.whatsapp ? 'WhatsApp' : '',
    candidate.messengers.viber ? 'Viber' : '',
  ]
    .filter(Boolean)
    .join(', ');

  const driverLine = candidate.hasDriverLicense
    ? `${dict.form.yes} (${candidate.driverCategories.join(', ') || '—'})${candidate.hasOwnCar ? ` · 🚗 ${dict.admin.candidatesTab.ownCarYes}` : ''}`
    : dict.form.no;

  const crmMatchUrl =
    typeof window !== 'undefined' &&
    window.location.origin &&
    window.location.origin !== 'null' &&
    candidate.id
      ? `${window.location.origin}/?matchCandidate=${encodeURIComponent(candidate.id)}`
      : '';

  const lines = [
    `💜 <b>Новая заявка Help Work</b>`,
    `📌 <b>Вакансия:</b> ${escapeHtml(vacancyLabel)}`,
    ``,
    `👤 <b>Кандидат:</b> ${escapeHtml(candidate.fullName)}`,
    applicantTypeLabel ? `👥 <b>Кто ищет:</b> ${escapeHtml(applicantTypeLabel)}` : '',
    citizenshipLabel ? `🏳️ <b>Гражданство:</b> ${escapeHtml(citizenshipLabel)}` : '',
    candidate.age ? `🎂 <b>Возраст:</b> ${candidate.age}` : '',
    locationLabel ? `🌍 <b>Где сейчас:</b> ${escapeHtml(locationLabel)}` : '',
    urgencyLabel ? `⏱ <b>Выход:</b> ${escapeHtml(urgencyLabel)}` : '',
    `📍 <b>Город сейчас:</b> ${escapeHtml(candidate.currentCity || '—')}`,
    relocationLabel ? `🧭 <b>Переезд:</b> ${escapeHtml(relocationLabel)}` : '',
    `💼 <b>Сферы:</b> ${escapeHtml(sphereLabel)}`,
    workConditionsLabel ? `⚙️ <b>Условия:</b> ${escapeHtml(workConditionsLabel)}` : '',
    `📄 <b>Документы:</b> ${escapeHtml(formatCandidateDocuments(candidate, lang, dict.documentStatuses))}`,
    formatStudentStatusSummary(candidate, lang)
      ? `🎓 <b>Статус студента (до 26 лет):</b> ${escapeHtml(formatStudentStatusSummary(candidate, lang))}`
      : '',
    `🗣 <b>Польский:</b> ${escapeHtml(dict.polishLevels[candidate.polishLevel])}`,
    `🩺 <b>Санкнижка:</b> ${escapeHtml(dict.sanepidStatuses[candidate.sanepid])}`,
    `🚘 <b>Права:</b> ${escapeHtml(driverLine)}`,
    `🏠 <b>Нужно жильё:</b> ${candidate.needsHousing ? dict.form.yes : dict.form.no}`,
    candidate.experience ? `🛠 <b>Опыт:</b> ${escapeHtml(candidate.experience)}` : '',
    candidate.comment ? `💬 <b>Комментарий:</b> ${escapeHtml(candidate.comment)}` : '',
    candidate.leadSource && candidate.leadSource !== 'direct'
      ? `📣 <b>Источник:</b> ${escapeHtml(getLeadSourceLabel(candidate.leadSource, lang))}`
      : '',
    candidate.referredBy ? `🤝 <b>Рекомендация:</b> ${escapeHtml(candidate.referredBy)}` : '',
    ``,
    `📞 <b>Телефон:</b> <code>${escapeHtml(candidate.phone)}</code>`,
    activeMessengers ? `📲 <b>Мессенджеры:</b> ${escapeHtml(activeMessengers)}` : '',
    candidate.telegramUsername
      ? `✈️ <b>Telegram:</b> ${escapeHtml(candidate.telegramUsername.startsWith('@') ? candidate.telegramUsername : `@${candidate.telegramUsername}`)}`
      : '',
    ``,
    `⚡️ <b>Быстрая связь:</b>`,
    waUrl ? `• <a href="${waUrl}">Написать в WhatsApp</a>` : '',
    tgUrl ? `• <a href="${tgUrl}">Открыть Telegram</a>` : '',
    viberUrl ? `• Viber: <code>${viberUrl}</code>` : '',
    crmMatchUrl ? `🔎 <a href="${crmMatchUrl}">Подобрать вакансию в CRM</a>` : '',
  ].filter(Boolean);

  return lines.join('\n');
}

export async function syncTelegramConfigToServer(
  idToken: string,
  settings: TelegramSettings
): Promise<boolean> {
  if (!idToken) return false;
  try {
    const response = await fetch('/api/telegram-sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        botToken: settings.botToken.trim(),
        chatId: settings.chatId.trim(),
        enabled: Boolean(settings.enabled),
      }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function sendTelegramNotification(
  settings: TelegramSettings,
  candidate: Candidate,
  category: Category | undefined,
  lang: Language = 'ru',
  allCategories?: Category[]
): Promise<{ sent: boolean; reason?: string }> {
  const dict = translations[lang];
  const vacancyLabel = candidate.vacancyTitleSnapshot || dict.admin.candidatesTab.generalBase;
  const {
    sphereLabel,
    applicantTypeLabel,
    citizenshipLabel,
    locationLabel,
    urgencyLabel,
    relocationLabel,
    workConditionsLabel,
  } = buildCandidateTelegramLabels(candidate, category, lang, allCategories);
  const activeMessengers = [
    candidate.messengers.telegram ? 'Telegram' : '',
    candidate.messengers.whatsapp ? 'WhatsApp' : '',
    candidate.messengers.viber ? 'Viber' : '',
  ]
    .filter(Boolean)
    .join(', ');
  const driverLabel = candidate.hasDriverLicense
    ? `${dict.form.yes} (${candidate.driverCategories.join(', ') || '—'})${candidate.hasOwnCar ? ` · 🚗 ${dict.admin.candidatesTab.ownCarYes}` : ''}`
    : dict.form.no;

  // Primary path: secure server-side relay (/api/notify-telegram) that works for ALL public visitors
  // without ever exposing the bot token to the browser.
  try {
    const relayRes = await fetch('/api/notify-telegram', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        candidateId: candidate.id,
        fullName: candidate.fullName,
        phone: candidate.phone,
        rodoAccepted: candidate.rodoAccepted,
        vacancyLabel,
        sphereLabel,
        applicantTypeLabel,
        citizenshipLabel,
        locationLabel,
        urgencyLabel,
        relocationLabel,
        workConditionsLabel,
        currentCity: candidate.currentCity,
        age: candidate.age,
        documentLabel: `${formatCandidateDocuments(candidate, lang, dict.documentStatuses)}${(() => {
          const badge = formatStudentStatusBadge(candidate, lang);
          if (badge) {
            return ` · 🎓 ${badge}${
              candidate.studentStudyLocation === 'abroad'
                ? lang === 'pl'
                  ? ' (zaświadczenie + tłum.)'
                  : lang === 'ua'
                    ? ' (довідка + переклад)'
                    : ' (справка + перевод)'
                : ''
            }`;
          }
          if (candidate.age !== null && candidate.age < 26) {
            return lang === 'pl'
              ? ' · do 26 (nie student, tylko PIT-0)'
              : lang === 'ua'
                ? ' · до 26 (не студент, лише PIT-0)'
                : ' · до 26 (не студент, только PIT-0)';
          }
          return '';
        })()}`,
        polishLabel: dict.polishLevels[candidate.polishLevel],
        sanepidLabel: dict.sanepidStatuses[candidate.sanepid],
        driverLabel,
        housingLabel: candidate.needsHousing ? dict.form.yes : dict.form.no,
        experience: candidate.experience,
        comment: candidate.comment,
        activeMessengers,
        telegramUsername: candidate.telegramUsername,
        leadSourceLabel:
          candidate.leadSource && candidate.leadSource !== 'direct'
            ? getLeadSourceLabel(candidate.leadSource, lang)
            : '',
        referredBy: candidate.referredBy || '',
      }),
    });

    if (relayRes.ok) {
      const relayData = (await relayRes.json()) as { sent?: boolean; reason?: string };
      if (relayData.sent) {
        return { sent: true };
      }
      // If server relay isn't configured yet, fall through only when logged-in admin has local settings
      if (relayData.reason !== 'not_configured') {
        return { sent: false, reason: relayData.reason };
      }
    }
  } catch {
    // Fall through to admin-only direct fallback if available
  }

  // Admin-only fallback if admin themselves submitted a test form before server sync
  if (!settings.enabled || !settings.botToken.trim() || !settings.chatId.trim()) {
    return { sent: false, reason: 'not_configured' };
  }

  const text = formatCandidateTelegramMessage(candidate, category, lang, allCategories);
  const url = `https://api.telegram.org/bot${encodeURIComponent(settings.botToken.trim())}/sendMessage`;

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: settings.chatId.trim(),
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
    });

    if (!response.ok) {
      return { sent: false, reason: `HTTP ${response.status}` };
    }
    const data = (await response.json()) as { ok?: boolean; description?: string };
    return { sent: Boolean(data.ok), reason: data.description };
  } catch (err) {
    return { sent: false, reason: err instanceof Error ? err.message : 'network_error' };
  }
}

export async function sendTestTelegramMessage(
  botToken: string,
  chatId: string
): Promise<{ ok: boolean; error?: string }> {
  if (!botToken.trim() || !chatId.trim()) {
    return { ok: false, error: 'Missing token or chat ID' };
  }

  const url = `https://api.telegram.org/bot${encodeURIComponent(botToken.trim())}/sendMessage`;
  const text = [
    `💜 <b>Help Work CRM — Тестовое уведомление</b>`,
    `✅ Связь с Telegram-ботом успешно настроена!`,
    `Новые анкеты кандидатов будут автоматически приходить в этот чат.`,
  ].join('\n');

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId.trim(),
        text,
        parse_mode: 'HTML',
      }),
    });

    const data = (await response.json()) as { ok?: boolean; description?: string };
    if (!response.ok || !data.ok) {
      return { ok: false, error: data.description || `HTTP ${response.status}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}
