import readXlsxFile, { readSheet } from 'read-excel-file/browser';
import {
  Category,
  CitizenshipCode,
  City,
  CountryCode,
  DriverCategory,
  Vacancy,
  VacancyPolishRequirement,
  VacancyShiftType,
  VacancyStatus,
  VacancyTag,
  VacancyTemperatureType,
  VacancyWorkHours,
} from '../types';

export interface SpreadsheetSheet {
  name: string;
  matrix: string[][];
  detectedCountry: CountryCode | null;
}

export interface ParsedImportedVacancy {
  rowKey: string;
  sourceRowId: string;
  rawTitle: string;
  rawCity: string;
  rawCompany: string;
  rawB2B: string;
  rawActual: string;
  isActual: boolean;
  isUrgent: boolean;
  isDuplicate: boolean;
  countryCode: CountryCode;
  resolvedCityLabel: string;
  suggestedNewCity?: City;
  vacancy: Vacancy;
  privateNote: {
    factoryName: string;
    agencyName?: string;
    note: string;
    maxAgeLimit: number | null;
  };
}

// Major European hub cities (Poland, Czechia, Lithuania, Germany, Spain, France)
interface CityHubDef {
  id: string;
  countryCode: CountryCode;
  city: City;
  keywords: string[];
}

const POLISH_HUBS: CityHubDef[] = [
  {
    id: 'warszawa',
    countryCode: 'PL',
    city: { id: 'warszawa', countryCode: 'PL', name: { ru: 'Варшава', ua: 'Варшава', pl: 'Warszawa' } },
    keywords: ['варшав', 'warszaw', 'легионов', 'legionow', 'вышкув', 'wyszk', 'карчев', 'karczew', 'отрембус', 'otrębus', 'орембус', 'кобыльк', 'kobyłk', 'духниц', 'duchnic', 'чемне', 'ciemne', 'радзымин', 'radzymin', 'натолин', 'natolin', 'насьельск', 'nasielsk', 'косево', 'kosewo', 'мшчонов', 'mszczon', 'жабья', 'żabia', 'здуново', 'zdunowo', 'модлин', 'modlin', 'закром', 'закроч', 'zakrocz', 'радзейовиц', 'radziejowic', 'вильга', 'wilga', 'рава-мазовец', 'скерневиц', 'соколув', 'мазовецк', 'гродзиск', 'grodzisk', 'прушкув', 'pruszków', 'pruszkow'],
  },
  {
    id: 'gdansk',
    countryCode: 'PL',
    city: { id: 'gdansk', countryCode: 'PL', name: { ru: 'Гданьск', ua: 'Гданськ', pl: 'Gdańsk' } },
    keywords: ['гданьск', 'gdańsk', 'gdansk', 'гдыня', 'гдыни', 'gdyni', 'нестепов', 'niestępow', 'говидлин', 'gowidlin', 'новый двор гданьск', 'реково', 'реково гурн', 'дзержонжн', 'жуково', 'żukow', 'бендзешин', 'będziszyn', 'прущ', 'pruszcz', 'болшево', 'bolszew', 'непоцоловиц', 'бродница гурн', 'эльблонг', 'орнета', 'ковале', 'kowale'],
  },
  {
    id: 'wroclaw',
    countryCode: 'PL',
    city: { id: 'wroclaw', countryCode: 'PL', name: { ru: 'Вроцлав', ua: 'Вроцлав', pl: 'Wrocław' } },
    keywords: ['вроцлав', 'wrocław', 'wroclaw', 'выкрот', 'болеславц', 'бискупиц', 'прусак', 'канты вроцлав', 'кшижовиц', 'добжиковиц', 'хоцьянов'],
  },
  {
    id: 'katowice',
    countryCode: 'PL',
    city: { id: 'katowice', countryCode: 'PL', name: { ru: 'Катовице', ua: 'Катовіце', pl: 'Katowice' } },
    keywords: ['катовиц', 'катовіц', 'katowic', 'гродкув', 'семьяновиц', 'семяновиц', 'бельско-бял', 'жоры', 'хелмек', 'хожув', 'мястечко-слёнск', 'голишув', 'голешув', 'цешин', 'сосновец', 'sosnowiec'],
  },
  {
    id: 'krakow',
    countryCode: 'PL',
    city: { id: 'krakow', countryCode: 'PL', name: { ru: 'Краков', ua: 'Краків', pl: 'Kraków' } },
    keywords: ['краков', 'краків', 'krakow', 'kraków', 'буковина', 'новы сонч', 'охманув', 'скавина'],
  },
  {
    id: 'lodz',
    countryCode: 'PL',
    city: { id: 'lodz', countryCode: 'PL', name: { ru: 'Лодзь', ua: 'Лодзь', pl: 'Łódź' } },
    keywords: ['лодз', 'łódź', 'lodz', 'згеж', 'zgierz', 'стрыкув', 'stryków', 'чижеминек', 'валовиц', 'серадз', 'колушки', 'прикона', 'вола быковск', 'воля быковск', 'пётркув', 'петркув', 'радомско', 'смолице', 'smolice', 'константынув', 'konstantynów'],
  },
  {
    id: 'poznan',
    countryCode: 'PL',
    city: { id: 'poznan', countryCode: 'PL', name: { ru: 'Познань', ua: 'Познань', pl: 'Poznań' } },
    keywords: ['познан', 'poznań', 'poznan', 'глухово', 'калиш', 'седлец', 'слубиц', 'витница', 'гожув', 'непрушево', 'niepruszewo'],
  },
  {
    id: 'bydgoszcz',
    countryCode: 'PL',
    city: { id: 'bydgoszcz', countryCode: 'PL', name: { ru: 'Быдгощ', ua: 'Бидгощ', pl: 'Bydgoszcz' } },
    keywords: ['быдгощ', 'бидгощ', 'bydgoszcz', 'влоцлавек', 'торунь', 'торун', 'иновроцлав', 'колоджейев', 'вавровиц', 'плоцк'],
  },
  {
    id: 'szczecin',
    countryCode: 'PL',
    city: { id: 'szczecin', countryCode: 'PL', name: { ru: 'Щецин', ua: 'Щецин', pl: 'Szczecin' } },
    keywords: ['щецин', 'szczecin', 'полице', 'пыжиц', 'лобез', 'старгард', 'карлино', 'karlino', 'колобжег', 'kołobrzeg'],
  },
  {
    id: 'rzeszow',
    countryCode: 'PL',
    city: { id: 'rzeszow', countryCode: 'PL', name: { ru: 'Жешув', ua: 'Жешув', pl: 'Rzeszów' } },
    keywords: ['жешув', 'rzeszów', 'rzeszow', 'колбушов', 'сталова-вол'],
  },
  {
    id: 'bialystok',
    countryCode: 'PL',
    city: { id: 'bialystok', countryCode: 'PL', name: { ru: 'Белосток', ua: 'Білосток', pl: 'Białystok' } },
    keywords: ['белосток', 'білосток', 'białystok', 'bialystok', 'сувалки', 'заблудув', 'элк', 'еelk'],
  },
  {
    id: 'zielona-gora',
    countryCode: 'PL',
    city: { id: 'zielona-gora', countryCode: 'PL', name: { ru: 'Зелёна-Гура', ua: 'Зелена-Гура', pl: 'Zielona Góra' } },
    keywords: ['зелёна-гур', 'зелена-гур', 'зелена гур', 'зеленой гур', 'zielona góra', 'полковиц', 'польковиц', 'жары', 'жагань'],
  },
  {
    id: 'opole',
    countryCode: 'PL',
    city: { id: 'opole', countryCode: 'PL', name: { ru: 'Ополе', ua: 'Ополе', pl: 'Opole' } },
    keywords: ['ополе', 'opole', 'добродзень', 'ченстохов'],
  },
  {
    id: 'radom',
    countryCode: 'PL',
    city: { id: 'radom', countryCode: 'PL', name: { ru: 'Радом', ua: 'Радом', pl: 'Radom' } },
    keywords: ['радом', 'radom', 'скаришев'],
  },
  {
    id: 'poland-wide',
    countryCode: 'PL',
    city: { id: 'poland-wide', countryCode: 'PL', name: { ru: 'Вся Польша', ua: 'Уся Польща', pl: 'Cała Polska' } },
    keywords: ['по всей польше', 'вся польша', 'уся польща', 'cała polska'],
  },
];

