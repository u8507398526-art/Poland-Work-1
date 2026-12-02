import { pickLocalized, translations } from '../i18n/translations';
import { Candidate, Category, Language, TelegramSettings } from '../types';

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

export function formatCandidateTelegramMessage(
  candidate: Candidate,
  category: Category | undefined,
  lang: Language = 'ru'
): string {
  const dict = translations[lang];
  const vacancyLabel = candidate.vacancyTitleSnapshot || dict.admin.candidatesTab.generalBase;
  const sphereLabel = candidate.customSphere
    ? candidate.customSphere
    : category
      ? pickLocalized(category.name, lang)
      : '—';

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

  const lines = [
    `💜 <b>Новая заявка Poland Work</b>`,
    `📌 <b>Вакансия:</b> ${escapeHtml(vacancyLabel)}`,
    ``,
    `👤 <b>Кандидат:</b> ${escapeHtml(candidate.fullName)}`,
    candidate.age ? `🎂 <b>Возраст:</b> ${candidate.age}` : '',
    `📍 <b>Город сейчас:</b> ${escapeHtml(candidate.currentCity || '—')}`,
    `💼 <b>Сфера:</b> ${escapeHtml(sphereLabel)}`,
    `📄 <b>Документы:</b> ${escapeHtml(dict.documentStatuses[candidate.documentStatus])}`,
    `🗣 <b>Польский:</b> ${escapeHtml(dict.polishLevels[candidate.polishLevel])}`,
    `🩺 <b>Санкнижка:</b> ${escapeHtml(dict.sanepidStatuses[candidate.sanepid])}`,
    `🚘 <b>Права:</b> ${escapeHtml(driverLine)}`,
    `🏠 <b>Нужно жильё:</b> ${candidate.needsHousing ? dict.form.yes : dict.form.no}`,
    candidate.experience ? `🛠 <b>Опыт:</b> ${escapeHtml(candidate.experience)}` : '',
    candidate.comment ? `💬 <b>Комментарий:</b> ${escapeHtml(candidate.comment)}` : '',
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
  lang: Language = 'ru'
): Promise<{ sent: boolean; reason?: string }> {
  const dict = translations[lang];
  const vacancyLabel = candidate.vacancyTitleSnapshot || dict.admin.candidatesTab.generalBase;
  const sphereLabel = candidate.customSphere
    ? candidate.customSphere
    : category
      ? pickLocalized(category.name, lang)
      : '—';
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
        fullName: candidate.fullName,
        phone: candidate.phone,
        rodoAccepted: candidate.rodoAccepted,
        vacancyLabel,
        sphereLabel,
        currentCity: candidate.currentCity,
        age: candidate.age,
        documentLabel: dict.documentStatuses[candidate.documentStatus],
        polishLabel: dict.polishLevels[candidate.polishLevel],
        sanepidLabel: dict.sanepidStatuses[candidate.sanepid],
        driverLabel,
        housingLabel: candidate.needsHousing ? dict.form.yes : dict.form.no,
        experience: candidate.experience,
        comment: candidate.comment,
        activeMessengers,
        telegramUsername: candidate.telegramUsername,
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

  const text = formatCandidateTelegramMessage(candidate, category, lang);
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
    `💜 <b>Poland Work CRM — Тестовое уведомление</b>`,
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
