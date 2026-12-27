import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, MessageCircle, Send, Share2 } from 'lucide-react';
import { translations } from '../i18n/translations';
import { Category, City, Language, Vacancy } from '../types';
import { buildVacancyMessengerShareLinks } from '../utils/postGenerator';

interface VacancyShareMenuProps {
  vacancy: Vacancy;
  vacancyNumber?: number;
  city?: City;
  category?: Category;
  lang: Language;
  onShareCopied: () => void;
  variant?: 'icon' | 'button' | 'inline-strip';
  align?: 'left' | 'right';
}

async function copyTextFallback(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
  }
}

export function VacancyShareMenu({
  vacancy,
  vacancyNumber,
  city,
  category,
  lang,
  onShareCopied,
  variant = 'icon',
  align = 'right',
}: VacancyShareMenuProps) {
  const dict = translations[lang];
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const links = useMemo(
    () => buildVacancyMessengerShareLinks(vacancy, city, category, lang, vacancyNumber),
    [vacancy, city, category, lang, vacancyNumber]
  );

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    await copyTextFallback(links.shareText);
    setCopied(true);
    setOpen(false);
    onShareCopied();
    window.setTimeout(() => setCopied(false), 2000);
  };

  const labels = {
    title:
      lang === 'pl'
        ? 'Udostępnij znajomemu lub parze:'
        : lang === 'ua'
          ? 'Поділитися з другом або парою:'
          : 'Поделиться с другом или парой:',
    copy:
      lang === 'pl'
        ? 'Kopiuj link'
        : lang === 'ua'
          ? 'Копіювати посилання'
          : 'Скопировать',
    copied: dict.vacancy.copied,
  };

  if (variant === 'inline-strip') {
    return (
      <div className="rounded-2xl border border-purple-200/80 bg-[#F3E8FF]/65 p-3.5">
        <p className="text-xs font-extrabold text-[#2E1065]">
          <Share2 className="mr-1.5 inline-block h-3.5 w-3.5 text-[#7E22CE]" />
          {labels.title}
        </p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          <a
            href={links.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#16A34A] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition-opacity hover:opacity-90 whitespace-nowrap"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>WhatsApp</span>
          </a>
          <a
            href={links.telegramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#0284C7] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition-opacity hover:opacity-90 whitespace-nowrap"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Telegram</span>
          </a>
          <a
            href={links.viberUrl}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#7C3AED] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition-opacity hover:opacity-90 whitespace-nowrap"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>Viber</span>
          </a>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3.5 py-1.5 text-xs font-bold text-[#3B1F60] transition-colors hover:border-[#9333EA] hover:bg-white whitespace-nowrap"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[#9333EA]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>{copied ? labels.copied : labels.copy}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={wrapperRef}
      className="relative shrink-0"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        title={dict.vacancy.share}
        aria-label={dict.vacancy.share}
        aria-expanded={open}
        className={
          variant === 'button'
            ? 'inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-2.5 text-xs font-bold text-[#3B1F60] transition-colors hover:border-[#A855F7] hover:bg-[#F3E8FF] hover:text-[#2E1065] sm:px-3.5 sm:text-sm whitespace-nowrap'
            : `inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors duration-150 whitespace-nowrap ${
                open
                  ? 'border-[#9333EA] bg-[#F3E8FF] text-[#6B21A8]'
                  : 'border-amber-900/20 bg-[#FAF0D7]/90 text-[#3B1F60] hover:border-[#A855F7] hover:bg-[#F3E8FF] hover:text-[#2E1065]'
              }`
        }
      >
        {copied ? (
          <Check className="h-4 w-4 text-[#9333EA]" />
        ) : (
          <Share2 className="h-4 w-4" />
        )}
        {variant === 'button' && (
          <span className="hidden sm:inline">{copied ? labels.copied : dict.vacancy.share}</span>
        )}
      </button>

      {open && (
        <div
          className={`absolute bottom-full z-40 mb-2 w-52 max-w-[calc(100vw-2rem)] rounded-2xl border border-purple-300/80 bg-[#FFF8E6] p-2 shadow-xl shadow-purple-950/20 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
          role="menu"
        >
          <p className="px-2 pb-1.5 text-[11px] font-extrabold text-[#5B3E82]">
            {labels.title}
          </p>
          <div className="flex flex-col gap-1">
            <a
              href={links.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-bold text-[#166534] transition-colors hover:bg-emerald-100/80"
              role="menuitem"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#16A34A] text-white">
                <MessageCircle className="h-3.5 w-3.5" />
              </span>
              <span>WhatsApp</span>
            </a>

            <a
              href={links.telegramUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-bold text-[#0369A1] transition-colors hover:bg-sky-100/80"
              role="menuitem"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#0284C7] text-white">
                <Send className="h-3.5 w-3.5" />
              </span>
              <span>Telegram</span>
            </a>

            <a
              href={links.viberUrl}
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-bold text-[#6D28D9] transition-colors hover:bg-purple-100/80"
              role="menuitem"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#7C3AED] text-white">
                <MessageCircle className="h-3.5 w-3.5" />
              </span>
              <span>Viber</span>
            </a>

            <button
              type="button"
              onClick={handleCopy}
              className="flex w-full items-center gap-2 rounded-xl border-t border-amber-900/10 px-2.5 pt-2 pb-1.5 text-left text-xs font-bold text-[#3B1F60] transition-colors hover:bg-[#F3E8FF]"
              role="menuitem"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-amber-900/10 text-[#4C1D95]">
                {copied ? <Check className="h-3.5 w-3.5 text-[#9333EA]" /> : <Copy className="h-3.5 w-3.5" />}
              </span>
              <span>{copied ? labels.copied : labels.copy}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