const CZECH_LITHUANIA_EU_HUBS: CityHubDef[] = [
  // Czechia
  {
    id: 'cz-prague',
    countryCode: 'CZ',
    city: { id: 'cz-prague', countryCode: 'CZ', name: { ru: 'Прага', ua: 'Прага', pl: 'Praga' } },
    keywords: ['прага', 'праге', 'праги', 'prague', 'praha', 'praga', 'кладно', 'kladno', 'бенешов', 'benešov', 'колин', 'kolín', 'колін', 'бероун', 'beroun', 'млада-болеслав', 'млада болеслав', 'mladá boleslav', 'mlada boleslav', 'добровице', 'ричаны', 'říčany', 'есенице', 'гостивице', 'hostivice', 'горомержице', 'унетин', 'брандис', 'челаковице'],
  },
  {
    id: 'cz-brno',
    countryCode: 'CZ',
    city: { id: 'cz-brno', countryCode: 'CZ', name: { ru: 'Брно', ua: 'Брно', pl: 'Brno' } },
    keywords: ['брно', 'brno', 'злин', 'zlín', 'zlin', 'бржецлав', 'břeclav', 'годонин', 'hodonín', 'вышков', 'vyškov', 'бланско', 'blansko', 'злоймо', 'зноймо', 'znojmo', 'иглава', 'йихлава', 'jihlava', 'тршебич', 'třebíč', 'модржице', 'modřice', 'погоржелице', 'курим', 'kuřim', 'угерске-градиште', 'uherské hradiště'],
  },
  {
    id: 'cz-ostrava',
    countryCode: 'CZ',
    city: { id: 'cz-ostrava', countryCode: 'CZ', name: { ru: 'Острава', ua: 'Острава', pl: 'Ostrawa' } },
    keywords: ['острав', 'ostrav', 'ostraw', 'оломоуц', 'olomouc', 'карвина', 'karviná', 'гавиржов', 'havířov', 'фридек', 'frýdek', 'опава', 'opava', 'пршеров', 'přerov', 'простеёв', 'prostějov', 'тршинец', 'třinec', 'новый йичин', 'nový jičín', 'ношовице', 'nošovice', 'мошнов', 'mošnov'],
  },
  {
    id: 'cz-plzen',
    countryCode: 'CZ',
    city: { id: 'cz-plzen', countryCode: 'CZ', name: { ru: 'Пльзень', ua: 'Пльзень', pl: 'Pilzno' } },
    keywords: ['пльзен', 'plzeň', 'plzen', 'pilzno', 'карловы вары', 'карлові вари', 'karlovy vary', 'хеб', 'cheb', 'тахов', 'tachov', 'бор', 'bor u tachova', 'клатовы', 'klatovy', 'рокицаны', 'rokycany', 'ческе-будеёвице', 'ческе будеевице', 'české budějovice', 'ceske budejovice', 'либерец', 'liberec', 'усти-над-лабем', 'ústí nad labem', 'теплице', 'teplice', 'дечин', 'děčín', 'градец-кралове', 'hradec králové', 'пардубице', 'pardubice', 'табор', 'tábor', 'писек', 'písek', 'хомутов', 'chomutov', 'мост', 'most'],
  },
  // Lithuania
  {
    id: 'lt-vilnius',
    countryCode: 'LT',
    city: { id: 'lt-vilnius', countryCode: 'LT', name: { ru: 'Вильнюс', ua: 'Вільнюс', pl: 'Wilno' } },
    keywords: ['вильнюс', 'вільнюс', 'vilnius', 'wilno', 'тракай', 'trakai', 'электренай', 'elektrėnai', 'укмерге', 'ukmergė', 'алитус', 'alytus', 'друскининкай', 'druskininkai', 'висагинас', 'visaginas', 'утена', 'utena', 'лентварис', 'lentvaris', 'вевис', 'vievis', 'неменчине', 'nemenčinė', 'шальчининкай'],
  },
  {
    id: 'lt-kaunas',
    countryCode: 'LT',
    city: { id: 'lt-kaunas', countryCode: 'LT', name: { ru: 'Каунас', ua: 'Каунас', pl: 'Kowno' } },
    keywords: ['каунас', 'kaunas', 'kowno', 'йонава', 'ионава', 'jonava', 'кедайняй', 'kėdainiai', 'мариямполе', 'marijampolė', 'паневежис', 'panevėžys', 'panevezys', 'шяуляй', 'шауляй', 'šiauliai', 'siauliai', 'кайшядорис', 'kaišiadorys', 'гарлява', 'garliava', 'кармалава', 'karmėlava', 'бирштонас', 'пренай'],
  },
  {
    id: 'lt-klaipeda',
    countryCode: 'LT',
    city: { id: 'lt-klaipeda', countryCode: 'LT', name: { ru: 'Клайпеда', ua: 'Клайпеда', pl: 'Kłajpeda' } },
    keywords: ['клайпед', 'klaipėd', 'klaiped', 'kłajped', 'паланга', 'palanga', 'кретинга', 'kretinga', 'гаргждай', 'gargždai', 'шилуте', 'šilutė', 'мажейкяй', 'mažeikiai', 'таураге', 'tauragė', 'тельшяй', 'telšiai', 'плунге', 'plungė'],
  },
  // Germany
  {
    id: 'de-berlin',
    countryCode: 'DE',
    city: { id: 'de-berlin', countryCode: 'DE', name: { ru: 'Берлин', ua: 'Берлін', pl: 'Berlin' } },
    keywords: ['берлин', 'берлін', 'berlin', 'лейпциг', 'leipzig', 'дрезден', 'dresden', 'потсдам', 'potsdam'],
  },
  {
    id: 'de-munich',
    countryCode: 'DE',
    city: { id: 'de-munich', countryCode: 'DE', name: { ru: 'Мюнхен', ua: 'Мюнхен', pl: 'Monachium' } },
    keywords: ['мюнхен', 'munich', 'münchen', 'monachium', 'нюрнберг', 'nürnberg', 'аугсбург', 'augsburg', 'штутгарт', 'stuttgart'],
  },
  {
    id: 'de-hamburg',
    countryCode: 'DE',
    city: { id: 'de-hamburg', countryCode: 'DE', name: { ru: 'Гамбург', ua: 'Гамбург', pl: 'Hamburg' } },
    keywords: ['гамбург', 'hamburg', 'бремен', 'bremen', 'ганновер', 'hannover'],
  },
  {
    id: 'de-frankfurt',
    countryCode: 'DE',
    city: { id: 'de-frankfurt', countryCode: 'DE', name: { ru: 'Франкфурт', ua: 'Франкфурт', pl: 'Frankfurt' } },
    keywords: ['франкфурт', 'frankfurt', 'кёльн', 'кельн', 'köln', 'дюссельдорф', 'düsseldorf', 'дортмунд', 'dortmund'],
  },
  // Spain
  {
    id: 'es-madrid',
    countryCode: 'ES',
    city: { id: 'es-madrid', countryCode: 'ES', name: { ru: 'Мадрид', ua: 'Мадрид', pl: 'Madryt' } },
    keywords: ['мадрид', 'madrid', 'madryt'],
  },
  {
    id: 'es-barcelona',
    countryCode: 'ES',
    city: { id: 'es-barcelona', countryCode: 'ES', name: { ru: 'Барселона', ua: 'Барселона', pl: 'Barcelona' } },
    keywords: ['барселон', 'barcelon'],
  },
  {
    id: 'es-valencia',
    countryCode: 'ES',
    city: { id: 'es-valencia', countryCode: 'ES', name: { ru: 'Валенсия', ua: 'Валенсія', pl: 'Walencja' } },
    keywords: ['валенс', 'valenc', 'walenc', 'аликанте', 'alicante', 'малага', 'málaga'],
  },
  // France
  {
    id: 'fr-paris',
    countryCode: 'FR',
    city: { id: 'fr-paris', countryCode: 'FR', name: { ru: 'Париж', ua: 'Париж', pl: 'Paryż' } },
    keywords: ['париж', 'paris', 'paryż'],
  },
  {
    id: 'fr-lyon',
    countryCode: 'FR',
    city: { id: 'fr-lyon', countryCode: 'FR', name: { ru: 'Лион', ua: 'Ліон', pl: 'Lyon' } },
    keywords: ['лион', 'ліон', 'lyon'],
  },
  {
    id: 'fr-marseille',
    countryCode: 'FR',
    city: { id: 'fr-marseille', countryCode: 'FR', name: { ru: 'Марсель', ua: 'Марсель', pl: 'Marsylia' } },
    keywords: ['марсел', 'marseill', 'marsyl'],
  },
  // Belgium
  {
    id: 'be-brussels',
    countryCode: 'BE',
    city: { id: 'be-brussels', countryCode: 'BE', name: { ru: 'Брюссель', ua: 'Брюссель', pl: 'Bruksela' } },
    keywords: ['брюссел', 'brussel', 'bruxell', 'bruksel', 'лёвен', 'левен', 'leuven', 'шарлеруа', 'charleroi', 'льеж', 'льєж', 'liège', 'liege', 'намур', 'namur', 'монс', 'mons', 'завентем', 'zaventem', 'ватерлоо', 'waterloo', 'хасселт', 'hasselt'],
  },
  {
    id: 'be-antwerp',
    countryCode: 'BE',
    city: { id: 'be-antwerp', countryCode: 'BE', name: { ru: 'Антверпен', ua: 'Антверпен', pl: 'Antwerpia' } },
    keywords: ['антверпен', 'antwerp', 'мехелен', 'mechelen', 'тюрнхаут', 'turnhout', 'гел', 'geel', 'синт-никлас', 'sint-niklaas', 'мол', 'mol'],
  },
  {
    id: 'be-ghent',
    countryCode: 'BE',
    city: { id: 'be-ghent', countryCode: 'BE', name: { ru: 'Гент', ua: 'Гент', pl: 'Gandawa' } },
    keywords: ['гент', 'gent', 'ghent', 'gandaw', 'алст', 'aalst', 'локерен', 'lokeren', 'дендермонде', 'dendermonde', 'кортрейк', 'kortrijk', 'руселаре', 'roeselare'],
  },
  {
    id: 'be-bruges',
    countryCode: 'BE',
    city: { id: 'be-bruges', countryCode: 'BE', name: { ru: 'Брюгге', ua: 'Брюгге', pl: 'Brugia' } },
    keywords: ['брюгге', 'brugge', 'bruges', 'brugi', 'остенде', 'остенд', 'oostende', 'ostend', 'зебрюгге', 'zeebrugge', 'кнокке', 'knokke'],
  },
];

