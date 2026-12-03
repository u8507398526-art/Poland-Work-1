import { AnimatePresence, motion } from 'motion/react';
import { MessageCircle, Phone, Send, ShieldCheck, X } from 'lucide-react';
import { AgencyContacts, Language } from '../types';
import {
  buildTelegramLink,
  buildViberLink,
  buildWhatsAppLink,
  sanitizePhoneE164,
} from '../services/telegramService';

interface RodoPrivacyModalProps {
  isOpen: boolean;
  lang: Language;
  contacts: AgencyContacts;
  onClose: () => void;
}

interface RodoSection {
  heading: string;
  body: string;
}

interface RodoContent {
  title: string;
  subtitle: string;
  updated: string;
  sections: RodoSection[];
  contactHeading: string;
  closeLabel: string;
}

const RODO_CONTENT: Record<Language, RodoContent> = {
  ru: {
    title: 'Политика конфиденциальности и RODO',
    subtitle: 'Информация об обработке персональных данных кандидатов (Регламент ЕС 2016/679 — RODO / GDPR)',
    updated: 'Актуальная редакция для Help Work',
    sections: [
      {
        heading: '1. Администратор персональных данных',
        body: 'Администратором ваших персональных данных является агентство по трудоустройству Help Work. Мы обрабатываем данные исключительно в целях подбора легальных вакансий и сопровождения трудоустройства на территории Польши и стран Евросоюза.',
      },
      {
        heading: '2. Какие данные мы собираем',
        body: 'Мы собираем только те сведения, которые вы добровольно указываете в анкете кандидата: имя и фамилия, номер телефона, мессенджеры (Telegram, WhatsApp, Viber), возраст, текущий город, желаемая сфера работы, опыт, статус пребывания в ЕС, знание языка, наличие водительских прав, потребность в жилье и ваш комментарий.',
      },
      {
        heading: '3. Цель и правовое основание обработки',
        body: 'Обработка осуществляется на основании вашего добровольного согласия (ст. 6 п. 1 лит. a RODO) и для действий, предшествующих заключению трудового договора или договора поручения (ст. 6 п. 1 лит. b RODO). Данные используются для связи с вами, подбора подходящей вакансии и согласования выхода на работу с проверенным работодателем.',
      },
      {
        heading: '4. Передача и хранение данных',
        body: 'Персональные данные могут передаваться исключительно проверенным работодателям в Польше и странах ЕС, участвующим в процессе вашего трудоустройства, а также уполномоченным рекрутерам Help Work. Мы не продаём и не передаём ваши данные третьим лицам для сторонней рекламы. Данные хранятся до завершения рекрутации либо до момента отзыва вашего согласия (но не дольше 24 месяцев).',
      },
      {
        heading: '5. Ваши права согласно RODO',
        body: 'Вы имеете право в любой момент запросить доступ к своим данным, их исправление, ограничение обработки или полное удаление из базы кандидатов, а также отозвать ранее данное согласие. Отзыв согласия не влияет на законность обработки, выполненной до его отзыва.',
      },
    ],
    contactHeading: 'Контакты по вопросам удаления или изменения данных:',
    closeLabel: 'Понятно, закрыть',
  },
  ua: {
    title: 'Політика конфіденційності та RODO',
    subtitle: 'Інформація про обробку персональних даних кандидатів (Регламент ЄС 2016/679 — RODO / GDPR)',
    updated: 'Актуальна редакція для Help Work',
    sections: [
      {
        heading: '1. Адміністратор персональних даних',
        body: 'Адміністратором ваших персональних даних є агентство з працевлаштування Help Work. Ми обробляємо дані виключно з метою підбору легальних вакансій та супроводу працевлаштування на території Польщі та країн Євросоюзу.',
      },
      {
        heading: '2. Які дані ми збираємо',
        body: 'Ми збираємо лише ті відомості, які ви добровільно вказуєте в анкеті кандидата: ім’я та прізвище, номер телефону, месенджери (Telegram, WhatsApp, Viber), вік, поточне місто, бажана сфера роботи, досвід, статус перебування в ЄС, рівень мови, водійські права, потреба у житлі та ваш коментар.',
      },
      {
        heading: '3. Мета та правова підстава обробки',
        body: 'Обробка здійснюється на підставі вашої добровільної згоди (ст. 6 ч. 1 літ. a RODO) та для дій, що передують укладенню договору (ст. 6 ч. 1 літ. b RODO). Дані використовуються для зв’язку з вами, підбору відповідної вакансії та узгодження виходу на роботу з перевіреним роботодавцем.',
      },
      {
        heading: '4. Передача та зберігання даних',
        body: 'Персональні дані можуть передаватися виключно перевіреним роботодавцям у Польщі та країнах ЄС, які беруть участь у вашому працевлаштуванні, а також уповноваженим рекрутерам Help Work. Ми не продаємо та не передаємо ваші дані третім особам для сторонньої реклами. Дані зберігаються до завершення рекрутації або до моменту відкликання згоди (але не довше 24 місяців).',
      },
      {
        heading: '5. Ваші права згідно з RODO',
        body: 'Ви маєте право в будь-який момент запросити доступ до своїх даних, їх виправлення, обмеження обробки або повне видалення з бази кандидатів, а також відкликати раніше надану згоду.',
      },
    ],
    contactHeading: 'Контакти з питань видалення або зміни даних:',
    closeLabel: 'Зрозуміло, закрити',
  },
  pl: {
    title: 'Polityka prywatności i klauzula RODO',
    subtitle: 'Informacja o przetwarzaniu danych osobowych kandydatów (Rozporządzenie UE 2016/679 — RODO)',
    updated: 'Aktualna wersja dla Help Work',
    sections: [
      {
        heading: '1. Administrator danych osobowych',
        body: 'Administratorem Twoich danych osobowych jest agencja zatrudnienia Help Work. Przetwarzamy dane wyłącznie w celu prowadzenia legalnych procesów rekrutacyjnych i wsparcia zatrudnienia na terytorium Polski oraz krajów Unii Europejskiej.',
      },
      {
        heading: '2. Zakres przetwarzanych danych',
        body: 'Przetwarzamy wyłącznie dane dobrowolnie podane w formularzu kandydata: imię i nazwisko, numer telefonu, komunikatory (Telegram, WhatsApp, Viber), wiek, aktualne miasto, preferowana branża, doświadczenie, status pobytu, znajomość języka, prawo jazdy, zapotrzebowanie na zakwaterowanie oraz komentarz.',
      },
      {
        heading: '3. Cel i podstawa prawna przetwarzania',
        body: 'Dane przetwarzane są na podstawie Twojej dobrowolnej zgody (art. 6 ust. 1 lit. a RODO) oraz w celu podjęcia działań przed zawarciem umowy (art. 6 ust. 1 lit. b RODO) — w szczególności do kontaktu rekrutacyjnego, dopasowania oferty pracy i koordynacji zatrudnienia.',
      },
      {
        heading: '4. Udostępnianie i okres przechowywania danych',
        body: 'Dane mogą być udostępniane wyłącznie zweryfikowanym pracodawcom w Polsce i krajach UE uczestniczącym w procesie rekrutacji oraz upoważnionym rekruterom Help Work. Nie sprzedajemy danych podmiotom trzecim. Dane są przechowywane do zakończenia rekrutacji lub do cofnięcia zgody (nie dłużej niż 24 miesiące).',
      },
      {
        heading: '5. Twoje prawa wynikające z RODO',
        body: 'Masz prawo żądać dostępu do swoich danych, ich sprostowania, usunięcia lub ograniczenia przetwarzania, a także cofnąć zgodę w dowolnym momencie bez wpływu na zgodność z prawem przetwarzania dokonanego przed jej cofnięciem.',
      },
    ],
    contactHeading: 'Kontakt w sprawach danych osobowych (RODO):',
    closeLabel: 'Rozumiem, zamknij',
  },
};

