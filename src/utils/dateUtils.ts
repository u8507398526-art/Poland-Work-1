export type ExpirySeverity = 'none' | 'ok' | 'warning' | 'critical' | 'expired';

export interface ExpiryInfo {
  hasDate: boolean;
  daysRemaining: number | null;
  severity: ExpirySeverity;
  needsAttention: boolean; // <= 30 days or expired
}

export function getExpiryInfo(isoDate: string | undefined | null): ExpiryInfo {
  if (!isoDate || !isoDate.trim()) {
    return {
      hasDate: false,
      daysRemaining: null,
      severity: 'none',
      needsAttention: false,
    };
  }

  const parsed = new Date(`${isoDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return {
      hasDate: false,
      daysRemaining: null,
      severity: 'none',
      needsAttention: false,
    };
  }

  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffMs = parsed.getTime() - todayMidnight.getTime();
  const days = Math.round(diffMs / (1000 * 60 * 60 * 24));

  if (days < 0) {
    return { hasDate: true, daysRemaining: days, severity: 'expired', needsAttention: true };
  }
  if (days <= 7) {
    return { hasDate: true, daysRemaining: days, severity: 'critical', needsAttention: true };
  }
  if (days <= 30) {
    return { hasDate: true, daysRemaining: days, severity: 'warning', needsAttention: true };
  }
  return { hasDate: true, daysRemaining: days, severity: 'ok', needsAttention: false };
}

export function addDaysToIso(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function addDaysToIsoDate(baseIso: string, offsetDays: number): string {
  if (!baseIso || baseIso.length < 10 || !Number.isFinite(offsetDays) || offsetDays <= 0) {
    return '';
  }
  const parts = baseIso.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return '';
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  if (Number.isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + Math.round(offsetDays));
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function isIsoToday(isoDateTime: string): boolean {
  const date = new Date(isoDateTime);
  if (Number.isNaN(date.getTime())) return false;
  const now = new Date();
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
}

export function formatShortDate(iso: string, locale: 'ru' | 'ua' | 'pl'): string {
  if (!iso) return '—';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  const map = { ru: 'ru-RU', ua: 'uk-UA', pl: 'pl-PL' };
  return new Intl.DateTimeFormat(map[locale], {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

export function formatDayMonth(iso: string, locale: 'ru' | 'ua' | 'pl'): string {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  const map = { ru: 'ru-RU', ua: 'uk-UA', pl: 'pl-PL' };
  return new Intl.DateTimeFormat(map[locale], {
    day: 'numeric',
    month: 'long',
  }).format(d);
}

export function formatSpotsLeft(count: number, locale: 'ru' | 'ua' | 'pl'): string {
  const n = Math.max(0, Math.round(count));
  const mod10 = n % 10;
  const mod100 = n % 100;

  if (locale === 'pl') {
    if (n === 1) return 'zostało 1 miejsce';
    if (mod10 >= 2 && mod10 <= 4 && !(mod100 >= 12 && mod100 <= 14)) {
      return `zostały ${n} miejsca`;
    }
    return `zostało ${n} miejsc`;
  }

  if (locale === 'ua') {
    if (mod10 === 1 && mod100 !== 11) return `залишилось ${n} місце`;
    if (mod10 >= 2 && mod10 <= 4 && !(mod100 >= 12 && mod100 <= 14)) {
      return `залишилось ${n} місця`;
    }
    return `залишилось ${n} місць`;
  }

  if (mod10 === 1 && mod100 !== 11) return `осталось ${n} место`;
  if (mod10 >= 2 && mod10 <= 4 && !(mod100 >= 12 && mod100 <= 14)) {
    return `осталось ${n} места`;
  }
  return `осталось ${n} мест`;
}