const EUROPEAN_HUBS: CityHubDef[] = [...POLISH_HUBS, ...CZECH_LITHUANIA_EU_HUBS];

const COUNTRY_CAPITAL_HUB: Record<CountryCode, CityHubDef> = {
  PL: POLISH_HUBS[0],
  CZ: CZECH_LITHUANIA_EU_HUBS.find((h) => h.id === 'cz-prague')!,
  LT: CZECH_LITHUANIA_EU_HUBS.find((h) => h.id === 'lt-vilnius')!,
  BE: CZECH_LITHUANIA_EU_HUBS.find((h) => h.id === 'be-brussels')!,
  DE: CZECH_LITHUANIA_EU_HUBS.find((h) => h.id === 'de-berlin')!,
  ES: CZECH_LITHUANIA_EU_HUBS.find((h) => h.id === 'es-madrid')!,
  FR: CZECH_LITHUANIA_EU_HUBS.find((h) => h.id === 'fr-paris')!,
};

export function detectCountryFromText(text: string): CountryCode | null {
  const low = text.toLowerCase();
  if (!low.trim()) return null;
  if (
    /(?:чехи|чехі|чешск|чеськ|czech|česk|cesk|(?<![a-zа-яё])cz(?![a-zа-яё])|(?<![a-zа-яё])čr(?![a-zа-яё])|праг|praha|prague|брно|brno|острав|ostrav|пльзен|plze|млада.?болеслав|оломоуц|либерец|карловы\s*вары|ческе.?буде|czk|kč|крон)/i.test(
      low
    )
  ) {
    return 'CZ';
  }
  if (
    /(?:литв|литов|lietuva|lithuan|litwa|(?<![a-zа-яё])lt(?![a-zа-яё])|вильнюс|вільнюс|vilnius|каунас|kaunas|клайпед|klaip|шяуляй|шауляй|siauliai|šiauliai|паневежис|panev|алитус|alytus|мариямполе|йонава)/i.test(
      low
    )
  ) {
    return 'LT';
  }
  if (
    /(?:бельг|belgi|belgium|(?<![a-zа-яё])be(?![a-zа-яё])|брюссел|brussel|bruxell|bruksel|антверпен|antwerp|гент|ghent|(?<![a-zа-яё])gent(?![a-zа-яё])|брюгге|brugge|bruges|льеж|liège|liege|шарлеруа|charleroi|лёвен|leuven|мехелен|mechelen|остенде|oostende)/i.test(
      low
    )
  ) {
    return 'BE';
  }
  if (
    /(?:герман|німеч|niemc|deutsch|germany|(?<![a-zа-яё])de(?![a-zа-яё])|берлин|berlin|мюнхен|münchen|гамбург|hamburg|франкфурт|frankfurt)/i.test(
      low
    )
  ) {
    return 'DE';
  }
  if (
    /(?:испан|іспан|hiszpan|spain|españa|(?<![a-zа-яё])es(?![a-zа-яё])|мадрид|madrid|барселон|barcelon|валенс|valenc)/i.test(
      low
    )
  ) {
    return 'ES';
  }
  if (
    /(?:франц|francj|france|(?<![a-zа-яё])fr(?![a-zа-яё])|париж|paris|лион|lyon|марсел|marseill)/i.test(
      low
    )
  ) {
    return 'FR';
  }
  if (
    /(?:польш|польщ|polsk|poland|(?<![a-zа-яё])pl(?![a-zа-яё])|варшав|warszaw|гданьск|gdańsk|вроцлав|wrocław|краков|krakow|познан|poznan|катовиц|katowic|лодз|łódź)/i.test(
      low
    )
  ) {
    return 'PL';
  }
  return null;
}

export function detectCountryForSheet(sheetName: string, matrix: string[][]): CountryCode | null {
  const fromName = detectCountryFromText(sheetName);
  if (fromName) return fromName;

  // Vote across the first 20 rows of the sheet (city names, country column, currency clues)
  const votes: Partial<Record<CountryCode, number>> = {};
  const sampleRows = matrix.slice(0, 20);
  for (const row of sampleRows) {
    const joined = row.slice(0, 12).join(' ');
    const hit = detectCountryFromText(joined);
    if (hit) {
      votes[hit] = (votes[hit] || 0) + 1;
    }
  }
  let best: CountryCode | null = null;
  let bestCount = 0;
  for (const [code, count] of Object.entries(votes) as [CountryCode, number][]) {
    if (count > bestCount) {
      best = code;
      bestCount = count;
    }
  }
  return best;
}

/**
 * RFC-4180 compliant CSV/TSV parser supporting multiline quoted fields, escaped quotes,
 * UTF-8 BOM, and automatic comma/semicolon/tab delimiter detection.
 */
export function parseCsvMatrix(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  // Detect delimiter from the first non-quoted line
  const firstLineEnd = clean.search(/\r?\n/);
  const firstLine = firstLineEnd === -1 ? clean : clean.slice(0, firstLineEnd);
  const commaCount = (firstLine.match(/,/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const tabCount = (firstLine.match(/\t/g) || []).length;
  const delimiter =
    tabCount > commaCount && tabCount > semiCount
      ? '\t'
      : semiCount > commaCount
        ? ';'
        : ',';

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"') {
        if (next === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\r') {
      if (next === '\n') i += 1;
      currentRow.push(currentField);
      if (currentRow.some((cell) => cell.trim() !== '')) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else if (ch === '\n') {
      currentRow.push(currentField);
      if (currentRow.some((cell) => cell.trim() !== '')) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    if (currentRow.some((cell) => cell.trim() !== '')) {
      rows.push(currentRow);
    }
  }

  return rows;
}

function convertRawSheetDataToMatrix(rawRows: unknown[][]): string[][] {
  return rawRows
    .map((row) =>
      row.map((cell) => {
        if (cell === null || cell === undefined) return '';
        if (cell instanceof Date && !Number.isNaN(cell.getTime())) {
          const dd = String(cell.getDate()).padStart(2, '0');
          const mm = String(cell.getMonth() + 1).padStart(2, '0');
          const yyyy = cell.getFullYear();
          return `${dd}.${mm}.${yyyy}`;
        }
        return String(cell);
      })
    )
    .filter((row) => row.some((c) => c.trim() !== ''));
}

export async function readSpreadsheetSheets(file: File): Promise<SpreadsheetSheet[]> {
  const nameLower = file.name.toLowerCase();
  if (nameLower.endsWith('.xlsx') || nameLower.endsWith('.xlsm')) {
    const allSheets = await readXlsxFile(file);
    const nonEmpty: SpreadsheetSheet[] = [];
    for (const s of allSheets) {
      try {
        const rawData = Array.isArray(s.data) ? (s.data as unknown[][]) : [];
        const matrix = convertRawSheetDataToMatrix(rawData);
        if (matrix.length >= 2) {
          const sheetName = s.sheet || `Лист ${nonEmpty.length + 1}`;
          nonEmpty.push({
            name: sheetName,
            matrix,
            detectedCountry: detectCountryForSheet(sheetName, matrix),
          });
        }
      } catch (err) {
        console.warn('Skipped malformed sheet in workbook:', s.sheet, err);
      }
    }
    if (nonEmpty.length > 0) return nonEmpty;

    // Fallback to first sheet
    const rawRows = await readSheet(file);
    const matrix = convertRawSheetDataToMatrix(rawRows as unknown[][]);
    const baseName = file.name.replace(/\.(xlsx|xlsm)$/i, '');
    return [
      {
        name: baseName,
        matrix,
        detectedCountry: detectCountryForSheet(baseName, matrix),
      },
    ];
  }

  // CSV / TSV / TXT
  const text = await file.text();
  const matrix = parseCsvMatrix(text);
  const baseName = file.name.replace(/\.(csv|tsv|txt)$/i, '');
  return [
    {
      name: baseName,
      matrix,
      detectedCountry: detectCountryForSheet(baseName, matrix),
    },
  ];
}

export async function readSpreadsheetToMatrix(file: File): Promise<string[][]> {
  const sheets = await readSpreadsheetSheets(file);
  return sheets[0]?.matrix || [];
}

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/\s+/g, ' ').trim();
}

function findColIndex(headers: string[], candidates: string[]): number {
  for (const cand of candidates) {
    const idx = headers.findIndex((h) => h === cand || h.includes(cand));
    if (idx !== -1) return idx;
  }
  return -1;
}

function parseArrivalDateToIso(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  // DD.MM.YYYY
  const dotMatch = trimmed.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (dotMatch) {
    const dd = dotMatch[1].padStart(2, '0');
    const mm = dotMatch[2].padStart(2, '0');
    const yyyy = dotMatch[3];
    return `${yyyy}-${mm}-${dd}`;
  }
  // YYYY-MM-DD
  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }
  return '';
}

