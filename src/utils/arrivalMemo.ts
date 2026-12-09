import { Language } from '../types';

export interface ArrivalMemoSection {
  icon: string;
  title: string;
  items: string[];
}

export function getArrivalMemoSections(lang: Language): ArrivalMemoSection[] {
  if (lang === 'ua') {
    return [
      {
        icon: '🎒',
        title: 'Одяг та особисті речі',
        items: [
          'Зручний одяг для роботи та перевзування (спецвзуття зазвичай видає завод, але змінний одяг потрібен відразу).',
          'Тепла кофта/жилетка, якщо цех прохолодний або нічні зміни.',
          'Постільна білизна (зазвичай видають, але особистий рушник, капці та базовий посуд краще взяти з собою).',
        ],
      },
      {
        icon: '💶',
        title: 'Бюджет на перший тиждень та аванс',
        items: [
          'Візьміть 250–400 зл на харчування та транспорт на перші 7–10 днів.',
          'Більшість агентств видають перший аванс (200–300 зл) після 5–7 відпрацьованих змін.',
          'Бажано мати банківську картку або польський рахунок (координатор допоможе оформити на місці).',
        ],
      },
      {
        icon: '🏠',
        title: 'Заселення та координатор',
        items: [
          'За 1 день до виїзду підтвердьте час прибуття, щоб координатор зустрів вас і закріпив кімнату.',
          'Майте заряджений телефон, павербанк та інтернет у роумінгу або стартовий пакет (Orange / Play / Lyca).',
          'Зберігайте оригінали документів (паспорт, PESEL/карта, медичні довідки) при собі в окремій папці.',
        ],
      },
      {
        icon: '💊',
        title: 'Аптечка та дрібниці',
        items: [
          'Звичайна особиста аптечка (знеболювальне, пластирі, ліки, які ви приймаєте постійно).',
          'Термос або ланч-бокс для обідів на зміну та невеликий замок на шафку.',
        ],
      },
    ];
  }

  if (lang === 'pl') {
    return [
      {
        icon: '🎒',
        title: 'Odzież i rzeczy osobiste',
        items: [
          'Wygodne ubrania na zmianę (obuwie robocze zazwyczaj zapewnia zakład, ale warto mieć własną odzież na pierwsze dni).',
          'Ciepła bluza lub kamizelka, jeśli praca odbywa się w chłodniejszej hali lub na nocnych zmianach.',
          'Ręcznik, klapki pod prysznic oraz podstawowe naczynia (kubek, sztućce) na start.',
        ],
      },
      {
        icon: '💶',
        title: 'Budżet na pierwszy tydzień i zaliczka',
        items: [
          'Warto mieć 250–400 zł na wyżywienie i dojazdy na pierwsze 7–10 dni.',
          'Większość agencji umożliwia pierwszą zaliczkę (200–300 zł) po 5–7 przepracowanych zmianach.',
          'Karta płatnicza lub polskie konto bankowe (koordynator pomoże założyć konto po przyjeździe).',
        ],
      },
      {
        icon: '🏠',
        title: 'Przyjazd i kontakt z koordynatorem',
        items: [
          'Dzień przed wyjazdem potwierdź godzinę przyjazdu, aby koordynator odebrał Cię i przygotował pokój.',
          'Naładowany telefon, powerbank oraz dostęp do internetu / polska karta SIM.',
          'Oryginały dokumentów (paszport, PESEL/karta pobytu, badania) trzymaj w osobnej teczce.',
        ],
      },
      {
        icon: '💊',
        title: 'Apteczka i przydatne drobiazgi',
        items: [
          'Podstawowe leki osobiste, plastry i środki przeciwbólowe.',
          'Pojemnik na jedzenie (lunchbox) lub termos na przerwę w pracy.',
        ],
      },
    ];
  }

  return [
    {
      icon: '🎒',
      title: 'Одежда и личные вещи',
      items: [
        'Удобная сменная одежда (спецобувь обычно выдаёт завод, но сменная одежда нужна с первого дня).',
        'Тёплая кофта или жилетка, если цех прохладный или планируются ночные смены.',
        'Полотенце, тапочки для душа и базовый набор посуды (кружка, ложка/вилка) на первое время.',
      ],
    },
    {
      icon: '💶',
      title: 'Бюджет на первую неделю и аванс',
      items: [
        'Возьмите 250–400 зл на питание и проезд на первые 7–10 дней.',
        'Большинство агентств выдают первый аванс (200–300 зл) после 5–7 отработанных смен.',
        'Банковская карта или польский счёт (координатор поможет открыть на месте после заселения).',
      ],
    },
    {
      icon: '🏠',
      title: 'Заселение и связь с координатором',
      items: [
        'За 1 день до выезда подтвердите время прибытия, чтобы координатор встретил вас и закрепил комнату.',
        'Заряженный телефон, пауэрбанк и интернет в роуминге или польская SIM-карта (Play / Orange / Lyca).',
        'Оригиналы документов (паспорт, PESEL/карта, санкнижка) держите при себе в отдельной папке.',
      ],
    },
    {
      icon: '💊',
      title: 'Аптечка и полезные мелочи',
      items: [
        'Базовая личная аптечка (обезболивающее, пластыри, постоянные лекарства).',
        'Ланч-бокс или термос для обедов на смене и небольшой замочек на шкафчик.',
      ],
    },
  ];
}

export function buildArrivalMemoText(lang: Language): string {
  const header =
    lang === 'ua'
      ? '🧳 Памʼятка перед заїздом — що взяти з собою (Help Work)'
      : lang === 'pl'
        ? '🧳 Poradnik przed przyjazdem — co zabrać ze sobą (Help Work)'
        : '🧳 Памятка перед заездом — что взять с собой (Help Work)';

  const sections = getArrivalMemoSections(lang);
  const body = sections
    .map((sec) => `${sec.icon} ${sec.title}:\n${sec.items.map((item) => `• ${item}`).join('\n')}`)
    .join('\n\n');

  return `${header}\n\n${body}`;
}
