interface VercelLikeRequest {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
}

interface VercelLikeResponse {
  status: (code: number) => VercelLikeResponse;
  json: (body: unknown) => void;
  setHeader?: (name: string, value: string) => void;
}

const notifyRateMap = new Map<string, number[]>();
const NOTIFY_RATE_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const NOTIFY_RATE_MAX = 5;

function isNotifyRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (notifyRateMap.get(ip) || []).filter(
    (ts) => now - ts < NOTIFY_RATE_WINDOW_MS
  );
  if (recent.length >= NOTIFY_RATE_MAX) {
    notifyRateMap.set(ip, recent);
    return true;
  }
  recent.push(now);
  notifyRateMap.set(ip, recent);
  if (notifyRateMap.size > 500) {
    for (const [key, timestamps] of notifyRateMap.entries()) {
      const kept = timestamps.filter((ts) => now - ts < NOTIFY_RATE_WINDOW_MS);
      if (kept.length === 0) notifyRateMap.delete(key);
      else notifyRateMap.set(key, kept);
    }
  }
  return false;
}

function getClientIp(req: VercelLikeRequest): string {
  const raw = req.headers?.['x-forwarded-for'] || req.headers?.['X-Forwarded-For'];
  const header = Array.isArray(raw) ? raw[0] : raw;
  if (typeof header === 'string' && header.trim()) {
    return header.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function clampString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function escapeTelegramHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function sanitizeDigits(value: string): string {
  return value.replace(/[^\d]/g, '');
}

function buildSafeTelegramHref(username: string, phone: string): string {
  const trimmed = username.trim();
  if (trimmed) {
    if (/^[\d+\s()-]{7,}$/.test(trimmed)) {
      const digits = sanitizeDigits(trimmed);
      return digits ? `https://t.me/+${digits}` : '';
    }
    const cleaned = trimmed.replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, '');
    if (cleaned) return `https://t.me/${encodeURIComponent(cleaned)}`;
  }
  const digits = sanitizeDigits(phone);
  return digits ? `https://t.me/+${digits}` : '';
}

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  res.setHeader?.('Cache-Control', 'no-store');
  res.setHeader?.('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    res.setHeader?.('Allow', 'POST');
    res.status(405).json({ sent: false, reason: 'method_not_allowed' });
    return;
  }

  try {
    let body: Record<string, unknown> = {};
    if (typeof req.body === 'string') {
      body = JSON.parse(req.body) as Record<string, unknown>;
    } else if (req.body && typeof req.body === 'object') {
      body = req.body as Record<string, unknown>;
    }

    // Silent honeypot filter for automated bots
    if (typeof body.website === 'string' && body.website.trim().length > 0) {
      res.status(200).json({ sent: false, reason: 'filtered' });
      return;
    }

    if (isNotifyRateLimited(getClientIp(req))) {
      res.status(429).json({ sent: false, reason: 'rate_limited' });
      return;
    }

    const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    const chatId = (process.env.TELEGRAM_CHAT_ID || '').trim();

    if (!botToken || !chatId) {
      res.status(200).json({ sent: false, reason: 'not_configured' });
      return;
    }

    const fullName = clampString(body.fullName, 150);
    const phone = clampString(body.phone, 40);
    const digits = sanitizeDigits(phone);
    if (
      fullName.length < 2 ||
      digits.length < 7 ||
      digits.length > 16 ||
      body.rodoAccepted !== true
    ) {
      res.status(400).json({ sent: false, reason: 'invalid_payload' });
      return;
    }

    const vacancyLabel = clampString(body.vacancyLabel, 240) || 'Анкета в базу (общая)';
    const sphereLabel = clampString(body.sphereLabel, 240) || '—';
    const applicantTypeLabel = clampString(body.applicantTypeLabel, 80);
    const citizenshipLabel = clampString(body.citizenshipLabel, 100);
    const locationLabel = clampString(body.locationLabel, 80);
    const urgencyLabel = clampString(body.urgencyLabel, 80);
    const relocationLabel = clampString(body.relocationLabel, 180);
    const workConditionsLabel = clampString(body.workConditionsLabel, 180);
    const currentCity = clampString(body.currentCity, 100) || '—';
    const ageNum =
      typeof body.age === 'number' && Number.isFinite(body.age) && body.age >= 16 && body.age <= 90
        ? Math.round(body.age)
        : null;
    const documentLabel = clampString(body.documentLabel, 80) || '—';
    const polishLabel = clampString(body.polishLabel, 80) || '—';
    const sanepidLabel = clampString(body.sanepidLabel, 80) || '—';
    const driverLabel = clampString(body.driverLabel, 120) || '—';
    const housingLabel = clampString(body.housingLabel, 40) || '—';
    const experience = clampString(body.experience, 1000);
    const comment = clampString(body.comment, 1000);
    const leadSourceLabel = clampString(body.leadSourceLabel, 80);
    const referredBy = clampString(body.referredBy, 120);
    const activeMessengers = clampString(body.activeMessengers, 80);
    const telegramUsername = clampString(body.telegramUsername, 80);

    const waUrl = digits ? `https://wa.me/${digits}` : '';
    const tgUrl = buildSafeTelegramHref(telegramUsername, phone);
    const viberUrl = digits ? `viber://chat?number=%2B${digits}` : '';

    const lines = [
      `💜 <b>Новая заявка Help Work</b>`,
      `📌 <b>Вакансия:</b> ${escapeTelegramHtml(vacancyLabel)}`,
      ``,
      `👤 <b>Кандидат:</b> ${escapeTelegramHtml(fullName)}`,
      applicantTypeLabel ? `👥 <b>Кто ищет:</b> ${escapeTelegramHtml(applicantTypeLabel)}` : '',
      citizenshipLabel ? `🏳️ <b>Гражданство:</b> ${escapeTelegramHtml(citizenshipLabel)}` : '',
      ageNum ? `🎂 <b>Возраст:</b> ${ageNum}` : '',
      locationLabel ? `🌍 <b>Где сейчас:</b> ${escapeTelegramHtml(locationLabel)}` : '',
      urgencyLabel ? `⏱ <b>Выход:</b> ${escapeTelegramHtml(urgencyLabel)}` : '',
      `📍 <b>Город сейчас:</b> ${escapeTelegramHtml(currentCity)}`,
      relocationLabel ? `🧭 <b>Переезд:</b> ${escapeTelegramHtml(relocationLabel)}` : '',
      `💼 <b>Сферы:</b> ${escapeTelegramHtml(sphereLabel)}`,
      workConditionsLabel ? `⚙️ <b>Условия:</b> ${escapeTelegramHtml(workConditionsLabel)}` : '',
      `📄 <b>Документы:</b> ${escapeTelegramHtml(documentLabel)}`,
      `🗣 <b>Польский:</b> ${escapeTelegramHtml(polishLabel)}`,
      `🩺 <b>Санкнижка:</b> ${escapeTelegramHtml(sanepidLabel)}`,
      `🚘 <b>Права:</b> ${escapeTelegramHtml(driverLabel)}`,
      `🏠 <b>Нужно жильё:</b> ${escapeTelegramHtml(housingLabel)}`,
      experience ? `🛠 <b>Опыт:</b> ${escapeTelegramHtml(experience)}` : '',
      comment ? `💬 <b>Комментарий:</b> ${escapeTelegramHtml(comment)}` : '',
      leadSourceLabel ? `📣 <b>Источник:</b> ${escapeTelegramHtml(leadSourceLabel)}` : '',
      referredBy ? `🤝 <b>Рекомендация:</b> ${escapeTelegramHtml(referredBy)}` : '',
      ``,
      `📞 <b>Телефон:</b> <code>${escapeTelegramHtml(phone)}</code>`,
      activeMessengers ? `📲 <b>Мессенджеры:</b> ${escapeTelegramHtml(activeMessengers)}` : '',
      telegramUsername
        ? `✈️ <b>Telegram:</b> ${escapeTelegramHtml(telegramUsername.startsWith('@') ? telegramUsername : `@${telegramUsername}`)}`
        : '',
      ``,
      `⚡️ <b>Быстрая связь:</b>`,
      waUrl ? `• <a href="${waUrl}">Написать в WhatsApp</a>` : '',
      tgUrl ? `• <a href="${tgUrl}">Открыть Telegram</a>` : '',
      viberUrl ? `• Viber: <code>${viberUrl}</code>` : '',
    ].filter(Boolean);

    const tgRes = await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: lines.join('\n'),
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        }),
      }
    );

    if (!tgRes.ok) {
      res.status(200).json({ sent: false, reason: `HTTP ${tgRes.status}` });
      return;
    }

    const data = (await tgRes.json()) as { ok?: boolean; description?: string };
    res.status(200).json({ sent: Boolean(data.ok), reason: data.description });
  } catch (err: unknown) {
    const reason = err instanceof Error ? err.message : 'network_error';
    res.status(200).json({ sent: false, reason });
  }
}