function parseMaxAge(rawAge: string, fullText: string): number | null {
  const fromCol = rawAge.trim();
  const rangeMatch = fromCol.match(/(\d{2})\s*[-–—]\s*(\d{2})/);
  if (rangeMatch) {
    const max = parseInt(rangeMatch[2], 10);
    if (max >= 18 && max <= 80) return max;
  }
  const singleMatch = fromCol.match(/(\d{2})/);
  if (singleMatch) {
    const num = parseInt(singleMatch[1], 10);
    if (num >= 18 && num <= 80) return num;
  }
  const textMatch = fullText.match(/до\s*(\d{2})\s*(?:лет|років|lat)/i);
  if (textMatch) {
    const num = parseInt(textMatch[1], 10);
    if (num >= 18 && num <= 80) return num;
  }
  return null;
}

function parseSpotsLeft(raw: string): number | null {
  const match = raw.trim().match(/\d+/);
  if (!match) return null;
  const num = parseInt(match[0], 10);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.min(500, num);
}

function parseCitizenships(raw: string): {
  codes: CitizenshipCode[];
  other: string;
} {
  const trimmed = raw.replace(/\s+/g, ' ').trim();
  if (!trimmed) return { codes: [], other: '' };
  const lower = trimmed.toLowerCase();

  // Extract explicit exclusions like "(Грузию и Индию нельзя)" or "окрім GE" / "кроме GE"
  const excludedCodes = new Set<CitizenshipCode>();
  let exclusionNote = '';
  let mainText = trimmed;

  const parenExclusionMatch = mainText.match(/\(([^)]*(?:нельзя|окрім|кроме|без|oprócz)[^)]*)\)/i);
  if (parenExclusionMatch) {
    exclusionNote = parenExclusionMatch[1].trim();
    mainText = mainText.replace(parenExclusionMatch[0], ' ').trim();
  }

  const inlineExclusionMatch = mainText.match(/(?:^|[,;\s]+)(?:окрім|кроме|oprócz)\s+(.+)$/i);
  if (inlineExclusionMatch) {
    exclusionNote = [exclusionNote, inlineExclusionMatch[1].trim()].filter(Boolean).join(', ');
    mainText = mainText.slice(0, inlineExclusionMatch.index).replace(/[,;\s]+$/, '').trim();
  }

  if (exclusionNote) {
    const exLow = exclusionNote.toLowerCase();
    if (/\bge\b|груз|грузі/i.test(exLow)) excludedCodes.add('GE');
    if (/\bua\b|укр/i.test(exLow)) excludedCodes.add('UA');
    if (/\bby\b|бел|біл/i.test(exLow)) excludedCodes.add('BY');
    if (/\bmd\b|молд/i.test(exLow)) excludedCodes.add('MD');
    if (/\bpl\b|поль/i.test(exLow)) excludedCodes.add('PL');
  }

  const mainLower = mainText.toLowerCase();
  const isAllNationalities =
    /^(?:всі|все|wszyst)/i.test(mainLower) &&
    !/\b(ua|by|md|pl|ge|kz|uz|co|latam)\b/i.test(mainLower);

  if (isAllNationalities) {
    const allCodes: CitizenshipCode[] = ['UA', 'MD', 'BY', 'GE', 'PL', 'OTHER'];
    const filtered = allCodes.filter((c) => !excludedCodes.has(c));
    return {
      codes: filtered,
      other: exclusionNote ? `кроме ${exclusionNote}`.slice(0, 120) : '',
    };
  }

  // Split by comma, semicolon, slash, or plus while preserving multi-word tokens like "AZJA ENG", "AZJA RUS"
  const rawTokens = mainText
    .split(/[,;/+]+/)
    .map((t) => t.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const knownSet = new Set<CitizenshipCode>();
  const otherList: string[] = [];

  for (const token of rawTokens) {
    const upper = token.toUpperCase();
    if (upper === 'UA' || /^УКР/i.test(token)) {
      knownSet.add('UA');
    } else if (upper === 'BY' || /^БЕЛ|^БІЛ/i.test(token)) {
      knownSet.add('BY');
    } else if (upper === 'MD' || /^МОЛД/i.test(token)) {
      knownSet.add('MD');
    } else if (upper === 'GE' || /^ГРУЗ/i.test(token)) {
      knownSet.add('GE');
    } else if (upper === 'PL' || /^ПОЛЬ/i.test(token)) {
      knownSet.add('PL');
    } else if (/англо|испано/i.test(token)) {
      knownSet.add('OTHER');
      const compactPhrase = token
        .replace(/англо\s*все/gi, 'ENG')
        .replace(/и\s*испано/gi, 'ESP')
        .replace(/испано/gi, 'ESP')
        .replace(/\s+/g, ' ')
        .trim();
      if (compactPhrase && !otherList.includes(compactPhrase)) {
        otherList.push(compactPhrase);
      }
    } else {
      knownSet.add('OTHER');
      const cleanToken = upper.replace(/\.$/, '').trim();
      if (cleanToken && !otherList.includes(cleanToken)) {
        otherList.push(cleanToken);
      }
    }
  }

  // Apply explicit exclusions
  excludedCodes.forEach((ex) => knownSet.delete(ex));

  // If raw cell explicitly said "все" alongside exclusions (not caught above)
  if (knownSet.size === 0 && (lower.includes('всі') || lower.includes('все') || lower.includes('wszyst'))) {
    (['UA', 'MD', 'BY', 'GE', 'PL', 'OTHER'] as CitizenshipCode[]).forEach((c) => {
      if (!excludedCodes.has(c)) knownSet.add(c);
    });
  }

  let otherStr = otherList.join(', ');
  if (exclusionNote) {
    const cleanEx = exclusionNote
      .replace(/грузию\s*и\s*индию\s*нельзя/i, 'GE, IN')
      .replace(/\s*нельзя/i, '')
      .trim();
    const exTag = cleanEx ? `кроме ${cleanEx}` : '';
    if (exTag) {
      otherStr = otherStr ? `${otherStr} (${exTag})` : exTag;
    }
  }

  return {
    codes: Array.from(knownSet),
    other: otherStr.slice(0, 120),
  };
}

