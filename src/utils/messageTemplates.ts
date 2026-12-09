import { Candidate, Language, RecruiterMessageTemplate } from '../types';
import { buildArrivalMemoText } from './arrivalMemo';

export function getDefaultMessageTemplates(lang: Language): RecruiterMessageTemplate[] {
  if (lang === 'pl') {
    return [
      {
        id: 'tpl-greeting',
        title: 'Pierwsze powitanie po zgłoszeniu',
        body: 'Dzień dobry, {name}! Otrzymałam Pani/Pana zgłoszenie na stronie Help Work ({vacancy}). Czy możemy teraz krótko porozmawiać lub popisać tutaj, abym dobrała najlepsze oferty?',
      },
      {
        id: 'tpl-docs',
        title: 'Prośba o zdjęcia dokumentów',
        body: 'Dzień dobry, {name}! Aby zarejestrować Panią/Pana na wyjazd ({vacancy}), proszę o wyraźne zdjęcia: 1) paszportu (1. strona), 2) PESEL UKR / karty pobytu / wizy, 3) informacji o aktualnym mieście ({city}). Dziękuję!',
      },
      {
        id: 'tpl-memo',
        title: 'Co zabrać ze sobą na wyjazd (poradnik)',
        body: `Cześć, {name}! Wysyłam krótką listę, co warto zabrać na przyjazd:\n\n${buildArrivalMemoText('pl')}`,
      },
      {
        id: 'tpl-reminder',
        title: 'Przypomnienie dzień przed wyjazdem',
        body: 'Dzień dobry, {name}! Przypominam o jutrzejszym przyjeździe ({vacancy}). Proszę potwierdzić godzinę dotarcia na miejsce, aby koordynator mógł wszystko przygotować. Bezpiecznej podróży!',
      },
      {
        id: 'tpl-checkin',
        title: 'Jak minął pierwszy tydzień w pracy?',
        body: 'Dzień dobry, {name}! Jak minął pierwszy tydzień w pracy i jak warunki w mieszkaniu? Gdyby pojawiły się jakieś pytania — proszę pisać, jestem w kontakcie!',
      },
      {
        id: 'tpl-reserve',
        title: 'Nowe oferty dla bazy rezerwowej',
        body: 'Dzień dobry, {name}! Pojawiły się nowe, sprawdzone oferty pracy z zakwaterowaniem. Czy temat pracy jest nadal aktualny? Chętnie prześlę szczegóły!',
      },
    ];
  }

  if (lang === 'ua') {
    return [
      {
        id: 'tpl-greeting',
        title: 'Перше привітання після заявки',
        body: 'Доброго дня, {name}! Отримала вашу анкету на сайті Help Work ({vacancy}). Підкажіть, чи зручно зараз коротко поговорити або поспілкуватися тут, щоб я підібрала для вас найкращі варіанти?',
      },
      {
        id: 'tpl-docs',
        title: 'Запит фото документів',
        body: 'Доброго дня, {name}! Для реєстрації на заїзд ({vacancy}) надішліть, будь ласка, чіткі фото: 1) закордонного паспорта (1 сторінка), 2) PESEL UKR / карти побиту або візи, 3) уточніть, коли зручно виїжджати. Дякую!',
      },
      {
        id: 'tpl-memo',
        title: 'Памʼятка: що взяти на заїзд',
        body: `Доброго дня, {name}! Надсилаю коротку памʼятку, що взяти з собою на заїзд:\n\n${buildArrivalMemoText('ua')}`,
      },
      {
        id: 'tpl-reminder',
        title: 'Нагадування за день до виїзду',
        body: 'Доброго дня, {name}! Нагадую про завтрашній заїзд ({vacancy}). Підтвердьте, будь ласка, час прибуття, щоб координатор вас зустрів і підготував кімнату. Гарної дороги!',
      },
      {
        id: 'tpl-checkin',
        title: 'Як пройшов перший тиждень на роботі?',
        body: 'Доброго дня, {name}! Підкажіть, як пройшов ваш перший тиждень на роботі та як умови проживання? Якщо є якісь питання — пишіть, я на звʼязку!',
      },
      {
        id: 'tpl-reserve',
        title: 'Повернення кандидата з резерву',
        body: 'Доброго дня, {name}! У нас зʼявилися свіжі перевірені вакансії з житлом та хорошими ставками. Підкажіть, пошук роботи для вас ще актуальний?',
      },
    ];
  }

  return [
    {
      id: 'tpl-greeting',
      title: 'Первое приветствие после заявки',
      body: 'Здравствуйте, {name}! Получила вашу анкету на сайте Help Work ({vacancy}). Подскажите, удобно сейчас коротко созвониться или пообщаться здесь, чтобы я подобрала для вас лучшие варианты?',
    },
    {
      id: 'tpl-docs',
      title: 'Запрос фото документов',
      body: 'Здравствуйте, {name}! Для регистрации на заезд ({vacancy}) пришлите, пожалуйста, чёткие фото: 1) загранпаспорта (1 страница), 2) PESEL UKR / карты побыту или визы, 3) подтвердите, когда готовы выезжать. Спасибо!',
    },
    {
      id: 'tpl-memo',
      title: 'Памятка: что взять на заезд',
      body: `Здравствуйте, {name}! Отправляю короткую памятку, что взять с собой на заезд:\n\n${buildArrivalMemoText('ru')}`,
    },
    {
      id: 'tpl-reminder',
      title: 'Напоминание за день до выезда',
      body: 'Здравствуйте, {name}! Напоминаю про завтрашний заезд ({vacancy}). Подтвердите, пожалуйста, время прибытия, чтобы координатор встретил вас и закрепил комнату. Хорошей дороги!',
    },
    {
      id: 'tpl-checkin',
      title: 'Как прошла первая неделя на работе?',
      body: 'Здравствуйте, {name}! Подскажите, как прошла ваша первая неделя на работе и как условия проживания? Если появятся вопросы — пишите, я на связи!',
    },
    {
      id: 'tpl-reserve',
      title: 'Возврат кандидата из резерва',
      body: 'Здравствуйте, {name}! Появились свежие проверенные вакансии с жильём и хорошими ставками. Подскажите, поиск работы для вас ещё актуален?',
    },
  ];
}

export function renderTemplateForCandidate(
  body: string,
  candidate: Pick<Candidate, 'fullName' | 'vacancyTitleSnapshot' | 'currentCity'>,
  lang: Language
): string {
  const firstName = (candidate.fullName || '').trim().split(/\s+/)[0] || candidate.fullName || '';
  const fallbackVacancy =
    lang === 'pl' ? 'wybrana oferta' : lang === 'ua' ? 'підбір вакансії' : 'подбор вакансии';
  const vacancy = candidate.vacancyTitleSnapshot?.trim() || fallbackVacancy;
  const city = candidate.currentCity?.trim() || '—';

  return body
    .replace(/\{name\}/gi, firstName)
    .replace(/\{fullname\}/gi, candidate.fullName || firstName)
    .replace(/\{vacancy\}/gi, vacancy)
    .replace(/\{city\}/gi, city);
}
