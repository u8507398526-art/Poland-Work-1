import { pickLocalized, translations } from '../i18n/translations';
import {
  AdminConfig,
  AgencyContacts,
  AppDatabase,
  Candidate,
  Category,
  City,
  CountryCode,
  CountryInfo,
  Language,
  Vacancy,
} from '../types';
import { addDaysToIso } from '../utils/dateUtils';

const STORAGE_KEY = 'polandwork_crm_db_v2';

export const EUROPEAN_COUNTRIES: CountryInfo[] = [
  {
    code: 'PL',
    flag: '🇵🇱',
    name: { ru: 'Польша', ua: 'Польща', pl: 'Polska' },
  },
  {
    code: 'CZ',
    flag: '🇨🇿',
    name: { ru: 'Чехия', ua: 'Чехія', pl: 'Czechy' },
  },
  {
    code: 'LT',
    flag: '🇱🇹',
    name: { ru: 'Литва', ua: 'Литва', pl: 'Litwa' },
  },
  {
    code: 'BE',
    flag: '🇧🇪',
    name: { ru: 'Бельгия', ua: 'Бельгія', pl: 'Belgia' },
  },
  {
    code: 'DE',
    flag: '🇩🇪',
    name: { ru: 'Германия', ua: 'Німеччина', pl: 'Niemcy' },
  },
  {
    code: 'ES',
    flag: '🇪🇸',
    name: { ru: 'Испания', ua: 'Іспанія', pl: 'Hiszpania' },
  },
  {
    code: 'FR',
    flag: '🇫🇷',
    name: { ru: 'Франция', ua: 'Франція', pl: 'Francja' },
  },
];

export function getCountryByCode(code: CountryCode | undefined): CountryInfo {
  return EUROPEAN_COUNTRIES.find((c) => c.code === code) || EUROPEAN_COUNTRIES[0];
}

export function getCityCountryCode(city: City | undefined): CountryCode {
  return city?.countryCode || 'PL';
}

export const DEFAULT_POLISH_CITIES: City[] = [
  { id: 'warszawa', countryCode: 'PL', name: { ru: 'Варшава', ua: 'Варшава', pl: 'Warszawa' } },
  { id: 'krakow', countryCode: 'PL', name: { ru: 'Краков', ua: 'Краків', pl: 'Kraków' } },
  { id: 'wroclaw', countryCode: 'PL', name: { ru: 'Вроцлав', ua: 'Вроцлав', pl: 'Wrocław' } },
  { id: 'poznan', countryCode: 'PL', name: { ru: 'Познань', ua: 'Познань', pl: 'Poznań' } },
  { id: 'gdansk', countryCode: 'PL', name: { ru: 'Гданьск', ua: 'Гданськ', pl: 'Gdańsk' } },
  { id: 'katowice', countryCode: 'PL', name: { ru: 'Катовице', ua: 'Катовіце', pl: 'Katowice' } },
  { id: 'bydgoszcz', countryCode: 'PL', name: { ru: 'Быдгощ', ua: 'Бидгощ', pl: 'Bydgoszcz' } },
  { id: 'lodz', countryCode: 'PL', name: { ru: 'Лодзь', ua: 'Лодзь', pl: 'Łódź' } },
];

export const DEFAULT_CZECH_LITHUANIA_CITIES: City[] = [
  // Czechia
  { id: 'cz-prague', countryCode: 'CZ', name: { ru: 'Прага', ua: 'Прага', pl: 'Praga' } },
  { id: 'cz-brno', countryCode: 'CZ', name: { ru: 'Брно', ua: 'Брно', pl: 'Brno' } },
  { id: 'cz-ostrava', countryCode: 'CZ', name: { ru: 'Острава', ua: 'Острава', pl: 'Ostrawa' } },
  { id: 'cz-plzen', countryCode: 'CZ', name: { ru: 'Пльзень', ua: 'Пльзень', pl: 'Pilzno' } },
  // Lithuania
  { id: 'lt-vilnius', countryCode: 'LT', name: { ru: 'Вильнюс', ua: 'Вільнюс', pl: 'Wilno' } },
  { id: 'lt-kaunas', countryCode: 'LT', name: { ru: 'Каунас', ua: 'Каунас', pl: 'Kowno' } },
  { id: 'lt-klaipeda', countryCode: 'LT', name: { ru: 'Клайпеда', ua: 'Клайпеда', pl: 'Kłajpeda' } },
  // Belgium
  { id: 'be-brussels', countryCode: 'BE', name: { ru: 'Брюссель', ua: 'Брюссель', pl: 'Bruksela' } },
  { id: 'be-antwerp', countryCode: 'BE', name: { ru: 'Антверпен', ua: 'Антверпен', pl: 'Antwerpia' } },
  { id: 'be-ghent', countryCode: 'BE', name: { ru: 'Гент', ua: 'Гент', pl: 'Gandawa' } },
  { id: 'be-bruges', countryCode: 'BE', name: { ru: 'Брюгге', ua: 'Брюгге', pl: 'Brugia' } },
];