function extractSalaryLine(fullText: string, countryCode: CountryCode = 'PL'): string {
  const lines = fullText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const payIdx = lines.findIndex((l) => /оплата|зарплат|ставка/i.test(l));
  const candidateLines = payIdx >= 0 ? lines.slice(payIdx + 1, payIdx + 6) : lines.slice(0, 8);

  const rateValues: number[] = [];
  let detectedUnit: 'зл' | 'крон' | '€' | null = null;
  let sawHourlyNetto = false;
  let sawHourlyBrutto = false;
  let firstRateLine = '';
  let monthlyLine = '';

  for (const rawLine of candidateLines) {
    if (/^[📄📦📅🏠🚌👕🩺🍽📝💸📍]/.test(rawLine)) break;
    const clean = rawLine.replace(/^[•\-–—*]\s*/, '').trim();
    if (!clean) continue;

    // Monthly salary (PLN 4000+, CZK 18000+, EUR 800+)
    if (/(?:мес|міс|mies|měs|в месяц|\/мес)/i.test(clean) && /\d{3,5}/.test(clean.replace(/\s+/g, ''))) {
      if (!monthlyLine) monthlyLine = clean;
      continue;
    }

    // Skip surcharge / overtime / percentage / deduction lines
    if (
      /(?:\+\d+\s*%|за ночн|за сверхуроч|за работу в суббот|доплат|преми|бонус|аванс|удерж|медкомис|санитар|жиль|проезд|пропуск|воскресень|питани|выплат)/i.test(
        clean
      )
    ) {
      continue;
    }

    const hasCzk = /(?:czk|kč|kc\b|крон|корон|чк)/i.test(clean);
    const hasEur = /(?:eur|€|евро|євро)/i.test(clean);
    const hasPln = /(?:zł|zl\b|зл|pln)/i.test(clean);

    // 1. Czech koruna hourly rate (80..600 CZK)
    if (hasCzk || (countryCode === 'CZ' && !hasPln && !hasEur && /в час|\/час|\/год|\/h\b|нетто|брутто|netto|brutto/i.test(clean))) {
      const czkMatches = Array.from(
        clean.matchAll(/(?<![.,\d+%])(\d{2,3}(?:[.,]\d{1,2})?)(?=\s*(?:[-–—]|czk|kč|kc|крон|корон|чк|нетто|брутто|netto|brutto|в час|\/час|\/год|\/h))/gi)
      ).map((m) => m[1]);
      if (czkMatches.length > 0) {
        if (!firstRateLine) firstRateLine = clean;
        if (/нетто|netto/i.test(clean)) sawHourlyNetto = true;
        if (/брутто|brutto/i.test(clean)) sawHourlyBrutto = true;
        for (const n of czkMatches) {
          const val = parseFloat(n.replace(',', '.'));
          if (val >= 80 && val <= 600) {
            rateValues.push(val);
            detectedUnit = 'крон';
          }
        }
        continue;
      }
    }

    // 2. Euro hourly rate (4..60 EUR)
    if (hasEur || (['LT', 'BE', 'DE', 'ES', 'FR'].includes(countryCode) && !hasPln && !hasCzk && /в час|\/час|\/год|\/h\b|нетто|брутто|netto|brutto/i.test(clean))) {
      const eurMatches = Array.from(
        clean.matchAll(/(?<![.,\d+%])(\d{1,2}(?:[.,]\d{1,2})?)(?=\s*(?:[-–—]|eur|€|евро|євро|нетто|брутто|netto|brutto|в час|\/час|\/год|\/h))/gi)
      ).map((m) => m[1]);
      if (eurMatches.length > 0) {
        if (!firstRateLine) firstRateLine = clean;
        if (/нетто|netto/i.test(clean)) sawHourlyNetto = true;
        if (/брутто|brutto/i.test(clean)) sawHourlyBrutto = true;
        for (const n of eurMatches) {
          const val = parseFloat(n.replace(',', '.'));
          if (val >= 4 && val <= 60) {
            rateValues.push(val);
            detectedUnit = '€';
          }
        }
        continue;
      }
    }

    // 3. Polish zloty hourly rate (18..85 zł)
    const plnMatches = Array.from(
      clean.matchAll(/(?<![.,\d+%])(\d{2}(?:[.,]\d{1,2})?)(?=\s*(?:[-–—]|zł|zl|зл|pln|нетто|брутто|netto|brutto|в час|\/час))/gi)
    ).map((m) => m[1]);
    if (plnMatches.length > 0 && hasPln) {
      if (!firstRateLine) firstRateLine = clean;
      if (/нетто|netto/i.test(clean)) sawHourlyNetto = true;
      if (/брутто|brutto/i.test(clean)) sawHourlyBrutto = true;
      for (const n of plnMatches) {
        const val = parseFloat(n.replace(',', '.'));
        if (val >= 18 && val <= 85) {
          rateValues.push(val);
          detectedUnit = 'зл';
        }
      }
    }
  }

  if (rateValues.length > 0 && detectedUnit) {
    const min = Math.min(...rateValues);
    const max = Math.max(...rateValues);
    const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0$/, '').replace('.', ','));
    const taxLabel = sawHourlyBrutto && !sawHourlyNetto ? 'брутто' : 'нетто';
    if (max > min + 0.4) {
      return `${fmt(min)}–${fmt(max)} ${detectedUnit}/час ${taxLabel}`;
    }
    return `${fmt(min)} ${detectedUnit}/час ${taxLabel}`;
  }

  if (monthlyLine) {
    return monthlyLine
      .replace(/^(?:стабильная|базовая|средняя)?\s*(?:ставка|зарплата|оплата)\s*[:\-–—]\s*/i, '')
      .replace(/\s*[—–-]\s*(?:базовая|стабильная)\s+ставка.*$/i, '')
      .replace(/PLN|zł/gi, 'зл')
      .replace(/CZK|Kč/gi, 'крон')
      .replace(/EUR|евро|євро/gi, '€')
      .replace(/брутто\s*\/\s*месяц/gi, '/мес брутто')
      .replace(/нетто\s*\/\s*месяц/gi, '/мес нетто')
      .replace(/зл\s*\/\s*месяц/gi, 'зл/мес')
      .replace(/крон\s*\/\s*месяц/gi, 'крон/мес')
      .replace(/€\s*\/\s*месяц/gi, '€/мес')
      .replace(/зл\s+\/мес/gi, 'зл/мес')
      .replace(/крон\s+\/мес/gi, 'крон/мес')
      .replace(/€\s+\/мес/gi, '€/мес')
      .replace(/(?:зл\s+){2,}/gi, 'зл ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 90);
  }

  if (firstRateLine) {
    return firstRateLine.slice(0, 90);
  }

  return 'По договорённости';
}

function detectCategoryId(title: string, fullText: string, categories: Category[]): string {
  const hay = `${title} ${fullText.slice(0, 400)}`.toLowerCase();
  const hasCat = (id: string) => categories.some((c) => c.id === id);

  if (/(водител|погрузчик|карщик|вилочн|udt|шофер|трактор|мусоровоз)/i.test(title.toLowerCase())) {
    if (hasCat('drivers')) return 'drivers';
  }
  if (/(убор|горничн|прачечн|клининг|мойк)/i.test(title.toLowerCase())) {
    if (hasCat('cleaning')) return 'cleaning';
  }
  if (/(повар|кондитер|макдональдс|кухн|ресторан|официант|кассир|парикмахер|маникюр)/i.test(title.toLowerCase())) {
    if (hasCat('horeca')) return 'horeca';
  }
  if (/(строй|арматур|бетон|монтажник|лесов|столяр|сварщик|шлифовщик|электромонтаж|маляр|окон)/i.test(title.toLowerCase())) {
    if (hasCat('construction')) return 'construction';
  }
  if (/(склад|комплектов|кладовщик|сортиров|посылок|грузчик|упаковщик.*сканер|логистик)/i.test(hay)) {
    if (hasCat('warehouse')) return 'warehouse';
  }
  if (/(производств|завод|фабрик|швея|пекар|мясн|куриц|салат|стейк|наггетс|морожен|снек|овощ|фрукт|бакале|пончик|печень|оператор|мебел|дерев|норков|растени|цветовод)/i.test(hay)) {
    if (hasCat('production')) return 'production';
  }

  return categories[0]?.id || 'production';
}

