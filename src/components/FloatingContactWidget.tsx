import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { MessageCircle, Phone, Send, UserPlus, X } from 'lucide-react';
import { pickLocalized, translations } from '../i18n/translations';
import { AgencyContacts, Language } from '../types';
import {
  buildTelegramLink,
  buildViberLink,
  buildWhatsAppLink,
  sanitizePhoneE164,
} from '../services/telegramService';

interface FloatingContactWidgetProps {
  contacts: AgencyContacts;
  lang: Language;
  onOpenApplication: () => void;
}

export function FloatingContactWidget({
  contacts,
  lang,
  onOpenApplication,
}: FloatingContactWidgetProps) {
  const dict = translations[lang];
  const cw = dict.contactsWidget;
  const [open, setOpen] = useState(false);

  const telHref = contacts.phone ? `tel:${sanitizePhoneE164(contacts.phone)}` : '';
  const tgHref = buildTelegramLink(contacts.telegram, contacts.phone);
  const waHref = buildWhatsAppLink(contacts.whatsapp || contacts.phone);
  const viberHref = buildViberLink(contacts.viber || contacts.phone);
  const hours = pickLocalized(contacts.workingHours, lang);

  return (
    <div className="fixed right-4 bottom-4 z-40 sm:right-6 sm:bottom-6">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.95 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="glass-panel-strong mb-3 w-[290px] rounded-3xl p-5 shadow-2xl shadow-purple-900/20"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-[#2E1065]">{cw.title}</h3>
                <p className="mt-0.5 text-xs text-[#5B3E82]">{cw.subtitle}</p>
                {hours && (
                  <p className="mt-1 font-mono text-[11px] font-semibold text-[#9333EA]">{hours}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={dict.vacancy.close}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82] hover:bg-[#F3E8FF]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2">
              {telHref && (
                <a
                  href={telHref}
                  className="flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl bg-[#2E1065] px-3.5 py-2 text-xs font-bold text-white transition-opacity hover:opacity-95"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-[#C084FC]" />
                    <span>Viber / Tel</span>
                  </span>
                  <span className="font-mono text-[11px] text-purple-200 tabular-nums">
                    {contacts.phone}
                  </span>
                </a>
              )}

              {contacts.whatsapp && contacts.whatsapp !== contacts.phone && (
                <a
                  href={waHref || tgHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[40px] w-full items-center justify-between gap-2 rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3.5 py-2 text-xs font-bold text-[#2E1065] transition-colors hover:border-[#A855F7] hover:bg-[#F3E8FF]"
                >
                  <span className="inline-flex items-center gap-1.5 text-[#6B21A8]">
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>WA / TG</span>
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
                    className="flex min-h-[40px] items-center justify-center gap-1 rounded-xl bg-[#7E22CE] px-2 py-2 text-xs font-bold text-white hover:opacity-90"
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
                    className="flex min-h-[40px] items-center justify-center gap-1 rounded-xl bg-[#166534] px-2 py-2 text-xs font-bold text-white hover:opacity-90"
                  >
                    <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>WA</span>
                  </a>
                )}
                {viberHref && (
                  <a
                    href={viberHref}
                    className="flex min-h-[40px] items-center justify-center gap-1 rounded-xl bg-[#9333EA] px-2 py-2 text-xs font-bold text-white hover:opacity-90"
                  >
                    <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>Viber</span>
                  </a>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenApplication();
                }}
                className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-purple-300 bg-[#F3E8FF] px-4 py-2 text-xs font-bold text-[#7E22CE] transition-colors hover:bg-[#E9D5FF]"
              >
                <UserPlus className="h-4 w-4" />
                <span>{cw.leaveForm}</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={cw.fabLabel}
        className="inline-flex h-13 items-center gap-2 rounded-2xl bg-gradient-to-r from-[#7E22CE] to-[#A855F7] px-4 text-sm font-bold text-white shadow-lg shadow-purple-700/30 transition-transform hover:scale-[1.03] active:scale-[0.98]"
      >
        {open ? <X className="h-5 w-5" /> : <Phone className="h-4 w-4" />}
        <span className="hidden sm:inline">{cw.fabLabel}</span>
      </button>
    </div>
  );
}