export const DEFAULT_EUROPEAN_EXTRA_CITIES: City[] = [
  ...DEFAULT_CZECH_LITHUANIA_CITIES,
  // Germany
  { id: 'de-berlin', countryCode: 'DE', name: { ru: 'Берлин', ua: 'Берлін', pl: 'Berlin' } },
  { id: 'de-munich', countryCode: 'DE', name: { ru: 'Мюнхен', ua: 'Мюнхен', pl: 'Monachium' } },
  { id: 'de-hamburg', countryCode: 'DE', name: { ru: 'Гамбург', ua: 'Гамбург', pl: 'Hamburg' } },
  { id: 'de-frankfurt', countryCode: 'DE', name: { ru: 'Франкфурт', ua: 'Франкфурт', pl: 'Frankfurt' } },
  // Spain
  { id: 'es-madrid', countryCode: 'ES', name: { ru: 'Мадрид', ua: 'Мадрид', pl: 'Madryt' } },
  { id: 'es-barcelona', countryCode: 'ES', name: { ru: 'Барселона', ua: 'Барселона', pl: 'Barcelona' } },
  { id: 'es-valencia', countryCode: 'ES', name: { ru: 'Валенсия', ua: 'Валенсія', pl: 'Walencja' } },
  // France
  { id: 'fr-paris', countryCode: 'FR', name: { ru: 'Париж', ua: 'Париж', pl: 'Paryż' } },
  { id: 'fr-lyon', countryCode: 'FR', name: { ru: 'Лион', ua: 'Ліон', pl: 'Lyon' } },
  { id: 'fr-marseille', countryCode: 'FR', name: { ru: 'Марсель', ua: 'Марсель', pl: 'Marsylia' } },
];

export const DEFAULT_CITIES: City[] = [
  ...DEFAULT_POLISH_CITIES,
  ...DEFAULT_EUROPEAN_EXTRA_CITIES,
];

export function ensureEuropeanCities(cities: City[]): City[] {
  const validCodes = new Set<string>(EUROPEAN_COUNTRIES.map((c) => c.code));
  // Strip deprecated Norway cities so they don't clutter dropdowns or tabs
  const normalized = cities
    .filter((c) => !c.countryCode || validCodes.has(c.countryCode))
    .map((c) => ({
      ...c,
      countryCode: (c.countryCode && validCodes.has(c.countryCode) ? c.countryCode : 'PL') as CountryCode,
    }));

  const existingIds = new Set(normalized.map((c) => c.id));
  const result: City[] = [...normalized];

  const hasNonPolish = result.some((c) => c.countryCode && c.countryCode !== 'PL');
  if (!hasNonPolish) {
    for (const extra of DEFAULT_EUROPEAN_EXTRA_CITIES) {
      if (!existingIds.has(extra.id) && result.length < 120) {
        result.push(extra);
        existingIds.add(extra.id);
      }
    }
    return result;
  }

  // Always ensure core Czechia, Lithuania, and Belgium hub cities are present for existing databases
  const hasCz = result.some((c) => c.countryCode === 'CZ');
  const hasLt = result.some((c) => c.countryCode === 'LT');
  const hasBe = result.some((c) => c.countryCode === 'BE');
  for (const extra of DEFAULT_CZECH_LITHUANIA_CITIES) {
    if (extra.countryCode === 'CZ' && hasCz) continue;
    if (extra.countryCode === 'LT' && hasLt) continue;
    if (extra.countryCode === 'BE' && hasBe) continue;
    if (!existingIds.has(extra.id) && result.length < 120) {
      result.push(extra);
      existingIds.add(extra.id);
    }
  }
  return result;
}

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'warehouse', name: { ru: 'Склад и логистика', ua: 'Склад і логістика', pl: 'Magazyn i logistyka' } },
  { id: 'drivers', name: { ru: 'Водители', ua: 'Водії', pl: 'Kierowcy' } },
  { id: 'cleaning', name: { ru: 'Уборка и отели', ua: 'Прибирання та готелі', pl: 'Sprzątanie i hotele' } },
  { id: 'production', name: { ru: 'Производство', ua: 'Виробництво', pl: 'Produkcja' } },
  { id: 'construction', name: { ru: 'Строительство', ua: 'Будівництво', pl: 'Budownictwo' } },
  { id: 'horeca', name: { ru: 'Гастрономия и сервис', ua: 'Гастрономія та сервіс', pl: 'Gastronomia i obsługa' } },
];

export const DEFAULT_CONTACTS: AgencyContacts = {
  phone: '+48 451 641 095',
  telegram: '+38 097 508 90 11',
  whatsapp: '+38 097 508 90 11',
  viber: '+48 451 641 095',
  workingHours: {
    ru: 'Пн–Сб: 08:00–20:00',
    ua: 'Пн–Сб: 08:00–20:00',
    pl: 'Pon–Sob: 08:00–20:00',
  },
};