function resolveCityForRow(
  rawPlace: string,
  fullText: string,
  existingCities: City[],
  preferredCountry: CountryCode | null = null,
  forcedCountry: CountryCode | null = null
): {
  cityId: string;
  countryCode: CountryCode;
  resolvedCityLabel: string;
  exactTownName: string;
  suggestedNewCity?: City;
} {
  // Clean country suffixes ("Выкроты, Польша" / "Прага, Чехия" / "Вильнюс, Литва")
  const cleanPlace = rawPlace
    .replace(/,?\s*(?:польша|польща|polska|poland)/gi, '')
    .replace(/,?\s*(?:чехия|чехія|чешская\s*республика|czechia|czech\s*republic|česko|cesko|czechy)/gi, '')
    .replace(/,?\s*(?:литва|lietuva|lithuania|litwa)/gi, '')
    .replace(/,?\s*(?:бельгия|бельгія|belgia|belgium|belgique|belgië)/gi, '')
    .replace(/,?\s*(?:германия|німеччина|niemcy|germany|deutschland)/gi, '')
    .replace(/,?\s*(?:испания|іспанія|hiszpania|spain|españa)/gi, '')
    .replace(/,?\s*(?:франция|франція|francja|france)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  const firstLine = (fullText.split(/\r?\n/)[0] || '').trim();
  const combinedHay = `${cleanPlace} ${firstLine}`.toLowerCase();

  const rowCountry: CountryCode =
    forcedCountry ||
    detectCountryFromText(rawPlace) ||
    preferredCountry ||
    detectCountryFromText(firstLine) ||
    'PL';

  const cleanPlaceLower = cleanPlace.toLowerCase();

  // 1. Direct match against existing cities in DB (strictly matching forcedCountry when forced)
  const candidateExisting = forcedCountry
    ? existingCities.filter((c) => (c.countryCode || 'PL') === forcedCountry)
    : [
        ...existingCities.filter((c) => (c.countryCode || 'PL') === rowCountry),
        ...existingCities.filter((c) => (c.countryCode || 'PL') !== rowCountry),
      ];
  for (const c of candidateExisting) {
    const names = [c.name.ru, c.name.ua, c.name.pl].map((n) => n.toLowerCase());
    if (names.some((n) => n.length >= 3 && cleanPlaceLower.includes(n))) {
      return {
        cityId: c.id,
        countryCode: (c.countryCode || 'PL') as CountryCode,
        resolvedCityLabel: c.name.ru,
        exactTownName: cleanPlace,
      };
    }
  }

  // 2. Match against European hubs (handles suburbs & "20 км от Праги", "рядом с Вильнюсом", etc.)
  const candidateHubs = forcedCountry
    ? EUROPEAN_HUBS.filter((h) => h.countryCode === forcedCountry)
    : [
        ...EUROPEAN_HUBS.filter((h) => h.countryCode === rowCountry),
        ...EUROPEAN_HUBS.filter((h) => h.countryCode !== rowCountry),
      ];
  for (const hub of candidateHubs) {
    if (hub.keywords.some((kw) => combinedHay.includes(kw))) {
      const inDb = existingCities.find((c) => c.id === hub.id);
      if (inDb) {
        return {
          cityId: inDb.id,
          countryCode: hub.countryCode,
          resolvedCityLabel: inDb.name.ru,
          exactTownName: cleanPlace,
        };
      }
      return {
        cityId: hub.city.id,
        countryCode: hub.countryCode,
        resolvedCityLabel: hub.city.name.ru,
        exactTownName: cleanPlace,
        suggestedNewCity: hub.city,
      };
    }
  }

  // 3. Fallback to capital hub of the detected country
  const capitalHub = COUNTRY_CAPITAL_HUB[rowCountry] || COUNTRY_CAPITAL_HUB.PL;
  const fallbackInDb =
    existingCities.find((c) => c.id === capitalHub.id) ||
    existingCities.find((c) => (c.countryCode || 'PL') === rowCountry);

  if (fallbackInDb) {
    return {
      cityId: fallbackInDb.id,
      countryCode: (fallbackInDb.countryCode || rowCountry) as CountryCode,
      resolvedCityLabel: fallbackInDb.name.ru,
      exactTownName: cleanPlace,
    };
  }

  return {
    cityId: capitalHub.city.id,
    countryCode: capitalHub.countryCode,
    resolvedCityLabel: capitalHub.city.name.ru,
    exactTownName: cleanPlace,
    suggestedNewCity: capitalHub.city,
  };
}

function buildShortSummary(
  exactTown: string,
  resolvedHub: string,
  contract: string,
  hoursRaw: string,
  housingCol: string,
  housingPrice: string,
  couplesHousing: string,
  fullText: string
): string {
  const parts: string[] = [];

  if (exactTown && !exactTown.toLowerCase().includes(resolvedHub.toLowerCase())) {
    parts.push(`Локация: ${exactTown} (рядом: ${resolvedHub})`);
  }
  if (contract.trim()) {
    parts.push(contract.trim());
  }
  if (hoursRaw.trim()) {
    parts.push(`${hoursRaw.trim()} ч/мес`);
  }

  const housingLower = housingCol.toLowerCase();
  const priceTrim = housingPrice.trim();
  if (housingLower.includes('своём') || housingLower.includes('своем')) {
    parts.push('На своём жилье');
  } else if (priceTrim === '0' || /бесплатно/i.test(priceTrim)) {
    parts.push('Жильё бесплатно');
  } else if (priceTrim) {
    parts.push(`Жильё: ${priceTrim}`);
  } else if (housingLower.includes('есть')) {
    parts.push('Жильё предоставляется');
  }

  if (/да|yes|tak/i.test(couplesHousing.trim())) {
    parts.push('Есть комнаты для пар');
  }

  if (/без опыта/i.test(fullText)) {
    parts.push('Можно без опыта');
  }

  const summary = parts.join(' · ');
  return summary.slice(0, 580);
}

function sanitizePublicDescription(fullText: string): string {
  // Remove any accidental B2B / commission lines if they ever appear inside description text
  const cleanedLines = fullText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => !/\bb2b\b/i.test(line));
  return cleanedLines.join('\n').trim().slice(0, 3950);
}

function buildLocalizedSalary(salaryRu: string): { ru: string; ua: string; pl: string } {
  const cleanRu = salaryRu.slice(0, 120);
  const cleanUa = cleanRu
    .replace(/зл\/час/gi, 'зл/год')
    .replace(/зл\/мес/gi, 'зл/міс')
    .replace(/крон\/час/gi, 'крон/год')
    .replace(/крон\/мес/gi, 'крон/міс')
    .replace(/€\/час/gi, '€/год')
    .replace(/€\/мес/gi, '€/міс')
    .replace(/По договорённости/gi, 'За домовленістю')
    .slice(0, 120);
  const cleanPl = cleanRu
    .replace(/зл\/час/gi, 'zł/h')
    .replace(/зл\/мес/gi, 'zł/mies.')
    .replace(/крон\/час/gi, 'CZK/h')
    .replace(/крон\/мес/gi, 'CZK/mies.')
    .replace(/€\/час/gi, '€/h')
    .replace(/€\/мес/gi, '€/mies.')
    .replace(/нетто/gi, 'netto')
    .replace(/брутто/gi, 'brutto')
    .replace(/По договорённости/gi, 'Do uzgodnienia')
    .slice(0, 120);
  return { ru: cleanRu, ua: cleanUa, pl: cleanPl };
}

const COUNTRY_FALLBACK_TITLE: Record<CountryCode, string> = {
  PL: 'Вакансия в Польше',
  CZ: 'Вакансия в Чехии',
  LT: 'Вакансия в Литве',
  BE: 'Вакансия в Бельгии',
  DE: 'Вакансия в Германии',
  ES: 'Вакансия в Испании',
  FR: 'Вакансия во Франции',
};

const HEADER_KEYWORDS = [
  'product',
  'название вакансии',
  'вакансия',
  'вакансія',
  'должность',
  'позиция',
  'профессия',
  'название',
  'назва',
  'stanowisko',
  'title',
  'полное описание',
  'описание',
  'опис',
  'description',
  'условия',
  'место работы',
  'місце роботи',
  'город',
  'місто',
  'локация',
  'локація',
  'miasto',
  'city',
  'ставка',
  'зарплата',
  'оплата',
  'актуально',
  'статус',
  'название компании',
  'компания',
  'b2b',
  'возраст',
  'гражданств',
  'жилье',
  'жильё',
];

