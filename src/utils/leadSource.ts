import { Language } from '../types';

export interface LeadChannelMeta {
  code: string;
  emoji: string;
  label: { ru: string; ua: string; pl: string };
}

export const LEAD_CHANNELS: LeadChannelMeta[] = [
  { code: 'tiktok', emoji: '🎵', label: { ru: 'TikTok', ua: 'TikTok', pl: 'TikTok' } },
  { code: 'facebook', emoji: '📘', label: { ru: 'Facebook', ua: 'Facebook', pl: 'Facebook' } },
  { code: 'instagram', emoji: '📸', label: { ru: 'Instagram', ua: 'Instagram', pl: 'Instagram' } },
  { code: 'telegram', emoji: '✈️', label: { ru: 'Telegram', ua: 'Telegram', pl: 'Telegram' } },
  { code: 'viber', emoji: '💬', label: { ru: 'Viber', ua: 'Viber', pl: 'Viber' } },
  { code: 'referral', emoji: '🤝', label: { ru: 'Сарафан / Друг', ua: 'Рекомендація / Друг', pl: 'Polecenie / Znajomy' } },
  { code: 'direct', emoji: '🌐', label: { ru: 'Прямой заход', ua: 'Прямий перехід', pl: 'Bezpośrednio' } },
];

const SOURCE_STORAGE_KEY = 'helpwork_lead_source';
const REF_STORAGE_KEY = 'helpwork_referred_by';

export function sanitizeLeadSource(raw: string | null | undefined): string {
  if (!raw) return '';
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 40);
  if (cleaned === 'fb') return 'facebook';
  if (cleaned === 'ig' || cleaned === 'insta') return 'instagram';
  if (cleaned === 'tg') return 'telegram';
  if (cleaned === 'tt') return 'tiktok';
  if (cleaned === 'friend' || cleaned === 'ref') return 'referral';
  return cleaned;
}

export function captureLeadTrackingFromUrl(): { leadSource: string; referredBy: string } {
  let leadSource = '';
  let referredBy = '';

  try {
    const params = new URLSearchParams(window.location.search);
    const urlSrc = sanitizeLeadSource(params.get('src') || params.get('utm_source'));
    const urlRef = (params.get('ref') || '').trim().slice(0, 120);

    if (urlSrc) {
      sessionStorage.setItem(SOURCE_STORAGE_KEY, urlSrc);
      leadSource = urlSrc;
    } else if (urlRef) {
      sessionStorage.setItem(SOURCE_STORAGE_KEY, 'referral');
      leadSource = 'referral';
    } else {
      leadSource = sanitizeLeadSource(sessionStorage.getItem(SOURCE_STORAGE_KEY));
    }

    if (urlRef) {
      sessionStorage.setItem(REF_STORAGE_KEY, urlRef);
      referredBy = urlRef;
    } else {
      referredBy = (sessionStorage.getItem(REF_STORAGE_KEY) || '').trim().slice(0, 120);
    }

    // Infer channel from document.referrer if not explicitly set
    if (!leadSource && typeof document !== 'undefined' && document.referrer) {
      const refLower = document.referrer.toLowerCase();
      if (refLower.includes('tiktok.com')) leadSource = 'tiktok';
      else if (refLower.includes('facebook.com') || refLower.includes('fb.com')) leadSource = 'facebook';
      else if (refLower.includes('instagram.com')) leadSource = 'instagram';
      else if (refLower.includes('t.me') || refLower.includes('telegram')) leadSource = 'telegram';
      if (leadSource) {
        sessionStorage.setItem(SOURCE_STORAGE_KEY, leadSource);
      }
    }
  } catch {
    // Ignore storage errors in restricted environments
  }

  return {
    leadSource: leadSource || 'direct',
    referredBy,
  };
}

export function getLeadSourceLabel(source: string | undefined, lang: Language): string {
  const code = sanitizeLeadSource(source) || 'direct';
  const known = LEAD_CHANNELS.find((c) => c.code === code);
  if (known) return `${known.emoji} ${known.label[lang]}`;
  return `🔗 ${code}`;
}

export function buildTrackingUrl(sourceCode: string, refName?: string, vacancyId?: string): string {
  const base =
    typeof window !== 'undefined' && window.location.origin && window.location.origin !== 'null'
      ? window.location.origin
      : 'https://poland-work-1-puot.vercel.app';
  const url = new URL(base);
  const cleanSrc = sanitizeLeadSource(sourceCode);
  if (cleanSrc) url.searchParams.set('src', cleanSrc);
  if (refName && refName.trim()) url.searchParams.set('ref', refName.trim().slice(0, 60));
  if (vacancyId && vacancyId.trim()) url.searchParams.set('vacancy', vacancyId.trim());
  return url.toString();
}
