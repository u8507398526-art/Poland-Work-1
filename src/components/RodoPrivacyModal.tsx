import { AnimatePresence, motion } from 'motion/react';
import { Mail, MessageCircle, Phone, Send, ShieldCheck, X } from 'lucide-react';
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

const RODO_CONTACT_EMAIL = 'u8507398526@gmail.com';

const RODO_CONTENT: Record<Language, RodoContent> = {
  ru: {
    title: 'Политика конфиденциальности и RODO',
    subtitle:
      'Информация об обработке персональных данных кандидатов (ст. 13 Регламента ЕС 2016/679 — RODO / GDPR)',
    updated: 'Актуальная редакция для Help Work (ЕС / Польша)',
    sections: [
      {
        heading: '1. Администратор персональных данных',
        body: `Администратором ваших персональных данных является рекрутинговый сервис Help Work (связь по вопросам защиты данных: ${RODO_CONTACT_EMAIL}, а также телефон и мессенджеры ниже). Мы обрабатываем данные исключительно в целях подбора легальных вакансий и сопровождения трудоустройства в Польше и странах Европейского союза.`,
      },
      {
        heading: '2. Какие данные мы собираем',
        body: 'Мы собираем только те сведения, которые вы добровольно указываете в анкете кандидата: имя и фамилия, номер телефона, мессенджеры (Telegram, WhatsApp, Viber), возраст, гражданство, текущий город, желаемая сфера работы, опыт, статус пребывания в ЕС, знание языка, наличие водительских прав, потребность в жилье и ваш комментарий. Подача данных добровольна, но необходима для связи и подбора вакансии.',
      },
      {
        heading: '3. Цель, правовое основание и срок хранения',
        body: 'Обработка осуществляется на основании вашего добровольного согласия (ст. 6 п. 1 лит. a RODO) и для действий, предшествующих заключению трудового договора или договора поручения (ст. 6 п. 1 лит. b RODO). Данные хранятся до завершения рекрутации либо до момента отзыва вашего согласия, но не дольше 24 месяцев с даты подачи анкеты.',
      },
      {
        heading: '4. Получатели данных и передача за пределы ЕЭЗ',
        body: 'Данные могут передаваться исключительно проверенным работодателям и партнёрским агентствам в Польше и ЕС, участвующим в вашем трудоустройстве, а также техническим поставщикам инфраструктуры: Google Cloud / Firebase (безопасное хранение заявок) и Telegram (оперативные уведомления рекрутера). При передаче данных поставщикам за пределами ЕЭЗ применяются стандартные договорные положения (SCC) и механизмы защиты данных согласно главе V RODO. Мы никогда не продаём данные для сторонней рекламы.',
      },
      {
        heading: '5. Ваши права и право на жалобу в надзорный орган (UODO)',
        body: 'Согласно RODO вы имеете право запросить доступ к своим данным, их исправление, перенос, ограничение обработки или полное удаление, а также в любой момент отозвать согласие без влияния на законность обработки до отзыва. Вы также имеете право подать жалобу в надзорный орган по защите данных — Председателю Управления по защите персональных данных Польши (Prezes Urzędu Ochrony Danych Osobowych — UODO, ul. Stawki 2, 00-193 Warszawa, uodo.gov.pl, ст. 77 RODO).',
      },
    ],
    contactHeading: 'Контакты по вопросам удаления, изменения данных и RODO:',
    closeLabel: 'Понятно, закрыть',
  },
  ua: {
    title: 'Політика конфіденційності та RODO',
    subtitle:
      'Інформація про обробку персональних даних кандидатів (ст. 13 Регламенту ЄС 2016/679 — RODO / GDPR)',
    updated: 'Актуальна редакція для Help Work (ЄС / Польща)',
    sections: [
      {
        heading: '1. Адміністратор персональних даних',
        body: `Адміністратором ваших персональних даних є рекрутинговий сервіс Help Work (контакт з питань захисту даних: ${RODO_CONTACT_EMAIL}, а також телефон і месенджери нижче). Ми обробляємо дані виключно з метою підбору легальних вакансій та супроводу працевлаштування у Польщі та країнах Європейського Союзу.`,
      },
      {
        heading: '2. Які дані ми збираємо',
        body: 'Ми збираємо лише ті відомості, які ви добровільно вказуєте в анкеті кандидата: ім’я та прізвище, номер телефону, месенджери (Telegram, WhatsApp, Viber), вік, громадянство, поточне місто, бажана сфера роботи, досвід, статус перебування в ЄС, рівень мови, водійські права, потреба у житлі та ваш коментар. Надання даних є добровільним, але необхідним для зв’язку та підбору вакансії.',
      },
      {
        heading: '3. Мета, правова підстава та строк зберігання',
        body: 'Обробка здійснюється на підставі вашої добровільної згоди (ст. 6 ч. 1 літ. a RODO) та для дій, що передують укладенню договору (ст. 6 ч. 1 літ. b RODO). Дані зберігаються до завершення рекрутації або до моменту відкликання згоди, але не довше 24 місяців з дати подання анкети.',
      },
      {
        heading: '4. Отримувачі даних та передача за межі ЄЕЗ',
        body: 'Дані можуть передаватися виключно перевіреним роботодавцям і партнерським агентствам у Польщі та ЄС, які беруть участь у вашому працевлаштуванні, а також технічним постачальникам інфраструктури: Google Cloud / Firebase (захищене зберігання анкет) і Telegram (оперативні сповіщення рекрутера). При передачі даних постачальникам за межами ЄЕЗ застосовуються стандартні договірні положення (SCC) та гарантії глави V RODO. Ми ніколи не продаємо дані для сторонньої реклами.',
      },
      {
        heading: '5. Ваші права та право на скаргу до наглядового органу (UODO)',
        body: 'Згідно з RODO ви маєте право запросити доступ до своїх даних, їх виправлення, перенесення, обмеження обробки або повне видалення, а також у будь-який момент відкликати згоду без впливу на законність обробки до її відкликання. Ви також маєте право подати скаргу до органу захисту даних — Голови Управління захисту персональних даних Польщі (Prezes Urzędu Ochrony Danych Osobowych — UODO, ul. Stawki 2, 00-193 Warszawa, uodo.gov.pl, ст. 77 RODO).',
      },
    ],
    contactHeading: 'Контакти з питань видалення, зміни даних та RODO:',
    closeLabel: 'Зрозуміло, закрити',
  },
  pl: {
    title: 'Polityka prywatności i klauzula RODO',
    subtitle:
      'Klauzula informacyjna o przetwarzaniu danych osobowych kandydatów (art. 13 Rozporządzenia UE 2016/679 — RODO)',
    updated: 'Aktualna wersja dla Help Work (UE / Polska)',
    sections: [
      {
        heading: '1. Administrator danych osobowych',
        body: `Administratorem Twoich danych osobowych jest serwis rekrutacyjny Help Work (kontakt w sprawach ochrony danych: ${RODO_CONTACT_EMAIL} oraz telefon i komunikatory poniżej). Przetwarzamy dane wyłącznie w celu prowadzenia legalnych procesów rekrutacyjnych i wsparcia zatrudnienia na terytorium Polski oraz krajów Unii Europejskiej.`,
      },
      {
        heading: '2. Zakres przetwarzanych danych',
        body: 'Przetwarzamy wyłącznie dane dobrowolnie podane w formularzu kandydata: imię i nazwisko, numer telefonu, komunikatory (Telegram, WhatsApp, Viber), wiek, obywatelstwo, aktualne miasto, preferowana branża, doświadczenie, status pobytu, znajomość języka, prawo jazdy, zapotrzebowanie na zakwaterowanie oraz komentarz. Podanie danych jest dobrowolne, ale niezbędne do kontaktu i dopasowania oferty.',
      },
      {
        heading: '3. Cel, podstawa prawna i okres przechowywania',
        body: 'Dane przetwarzane są na podstawie Twojej dobrowolnej zgody (art. 6 ust. 1 lit. a RODO) oraz w celu podjęcia działań przed zawarciem umowy (art. 6 ust. 1 lit. b RODO). Dane są przechowywane do zakończenia rekrutacji lub do cofnięcia zgody, nie dłużej jednak niż 24 miesiące od daty wysłania zgłoszenia.',
      },
      {
        heading: '4. Odbiorcy danych i transfer poza EOG',
        body: 'Dane mogą być udostępniane wyłącznie zweryfikowanym pracodawcom i partnerskim agencjom zatrudnienia w Polsce i UE uczestniczącym w procesie rekrutacji, a także dostawcom infrastruktury technicznej: Google Cloud / Firebase (bezpieczne przechowywanie zgłoszeń) oraz Telegram (powiadomienia dla rekrutera). W przypadku przekazywania danych dostawcom poza Europejski Obszar Gospodarczy stosowane są standardowe klauzule umowne (SCC) oraz zabezpieczenia rozdziału V RODO. Nie sprzedajemy danych podmiotom trzecim.',
      },
      {
        heading: '5. Twoje prawa i prawo skargi do organu nadzorczego (UODO)',
        body: 'Masz prawo żądać dostępu do swoich danych, ich sprostowania, przenoszenia, usunięcia lub ograniczenia przetwarzania, a także cofnąć zgodę w dowolnym momencie bez wpływu na zgodność z prawem przetwarzania dokonanego przed jej cofnięciem. Przysługuje Ci również prawo wniesienia skargi do organu nadzorczego — Prezesa Urzędu Ochrony Danych Osobowych (UODO, ul. Stawki 2, 00-193 Warszawa, uodo.gov.pl, art. 77 RODO).',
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
                  <a
                    href={`mailto:${RODO_CONTACT_EMAIL}`}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-purple-300 bg-[#F3E8FF] px-3 py-1.5 font-mono text-xs font-bold text-[#4C1D95] hover:bg-[#E9D5FF]"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>{RODO_CONTACT_EMAIL}</span>
                  </a>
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