export function RodoPrivacyModal({
  isOpen,
  lang,
  contacts,
  onClose,
}: RodoPrivacyModalProps) {
  const content = RODO_CONTENT[lang];
  const telHref = contacts.phone ? `tel:${sanitizePhoneE164(contacts.phone)}` : '';
  const tgHref = buildTelegramLink(contacts.telegram, contacts.phone);
  const waHref = buildWhatsAppLink(contacts.whatsapp || contacts.phone);
  const viberHref = buildViberLink(contacts.viber || contacts.phone);

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center p-0 sm:items-center sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rodo-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#2E1065]/50 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="glass-panel-strong relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-amber-900/15 px-6 py-5 sm:px-8">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#9333EA] text-white shadow-sm">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h2
                    id="rodo-modal-title"
                    className="font-sans text-lg font-extrabold tracking-tight text-[#2E1065] sm:text-xl"
                  >
                    {content.title}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed font-medium text-[#4A2B73]">
                    {content.subtitle}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label={content.closeLabel}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-900/20 bg-[#FAF0D7] text-[#4A2B73] transition-colors hover:bg-[#F3E8FF] hover:text-[#2E1065]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="space-y-4 overflow-y-auto px-6 py-5 sm:px-8">
              <div className="inline-flex items-center rounded-lg border border-purple-300/60 bg-purple-100/70 px-3 py-1 text-[11px] font-bold text-[#6B21A8]">
                {content.updated}
              </div>

              {content.sections.map((section) => (
                <div
                  key={section.heading}
                  className="rounded-2xl border border-amber-900/15 bg-[#FAF0D7]/80 p-4"
                >
                  <h3 className="font-sans text-sm font-extrabold text-[#2E1065]">
                    {section.heading}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed font-medium text-[#3B1F60] sm:text-[13px]">
                    {section.body}
                  </p>
                </div>
              ))}

              {/* Direct Data Controller Contacts */}
              <div className="rounded-2xl border border-amber-900/15 bg-[#EFE1B8]/80 p-4">
                <p className="text-xs font-bold text-[#2E1065]">{content.contactHeading}</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {telHref && (
                    <a
                      href={telHref}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#4C1D95] px-3 py-1.5 font-mono text-xs font-bold text-white tabular-nums hover:opacity-90"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      <span>{contacts.phone}</span>
                    </a>
                  )}
                  {viberHref && (
                    <a
                      href={viberHref}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#9333EA] px-3 py-1.5 text-xs font-bold text-white hover:opacity-90"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>Viber</span>
                    </a>
                  )}
                  {contacts.whatsapp && contacts.whatsapp !== contacts.phone && (
                    <a
                      href={waHref || tgHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-3 py-1.5 font-mono text-xs font-bold text-[#2E1065] tabular-nums hover:bg-[#F3E8FF]"
                    >
                      <MessageCircle className="h-3.5 w-3.5 text-[#166534]" />
                      <span>{contacts.whatsapp}</span>
                    </a>
                  )}
                  {waHref && (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#166534] px-3 py-1.5 text-xs font-bold text-white hover:opacity-90"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>WhatsApp</span>
                    </a>
                  )}
                  {tgHref && (
                    <a
                      href={tgHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#7E22CE] px-3 py-1.5 text-xs font-bold text-white hover:opacity-90"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Telegram</span>
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end border-t border-amber-900/15 bg-[#EFE1B8]/75 px-6 py-4 sm:px-8">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-6 py-2 text-sm font-bold text-white shadow-sm hover:from-[#7E22CE] hover:to-[#9333EA]"
              >
                {content.closeLabel}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