export function createSeedDatabase(): AppDatabase {
  const now = new Date();
  const todayIso = now.toISOString();
  const yesterdayIso = new Date(now.getTime() - 86400000).toISOString();
  const threeDaysAgoIso = new Date(now.getTime() - 3 * 86400000).toISOString();
  const weekAgoIso = new Date(now.getTime() - 7 * 86400000).toISOString();

  const vacancies: Vacancy[] = [
    {
      id: 'vac-warehouse-warsaw',
      title: {
        ru: 'Работник склада брендовой одежды (E-commerce)',
        ua: 'Працівник складу брендового одягу (E-commerce)',
        pl: 'Pracownik magazynu odzieżowego (E-commerce)',
      },
      cityId: 'warszawa',
      categoryId: 'warehouse',
      salary: {
        ru: '28–31 зл/час нетто',
        ua: '28–31 зл/год нетто',
        pl: '28–31 zł/h netto',
      },
      tags: ['housing', 'noExperience', 'forMen', 'forWomen', 'forCouples', 'urgent'],
      shortDescription: {
        ru: 'Комплектация интернет-заказов со сканером, упаковка и маркировка. Чистый тёплый склад, бесплатный транспорт от жилья.',
        ua: 'Комплектація інтернет-замовлень зі сканером, пакування та маркування. Чистий теплий склад, безкоштовний доїзд від житла.',
        pl: 'Kompletacja zamówień internetowych ze skanerem, pakowanie i etykietowanie. Nowoczesny magazyn, bezpłatny dojazd.',
      },
      fullDescription: {
        ru: 'Обязанности:\n• Сбор и сканирование заказов одежды и аксессуаров\n• Проверка качества и аккуратная упаковка посылок\n• Поддержание порядка на рабочем месте\n\nУсловия:\n• График: 2 смены по 10–12 часов, 5–6 дней в неделю (220–260 ч/мес)\n• Комфортное жильё с комнатами для пар (2–3 человека в комнате)\n• Бесплатный рабочий автобус до склада\n• Договор Umowa zlecenie, выплаты до 15 числа + авансы после 7 смен',
        ua: 'Обов’язки:\n• Збір та сканування замовлень одягу та аксесуарів\n• Перевірка якості та акуратне пакування посилок\n• Підтримання порядку на робочому місці\n\nУмови:\n• Графік: 2 зміни по 10–12 годин, 5–6 днів на тиждень (220–260 год/міс)\n• Комфортне житло з кімнатами для пар (2–3 особи в кімнаті)\n• Безкоштовний робочий автобус до складу\n• Договір Umowa zlecenie, виплати до 15 числа + аванси після 7 змін',
        pl: 'Obowiązki:\n• Kompletacja i skanowanie zamówień odzieży i akcesoriów\n• Kontrola jakości oraz staranne pakowanie paczek\n• Dbanie o porządek na stanowisku pracy\n\nWarunki:\n• Grafik: 2 zmiany po 10–12 godzin, 5–6 dni w tygodniu (220–260 h/mies.)\n• Komfortowe zakwaterowanie z pokojami dla par\n• Bezpłatny autobus pracowniczy\n• Umowa zlecenie, terminowe wypłaty + zaliczki po pierwszym tygodniu',
      },
      status: 'active',
      createdAt: yesterdayIso,
    },
    {
      id: 'vac-driver-poznan',
      title: {
        ru: 'Водитель категории C+E (Польша / Германия)',
        ua: 'Водій категорії C+E (Польща / Німеччина)',
        pl: 'Kierowca kat. C+E (Polska / Niemcy)',
      },
      cityId: 'poznan',
      categoryId: 'drivers',
      salary: {
        ru: '9 500–11 500 зл/мес нетто',
        ua: '9 500–11 500 зл/міс нетто',
        pl: '9 500–11 500 zł/mies. netto',
      },
      tags: ['housing', 'forMen', 'urgent'],
      shortDescription: {
        ru: 'Современный автопарк Euro 6 (штора/рефрижератор). Работа в системе 2/1 или 3/1, база в Познани, полная поддержка диспетчера.',
        ua: 'Сучасний автопарк Euro 6 (штора/рефрижератор). Робота у системі 2/1 або 3/1, база в Познані, підтримка диспетчера.',
        pl: 'Nowoczesna flota Euro 6 (firanka/chłodnia). System 2/1 lub 3/1, baza w Poznaniu, pełne wsparcie dyspozytora.',
      },
      fullDescription: {
        ru: 'Требования:\n• Водительские права C+E, Код 95, карта тахографа\n• Опыт вождения по ЕС от 6 месяцев\n• Базовый польский или английский для работы с документами CMR\n\nМы предлагаем:\n• Закреплённый тягач Mercedes Actros / DAF XF (не старше 3 лет)\n• Официальный договор Umowa o pracę + суточные без задержек\n• Помогаем с оформлением карты побыту и продлением Код 95\n• Гостиница на базе в Познани в выходные дни',
        ua: 'Вимоги:\n• Водійські права C+E, Код 95, карта тахографа\n• Досвід водіння по ЄС від 6 місяців\n• Базова польська або англійська для роботи з документами CMR\n\nМи пропонуємо:\n• Закріплений тягач Mercedes Actros / DAF XF (до 3 років)\n• Офіційний договір Umowa o pracę + добові без затримок\n• Допомагаємо з оформленням карти побиту та продовженням Код 95\n• Готель на базі в Познані у вихідні дні',
        pl: 'Wymagania:\n• Prawo jazdy kat. C+E, Kod 95, karta kierowcy\n• Doświadczenie w trasach międzynarodowych min. 6 miesięcy\n• Podstawowa znajomość języka polskiego lub angielskiego\n\nOferujemy:\n• Przypisany ciągnik Mercedes Actros / DAF XF (do 3 lat)\n• Umowa o pracę, terminowe wynagrodzenie\n• Pomoc w legalizacji pobytu i przedłużeniu dokumentów\n• Zaplecze socjalne i nocleg na bazie w Poznaniu',
      },
      status: 'active',
      createdAt: yesterdayIso,
    },
    {
      id: 'vac-cleaning-krakow',
      title: {
        ru: 'Горничная в бутик-отель 4* (Центр Кракова)',
        ua: 'Покоївка в бутик-готель 4* (Центр Кракова)',
        pl: 'Pokojowa w hotelu butikowym 4* (Centrum Krakowa)',
      },
      cityId: 'krakow',
      categoryId: 'cleaning',
      salary: {
        ru: '27–29 зл/час нетто + премии',
        ua: '27–29 зл/год нетто + премії',
        pl: '27–29 zł/h netto + premie',
      },
      tags: ['housing', 'noExperience', 'forWomen'],
      shortDescription: {
        ru: 'Уборка гостиничных номеров в утреннюю смену (08:00–16:00). Предоставляем форму, питание на смене и помощь с санкнижкой.',
        ua: 'Прибирання готельних номерів у ранкову зміну (08:00–16:00). Надаємо форму, харчування на зміні та допомогу із санкнижкою.',
        pl: 'Sprzątanie pokoi hotelowych na zmianie porannej (08:00–16:00). Zapewniamy odzież roboczą, posiłek pracowniczy oraz wsparcie.',
      },
      fullDescription: {
        ru: 'Обязанности:\n• Ежедневная и генеральная уборка номеров по стандартам отеля\n• Смена постельного белья и пополнение косметических наборов\n\nУсловия:\n• Удобный дневной график: 08:00–16:00 (или до 18:00 по желанию)\n• Бесплатный обед в ресторане для персонала\n• Проживание в хостеле в 15 минутах трамваем от Старого города\n• Дружный коллектив и поддержка координатора',
        ua: 'Обов’язки:\n• Щоденне та генеральне прибирання номерів за стандартами готелю\n• Заміна постільної білизни та поповнення косметичних наборів\n\nУмови:\n• Зручний денний графік: 08:00–16:00 (або до 18:00 за бажанням)\n• Безкоштовний обід у ресторані для персоналу\n• Проживання у хостелі за 15 хвилин трамваєм від Старого міста\n• Дружній колектив та підтримка координатора',
        pl: 'Obowiązki:\n• Codzienne sprzątanie pokoi według standardów hotelu 4*\n• Wymiana pościeli oraz uzupełnianie zestawów kosmetycznych\n\nWarunki:\n• Stały grafik dzienny: 08:00–16:00 (możliwość nadgodzin)\n• Bezpłatny obiad pracowniczy na zmianie\n• Zakwaterowanie 15 minut tramwajem od Starego Miasta\n• Przyjazny zespół i opieka koordynatora',
      },
      status: 'active',
      createdAt: threeDaysAgoIso,
    },
    {
      id: 'vac-production-wroclaw',
      title: {
        ru: 'Оператор линии на производстве автоэлектроники',
        ua: 'Оператор лінії на виробництві автоелектроніки',
        pl: 'Operator linii produkcji elektroniki samochodowej',
      },
      cityId: 'wroclaw',
      categoryId: 'production',
      salary: {
        ru: '29–33 зл/час нетто',
        ua: '29–33 зл/год нетто',
        pl: '29–33 zł/h netto',
      },
      tags: ['housing', 'noExperience', 'forMen', 'forWomen', 'forCouples'],
      shortDescription: {
        ru: 'Сборка и контроль качества электронных модулей на современном чистом заводе. Подходит для женщин, мужчин и семейных пар.',
        ua: 'Збірка та контроль якості електронних модулів на сучасному чистому заводі. Підходить для жінок, чоловіків та сімейних пар.',
        pl: 'Montaż i kontrola jakości modułów elektronicznych w nowoczesnym zakładzie. Praca dla kobiet, mężczyzn i par.',
      },
      fullDescription: {
        ru: 'Описание работы:\n• Простая сборка мелких электронных компонентов и тестирование на стенде\n• Работа сидя/стоя без тяжелых физических нагрузок\n• Полное оплачиваемое обучение в первые 3 дня\n\nУсловия:\n• Доплаты за ночные смены +20% и премии за посещаемость до 600 зл\n• Проживание в комфортных квартирах (для пар — отдельная комната)\n• Бесплатная спецодежда и медосмотр',
        ua: 'Опис роботи:\n• Проста збірка дрібних електронних компонентів та тестування на стенді\n• Робота сидячи/стоячи без важких фізичних навантажень\n• Повне оплачуване навчання в перші 3 дні\n\nУмови:\n• Доплати за нічні зміни +20% та премії за відвідуваність до 600 зл\n• Проживання у комфортних квартирах (для пар — окрема кімната)\n• Безкоштовний спецодяг та медогляд',
        pl: 'Opis stanowiska:\n• Montaż lekkich komponentów elektronicznych oraz kontrola jakości\n• Praca bez dźwigania, w czystej i klimatyzowanej hali\n• Płatne szkolenie wdrożeniowe\n\nWarunki:\n• Dodatki za zmiany nocne +20% oraz premia frekwencyjna do 600 zł\n• Zakwaterowanie w mieszkaniach (osobne pokoje dla par)\n• Bezpłatne badania lekarskie i odzież robocza',
      },
      status: 'active',
      createdAt: threeDaysAgoIso,
    },
    {
      id: 'vac-forklift-gdansk',
      title: {
        ru: 'Водитель погрузчика UDT (Портовый логистический центр)',
        ua: 'Водій навантажувача UDT (Портовий логістичний центр)',
        pl: 'Operator wózka widłowego UDT (Centrum logistyczne)',
      },
      cityId: 'gdansk',
      categoryId: 'warehouse',
      salary: {
        ru: '32–36 зл/час нетто',
        ua: '32–36 зл/год нетто',
        pl: '32–36 zł/h netto',
      },
      tags: ['housing', 'forMen', 'urgent'],
      shortDescription: {
        ru: 'Разгрузка и размещение паллет на высотном складе (Reach Truck). Требуются права UDT, помогаем с их продлением.',
        ua: 'Розвантаження та розміщення палет на висотному складі (Reach Truck). Потрібні права UDT, допомагаємо з продовженням.',
        pl: 'Rozładunek i odkładanie palet w magazynie wysokiego składowania (Reach Truck). Wymagane uprawnienia UDT.',
      },
      fullDescription: {
        ru: 'Обязанности:\n• Перемещение паллет с помощью погрузчика высокого складирования\n• Работа с терминалом WMS\n\nУсловия:\n• Ставка от 32 зл/час нетто на старте, после испытательного срока — 35–36 зл/час\n• Работа в Гданьске рядом с транспортной развязкой\n• Жильё в 10 минутах от работы, 2 человека в комнате\n• Оформление карты побыту за счёт агентства',
        ua: 'Обов’язки:\n• Переміщення палет за допомогою навантажувача високого складування\n• Робота з терміналом WMS\n\nУмови:\n• Ставка від 32 зл/год нетто на старті, після випробувального терміну — 35–36 зл/год\n• Робота в Гданську поруч із транспортною розв’язкою\n• Житло за 10 хвилин від роботи, 2 особи в кімнаті\n• Оформлення карти побиту за рахунок агентства',
        pl: 'Obowiązki:\n• Transport i składowanie palet wózkiem wysokiego składowania\n• Obsługa terminala magazynowego WMS\n\nWarunki:\n• Stawka od 32 zł/h netto na start, po okresie próbnym 35–36 zł/h\n• Nowoczesne centrum w Gdańsku\n• Zakwaterowanie 10 minut od pracy, pokoje 2-osobowe\n• Bezpłatna pomoc w uzyskaniu karty pobytu',
      },
      status: 'active',
      createdAt: weekAgoIso,
    },
    {
      id: 'vac-construction-katowice',
      title: {
        ru: 'Монтажник внутренних отделочных работ (Гипсокартон / Шпаклёвка)',
        ua: 'Монтажник внутрішніх оздоблювальних робіт (Гіпсокартон / Шпаклівка)',
        pl: 'Monter zabudowy wnętrz (Gips-karton / Szpachlowanie)',
      },
      cityId: 'katowice',
      categoryId: 'construction',
      salary: {
        ru: '34–40 зл/час нетто',
        ua: '34–40 зл/год нетто',
        pl: '34–40 zł/h netto',
      },
      tags: ['housing', 'forMen'],
      shortDescription: {
        ru: 'Внутренняя отделка новых жилых комплексов в Катовице и Силезии. Предоставляем весь инструмент, транспорт и жильё.',
        ua: 'Внутрішнє оздоблення нових житлових комплексів у Катовіце та Сілезії. Надаємо весь інструмент, транспорт і житло.',
        pl: 'Wykończenie wnętrz w nowych apartamentowcach w Katowicach i na Śląsku. Zapewniamy narzędzia, auto służbowe i nocleg.',
      },
      fullDescription: {
        ru: 'Обязанности:\n• Монтаж перегородок из гипсокартона, шпаклёвка и покраска\n• Чтение простых строительных чертежей приветствуется\n\nУсловия:\n• Стабильные объекты круглый год в помещении\n• Служебный микроавтобус для бригады (права кат. B будут плюсом)\n• Проживание в частном доме с оборудованной кухней\n• Еженедельные авансы и прозрачный расчёт по часам',
        ua: 'Обов’язки:\n• Монтаж перегородок із гіпсокартону, шпаклівка та фарбування\n• Читання простих будівельних креслень вітається\n\nУмови:\n• Стабільні об’єкти цілий рік у приміщенні\n• Службовий мікроавтобус для бригади (права кат. B будуть плюсом)\n• Проживання у приватному будинку з обладнаною кухнею\n• Щотижневі аванси та прозорий розрахунок по годинах',
        pl: 'Obowiązki:\n• Montaż ścianek gipsowo-kartonowych, szpachlowanie i malowanie\n• Mile widziana znajomość rysunku technicznego\n\nWarunki:\n• Stałe zlecenia przez cały rok wewnątrz budynków\n• Samochód służbowy dla brygady (prawo jazdy kat. B mile widziane)\n• Zakwaterowanie w domu pracowniczym z pełnym wyposażeniem\n• Cotygodniowe zaliczki i jasny system rozliczeń',
      },
      status: 'active',
      createdAt: weekAgoIso,
    },
  ];

  const candidates: Candidate[] = [
    {
      id: 'cand-1',
      createdAt: weekAgoIso,
      vacancyId: 'vac-driver-poznan',
      vacancyTitleSnapshot: 'Водитель категории C+E (Польша / Германия)',
      fullName: 'Олег Марченко',
      phone: '+48 512 440 891',
      messengers: { telegram: true, whatsapp: true, viber: true },
      telegramUsername: '@oleg_marchenko_pl',
      age: 38,
      currentCity: 'Познань',
      categoryId: 'drivers',
      customSphere: '',
      experience: '4 года на тягаче C+E по маршрутам Польша — Германия — Нидерланды, штора и рефрижератор, есть Код 95.',
      documentStatus: 'work_visa',
      polishLevel: 'conversational',
      sanepid: 'no',
      hasDriverLicense: true,
      driverCategories: ['B', 'C', 'C+E'],
      hasOwnCar: true,
      needsHousing: false,
      comment: 'Работает в системе 2/1, отличный водитель.',
      rodoAccepted: true,
      status: 'employed',
      recruiterNotes: 'Трудоустроен с прошлого месяца. Срочно подать документы на карту побыту до окончания визы!',
      documentExpiryDate: addDaysToIso(5),
      documentExpiryType: 'work_visa',
      nextCallDate: addDaysToIso(1),
      contactLogs: [
        {
          id: 'log-101',
          date: threeDaysAgoIso,
          channel: 'telegram',
          text: 'Отправили список документов для подачи на карту побыту, обещал прислать сканы завтра.',
        },
        {
          id: 'log-102',
          date: weekAgoIso,
          channel: 'phone',
          text: 'Подписал Umowa o pracę и вышел в первый рейс Познань — Гамбург.',
        },
      ],
    },
    {
      id: 'cand-2',
      createdAt: threeDaysAgoIso,
      vacancyId: 'vac-production-wroclaw',
      vacancyTitleSnapshot: 'Оператор линии на производстве автоэлектроники',
      fullName: 'Ірина Ткачук',
      phone: '+48 698 214 530',
      messengers: { telegram: true, whatsapp: true, viber: false },
      telegramUsername: '@iryna_tkachuk',
      age: 29,
      currentCity: 'Вроцлав',
      categoryId: 'production',
      customSphere: '',
      experience: '1,5 года оператор контроля качества на заводе кабельных жгутов под Вроцлавом, аккуратная и внимательная.',
      documentStatus: 'karta_pobytu',
      polishLevel: 'basic',
      sanepid: 'has',
      hasDriverLicense: true,
      driverCategories: ['B'],
      hasOwnCar: false,
      needsHousing: true,
      comment: 'Вышла на объект вместе с мужем.',
      rodoAccepted: true,
      status: 'employed',
      recruiterNotes: 'Хорошие отзывы от бригадира. Напомнить о продлении карты побыту и подготовить załącznik nr 1.',
      documentExpiryDate: addDaysToIso(17),
      documentExpiryType: 'karta_pobytu',
      nextCallDate: addDaysToIso(3),
      contactLogs: [
        {
          id: 'log-201',
          date: yesterdayIso,
          channel: 'whatsapp',
          text: 'Уточнили дату подачи в ужонд во Вроцлаве, готовим пакет документов.',
        },
      ],
    },
    {
      id: 'cand-3',
      createdAt: todayIso,
      vacancyId: 'vac-warehouse-warsaw',
      vacancyTitleSnapshot: 'Работник склада брендовой одежды (E-commerce)',
      fullName: 'Дмитрий Савченко',
      phone: '+48 731 908 215',
      messengers: { telegram: true, whatsapp: false, viber: true },
      telegramUsername: '@dima_sav_wwa',
      age: 26,
      currentCity: 'Варшава',
      categoryId: 'warehouse',
      customSphere: '',
      experience: 'Работал 8 месяцев комплектовщиком на складе продуктов со сканером, также умею работать с электророхлей.',
      documentStatus: 'pesel_ukr',
      polishLevel: 'basic',
      sanepid: 'willing',
      hasDriverLicense: true,
      driverCategories: ['B', 'UDT'],
      hasOwnCar: false,
      needsHousing: true,
      comment: 'Готов выйти на работу уже в понедельник, ищу от 220 часов в месяц.',
      rodoAccepted: true,
      status: 'new',
      recruiterNotes: 'Свежая заявка сегодня — перезвонить до 15:00, есть UDT, можно предложить также склад в Гданьске.',
      documentExpiryDate: '',
      documentExpiryType: 'pesel_ukr',
      nextCallDate: addDaysToIso(0),
      contactLogs: [],
    },
    {
      id: 'cand-4',
      createdAt: todayIso,
      vacancyId: 'vac-cleaning-krakow',
      vacancyTitleSnapshot: 'Горничная в бутик-отель 4* (Центр Кракова)',
      fullName: 'Наталія Бондар',
      phone: '+48 574 662 109',
      messengers: { telegram: false, whatsapp: true, viber: true },
      telegramUsername: '',
      age: 42,
      currentCity: 'Краков',
      categoryId: 'cleaning',
      customSphere: '',
      experience: '3 года горничной в отелях Кракова и Закопане, есть действующая książeczka sanepidowska.',
      documentStatus: 'pesel_ukr',
      polishLevel: 'conversational',
      sanepid: 'has',
      hasDriverLicense: false,
      driverCategories: [],
      hasOwnCar: false,
      needsHousing: false,
      comment: 'Интересует только дневная смена с 8:00, живу в районе Подгуже.',
      rodoAccepted: true,
      status: 'in_progress',
      recruiterNotes: 'Отправили данные менеджеру отеля, согласовываем пробный день в четверг.',
      documentExpiryDate: '',
      documentExpiryType: 'pesel_ukr',
      nextCallDate: addDaysToIso(2),
      contactLogs: [
        {
          id: 'log-401',
          date: todayIso,
          channel: 'viber',
          text: 'Провели первичную консультацию, подтвердила наличие санкнижки и готовность к утренней смене.',
        },
      ],
    },
    {
      id: 'cand-5',
      createdAt: yesterdayIso,
      vacancyId: null,
      vacancyTitleSnapshot: '',
      fullName: 'Максим Кравчук',
      phone: '+48 601 384 720',
      messengers: { telegram: true, whatsapp: true, viber: false },
      telegramUsername: '@maks_kravchuk',
      age: 34,
      currentCity: 'Катовице',
      categoryId: 'construction',
      customSphere: '',
      experience: '6 лет в отделке интерьеров: гипсокартон, шпаклёвка, покраска, укладка ламината. Есть права кат. B.',
      documentStatus: 'biometrics',
      polishLevel: 'basic',
      sanepid: 'no',
      hasDriverLicense: true,
      driverCategories: ['B'],
      hasOwnCar: true,
      needsHousing: true,
      comment: 'Ищу стабильную бригаду в Катовице или Вроцлаве, готов приступить через неделю.',
      rodoAccepted: true,
      status: 'reserve',
      recruiterNotes: 'Сильный специалист, свой автомобиль. Биометрия заканчивается через 24 дня — нужно заранее подать на карту.',
      documentExpiryDate: addDaysToIso(24),
      documentExpiryType: 'biometrics',
      nextCallDate: addDaysToIso(4),
      contactLogs: [
        {
          id: 'log-501',
          date: yesterdayIso,
          channel: 'phone',
          text: 'Договорились созвониться в пятницу по объекту в Катовице.',
        },
      ],
    },
  ];

  const adminConfig: AdminConfig = {
    username: 'admin',
    password: 'admin123',
    telegram: {
      botToken: '',
      chatId: '',
      enabled: false,
    },
  };

  return {
    version: 2,
    cities: DEFAULT_CITIES,
    categories: DEFAULT_CATEGORIES,
    contacts: DEFAULT_CONTACTS,
    vacancies,
    candidates,
    adminConfig,
  };
}

