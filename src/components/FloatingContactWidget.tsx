import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { MessageCircle, Send, UserPlus, X } from 'lucide-react';
import { pickLocalized, translations } from '../i18n/translations';
import { AgencyContacts, Language } from '../types';
import {
  buildTelegramLink,
  buildViberLink,
  buildWhatsAppLink,
} from '../services/telegramService';

interface FloatingContactWidgetProps {
  contacts: AgencyContacts;
  lang: Language;
  onOpenApplication: () => void;
  controlledOpen?: boolean;
  onControlledOpenChange?: (open: boolean) => void;
}

export function FloatingContactWidget({
  contacts,
  lang,
  onOpenApplication,
  controlledOpen,
  onControlledOpenChange,
}: FloatingContactWidgetProps) {
  const dict = translations[lang];
  const cw = dict.contactsWidget;
  const [internalOpen, setInternalOpen] = useState(false);

  const open = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const setOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    const resolved = typeof next === 'function' ? next(open) : next;
    if (onControlledOpenChange) {
      onControlledOpenChange(resolved);
    } else {
      setInternalOpen(resolved);
    }
  };

  const tgHref = buildTelegramLink(contacts.telegram, contacts.phone);
  const waHref = buildWhatsAppLink(contacts.whatsapp || contacts.phone);
  const viberHref = buildViberLink(contacts.viber || contacts.phone);
  const hours = pickLocalized(contacts.workingHours, lang);

  return (
    <div className="fixed right-3 bottom-[76px] z-40 md:right-6 md:bottom-6">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.95 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="glass-panel-strong mb-3 w-[300px] max-w-[calc(100vw-1.5rem)] rounded-3xl p-5 shadow-2xl shadow-[#4C1D95]/20"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-[#2E1065]">{cw.title}</h3>
                <p className="mt-0.5 text-xs font-semibold text-[#563C7A]">{cw.subtitle}</p>
                <p className="font-hand mt-0.5 text-base font-bold text-[#0F6B62]">
                  {lang === 'pl'
                    ? 'odpowiadamy w 2 godziny!'
                    : lang === 'ua'
                      ? 'відповідаємо за 2 години!'
                      : 'ответ за 2 часа!'}
                </p>
                {hours && (
                  <p className="mt-0.5 font-mono text-[11px] font-semibold text-[#4C1D95]">
                    {hours}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={dict.vacancy.close}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#4C1D95]/20 bg-[#FFF7E6] text-[#4C1D95] hover:bg-[#F5F0FF]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2">
              {contacts.phone && viberHref && (
                <a
                  href={viberHref}
                  className="btn-sticker flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl bg-[#4C1D95] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-[#3B1578]"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <MessageCircle className="h-3.5 w-3.5 text-[#FFC837]" />
                    <span>Viber</span>
                  </span>
                  <span className="font-mono text-[11px] text-purple-100 tabular-nums">
                    {contacts.phone}
                  </span>
                </a>
              )}

              {contacts.whatsapp && contacts.whatsapp !== contacts.phone && (
                <a
                  href={waHref || tgHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-sticker flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-[#2EC4B6]/45 bg-[#2EC4B6]/10 px-3.5 py-2 text-xs font-extrabold text-[#2E1065] hover:bg-[#2EC4B6]/20"
                >
                  <span className="inline-flex items-center gap-1.5 text-[#0F6B62]">
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>WhatsApp / TG</span>
                  </span>
                  <span className="font-mono text-[11px] text-[#2E1065] tabular-nums">
                    {contacts.whatsapp}
                  </span>
                </a>
              )}

              <div className="grid grid-cols-3 gap-1.5">
                {tgHref && (
                  <a
                    href={tgHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-sticker flex min-h-[42px] items-center justify-center gap-1 rounded-xl bg-[#0284C7] px-2 py-2 text-xs font-extrabold text-white hover:opacity-95"
                  >
                    <Send className="h-3.5 w-3.5 shrink-0" />
                    <span>TG</span>
                  </a>
                )}
                {waHref && (
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-sticker flex min-h-[42px] items-center justify-center gap-1 rounded-xl bg-[#15803D] px-2 py-2 text-xs font-extrabold text-white hover:opacity-95"
                  >
                    <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>WA</span>
                  </a>
                )}
                {viberHref && (
                  <a
                    href={viberHref}
                    className="btn-sticker flex min-h-[42px] items-center justify-center gap-1 rounded-xl bg-[#6D28D9] px-2 py-2 text-xs font-extrabold text-white hover:opacity-95"
                  >
                    <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>Viber</span>
                  </a>
                )}
              </div>

              <p className="mt-2 rounded-xl border border-[#4C1D95]/15 bg-[#FFF7E6] px-3 py-2 text-[11px] font-bold leading-snug text-[#4C1D95]">
                {lang === 'pl'
                  ? 'Najpierw napisz lub zostaw ankietę — oddzwonimy i wyślemy aktualne oferty.'
                  : lang === 'ua'
                    ? 'Спершу напишіть або залиште анкету — ми надішлемо деталі й передзвонимо.'
                    : 'Сначала напишите в мессенджер или оставьте анкету — подскажем все детали и перезвоним.'}
              </p>

              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenApplication();
                }}
                className="btn-sticker flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#E8521D] to-[#FF6B35] px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:brightness-105"
              >
                <UserPlus className="h-4 w-4" />
                <span>{cw.leaveForm}</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Desktop floating button (on mobile, bottom navigation bar's "Связь" button opens this sheet cleanly without covering cards!) */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={cw.fabLabel}
        className="btn-sticker hidden md:inline-flex h-13 items-center gap-2 rounded-2xl bg-gradient-to-r from-[#4C1D95] to-[#6D28D9] px-4 text-sm font-extrabold text-white shadow-lg shadow-[#4C1D95]/30 hover:brightness-105"
      >
        {open ? (
          <X className="h-5 w-5" />
        ) : (
          <MessageCircle className="h-4 w-4 text-[#FFC837]" />
        )}
        <span>{cw.fabLabel}</span>
      </button>
    </div>
  );
}