function findHeaderRowIndex(matrix: string[][]): number {
  const maxScan = Math.min(matrix.length - 1, 12);
  let bestIdx = 0;
  let bestScore = -1;

  for (let r = 0; r < maxScan; r += 1) {
    const row = matrix[r];
    if (!row) continue;
    let score = 0;
    for (const cell of row) {
      const h = normalizeHeader(cell || '');
      if (!h || h.length > 60) continue;
      if (HEADER_KEYWORDS.some((kw) => h === kw || h.includes(kw))) {
        score += 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = r;
    }
  }
  return bestScore >= 2 ? bestIdx : 0;
}

export function mapMatrixToImportedVacancies(
  matrix: string[][],
  options: {
    agencyTag: string;
    existingCities: City[];
    categories: Category[];
    existingVacancies: Vacancy[];
    defaultStatus: VacancyStatus;
    sheetName?: string;
    forcedCountry?: CountryCode | null;
  }
): ParsedImportedVacancy[] {
  if (matrix.length < 2) return [];

  const headerRowIdx = findHeaderRowIndex(matrix);
  if (headerRowIdx >= matrix.length - 1) return [];

  const rawHeaders = matrix[headerRowIdx].map((cell) => normalizeHeader(cell || ''));

  const colId = findColIndex(rawHeaders, ['id', '№', 'номер', 'код']);
  let colTitle = findColIndex(rawHeaders, [
    'product',
    'название вакансии',
    'назва вакансії',
    'вакансия',
    'вакансія',
    'должность',
    'посада',
    'позиция',
    'профессия',
    'специальность',
    'название',
    'назва',
    'stanowisko',
    'oferta',
    'title',
    'position',
    'job',
    'работа',
  ]);
  const colCompany = findColIndex(rawHeaders, ['название компании', 'компания', 'компанія', 'завод', 'предприятие', 'company', 'firma']);
  const colActual = findColIndex(rawHeaders, ['актуально', 'актуальність', 'статус', 'status', 'набор', 'набір']);
  const colUrgent = findColIndex(rawHeaders, ['не срочно', 'срочно', 'срочность', 'терміново', 'urgent', 'pilne']);
  const colCountry = findColIndex(rawHeaders, ['страна', 'країна', 'kraj', 'country']);
  const colPlace = findColIndex(rawHeaders, [
    'место работы',
    'місце роботи',
    'город',
    'місто',
    'локация',
    'локація',
    'регион',
    'регіон',
    'адрес',
    'miejsce',
    'miasto',
    'city',
    'location',
    'město',
  ]);
  const colSalary = findColIndex(rawHeaders, [
    'ставка нетто',
    'ставка',
    'зарплата',
    'оплата',
    'зп',
    'з/п',
    'доход',
    'stawka',
    'wynagrodzenie',
    'salary',
    'rate',
  ]);
  const colArrival = findColIndex(rawHeaders, ['выход на работу', 'дата заезда', 'дата приезда', 'приезд', 'заезд', 'заїзд', 'старт']);
  const colHours = findColIndex(rawHeaders, ['часов', 'годин', 'часы', 'график', 'графік', 'смен', 'godzin']);
  const colContract = findColIndex(rawHeaders, ['тип договора', 'договор', 'договір', 'оформление', 'umowa', 'contract']);
  const colAudience = findColIndex(rawHeaders, ['мужчины/женщины/пары', 'пол', 'стать', 'кандидаты', 'кого', 'для кого', 'gender']);
  const colSpots = findColIndex(rawHeaders, ['кол-во мест', 'количество мест', 'кількість місць', 'мест', 'місць', 'spots', 'miejsc']);
  const colAge = findColIndex(rawHeaders, ['возраст', 'вік', 'wiek', 'age']);
  const colHousingType = findColIndex(rawHeaders, ['на своём жилье', 'на своем жилье', 'жилье', 'жильё', 'житло', 'проживание', 'проживання', 'housing']);
  const colCouplesHousing = findColIndex(rawHeaders, ['жилье для пар', 'жильё для пар', 'житло для пар', 'для пар']);
  const colHousingPrice = findColIndex(rawHeaders, ['цена жилья', 'стоимость жилья', 'вартість житла', 'оплата жилья']);
  const colB2B = findColIndex(rawHeaders, ['b2b', 'комиссия', 'комісія', 'ставка агентства', 'бонус рекрутера', 'вознаграждение']);
  const colCitizenships = findColIndex(rawHeaders, ['принимаемые гражданства', 'гражданств', 'громадянств', 'национальност', 'документ', 'obywatel']);
  let colFullDesc = findColIndex(rawHeaders, [
    'полное описание',
    'повний опис',
    'описание',
    'опис',
    'условия работы',
    'условия',
    'умови',
    'требования',
    'информация',
    'інформація',
    'детали',
    'текст',
    'комментарий',
    'opis',
    'description',
    'details',
  ]);

  // Fallback column inference if a sheet uses non-standard/empty headers so rows are never silently lost
  if (colTitle === -1 && colFullDesc === -1) {
    const sampleData = matrix.slice(headerRowIdx + 1, headerRowIdx + 15);
    const colCount = Math.max(rawHeaders.length, ...sampleData.map((r) => r.length));
    let longestCol = -1;
    let longestAvg = 0;
    let bestTitleCol = -1;
    let bestTitleScore = 0;

    for (let c = 0; c < colCount; c += 1) {
      if (c === colId || c === colPlace || c === colCompany || c === colActual || c === colB2B) continue;
      const vals = sampleData.map((r) => (r[c] || '').trim()).filter(Boolean);
      if (vals.length === 0) continue;
      const avgLen = vals.reduce((sum, v) => sum + v.length, 0) / vals.length;
      const nonNumericRatio = vals.filter((v) => /[a-zа-яёіїєґ]/i.test(v)).length / vals.length;
      if (nonNumericRatio < 0.5) continue;
      if (avgLen > longestAvg) {
        longestAvg = avgLen;
        longestCol = c;
      }
      if (avgLen >= 6 && avgLen <= 90 && vals.length > bestTitleScore) {
        bestTitleScore = vals.length;
        bestTitleCol = c;
      }
    }
    if (bestTitleCol !== -1) colTitle = bestTitleCol;
    if (longestCol !== -1 && longestCol !== colTitle) colFullDesc = longestCol;
    else if (colTitle === -1 && longestCol !== -1) colFullDesc = longestCol;
  }

  const existingKeys = new Set(
    options.existingVacancies.map(
      (v) => `${v.title.ru.trim().toLowerCase()}|${v.cityId}`
    )
  );

  const sheetCountry =
    options.forcedCountry || detectCountryForSheet(options.sheetName || '', matrix);

  const results: ParsedImportedVacancy[] = [];
  const nowIso = new Date().toISOString();
  const baseTs = Date.now();

  for (let rowIdx = headerRowIdx + 1; rowIdx < matrix.length; rowIdx += 1) {
    const row = matrix[rowIdx];
    const get = (idx: number) => (idx >= 0 && idx < row.length ? (row[idx] || '').trim() : '');

    const rawTitle = get(colTitle);
    const fullRaw = get(colFullDesc);
    const rawPlaceCell = get(colPlace);
    const rawCountryCell = get(colCountry);
    const rawSalaryCell = get(colSalary);

    // Skip truly empty / divider / summary rows
    if (!rawTitle && !fullRaw) continue;
    // Skip repeated header rows inside the sheet
    if (rawTitle && normalizeHeader(rawTitle) === rawHeaders[colTitle]) continue;

    const sourceRowId = get(colId) || String(rowIdx);
    const rawCompany = get(colCompany);
    const rawActual = get(colActual);
    const rawUrgent = get(colUrgent);
    const rawPlace = [rawPlaceCell, rawCountryCell].filter(Boolean).join(', ');
    const rawArrival = get(colArrival);
    const rawHours = get(colHours);
    const rawContract = get(colContract);
    const rawAudience = get(colAudience);
    const rawSpots = get(colSpots);
    const rawAge = get(colAge);
    const rawHousingType = get(colHousingType);
    const rawCouplesHousing = get(colCouplesHousing);
    const rawHousingPrice = get(colHousingPrice);
    const rawB2B = get(colB2B);
    const rawCitizenships = get(colCitizenships);

    const isActual = !/не\s*актуальн|архив|закрыт|stop|стоп|пауза/i.test(rawActual);
    const isUrgent =
      /^срочно$/i.test(rawUrgent) ||
      (/\bсрочно\b/i.test(rawUrgent) && !/не\s*срочно/i.test(rawUrgent));

    const cityResolution = resolveCityForRow(
      rawPlace,
      fullRaw,
      options.existingCities,
      sheetCountry,
      options.forcedCountry || null
    );
    const categoryId = detectCategoryId(rawTitle, fullRaw, options.categories);

    // Format clean public title (if town differs from hub city, append town for clarity)
    const fallbackFirstLineTitle =
      !rawTitle && fullRaw
        ? fullRaw
            .split(/\r?\n/)[0]
            .replace(/^[^\p{L}\p{N}]+/u, '')
            .trim()
            .slice(0, 90)
        : '';
    let publicTitleRu =
      rawTitle ||
      fallbackFirstLineTitle ||
      COUNTRY_FALLBACK_TITLE[cityResolution.countryCode] ||
      'Вакансия в Европе';
    if (
      cityResolution.exactTownName &&
      !publicTitleRu.toLowerCase().includes(cityResolution.exactTownName.toLowerCase()) &&
      !cityResolution.exactTownName.toLowerCase().includes(cityResolution.resolvedCityLabel.toLowerCase()) &&
      !/по всей (?:польше|чехии|литве)/i.test(cityResolution.exactTownName)
    ) {
      publicTitleRu = `${publicTitleRu} — ${cityResolution.exactTownName}`;
    }
    publicTitleRu = publicTitleRu.slice(0, 200);

    // Tags
    const tagsSet = new Set<VacancyTag>();
    const audLower = rawAudience.toLowerCase();
    if (/мужчин|чоловік/i.test(audLower)) tagsSet.add('forMen');
    if (/женщин|жінк/i.test(audLower)) tagsSet.add('forWomen');
    if (/пар/i.test(audLower) || /да|yes|tak/i.test(rawCouplesHousing)) tagsSet.add('forCouples');
    if (/есть\s*жиль/i.test(rawHousingType) || (rawHousingPrice && !/на\s*сво/i.test(rawHousingType))) {
      tagsSet.add('housing');
    }
    if (/без опыта|обучают на месте|можно без опыта/i.test(fullRaw)) {
      tagsSet.add('noExperience');
    }
    if (isUrgent) {
      tagsSet.add('urgent');
    }

    // Shift type
    const fullLower = fullRaw.toLowerCase();
    let shiftType: VacancyShiftType = 'day_and_night';
    if (/без ночных|только дневные|одна дневная смена|1 смена.*0[5678]:00/i.test(fullLower)) {
      shiftType = 'day_only';
    } else if (/ночн|22:00|18:00–06:00|18:00-06:00|3 смены|три смены/i.test(fullLower)) {
      shiftType = 'day_and_night';
    } else if (/06:00–14:00.*14:00–22:00|6:00–14:00.*14:00–22:00/i.test(fullLower) && !/22:00–06:00/i.test(fullLower)) {
      shiftType = 'day_only';
    }

    // Work hours
    let workHours: VacancyWorkHours = 'flexible';
    if (/10[–\- ]?12\s*час|по 12 часов|12 часов в день|12 часов в смену/i.test(fullLower)) {
      workHours = '10_12h';
    } else if (/по 8 часов|8 часов в день|8 часов в смену/i.test(fullLower) && !/12 часов/i.test(fullLower)) {
      workHours = '8h';
    } else if (rawHours) {
      const hNums = rawHours.match(/\d{3}/g)?.map((n) => parseInt(n, 10)) || [];
      const maxH = hNums.length ? Math.max(...hNums) : 0;
      if (maxH >= 230) workHours = '10_12h';
      else if (maxH > 0 && maxH <= 190) workHours = '8h';
    }

    // Temperature
    let temperatureType: VacancyTemperatureType = 'warm';
    if (/(?:от\s*0|0°c|2-4°c|4–8\s*°c|\+6\s*до\s*\+10|-25|-30|морозильн|холодный\s*(?:цех|склад)|на улице)/i.test(fullLower)) {
      temperatureType = 'cool';
    }

    // Polish requirement
    let polishRequirement: VacancyPolishRequirement = 'none';
    if (/свободное владение польским|коммуникативн.*польск|польск.*коммуникативн|уровень\s*b1|разговорный польский/i.test(fullLower)) {
      polishRequirement = 'conversational';
    } else if (/минимальн.*польск|базов.*польск|понимание польского|уровень\s*a2|польск.*начальный/i.test(fullLower)) {
      polishRequirement = 'basic';
    }

    // Sanepid
    const requiresSanepid =
      /(?:санитарная\s*книж|санкниж|санэпид|sanepid|сальмонелл)/i.test(fullLower) &&
      !/санитарная\s*книж[а-я]*\s*не\s*требует/i.test(fullLower);

    // Driver categories
    const driverSet = new Set<DriverCategory>();
    if (/\budt\b/i.test(fullRaw)) driverSet.add('UDT');
    if (/категории\s*b\b|прав[а-я\s]*категории\s*b|водительск[а-я\s]*прав[а-я\s]*категории\s*b/i.test(fullLower)) {
      driverSet.add('B');
    }
    if (/категории\s*c\+e|кат\.\s*c\+e/i.test(fullLower)) driverSet.add('C+E');
    else if (/категории\s*c\b/i.test(fullLower)) driverSet.add('C');
    if (/категории\s*d\b/i.test(fullLower)) driverSet.add('D');

    // PIT-0 / youth bonus
    const hasPit0Bonus = /до\s*26\s*лет|студент|pit-?2|pit-?0/i.test(fullLower);

    // Citizenships
    const { codes: acceptedCitizenships, other: acceptedCitizenshipOther } =
      parseCitizenships(rawCitizenships);

    const salarySourceText = rawSalaryCell
      ? `Оплата:\n${rawSalaryCell}\n${fullRaw}`
      : fullRaw;
    let salaryRu = extractSalaryLine(salarySourceText, cityResolution.countryCode);
    if (salaryRu === 'По договорённости' && rawSalaryCell) {
      salaryRu = rawSalaryCell.replace(/\s+/g, ' ').trim().slice(0, 90);
    }
    const localizedSalary = buildLocalizedSalary(salaryRu);

    const shortRu = buildShortSummary(
      cityResolution.exactTownName,
      cityResolution.resolvedCityLabel,
      rawContract,
      rawHours,
      rawHousingType,
      rawHousingPrice,
      rawCouplesHousing,
      fullRaw
    );
    const cleanPublicFull = sanitizePublicDescription(fullRaw || shortRu);

    const vacancyId = `vac-imp-${cityResolution.countryCode.toLowerCase()}-${baseTs}-${rowIdx}`;
    const maxAgeLimit = parseMaxAge(rawAge, fullRaw);
    const agencyClean = options.agencyTag.trim() || 'ITeria';

    // Strictly PRIVATE CRM metadata (never visible on public site)
    const factoryName = rawCompany
      ? `${agencyClean} — ${rawCompany}`.slice(0, 200)
      : agencyClean.slice(0, 200);

    const privateNoteLines: string[] = [
      `Агентство: ${agencyClean}`,
      rawCompany ? `Компания в таблице: ${rawCompany}` : '',
      rawB2B ? `B2B ставка (комиссия): ${rawB2B.replace(/\s+/g, ' ')}` : '',
      `ID строки в таблице: #${sourceRowId}`,
      rawAge ? `Возраст по таблице: ${rawAge}` : '',
      rawActual && !isActual ? `Статус в таблице: ${rawActual}` : '',
    ].filter(Boolean);

    const vacancy: Vacancy = {
      id: vacancyId,
      title: {
        ru: publicTitleRu,
        ua: publicTitleRu,
        pl: publicTitleRu,
      },
      cityId: cityResolution.cityId,
      categoryId,
      salary: localizedSalary,
      tags: Array.from(tagsSet).slice(0, 6),
      shortDescription: {
        ru: shortRu,
        ua: shortRu,
        pl: shortRu,
      },
      fullDescription: {
        ru: cleanPublicFull,
        ua: cleanPublicFull,
        pl: cleanPublicFull,
      },
      status: options.defaultStatus,
      createdAt: nowIso,
      updatedAt: nowIso,
      nextArrivalDate: parseArrivalDateToIso(rawArrival),
      spotsLeft: parseSpotsLeft(rawSpots),
      requiresSanepid,
      locationRequirement: 'accepts_abroad',
      shiftType,
      workHours,
      temperatureType,
      polishRequirement,
      requiredDriverCategories: Array.from(driverSet).slice(0, 5),
      hasPit0Bonus,
      acceptedCitizenships,
      acceptedCitizenshipOther,
    };

    const dupKey = `${publicTitleRu.toLowerCase()}|${cityResolution.cityId}`;
    const isDuplicate = existingKeys.has(dupKey);

    results.push({
      rowKey: `${sourceRowId}-${rowIdx}`,
      sourceRowId,
      rawTitle: rawTitle || publicTitleRu,
      rawCity: rawPlace || cityResolution.resolvedCityLabel,
      rawCompany,
      rawB2B,
      rawActual: rawActual || 'Актуально',
      isActual,
      isUrgent,
      isDuplicate,
      countryCode: cityResolution.countryCode,
      resolvedCityLabel: cityResolution.resolvedCityLabel,
      suggestedNewCity: cityResolution.suggestedNewCity,
      vacancy,
      privateNote: {
        factoryName,
        agencyName: rawCompany ? rawCompany.slice(0, 200) : '',
        note: privateNoteLines.join('\n').slice(0, 1500),
        maxAgeLimit,
      },
    });
  }

  return results;
}