class StorageService {
  loadDatabase(): AppDatabase {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seed = createSeedDatabase();
        this.saveDatabase(seed);
        return seed;
      }
      const parsed = JSON.parse(raw) as Partial<AppDatabase>;
      if (!parsed.vacancies || !parsed.candidates || !parsed.cities || !parsed.categories) {
        const seed = createSeedDatabase();
        this.saveDatabase(seed);
        return seed;
      }
      return {
        version: parsed.version ?? 2,
        cities: parsed.cities,
        categories: parsed.categories,
        contacts: parsed.contacts ?? DEFAULT_CONTACTS,
        vacancies: parsed.vacancies,
        candidates: parsed.candidates.map((c) => ({
          ...c,
          vacancyTitleSnapshot: c.vacancyTitleSnapshot ?? '',
          nextCallDate: c.nextCallDate ?? '',
          contactLogs: Array.isArray(c.contactLogs) ? c.contactLogs : [],
        })),
        adminConfig: {
          username: parsed.adminConfig?.username || 'admin',
          password: parsed.adminConfig?.password || 'admin123',
          telegram: {
            botToken: parsed.adminConfig?.telegram?.botToken || '',
            chatId: parsed.adminConfig?.telegram?.chatId || '',
            enabled: Boolean(parsed.adminConfig?.telegram?.enabled),
          },
        },
      };
    } catch {
      const seed = createSeedDatabase();
      this.saveDatabase(seed);
      return seed;
    }
  }

  saveDatabase(db: AppDatabase): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }

  resetToDemo(): AppDatabase {
    const seed = createSeedDatabase();
    this.saveDatabase(seed);
    return seed;
  }

  exportBackupJson(db: AppDatabase): string {
    return JSON.stringify(db, null, 2);
  }

  parseBackupJson(raw: string): AppDatabase | null {
    try {
      const parsed = JSON.parse(raw) as Partial<AppDatabase>;
      if (
        !Array.isArray(parsed.vacancies) ||
        !Array.isArray(parsed.candidates) ||
        !Array.isArray(parsed.cities) ||
        !Array.isArray(parsed.categories)
      ) {
        return null;
      }
      const fallback = createSeedDatabase();
      return {
        version: parsed.version ?? 2,
        cities: parsed.cities,
        categories: parsed.categories,
        contacts: parsed.contacts ?? fallback.contacts,
        vacancies: parsed.vacancies,
        candidates: parsed.candidates.map((c) => ({
          ...c,
          vacancyTitleSnapshot: c.vacancyTitleSnapshot ?? '',
          nextCallDate: c.nextCallDate ?? '',
          contactLogs: Array.isArray(c.contactLogs) ? c.contactLogs : [],
        })),
        adminConfig: parsed.adminConfig ?? fallback.adminConfig,
      };
    } catch {
      return null;
    }
  }

  exportCandidatesCsv(
    candidates: Candidate[],
    categories: Category[],
    lang: Language
  ): string {
    const dict = translations[lang];
    const escapeCell = (val: string | number | boolean | null | undefined) => {
      const str = String(val ?? '').replace(/\r?\n/g, ' ');
      return `"${str.replace(/"/g, '""')}"`;
    };

    const headers = [
      'ID',
      dict.admin.candidatesTab.submittedAt,
      dict.form.fullName,
      dict.form.phone,
      'Telegram',
      dict.form.age,
      dict.form.currentCity,
      dict.form.sphere,
      dict.admin.candidatesTab.appliedFor,
      dict.form.documentStatus,
      dict.admin.candidatesTab.docExpiryType,
      dict.admin.candidatesTab.docExpiryDate,
      dict.admin.candidatesTab.nextCallDate,
      dict.form.polishLevel,
      dict.form.sanepid,
      dict.form.hasDriverLicense,
      dict.form.hasOwnCar,
      dict.form.needsHousing,
      'Status CRM',
      dict.form.experience,
      dict.form.comment,
      dict.admin.candidatesTab.recruiterNotes,
    ];

    const rows = candidates.map((c) => {
      const cat = categories.find((item) => item.id === c.categoryId);
      const sphere = c.customSphere || (cat ? pickLocalized(cat.name, lang) : '');
      const drivers = c.hasDriverLicense
        ? c.driverCategories.join(', ') || dict.form.yes
        : dict.form.no;
      return [
        c.id,
        c.createdAt.slice(0, 10),
        c.fullName,
        c.phone,
        c.telegramUsername,
        c.age ?? '',
        c.currentCity,
        sphere,
        c.vacancyTitleSnapshot || dict.admin.candidatesTab.generalBase,
        dict.documentStatuses[c.documentStatus],
        c.documentExpiryDate ? dict.documentExpiryTypes[c.documentExpiryType] : '',
        c.documentExpiryDate || '',
        c.nextCallDate || '',
        dict.polishLevels[c.polishLevel],
        dict.sanepidStatuses[c.sanepid],
        drivers,
        c.hasOwnCar ? dict.form.yes : dict.form.no,
        c.needsHousing ? dict.form.yes : dict.form.no,
        dict.candidateStatuses[c.status],
        c.experience,
        c.comment,
        c.recruiterNotes,
      ]
        .map(escapeCell)
        .join(';');
    });

    return `\uFEFF${headers.map(escapeCell).join(';')}\n${rows.join('\n')}`;
  }
}

export const storageService = new StorageService();
