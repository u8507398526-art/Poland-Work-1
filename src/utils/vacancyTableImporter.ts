import readXlsxFile, { readSheet } from 'read-excel-file/browser';
import {
  Category,
  CitizenshipCode,
  City,
  CountryCode,
  DriverCategory,
  LocalizedText,
  Vacancy,
  VacancyLocationRequirement,
  VacancyPolishRequirement,
  VacancyShiftType,
  VacancyStatus,
  VacancyTag,
  VacancyTemperatureType,
  VacancyWorkHours,
} from '../types';
import { getCountryByCode } from '../services/storageService';

export interface SpreadsheetSheet {
  name: string;
  matrix: string[][];
  detectedCountry: CountryCode | null;
}

export type ColumnMappingKey =
  | 'title'
  | 'place'
  | 'region'
  | 'salary'
  | 'fullDesc'
  | 'b2b'
  | 'privateNote'
  | 'company'
  | 'actual'
  | 'urgent'
  | 'country'
  | 'arrival'
  | 'hours'
  | 'nightShifts'
  | 'contract'
  | 'audience'
  | 'spots'
  | 'age'
  | 'housingType'
  | 'couplesHousing'
  | 'housingPrice'
  | 'citizenships'
  | 'id';

export type ColumnMappingOverride = Partial<Record<ColumnMappingKey, number>>;

export interface DetectedSheetSchema {
  headerRowIdx: number;
  headers: { index: number; label: string }[];
  mapping: Record<ColumnMappingKey, number>;
  detectedAgencyTag: string | null;
}

export interface ParsedImportedVacancy {
  rowKey: string;
  sourceRowId: string;
  rawTitle: string;
  rawCity: string;
  rawCompany: string;
  rawB2B: string;
  rawPrivateNote?: string;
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
    keywords: ['катовиц', 'катовіц', 'katowic', 'гродкув', 'семьяновиц', 'семяновиц', 'бельско-бял', 'жоры', 'хелмек', 'хожув', 'chorzów', 'chorzow', 'boronów', 'boronow', 'мястечко-слёнск', 'голишув', 'голешув', 'цешин', 'сосновец', 'sosnowiec'],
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
    keywords: ['лодз', 'łódź', 'lodz', 'згеж', 'zgierz', 'стрыкув', 'stryków', 'strykow', 'чижеминек', 'валовиц', 'серадз', 'колушки', 'прикона', 'вола быковск', 'воля быковск', 'пётркув', 'петркув', 'радомско', 'смолице', 'smolice', 'константынув', 'konstantynów'],
  },
  {
    id: 'poznan',
    countryCode: 'PL',
    city: { id: 'poznan', countryCode: 'PL', name: { ru: 'Познань', ua: 'Познань', pl: 'Poznań' } },
    keywords: ['познан', 'poznań', 'poznan', 'глухово', 'калиш', 'седлец', 'слубиц', 'витница', 'гожув', 'непрушево', 'niepruszewo', 'mosina', 'мосина', 'tarnowo podgórne', 'tarnowo podgorne', 'komorniki', 'коморники'],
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
  // Netherlands
  {
    id: 'nl-amsterdam',
    countryCode: 'NL',
    city: { id: 'nl-amsterdam', countryCode: 'NL', name: { ru: 'Амстердам', ua: 'Амстердам', pl: 'Amsterdam' } },
    keywords: ['амстердам', 'amsterdam', 'схипхол', 'schiphol', 'харлем', 'haarlem', 'зандом', 'заандам', 'zaandam', 'алмере', 'almere', 'хофддорп', 'hoofddorp', 'алсмер', 'aalsmeer', 'лелистад', 'lelystad', 'алкмар', 'alkmaar', 'хилверсюм', 'hilversum', 'гронинген', 'groningen'],
  },
  {
    id: 'nl-rotterdam',
    countryCode: 'NL',
    city: { id: 'nl-rotterdam', countryCode: 'NL', name: { ru: 'Роттердам', ua: 'Роттердам', pl: 'Rotterdam' } },
    keywords: ['роттердам', 'rotterdam', 'схидам', 'schiedam', 'влардинген', 'vlaardingen', 'дордрехт', 'dordrecht', 'барендрехт', 'barendrecht', 'риддеркерк', 'ridderkerk', 'гауда', 'gouda', 'масслёйс', 'maassluis', 'блейсвейк', 'bleiswijk'],
  },
  {
    id: 'nl-the-hague',
    countryCode: 'NL',
    city: { id: 'nl-the-hague', countryCode: 'NL', name: { ru: 'Гаага', ua: 'Гаага', pl: 'Haga' } },
    keywords: ['гааг', 'hague', 'den haag', 'haga', 'делфт', 'дельфт', 'delft', 'зутермер', 'zoetermeer', 'лейден', 'leiden', 'вестланд', 'westland', 'наалдвейк', 'naaldwijk', 'рейсвейк', 'rijswijk'],
  },
  {
    id: 'nl-utrecht',
    countryCode: 'NL',
    city: { id: 'nl-utrecht', countryCode: 'NL', name: { ru: 'Утрехт', ua: 'Утрехт', pl: 'Utrecht' } },
    keywords: ['утрехт', 'utrecht', 'амерсфорт', 'amersfoort', 'ньювегейн', 'nieuwegein', 'зейст', 'zeist', 'вурден', 'woerden', 'арнем', 'arnhem', 'неймеген', 'nijmegen', 'апелдорн', 'apeldoorn', 'зволле', 'zwolle'],
  },
  {
    id: 'nl-eindhoven',
    countryCode: 'NL',
    city: { id: 'nl-eindhoven', countryCode: 'NL', name: { ru: 'Эйндховен', ua: 'Ейндховен', pl: 'Eindhoven' } },
    keywords: ['эйндховен', 'ейндховен', 'eindhoven', 'венло', 'venlo', 'хелмонд', 'helmond', 'велдховен', 'veldhoven', 'маастрихт', 'maastricht', 'рурмонд', 'roermond', 'веерт', 'weert', 'ситтард', 'sittard', 'херлен', 'heerlen', 'венрай', 'venray'],
  },
  {
    id: 'nl-tilburg',
    countryCode: 'NL',
    city: { id: 'nl-tilburg', countryCode: 'NL', name: { ru: 'Тилбург', ua: 'Тілбург', pl: 'Tilburg' } },
    keywords: ['тилбург', 'тілбург', 'tilburg', 'бреда', 'breda', 'валвейк', 'waalwijk', 'ден босх', 'хертогенбос', 'den bosch', 'hertogenbosch', 'осс', 'oss', 'розендал', 'roosendaal', 'берген-оп-зом', 'bergen op zoom', 'остерхаут', 'oosterhout'],
  },
];

const EUROPEAN_HUBS: CityHubDef[] = [...POLISH_HUBS, ...CZECH_LITHUANIA_EU_HUBS];

const COUNTRY_CAPITAL_HUB: Record<CountryCode, CityHubDef> = {
  PL: POLISH_HUBS[0],
  CZ: CZECH_LITHUANIA_EU_HUBS.find((h) => h.id === 'cz-prague')!,
  LT: CZECH_LITHUANIA_EU_HUBS.find((h) => h.id === 'lt-vilnius')!,
  BE: CZECH_LITHUANIA_EU_HUBS.find((h) => h.id === 'be-brussels')!,
  NL: CZECH_LITHUANIA_EU_HUBS.find((h) => h.id === 'nl-amsterdam')!,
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
    /(?:нидерланд|нідерланд|голланд|netherlands|nederland|holland|holandi|(?<![a-zа-яё])nl(?![a-zа-яё])|амстердам|amsterdam|роттердам|rotterdam|гааг|den\s*haag|the\s*hague|(?<![a-zа-яё])haga(?![a-zа-яё])|утрехт|utrecht|эйндховен|ейндховен|eindhoven|тилбург|тілбург|tilburg|венло|venlo|бреда|breda|гронинген|groningen)/i.test(
      low
    )
  ) {
    return 'NL';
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

function findColIndex(
  headers: string[],
  candidates: string[],
  options?: { excludeIndices?: number[]; excludePattern?: RegExp }
): number {
  const excluded = new Set((options?.excludeIndices || []).filter((i) => i >= 0));
  const isAllowed = (idx: number, h: string) => {
    if (excluded.has(idx)) return false;
    if (options?.excludePattern && options.excludePattern.test(h)) return false;
    return true;
  };
  // Pass 1: exact match first
  for (const cand of candidates) {
    const idx = headers.findIndex((h, i) => isAllowed(i, h) && h === cand);
    if (idx !== -1) return idx;
  }
  // Pass 2: substring match
  for (const cand of candidates) {
    const idx = headers.findIndex((h, i) => isAllowed(i, h) && h.includes(cand));
    if (idx !== -1) return idx;
  }
  return -1;
}

function parseArrivalDateToIso(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  // Full DD.MM.YYYY
  const dotMatch = trimmed.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  if (dotMatch) {
    const dd = parseInt(dotMatch[1], 10);
    const mm = parseInt(dotMatch[2], 10);
    const yyyy = parseInt(dotMatch[3], 10);
    if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) {
      return `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    }
  }
  // Full YYYY-MM-DD
  const isoMatch = trimmed.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }

  // Short DD.MM dates (e.g., "выход 29.12", "17.12, 22.12, 29.12, 05.01, 08.01", "Каникулы с 18.12 по 6.01")
  const inferYearIso = (dd: number, mm: number): { iso: string; ts: number } | null => {
    if (dd < 1 || dd > 31 || mm < 1 || mm > 12) return null;
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth() + 1;
    let year = curYear;
    // Handle Dec -> Jan rollover smoothly (if today is Oct-Dec and date is Jan-Mar -> next year)
    if (curMonth >= 10 && mm <= 3) {
      year = curYear + 1;
    } else if (curMonth <= 2 && mm >= 11) {
      year = curYear - 1;
    }
    const iso = `${year}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    const d = new Date(year, mm - 1, dd);
    if (d.getMonth() !== mm - 1 || d.getDate() !== dd) return null;
    return { iso, ts: d.getTime() };
  };

  // If text describes holidays/break "с DD.MM по DD.MM" (or DD/MM, DD-MM), use the date after "по" (when work resumes)
  const holidayResumeMatch = trimmed.match(/по\s+(\d{1,2})[./-](\d{1,2})(?![./-]\d)/i);
  if (holidayResumeMatch && /каникул|перерыв|відпустк|отпуск|urlop/i.test(trimmed)) {
    const inferred = inferYearIso(
      parseInt(holidayResumeMatch[1], 10),
      parseInt(holidayResumeMatch[2], 10)
    );
    if (inferred) return inferred.iso;
  }

  const shortMatches = Array.from(trimmed.matchAll(/(?<!\d)(\d{1,2})\.(\d{1,2})(?!\.\d|\d)/g));
  if (shortMatches.length > 0) {
    const parsedDates = shortMatches
      .map((m) => inferYearIso(parseInt(m[1], 10), parseInt(m[2], 10)))
      .filter((x): x is { iso: string; ts: number } => Boolean(x))
      .sort((a, b) => a.ts - b.ts);

    if (parsedDates.length > 0) {
      const todayFloor = new Date();
      todayFloor.setHours(0, 0, 0, 0);
      const upcoming = parsedDates.find((d) => d.ts >= todayFloor.getTime() - 2 * 86400000);
      return (upcoming || parsedDates[parsedDates.length - 1]).iso;
    }
  }
  return '';
}

function parseMaxAge(rawAge: string, fullText: string): number | null {
  const fromCol = rawAge.trim();
  const candidates: number[] = [];

  for (const m of fromCol.matchAll(/(\d{2})\s*[-–—]\s*(\d{2})/g)) {
    const max = parseInt(m[2], 10);
    if (max >= 18 && max <= 80) candidates.push(max);
  }
  for (const m of fromCol.matchAll(/до\s*(\d{2})/gi)) {
    const num = parseInt(m[1], 10);
    if (num >= 18 && num <= 80) candidates.push(num);
  }
  if (candidates.length > 0) {
    return Math.max(...candidates);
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

function parseCitizenships(
  raw: string,
  privateNoteRaw: string = ''
): {
  codes: CitizenshipCode[];
  other: string;
} {
  // Check explicit "ТОЛЬКО УКР" restriction in private note (even if broken across lines like "ТОЛЬКО УК\nР")
  const compactNote = privateNoteRaw.replace(/[\r\n]+/g, '').replace(/\s+/g, ' ').trim();
  if (/(?:только|тільки|tylko)\s*(?:укр|ua|ukr)/i.test(compactNote)) {
    return { codes: ['UA'], other: '' };
  }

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
    if (/\b(?:ua|ukr)\b|укр/i.test(exLow)) excludedCodes.add('UA');
    if (/\b(?:by|blr)\b|бел|біл/i.test(exLow)) excludedCodes.add('BY');
    if (/\b(?:md|mda)\b|молд/i.test(exLow)) excludedCodes.add('MD');
    if (/\b(?:pl|pol)\b|поль/i.test(exLow)) excludedCodes.add('PL');
  }

  const mainLower = mainText.toLowerCase();
  const isAllNationalities =
    /^(?:всі|все|wszyst)/i.test(mainLower) &&
    !/\b(ua|ukr|by|blr|md|mda|pl|ge|kz|uz|co|latam)\b/i.test(mainLower);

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
    if (upper === 'UA' || upper === 'UKR' || upper === 'UKRAINE' || /^УКР/i.test(token)) {
      knownSet.add('UA');
    } else if (upper === 'BY' || upper === 'BLR' || upper === 'BELARUS' || /^БЕЛ|^БІЛ/i.test(token)) {
      knownSet.add('BY');
    } else if (upper === 'MD' || upper === 'MDA' || upper === 'MOLDOVA' || /^МОЛД/i.test(token)) {
      knownSet.add('MD');
    } else if (upper === 'GE' || upper === 'GEO' || upper === 'GEORGIA' || /^ГРУЗ/i.test(token)) {
      knownSet.add('GE');
    } else if (upper === 'PL' || upper === 'POL' || upper === 'POLAND' || /^ПОЛЬ/i.test(token)) {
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
    if (hasEur || (['LT', 'BE', 'NL', 'DE', 'ES', 'FR'].includes(countryCode) && !hasPln && !hasCzk && /в час|\/час|\/год|\/h\b|нетто|брутто|netto|brutto/i.test(clean))) {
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

function cleanExactTownForPublic(rawPlace: string): string {
  // Remove country suffixes and postal codes
  const withoutCountry = rawPlace
    .replace(/,?\s*(?:польша|польща|polska|poland)/gi, '')
    .replace(/,?\s*(?:чехия|чехія|чешская\s*республика|czechia|czech\s*republic|česko|cesko|czechy)/gi, '')
    .replace(/,?\s*(?:литва|lietuva|lithuania|litwa)/gi, '')
    .replace(/,?\s*(?:бельгия|бельгія|belgia|belgium|belgique|belgië)/gi, '')
    .replace(/,?\s*(?:нидерланды|нідерланди|голландия|голландія|netherlands|nederland|holland|holandia)/gi, '')
    .replace(/,?\s*(?:германия|німеччина|niemcy|germany|deutschland)/gi, '')
    .replace(/,?\s*(?:испания|іспанія|hiszpania|spain|españa)/gi, '')
    .replace(/,?\s*(?:франция|франція|francja|france)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!withoutCountry) return '';

  // Split comma-separated segments, drop postal codes & street segments (e.g. "ul. Diamentowa 1, Komorniki" -> "Komorniki", "Stacyjna 1, 41-500 Chorzów" -> "Chorzów")
  const rawParts = withoutCountry
    .split(',')
    .map((p) => p.replace(/\b\d{2}-\d{3}\b/g, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  if (rawParts.length === 0) return '';

  const nonStreetParts = rawParts.filter(
    (part) =>
      !/^(?:ul\.?|al\.?|os\.?|pl\.?|ул\.?|пр\.?)\s/i.test(part) &&
      !/\b\d+[a-zа-я]?(?:\/\d+)?\s*$/i.test(part)
  );

  const chosen = nonStreetParts.length > 0 ? nonStreetParts[nonStreetParts.length - 1] : rawParts[rawParts.length - 1];
  return chosen.replace(/\s+/g, ' ').trim();
}

function resolveCityForRow(
  rawPlace: string,
  rawRegion: string,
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
  const cleanTown = cleanExactTownForPublic(rawPlace);
  const cleanRegion = cleanExactTownForPublic(rawRegion);

  const firstLine = (fullText.split(/\r?\n/)[0] || '').trim();
  const primaryHay = `${cleanTown} ${rawPlace}`.toLowerCase();
  const secondaryHay = `${cleanRegion} ${firstLine}`.toLowerCase();

  const rowCountry: CountryCode =
    forcedCountry ||
    detectCountryFromText(`${rawPlace} ${rawRegion}`) ||
    preferredCountry ||
    detectCountryFromText(firstLine) ||
    'PL';

  const cleanPlaceLower = cleanTown.toLowerCase();
  const cleanRegionLower = cleanRegion.toLowerCase();

  const candidateExisting = forcedCountry
    ? existingCities.filter((c) => (c.countryCode || 'PL') === forcedCountry)
    : [
        ...existingCities.filter((c) => (c.countryCode || 'PL') === rowCountry),
        ...existingCities.filter((c) => (c.countryCode || 'PL') !== rowCountry),
      ];

  // 1a. Direct match of exact town against existing cities in DB
  if (cleanPlaceLower) {
    for (const c of candidateExisting) {
      const names = [c.name.ru, c.name.ua, c.name.pl].map((n) => n.toLowerCase());
      if (names.some((n) => n.length >= 3 && cleanPlaceLower.includes(n))) {
        return {
          cityId: c.id,
          countryCode: (c.countryCode || 'PL') as CountryCode,
          resolvedCityLabel: c.name.ru,
          exactTownName: cleanTown,
        };
      }
    }
  }

  const candidateHubs = forcedCountry
    ? EUROPEAN_HUBS.filter((h) => h.countryCode === forcedCountry)
    : [
        ...EUROPEAN_HUBS.filter((h) => h.countryCode === rowCountry),
        ...EUROPEAN_HUBS.filter((h) => h.countryCode !== rowCountry),
      ];

  // 2a. Match exact town against European hubs first (so e.g. Białystok -> Białystok, Stryków -> Łódź, Chorzów -> Katowice)
  if (primaryHay.trim()) {
    for (const hub of candidateHubs) {
      if (hub.keywords.some((kw) => primaryHay.includes(kw))) {
        const inDb = existingCities.find((c) => c.id === hub.id);
        if (inDb) {
          return {
            cityId: inDb.id,
            countryCode: hub.countryCode,
            resolvedCityLabel: inDb.name.ru,
            exactTownName: cleanTown || cleanRegion,
          };
        }
        return {
          cityId: hub.city.id,
          countryCode: hub.countryCode,
          resolvedCityLabel: hub.city.name.ru,
          exactTownName: cleanTown || cleanRegion,
          suggestedNewCity: hub.city,
        };
      }
    }
  }

  // 1b. Direct match of region column against existing cities in DB
  if (cleanRegionLower) {
    for (const c of candidateExisting) {
      const names = [c.name.ru, c.name.ua, c.name.pl].map((n) => n.toLowerCase());
      if (names.some((n) => n.length >= 3 && cleanRegionLower.includes(n))) {
        return {
          cityId: c.id,
          countryCode: (c.countryCode || 'PL') as CountryCode,
          resolvedCityLabel: c.name.ru,
          exactTownName: cleanTown || cleanRegion,
        };
      }
    }
  }

  // 2b. Match region / description first line against European hubs (handles Zambrów -> Регион Варшава, Brzozów -> Катовице, Czaplinek -> Познань)
  if (secondaryHay.trim()) {
    for (const hub of candidateHubs) {
      if (hub.keywords.some((kw) => secondaryHay.includes(kw))) {
        const inDb = existingCities.find((c) => c.id === hub.id);
        if (inDb) {
          return {
            cityId: inDb.id,
            countryCode: hub.countryCode,
            resolvedCityLabel: inDb.name.ru,
            exactTownName: cleanTown || cleanRegion,
          };
        }
        return {
          cityId: hub.city.id,
          countryCode: hub.countryCode,
          resolvedCityLabel: hub.city.name.ru,
          exactTownName: cleanTown || cleanRegion,
          suggestedNewCity: hub.city,
        };
      }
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
      exactTownName: cleanTown || cleanRegion,
    };
  }

  return {
    cityId: capitalHub.city.id,
    countryCode: capitalHub.countryCode,
    resolvedCityLabel: capitalHub.city.name.ru,
    exactTownName: cleanTown || cleanRegion,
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
  fullText: string,
  extra?: {
    freeHousingFromNote?: boolean;
    shiftType?: VacancyShiftType;
    rawArrival?: string;
    hasNightCol?: boolean;
  }
): string {
  const parts: string[] = [];

  if (exactTown && !exactTown.toLowerCase().includes(resolvedHub.toLowerCase())) {
    parts.push(`Локация: ${exactTown} (рядом: ${resolvedHub})`);
  }
  if (contract.trim()) {
    parts.push(contract.trim());
  }
  if (hoursRaw.trim()) {
    const cleanH = hoursRaw.replace(/\s+/g, ' ').trim();
    parts.push(/ч|час|год|h\b/i.test(cleanH) ? cleanH : `${cleanH} ч/мес`);
  }

  if (extra?.hasNightCol && extra.shiftType === 'day_only') {
    parts.push('Без ночных смен');
  }

  const housingLower = housingCol.trim().toLowerCase();
  const priceTrim = housingPrice.trim();
  if (
    housingLower.includes('своём') ||
    housingLower.includes('своем') ||
    /^(?:нет|ні|nie|no)(?:\s|$|[.,;!?])/i.test(housingLower)
  ) {
    parts.push('На своём жилье');
  } else if (extra?.freeHousingFromNote || priceTrim === '0' || /бесплатно/i.test(priceTrim)) {
    parts.push('Жильё бесплатно');
  } else if (priceTrim) {
    parts.push(`Жильё: ${priceTrim}`);
  } else if (/^(?:есть|да|так|tak|yes|предоставляется)/i.test(housingLower) || housingLower.includes('есть')) {
    parts.push('Жильё предоставляется');
  }

  if (/да|yes|tak/i.test(couplesHousing.trim())) {
    parts.push('Есть комнаты для пар');
  }

  if (!fullText.trim() && extra?.rawArrival && extra.rawArrival.trim()) {
    parts.push(`Выход: ${extra.rawArrival.replace(/\s+/g, ' ').trim()}`);
  }

  if (/без опыта/i.test(fullText)) {
    parts.push('Можно без опыта');
  }

  const summary = parts.join(' · ');
  return summary.slice(0, 580);
}

function buildStructuredPublicDescription(params: {
  exactTown: string;
  resolvedHub: string;
  tags: Set<VacancyTag>;
  rawHours: string;
  shiftType: VacancyShiftType;
  hasNightInfo: boolean;
  housingCol: string;
  housingPrice: string;
  freeHousingFromNote: boolean;
  couplesHousing: string;
  rawContract: string;
  rawArrival: string;
  rawAge: string;
  requiresSanepid: boolean;
}): string {
  const lines: string[] = [];

  const locationStr =
    params.exactTown && !params.exactTown.toLowerCase().includes(params.resolvedHub.toLowerCase())
      ? `${params.exactTown} (регион: ${params.resolvedHub})`
      : params.resolvedHub;
  if (locationStr) lines.push(`📍 Место работы: ${locationStr}`);

  const audienceParts: string[] = [];
  if (params.tags.has('forMen')) audienceParts.push('мужчины');
  if (params.tags.has('forWomen')) audienceParts.push('женщины');
  if (params.tags.has('forCouples')) audienceParts.push('семейные пары');
  if (audienceParts.length > 0) {
    lines.push(`👥 Кого приглашаем: ${audienceParts.join(', ')}`);
  }

  if (params.rawAge.trim()) {
    lines.push(`🎂 Возраст: ${params.rawAge.replace(/\s+/g, ' ').trim()}`);
  }

  if (params.rawContract.trim()) {
    lines.push(`📄 Договор: ${params.rawContract.replace(/\s+/g, ' ').trim()}`);
  }

  if (params.rawHours.trim()) {
    const cleanH = params.rawHours.replace(/\s+/g, ' ').trim();
    lines.push(`🕒 График / часы: ${/ч|час|год|h\b/i.test(cleanH) ? cleanH : `${cleanH} ч/мес`}`);
  }

  if (params.hasNightInfo) {
    lines.push(
      `🌙 Ночные смены: ${params.shiftType === 'day_only' ? 'нет (только дневные смены)' : 'есть (дневные и ночные смены)'}`
    );
  }

  const housingLower = params.housingCol.trim().toLowerCase();
  const priceTrim = params.housingPrice.trim();
  if (
    housingLower.includes('своём') ||
    housingLower.includes('своем') ||
    /^(?:нет|ні|nie|no)(?:\s|$|[.,;!?])/i.test(housingLower)
  ) {
    lines.push('🏠 Жильё: не предоставляется (на своём жилье)');
  } else if (params.freeHousingFromNote || priceTrim === '0' || /бесплатно/i.test(priceTrim)) {
    lines.push('🏠 Жильё: предоставляется бесплатно');
  } else if (priceTrim) {
    lines.push(`🏠 Жильё: предоставляется (${priceTrim})`);
  } else if (/^(?:есть|да|так|tak|yes|предоставляется)/i.test(housingLower) || housingLower.includes('есть')) {
    lines.push('🏠 Жильё: предоставляется');
  }

  if (/да|yes|tak/i.test(params.couplesHousing.trim())) {
    lines.push('💑 Для пар: есть отдельные комнаты / условия для пар');
  }

  if (params.requiresSanepid) {
    lines.push('🩺 Требуется санитарная книжка (санэпид)');
  }

  if (params.rawArrival.trim()) {
    lines.push(`📅 Выход на работу: ${params.rawArrival.replace(/\s+/g, ' ').trim()}`);
  }

  lines.push('💬 Подробности по ставке, оформлению и ближайшему заезду уточняйте у рекрутера.');
  return lines.join('\n').slice(0, 3950);
}

function sanitizePublicDescription(fullText: string): string {
  // Remove any accidental B2B / partner payout / commission lines if they ever appear inside description text
  const cleanedLines = fullText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => !/\bb2b\b|оплата\s*партн[её]р|выплата\s*партн[её]р|от\s*\d+-?х?\s*подач/i.test(line));
  return cleanedLines.join('\n').trim().slice(0, 3950);
}

export function buildLocalizedSalary(salaryRu: string): { ru: string; ua: string; pl: string } {
  const cleanRu = salaryRu.slice(0, 120);
  const cleanUa = cleanRu
    .replace(/зл\/час/gi, 'зл/год')
    .replace(/зл\/мес/gi, 'зл/міс')
    .replace(/крон\/час/gi, 'крон/год')
    .replace(/крон\/мес/gi, 'крон/міс')
    .replace(/€\/час/gi, '€/год')
    .replace(/€\/мес/gi, '€/міс')
    .replace(/По договорённости/gi, 'За домовленістю')
    .replace(/Уточняйте у рекрутера/gi, 'Уточнюйте у рекрутера')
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
    .replace(/Уточняйте у рекрутера/gi, 'Do uzgodnienia')
    .slice(0, 120);
  return { ru: cleanRu, ua: cleanUa, pl: cleanPl };
}

const COUNTRY_FALLBACK_TITLE: Record<CountryCode, string> = {
  PL: 'Вакансия в Польше',
  CZ: 'Вакансия в Чехии',
  LT: 'Вакансия в Литве',
  BE: 'Вакансия в Бельгии',
  NL: 'Вакансия в Нидерландах',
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
  'регион',
  'регіон',
  'город',
  'місто',
  'локация',
  'локація',
  'miasto',
  'city',
  'ставка',
  'зарплата',
  'оплата',
  'партнеру',
  'партнёру',
  'примечание',
  'примітка',
  'актуально',
  'статус',
  'название компании',
  'компания',
  'b2b',
  'выходы',
  'виходи',
  'места',
  'місця',
  'пол',
  'стать',
  'ночи',
  'кол-во часов',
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
      if (!h || h.length > 120) continue;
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

export function detectSheetColumns(
  matrix: string[][],
  sourceName: string = ''
): DetectedSheetSchema {
  if (matrix.length === 0) {
    return {
      headerRowIdx: 0,
      headers: [],
      mapping: {
        title: -1,
        place: -1,
        region: -1,
        salary: -1,
        fullDesc: -1,
        b2b: -1,
        privateNote: -1,
        company: -1,
        actual: -1,
        urgent: -1,
        country: -1,
        arrival: -1,
        hours: -1,
        nightShifts: -1,
        contract: -1,
        audience: -1,
        spots: -1,
        age: -1,
        housingType: -1,
        couplesHousing: -1,
        housingPrice: -1,
        citizenships: -1,
        id: -1,
      },
      detectedAgencyTag: null,
    };
  }

  const headerRowIdx = findHeaderRowIndex(matrix);
  const rawHeaderCells = matrix[headerRowIdx] || [];
  const rawHeaders = rawHeaderCells.map((cell) => normalizeHeader(cell || ''));

  const headers = rawHeaderCells.map((cell, index) => {
    const clean = (cell || '').split(/\r?\n/)[0].replace(/\s+/g, ' ').trim();
    return {
      index,
      label: clean ? clean.slice(0, 48) : `Колонка ${index + 1}`,
    };
  });

  // 1. Detect strictly private B2B / partner payout column FIRST so it NEVER leaks into public salary!
  const colB2B = findColIndex(rawHeaders, [
    'оплата партнеру',
    'оплата партнёру',
    'выплата партнеру',
    'выплата партнёру',
    'ставка партнеру',
    'ставка партнёру',
    'партнеру',
    'партнёру',
    'b2b',
    'комиссия',
    'комісія',
    'ставка агентства',
    'бонус рекрутера',
    'вознаграждение',
  ]);

  const colPrivateNote = findColIndex(
    rawHeaders,
    ['примечание', 'примечания', 'примітка', 'примітки', 'заметка', 'заметки', 'uwagi', 'private note', 'note'],
    { excludeIndices: [colB2B] }
  );

  const colId = findColIndex(rawHeaders, ['id', '№', 'номер', 'код'], {
    excludeIndices: [colB2B, colPrivateNote],
  });

  let colTitle = findColIndex(
    rawHeaders,
    [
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
    ],
    {
      excludeIndices: [colB2B, colPrivateNote],
      excludePattern: /место\s*работы|місце\s*роботи|выход\s*на\s*работу|компани|компані/i,
    }
  );

  const colCompany = findColIndex(
    rawHeaders,
    ['название компании', 'компания', 'компанія', 'завод', 'предприятие', 'company', 'firma'],
    { excludeIndices: [colB2B, colPrivateNote, colTitle] }
  );

  const colActual = findColIndex(
    rawHeaders,
    ['актуально', 'актуальність', 'статус', 'status', 'набор', 'набір'],
    { excludeIndices: [colB2B, colPrivateNote, colTitle] }
  );

  const colUrgent = findColIndex(
    rawHeaders,
    ['не срочно', 'срочно', 'срочность', 'терміново', 'urgent', 'pilne'],
    { excludeIndices: [colB2B, colPrivateNote, colTitle] }
  );

  const colCountry = findColIndex(
    rawHeaders,
    ['страна', 'країна', 'kraj', 'country'],
    { excludeIndices: [colB2B, colPrivateNote, colTitle] }
  );

  let colPlace = findColIndex(
    rawHeaders,
    [
      'место работы',
      'місце роботи',
      'город',
      'місто',
      'локация',
      'локація',
      'адрес',
      'miejsce',
      'miasto',
      'city',
      'location',
      'město',
    ],
    { excludeIndices: [colB2B, colPrivateNote, colTitle] }
  );

  let colRegion = findColIndex(
    rawHeaders,
    ['регион', 'регіон', 'область', 'воеводство', 'województwo', 'region'],
    { excludeIndices: [colB2B, colPrivateNote, colTitle, colPlace] }
  );

  if (colPlace === -1 && colRegion !== -1) {
    colPlace = colRegion;
    colRegion = -1;
  }

  // Strictly exclude B2B / partner payout / recruiter commission columns from public salary!
  const colSalary = findColIndex(
    rawHeaders,
    [
      'ставка нетто',
      'ставка в час',
      'ставка',
      'зарплата',
      'оплата труда',
      'оплата',
      'зп',
      'з/п',
      'доход',
      'stawka',
      'wynagrodzenie',
      'salary',
      'rate',
    ],
    {
      excludeIndices: [colB2B, colPrivateNote, colTitle, colPlace, colRegion],
      excludePattern: /партн[её]р|b2b|комисс|коміс|агентств|рекрутер|жиль|житл/i,
    }
  );

  const colArrival = findColIndex(
    rawHeaders,
    ['выход на работу', 'выходы', 'виходи', 'выход', 'дата заезда', 'дата приезда', 'приезд', 'заезды', 'заезд', 'заїзд', 'старт'],
    { excludeIndices: [colB2B, colPrivateNote, colTitle] }
  );

  const colHours = findColIndex(
    rawHeaders,
    ['кол-во часов', 'количество часов', 'часов', 'годин', 'часы', 'график', 'графік', 'смен', 'godzin'],
    { excludeIndices: [colB2B, colPrivateNote, colTitle] }
  );

  const colNightShifts = findColIndex(
    rawHeaders,
    ['ночи', 'ночные смены', 'ночные', 'ночн', 'нічні', 'nocki', 'night'],
    { excludeIndices: [colB2B, colPrivateNote, colTitle, colHours] }
  );

  const colContract = findColIndex(
    rawHeaders,
    ['тип договора', 'договор', 'договір', 'оформление', 'umowa', 'contract'],
    { excludeIndices: [colB2B, colPrivateNote, colTitle] }
  );

  const colAudience = findColIndex(
    rawHeaders,
    ['мужчины/женщины/пары', 'пол', 'стать', 'кандидаты', 'кого', 'для кого', 'gender'],
    {
      excludeIndices: [colB2B, colPrivateNote, colTitle],
      excludePattern: /полное\s*описание|польск|польш/i,
    }
  );

  const colSpots = findColIndex(
    rawHeaders,
    ['кол-во мест', 'количество мест', 'кількість місць', 'места', 'місця', 'мест', 'місць', 'spots', 'miejsc'],
    {
      excludeIndices: [colB2B, colPrivateNote, colTitle, colPlace, colRegion],
      excludePattern: /место\s*работы|місце\s*роботи|miejsce\s*pracy/i,
    }
  );

  const colAge = findColIndex(
    rawHeaders,
    ['возраст', 'вік', 'wiek', 'age'],
    { excludeIndices: [colB2B, colPrivateNote, colTitle] }
  );

  const colCouplesHousing = findColIndex(
    rawHeaders,
    ['жилье для пар', 'жильё для пар', 'житло для пар', 'для пар'],
    { excludeIndices: [colB2B, colPrivateNote, colTitle] }
  );

  const colHousingPrice = findColIndex(
    rawHeaders,
    ['цена жилья', 'стоимость жилья', 'вартість житла', 'оплата жилья'],
    { excludeIndices: [colB2B, colPrivateNote, colTitle] }
  );

  const colHousingType = findColIndex(
    rawHeaders,
    ['на своём жилье', 'на своем жилье', 'жилье', 'жильё', 'житло', 'проживание', 'проживання', 'housing'],
    { excludeIndices: [colB2B, colPrivateNote, colTitle, colCouplesHousing, colHousingPrice] }
  );

  const colCitizenships = findColIndex(
    rawHeaders,
    ['принимаемые гражданства', 'гражданство', 'гражданств', 'громадянств', 'национальност', 'документ', 'obywatel'],
    { excludeIndices: [colB2B, colPrivateNote, colTitle] }
  );

  let colFullDesc = findColIndex(
    rawHeaders,
    [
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
    ],
    { excludeIndices: [colB2B, colPrivateNote, colTitle] }
  );

  // Fallback column inference if a sheet uses non-standard/empty headers so rows are never silently lost
  if (colTitle === -1 && colFullDesc === -1 && matrix.length > headerRowIdx + 1) {
    const sampleData = matrix.slice(headerRowIdx + 1, headerRowIdx + 15);
    const colCount = Math.max(rawHeaders.length, ...sampleData.map((r) => r.length));
    let longestCol = -1;
    let longestAvg = 0;
    let bestTitleCol = -1;
    let bestTitleScore = 0;

    for (let c = 0; c < colCount; c += 1) {
      if (c === colId || c === colPlace || c === colRegion || c === colCompany || c === colActual || c === colB2B || c === colPrivateNote) {
        continue;
      }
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

  // Auto-detect partner agency name from filename / sheet name / distinctive headers
  let detectedAgencyTag: string | null = null;
  const sourceLow = sourceName.toLowerCase();
  const hasWagSignature =
    /(?:^|[\s_-])wag(?:[\s_-]|$)/i.test(sourceLow) ||
    rawHeaders.some((h) => h.includes('оплата партнеру') || h.includes('оплата партнёру')) ||
    (colRegion !== -1 && colNightShifts !== -1 && colArrival !== -1);

  if (hasWagSignature) {
    detectedAgencyTag = 'WAG';
  } else if (
    sourceLow.includes('iteria') ||
    (rawHeaders.includes('product') && rawHeaders.some((h) => h.includes('b2b')))
  ) {
    detectedAgencyTag = 'ITeria';
  }

  return {
    headerRowIdx,
    headers,
    mapping: {
      title: colTitle,
      place: colPlace,
      region: colRegion,
      salary: colSalary,
      fullDesc: colFullDesc,
      b2b: colB2B,
      privateNote: colPrivateNote,
      company: colCompany,
      actual: colActual,
      urgent: colUrgent,
      country: colCountry,
      arrival: colArrival,
      hours: colHours,
      nightShifts: colNightShifts,
      contract: colContract,
      audience: colAudience,
      spots: colSpots,
      age: colAge,
      housingType: colHousingType,
      couplesHousing: colCouplesHousing,
      housingPrice: colHousingPrice,
      citizenships: colCitizenships,
      id: colId,
    },
    detectedAgencyTag,
  };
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
    columnMapping?: ColumnMappingOverride;
  }
): ParsedImportedVacancy[] {
  if (matrix.length < 2) return [];

  const schema = detectSheetColumns(matrix, options.sheetName || '');
  const { headerRowIdx } = schema;
  if (headerRowIdx >= matrix.length - 1) return [];

  const rawHeaders = matrix[headerRowIdx].map((cell) => normalizeHeader(cell || ''));

  const resolveCol = (key: ColumnMappingKey): number => {
    const override = options.columnMapping?.[key];
    if (typeof override === 'number') return override;
    return schema.mapping[key];
  };

  const colId = resolveCol('id');
  const colTitle = resolveCol('title');
  const colCompany = resolveCol('company');
  const colActual = resolveCol('actual');
  const colUrgent = resolveCol('urgent');
  const colCountry = resolveCol('country');
  const colPlace = resolveCol('place');
  const colRegion = resolveCol('region');
  const colSalary = resolveCol('salary');
  const colArrival = resolveCol('arrival');
  const colHours = resolveCol('hours');
  const colNightShifts = resolveCol('nightShifts');
  const colContract = resolveCol('contract');
  const colAudience = resolveCol('audience');
  const colSpots = resolveCol('spots');
  const colAge = resolveCol('age');
  const colHousingType = resolveCol('housingType');
  const colCouplesHousing = resolveCol('couplesHousing');
  const colHousingPrice = resolveCol('housingPrice');
  const colB2B = resolveCol('b2b');
  const colPrivateNote = resolveCol('privateNote');
  const colCitizenships = resolveCol('citizenships');
  const colFullDesc = resolveCol('fullDesc');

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
    const rawRegionCell = get(colRegion);
    const rawCountryCell = get(colCountry);
    const rawSalaryCell = get(colSalary);

    // Skip truly empty / divider / summary rows
    if (!rawTitle && !fullRaw) continue;
    // Skip repeated header rows inside the sheet
    if (rawTitle && colTitle >= 0 && normalizeHeader(rawTitle) === rawHeaders[colTitle]) continue;

    const sourceRowId = get(colId) || String(rowIdx);
    const rawCompany = get(colCompany);
    let rawActual = get(colActual);
    const rawUrgent = get(colUrgent);
    const rawPlace = [rawPlaceCell, rawCountryCell].filter(Boolean).join(', ');
    const rawArrival = get(colArrival);
    const rawHours = get(colHours);
    const rawNightShifts = get(colNightShifts);
    const rawContract = get(colContract);
    const rawAudience = get(colAudience);
    const rawSpots = get(colSpots);
    const rawAge = get(colAge);
    const rawHousingType = get(colHousingType);
    const rawCouplesHousing = get(colCouplesHousing);
    const rawHousingPrice = get(colHousingPrice);
    const rawB2B = get(colB2B);
    const rawPrivateNote = get(colPrivateNote);
    const rawCitizenships = get(colCitizenships);

    const spotsLeft = parseSpotsLeft(rawSpots);
    let isActual = !/не\s*актуальн|архив|закрыт|stop|стоп|пауза/i.test(rawActual);
    if (spotsLeft === 0) {
      isActual = false;
      if (!rawActual) rawActual = '0 мест (набор закрыт)';
    }

    const isUrgent =
      /^срочно$/i.test(rawUrgent) ||
      (/\bсрочно\b/i.test(rawUrgent) && !/не\s*срочно/i.test(rawUrgent));

    const cityResolution = resolveCityForRow(
      rawPlace,
      rawRegionCell,
      fullRaw,
      options.existingCities,
      sheetCountry,
      options.forcedCountry || null
    );
    const categoryId = detectCategoryId(rawTitle, fullRaw, options.categories);

    // Format clean public title (if town differs from hub city, append clean town for clarity — never street address)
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

    // Safe public fact extracted from private note without leaking partner payout terms
    const freeHousingFromNote = /бесплатн[а-яё\s]*жиль|жиль[её]\s*бесплатн|безкоштовн[а-яіїє\s]*житл/i.test(
      rawPrivateNote
    );

    // Tags
    const tagsSet = new Set<VacancyTag>();
    const audLower = rawAudience.toLowerCase();
    const audTokens = rawAudience
      .split(/[,;/\s+]+/)
      .map((t) => t.replace(/\.$/, '').trim().toUpperCase())
      .filter(Boolean);

    if (/мужчин|чоловік/i.test(audLower) || audTokens.includes('М') || audTokens.includes('M')) {
      tagsSet.add('forMen');
    }
    if (/женщин|жінк/i.test(audLower) || audTokens.includes('Ж') || audTokens.includes('K') || audTokens.includes('F')) {
      tagsSet.add('forWomen');
    }
    if (
      /пар/i.test(audLower) ||
      audTokens.includes('П') ||
      audTokens.includes('P') ||
      /да|yes|tak/i.test(rawCouplesHousing)
    ) {
      tagsSet.add('forCouples');
    }

    const housingTrimLower = rawHousingType.trim().toLowerCase();
    const hasPositiveHousing =
      freeHousingFromNote ||
      ((/^(?:есть|да|так|tak|yes|предоставляется|бесплатн)/i.test(housingTrimLower) ||
        /есть\s*жиль/i.test(housingTrimLower) ||
        Boolean(rawHousingPrice)) &&
        !/^(?:нет|ні|nie|no)(?:\s|$|[.,;!?])|на\s*сво[её]м/i.test(housingTrimLower));
    if (hasPositiveHousing) {
      tagsSet.add('housing');
    }

    if (/без опыта|обучают на месте|можно без опыта/i.test(fullRaw)) {
      tagsSet.add('noExperience');
    }
    if (isUrgent) {
      tagsSet.add('urgent');
    }

    // Shift type (dedicated "Ночи" column takes priority over free-text inference)
    const fullLower = fullRaw.toLowerCase();
    const nightColTrim = rawNightShifts.trim().toLowerCase();
    let shiftType: VacancyShiftType = 'day_and_night';
    if (nightColTrim) {
      if (/^(?:нет|ні|nie|no)(?:\s|$|[.,;!?])|без\s*ноч/i.test(nightColTrim)) {
        shiftType = 'day_only';
      } else if (/^(?:есть|да|так|tak|yes)(?:\s|$|[.,;!?])|ночн/i.test(nightColTrim)) {
        shiftType = 'day_and_night';
      }
    } else if (/без ночных|только дневные|одна дневная смена|1 смена.*0[5678]:00/i.test(fullLower)) {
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
    const tempHay = `${rawTitle.toLowerCase()} ${fullLower}`;
    if (/(?:от\s*0|0°c|2-4°c|4–8\s*°c|\+6\s*до\s*\+10|-25|-30|морозильн|мрожонек|mrożon|mrozon|замороз|холодный\s*(?:цех|склад)|на улице)/i.test(tempHay)) {
      temperatureType = 'cool';
    }

    // Polish requirement
    let polishRequirement: VacancyPolishRequirement = 'none';
    if (/свободное владение польским|коммуникативн.*польск|польск.*коммуникативн|уровень\s*b1|разговорный польский/i.test(fullLower)) {
      polishRequirement = 'conversational';
    } else if (/минимальн.*польск|базов.*польск|понимание польского|уровень\s*a2|польск.*начальный/i.test(fullLower)) {
      polishRequirement = 'basic';
    }

    // Sanepid (check BOTH full description AND arrival/wyhody column like "по готовности санэпида")
    const sanepidHay = `${fullLower} ${rawArrival.toLowerCase()}`;
    const requiresSanepid =
      /(?:санитарная\s*книж|санкниж|санэпид|sanepid|сальмонелл)/i.test(sanepidHay) &&
      !/санитарная\s*книж[а-я]*\s*не\s*требует/i.test(sanepidHay);

    // Driver categories
    const driverSet = new Set<DriverCategory>();
    if (/\budt\b/i.test(`${rawTitle} ${fullRaw}`)) driverSet.add('UDT');
    if (/категории\s*b\b|прав[а-я\s]*категории\s*b|водительск[а-я\s]*прав[а-я\s]*категории\s*b/i.test(fullLower)) {
      driverSet.add('B');
    }
    if (/категории\s*c\+e|кат\.\s*c\+e/i.test(fullLower)) driverSet.add('C+E');
    else if (/категории\s*c\b/i.test(fullLower)) driverSet.add('C');
    if (/категории\s*d\b/i.test(fullLower)) driverSet.add('D');

    // PIT-0 / youth bonus
    const hasPit0Bonus = /до\s*26\s*лет|студент|pit-?2|pit-?0/i.test(fullLower);

    // Citizenships (honors "ТОЛЬКО УКР" in private note if present)
    const { codes: acceptedCitizenships, other: acceptedCitizenshipOther } =
      parseCitizenships(rawCitizenships, rawPrivateNote);

    const salarySourceText = rawSalaryCell
      ? `Оплата:\n${rawSalaryCell}\n${fullRaw}`
      : fullRaw;
    let salaryRu = extractSalaryLine(salarySourceText, cityResolution.countryCode);
    if (salaryRu === 'По договорённости') {
      if (rawSalaryCell) {
        salaryRu = rawSalaryCell.replace(/\s+/g, ' ').trim().slice(0, 90);
      } else if (!fullRaw) {
        salaryRu = 'Уточняйте у рекрутера';
      }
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
      fullRaw,
      {
        freeHousingFromNote,
        shiftType,
        rawArrival,
        hasNightCol: Boolean(nightColTrim),
      }
    );

    const cleanPublicFull = fullRaw
      ? sanitizePublicDescription(fullRaw)
      : buildStructuredPublicDescription({
          exactTown: cityResolution.exactTownName,
          resolvedHub: cityResolution.resolvedCityLabel,
          tags: tagsSet,
          rawHours,
          shiftType,
          hasNightInfo: Boolean(nightColTrim),
          housingCol: rawHousingType,
          housingPrice: rawHousingPrice,
          freeHousingFromNote,
          couplesHousing: rawCouplesHousing,
          rawContract,
          rawArrival,
          rawAge,
          requiresSanepid,
        });

    const vacancyId = `vac-imp-${cityResolution.countryCode.toLowerCase()}-${baseTs}-${rowIdx}`;
    const maxAgeLimit = parseMaxAge(rawAge, fullRaw);
    const agencyClean = options.agencyTag.trim() || schema.detectedAgencyTag || 'ITeria';

    // Strictly PRIVATE CRM metadata (never visible on public site)
    const factoryName = rawCompany
      ? `${agencyClean} — ${rawCompany}`.slice(0, 200)
      : agencyClean.slice(0, 200);

    const hasDetailedAddress =
      rawPlaceCell &&
      cityResolution.exactTownName &&
      rawPlaceCell.trim().toLowerCase() !== cityResolution.exactTownName.trim().toLowerCase();

    const privateNoteLines: string[] = [
      `Агентство: ${agencyClean}`,
      rawCompany ? `Компания в таблице: ${rawCompany}` : '',
      rawB2B ? `B2B / Оплата партнеру: ${rawB2B.replace(/\s+/g, ' ')}` : '',
      rawPrivateNote ? `Примечание из таблицы: ${rawPrivateNote.replace(/\s+/g, ' ')}` : '',
      hasDetailedAddress ? `Точный адрес из таблицы: ${rawPlaceCell}` : '',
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
      spotsLeft,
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
      rawCity: [rawPlaceCell, rawRegionCell].filter(Boolean).join(' · ') || cityResolution.resolvedCityLabel,
      rawCompany,
      rawB2B,
      rawPrivateNote,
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

export interface ParsedMessageVacancy {
  title: LocalizedText;
  salary: LocalizedText;
  shortDescription: LocalizedText;
  fullDescription: LocalizedText;
  countryCode: CountryCode;
  matchedCityId: string;
  resolvedCityLabel: string;
  matchedCategoryId: string;
  tags: VacancyTag[];
  nextArrivalDate: string;
  spotsLeft: number | null;
  requiresSanepid: boolean;
  locationRequirement: VacancyLocationRequirement;
  shiftType: VacancyShiftType;
  workHours: VacancyWorkHours;
  temperatureType: VacancyTemperatureType;
  polishRequirement: VacancyPolishRequirement;
  requiredDriverCategories: DriverCategory[];
  hasPit0Bonus: boolean;
  acceptedCitizenships: CitizenshipCode[];
  acceptedCitizenshipOther: string;
  factoryName: string;
  maxAgeLimit: number | null;
  detectedBadges: string[];
}

function escapeRegexChars(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function stripLeadingDecorators(line: string): string {
  return line
    .replace(/^[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F\u200D•·▪▫—–\-*!#✅🔥⚡💼📍💰🏠📅👥🛂✨⭐️🚀📢]+\s*/gu, '')
    .replace(/^(?:срочно|терміново|pilne|горящая|гаряча|новая вакансия|нова вакансія|вакансия|вакансія|oferta pracy|набор|набір)\s*[:!\-–—]?\s*/i, '')
    .trim();
}

function extractLabeledLine(lines: string[], labelRegex: RegExp): string {
  for (const rawLine of lines) {
    const cleaned = rawLine
      .replace(/^[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F\u200D•·▪▫\-*]+\s*/gu, '')
      .trim();
    const match = cleaned.match(labelRegex);
    if (match && match[1]) {
      return match[1].trim();
    }
  }
  return '';
}

function stripRecruiterContactLines(text: string): string {
  const lines = text.split(/\r?\n/);
  const filtered = lines.filter((line) => {
    const trimmed = line.trim();
    if (!trimmed) return true;
    // Strip lines that are purely recruiter contact/CTA lines (phone, @username, messenger links)
    const hasPhone = /(?:\+?\d[\d\s\-()]{7,}\d)/.test(trimmed);
    const hasAtHandle = /(?:^|\s)@[a-zA-Z0-9_]{3,}/.test(trimmed);
    const hasMessengerUrl = /(?:t\.me\/|wa\.me\/|viber:\/\/|whatsapp\.com)/i.test(trimmed);
    const isContactCta =
      /(?:писать|пишите|звонить|звоните|обращайтесь|контакты|контакт|телефон|вайбер|ватсап|телеграм|viber|whatsapp|telegram|подробности в лс|в личку|пишіть|телефонуйте|zadzwoń|napisz)/i.test(
        trimmed
      );
    if ((hasPhone || hasAtHandle || hasMessengerUrl) && (isContactCta || trimmed.length < 95)) {
      return false;
    }
    if (hasMessengerUrl) return false;
    return true;
  });
  return filtered
    .join('\n')
    .replace(/(?:^|\s)@[a-zA-Z0-9_]{3,}/g, '')
    .replace(/\+?\d[\d\s\-()]{8,}\d/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Instant deterministic parser for raw WhatsApp / Telegram / Viber coordinator vacancy messages.
 * Works offline in <5ms, supports all 8 European countries (including NL), extracts salary, city,
 * housing, gender/couples, arrival date, sanepid, shifts, age limit, and masks factory names for NDA.
 */
export function parseVacancyFromMessageText(
  rawText: string,
  cities: City[],
  categories: Category[]
): ParsedMessageVacancy {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  const lines = normalized
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  // 1. Extract labeled snippets where available
  const rawCityLine = extractLabeledLine(
    lines,
    /^(?:город|місто|локация|локація|место работы|місце роботи|lokalizacja|miasto|место)\s*[:\-–—]\s*(.+)$/i
  );
  const rawSalaryLine = extractLabeledLine(
    lines,
    /^(?:ставка|зарплата|оплата|зп|заработная плата|оплата труда|stawka|wynagrodzenie)\s*[:\-–—]\s*(.+)$/i
  );
  const rawFactoryLine = extractLabeledLine(
    lines,
    /^(?:завод|предприятие|підприємство|фабрика|фирма|фірма|компания|компанія|объект|об'єкт|zakład|firma|obiekt|склад)\s*[:\-–—]\s*(.+)$/i
  );
  const rawArrivalLine = extractLabeledLine(
    lines,
    /^(?:заезд|заїзд|приезд|приїзд|выход|вихід|старт|дата заезда|дата виходу|приjazd|przyjazd|start|termin)\s*[:\-–—]\s*(.+)$/i
  );
  const rawHousingLine = extractLabeledLine(
    lines,
    /^(?:жиль[её]|житло|проживание|проживання|zakwaterowanie|mieszkanie)\s*[:\-–—]\s*(.+)$/i
  );
  const rawAudienceLine = extractLabeledLine(
    lines,
    /^(?:кто нужен|хто потрібен|кандидаты|кандидати|требуются|потрібні|пол|стать|kogo szukamy|płeć)\s*[:\-–—]\s*(.+)$/i
  );
  const rawCitizenshipLine = extractLabeledLine(
    lines,
    /^(?:гражданство|громадянство|документы|документи|obywatelstwo|dokumenty|бер[её]м|приймаємо)\s*[:\-–—]\s*(.+)$/i
  );
  const rawAgeLine = extractLabeledLine(
    lines,
    /^(?:возраст|вік|wiek)\s*[:\-–—]\s*(.+)$/i
  );
  const rawSpotsLine = extractLabeledLine(
    lines,
    /^(?:места?|місць|місця|нужно|потрібно|осталось|залишилось|ilość miejsc|miejsca)\s*[:\-–—]\s*(.+)$/i
  );

  // 2. Detect Country & City (prefer explicit city line, fallback to full message)
  const detectedCountry =
    detectCountryFromText(rawCityLine) ||
    detectCountryFromText(normalized) ||
    'PL';
  const cityResolution = resolveCityForRow(
    rawCityLine || normalized.slice(0, 450),
    '',
    normalized,
    cities,
    detectedCountry
  );

  // 3. Detect private factory/brand name (to store privately and mask from public text)
  let factoryName = rawFactoryLine.replace(/[()«»"']/g, '').trim();
  if (!factoryName) {
    // Look for factory name in parentheses on the first 2 lines, e.g. "Склад одежды (Zalando)" or "Завод Bosch"
    const headerSample = lines.slice(0, 2).join(' ');
    const parenBrand = headerSample.match(/\(([A-ZА-ЯЁ][A-Za-zА-Яа-яЁё0-9&.\-\s]{2,32})\)/);
    if (
      parenBrand &&
      parenBrand[1] &&
      !/возле|около|рядом|под\s|район|біля|польш|нидерланд|герман|чех|литв|бельг|испан|франц|нетто|брутто|зл|eur|евро|м\/ж|мужч|женщ|пар/i.test(
        parenBrand[1]
      )
    ) {
      factoryName = parenBrand[1].trim();
    } else {
      const inlineBrand = headerSample.match(
        /(?:завод|фабрика|склад|фирма|предприятие|zakład)\s+[«"']?([A-Z][A-Za-z0-9&.\-]{2,26}(?:\s+[A-Z][A-Za-z0-9&.\-]{2,20})?)[»"']?/i
      );
      if (inlineBrand && inlineBrand[1]) {
        factoryName = inlineBrand[1].trim();
      }
    }
  }
  factoryName = factoryName.slice(0, 120);

  // 4. Build clean public title from first meaningful non-label line
  let rawTitleCandidate = '';
  for (const line of lines.slice(0, 5)) {
    const cleaned = stripLeadingDecorators(line);
    if (!cleaned || cleaned.length < 4) continue;
    // Skip pure metadata lines like "Город: Варшава" or "Ставка: 25 зл"
    if (
      /^(?:город|місто|локация|lokalizacja|ставка|зарплата|оплата|заезд|приезд|жиль[её]|житло|график|графік|возраст|вік|гражданство|документы|телефон|контакт)\s*[:\-–—]/i.test(
        cleaned
      )
    ) {
      continue;
    }
    rawTitleCandidate = cleaned;
    break;
  }

  if (!rawTitleCandidate) {
    rawTitleCandidate = COUNTRY_FALLBACK_TITLE[cityResolution.countryCode] || 'Вакансия в Европе';
  }

  // Mask factory name from title if detected
  let publicTitle = rawTitleCandidate;
  if (factoryName && factoryName.length >= 3) {
    const factoryRe = new RegExp(`\\(?\\s*${escapeRegexChars(factoryName)}\\s*\\)?`, 'gi');
    publicTitle = publicTitle.replace(factoryRe, ' ').replace(/\(\s*\)/g, '').replace(/\s{2,}/g, ' ').trim();
  }
  // Remove trailing price or city duplication if overly long
  publicTitle = publicTitle
    .replace(/\s*[-–—|]\s*$/, '')
    .trim()
    .slice(0, 120);
  if (publicTitle.length < 4) {
    publicTitle = COUNTRY_FALLBACK_TITLE[cityResolution.countryCode] || 'Вакансия';
  }

  // 5. Salary extraction (supports PLN & EUR)
  const salaryInput = rawSalaryLine ? `Оплата:\n${rawSalaryLine}\n${normalized}` : normalized;
  const salaryRu = extractSalaryLine(salaryInput, cityResolution.countryCode);
  const localizedSalary = buildLocalizedSalary(salaryRu);

  // 6. Category detection
  const matchedCategoryId = detectCategoryId(publicTitle, normalized, categories);

  // 7. Condition tags (housing, noExperience, men, women, couples, urgent)
  const fullLower = normalized.toLowerCase();
  const audienceHay = `${rawAudienceLine} ${normalized}`.toLowerCase();
  const tagsSet = new Set<VacancyTag>();

  if (
    /мужчин|чоловік|mężczyzn|хлопц|парн|\bм\s*\/\s*ж\b|\bм,\s*ж\b|для\s*муж|мужч\b/i.test(
      audienceHay
    )
  ) {
    tagsSet.add('forMen');
  }
  if (
    /женщин|жінк|жінок|kobiet|девуш|дівчат|\bм\s*\/\s*ж\b|\bм,\s*ж\b|для\s*жен|женщ\b/i.test(
      audienceHay
    )
  ) {
    tagsSet.add('forWomen');
  }
  if (/пар[аы]?\b|семейн|сімейн|для\s*пар|par[ay]?\b|м\/ж\/п/i.test(audienceHay)) {
    tagsSet.add('forCouples');
  }

  const housingHay = `${rawHousingLine} ${normalized}`.toLowerCase();
  const explicitlyNoHousing =
    /жиль[её]\s*(?:не\s*предоставля|нет|сво[её])|житло\s*(?:не\s*нада|немає|своє)|без\s*жиль|без\s*житл|brak\s*zakwaterowania|на\s*сво[её]м\s*жиль/i.test(
      housingHay
    );
  const mentionsHousing =
    Boolean(rawHousingLine) ||
    /(?:жиль[её]|житло|проживание|проживання|хостел|квартира|дом\s+для|zakwaterowanie|mieszkanie)/i.test(
      housingHay
    );
  if (mentionsHousing && !explicitlyNoHousing) {
    tagsSet.add('housing');
  }

  if (
    /без\s*опыта|без\s*досвіду|bez\s*doświadczenia|обучают|навчаємо|обучение\s*на\s*месте|можно\s*без\s*опыта/i.test(
      fullLower
    )
  ) {
    tagsSet.add('noExperience');
  }
  if (/срочно|терміново|pilne|горящ|гаряч|на\s*завтра|на\s*уже|на\s*вже/i.test(fullLower)) {
    tagsSet.add('urgent');
  }

  // 8. Arrival date & spots
  let nextArrivalDate = parseArrivalDateToIso(rawArrivalLine);
  if (!nextArrivalDate) {
    const inlineArrival = normalized.match(
      /(?:заезд|заїзд|приезд|приїзд|выход|вихід|старт|приjazd|przyjazd|с|з|od)\s*[:\-–—]?\s*(\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?|\d{1,2}\s+(?:январ|феврал|март|апрел|ма[йя]|июн|июл|август|сентябр|октябр|ноябр|декабр|січ|лют|берез|квіт|трав|черв|лип|серп|верес|жовт|листоп|груд|stycz|lut|marc|kwiet|maj|czerw|lip|sierp|wrześ|paździer|listop|grud)[а-яёіїєa-z]*)/i
    );
    if (inlineArrival && inlineArrival[1]) {
      nextArrivalDate = parseArrivalDateToIso(inlineArrival[1]);
    }
  }

  let spotsLeft = parseSpotsLeft(rawSpotsLine);
  if (spotsLeft === null) {
    const inlineSpots = normalized.match(
      /(?:осталось|залишилось|нужно|потрібно|свободно|вільно|требуется)\s+(\d{1,2})\s*(?:мест|місц|чел|люд|муж|жен|пар|osób|miejsc)/i
    );
    if (inlineSpots && inlineSpots[1]) {
      spotsLeft = parseInt(inlineSpots[1], 10);
    }
  }

  // 9. Shifts, work hours, temperature, polish, sanepid, drivers, PIT-0, location, citizenships, age
  let shiftType: VacancyShiftType = 'day_and_night';
  if (/без\s*ноч|только\s*дневн|лише\s*денн|tylko\s*dzienn|1\s*смена/i.test(fullLower)) {
    shiftType = 'day_only';
  }

  let workHours: VacancyWorkHours = 'flexible';
  if (/10\s*[-–]\s*12|по\s*12\s*час|12\s*час|10\s*час|240|260|280|300\s*час/i.test(fullLower)) {
    workHours = '10_12h';
  } else if (/по\s*8\s*час|8\s*час/i.test(fullLower) && !/12\s*час/i.test(fullLower)) {
    workHours = '8h';
  }

  let temperatureType: VacancyTemperatureType = 'warm';
  if (
    /(?:0°c|2-4°c|4[-–]8\s*°c|\+[2-9]\s*°|\+6\s*до\s*\+10|-18|-20|-25|морозил|замороз|холодн[а-я]*\s*(?:цех|склад)|прохлад|chłodni|mroźni)/i.test(
      fullLower
    )
  ) {
    temperatureType = 'cool';
  }

  let polishRequirement: VacancyPolishRequirement = 'none';
  if (
    /свободн[а-я\s]*польск|коммуникативн[а-я\s]*польск|разговорн[а-я\s]*польск|уровень\s*b1|komunikatywny\s*polski/i.test(
      fullLower
    )
  ) {
    polishRequirement = 'conversational';
  } else if (
    /(?:базов|минимальн|начальн|понимание)[а-я\s]*польск|уровень\s*a2|podstawowy\s*polski/i.test(
      fullLower
    ) &&
    !/без\s*(?:знания\s*)?польск|польск[а-я\s]*не\s*(?:нужен|требует|обязател)/i.test(fullLower)
  ) {
    polishRequirement = 'basic';
  }

  const requiresSanepid =
    /(?:санитарн[а-я]*\s*книж|санкниж|санэпид|санпін|sanepid|сальмонелл)/i.test(fullLower) &&
    !/(?:без\s*сан|санкниж[а-я\s]*не\s*(?:нужн|требует)|sanepid[a-z\s]*nie\s*wymag)/i.test(
      fullLower
    );

  const driverSet = new Set<DriverCategory>();
  if (/\budt\b|погрузчик|кар[аы]\b|wózek\s*widłowy/i.test(normalized)) driverSet.add('UDT');
  if (/категори[ия]\s*b\b|кат\.?\s*b\b|права\s*(?:кат\.?\s*)?b\b|prawo\s*jazdy\s*(?:kat\.?\s*)?b\b/i.test(fullLower)) {
    driverSet.add('B');
  }
  if (/категори[ия]\s*c\+e|кат\.?\s*c\+e|c\+e/i.test(fullLower)) driverSet.add('C+E');
  else if (/категори[ия]\s*c\b|кат\.?\s*c\b/i.test(fullLower)) driverSet.add('C');
  if (/категори[ия]\s*d\b|кат\.?\s*d\b/i.test(fullLower)) driverSet.add('D');

  const hasPit0Bonus = /до\s*26\s*лет|до\s*26\s*рок|do\s*26|студент|student|pit-?0|pit-?2/i.test(
    fullLower
  );

  const locationRequirement: VacancyLocationRequirement =
    /только\s*в\s*польше|тільки\s*в\s*польщі|уже\s*в\s*польше|вже\s*в\s*польщі|tylko\s*w\s*polsce|находящ[а-я]*\s*в\s*польше/i.test(
      fullLower
    )
      ? 'in_poland_only'
      : 'accepts_abroad';

  const { codes: acceptedCitizenships, other: acceptedCitizenshipOther } = parseCitizenships(
    rawCitizenshipLine || normalized,
    ''
  );
  const maxAgeLimit = parseMaxAge(rawAgeLine, normalized);

  // 10. Sanitize public fullDescription & generate crisp shortDescription
  let cleanFull = sanitizePublicDescription(stripRecruiterContactLines(normalized));
  if (factoryName && factoryName.length >= 3) {
    const factoryRe = new RegExp(`\\(?\\s*${escapeRegexChars(factoryName)}\\s*\\)?`, 'gi');
    cleanFull = cleanFull
      .replace(factoryRe, '')
      .replace(/\(\s*\)/g, '')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
  }
  cleanFull = cleanFull.slice(0, 3800);

  const shortBits: string[] = [];
  if (cityResolution.exactTownName && cityResolution.exactTownName.toLowerCase() !== cityResolution.resolvedCityLabel.toLowerCase()) {
    shortBits.push(`Локация: ${cityResolution.exactTownName} (рядом с ${cityResolution.resolvedCityLabel})`);
  } else if (cityResolution.resolvedCityLabel) {
    shortBits.push(`Локация: ${cityResolution.resolvedCityLabel}`);
  }
  if (tagsSet.has('housing')) {
    shortBits.push(rawHousingLine ? `Жильё: ${rawHousingLine.slice(0, 70)}` : 'Жильё предоставляется');
  }
  if (shiftType === 'day_only') {
    shortBits.push('Только дневные смены');
  } else if (workHours === '10_12h') {
    shortBits.push('Смены по 10–12 часов');
  }
  if (tagsSet.has('forCouples')) {
    shortBits.push('Подходит для пар');
  }
  if (requiresSanepid) {
    shortBits.push('Требуется санкнижка');
  }
  const shortRu = (shortBits.join(' · ') || cleanFull.split('\n').slice(0, 2).join(' ')).slice(0, 420);

  // 11. Build concise detected badges for instant recruiter feedback
  const countryMeta = getCountryByCode(cityResolution.countryCode);
  const detectedBadges: string[] = [
    `${countryMeta.flag} ${cityResolution.resolvedCityLabel}`,
    salaryRu !== 'По договорённости' ? `💰 ${salaryRu}` : '',
    tagsSet.has('housing') ? '🏠 Жильё' : '',
    tagsSet.has('forCouples') ? '👫 Пары' : '',
    tagsSet.has('forMen') && !tagsSet.has('forWomen') ? '👨 Мужчины' : '',
    tagsSet.has('forWomen') && !tagsSet.has('forMen') ? '👩 Женщины' : '',
    tagsSet.has('forMen') && tagsSet.has('forWomen') ? '👥 М/Ж' : '',
    nextArrivalDate ? `📅 Заезд ${nextArrivalDate.slice(8, 10)}.${nextArrivalDate.slice(5, 7)}` : '',
    spotsLeft !== null ? `🔥 Мест: ${spotsLeft}` : '',
    requiresSanepid ? '🩺 Санэпид' : '',
    hasPit0Bonus ? '🎓 Студент <26 / PIT-0' : '',
    maxAgeLimit ? `🔒 Возраст ≤${maxAgeLimit} (в CRM)` : '',
    factoryName ? `🔒 Завод скрыт: ${factoryName}` : '',
  ].filter(Boolean);

  return {
    title: { ru: publicTitle, ua: publicTitle, pl: publicTitle },
    salary: localizedSalary,
    shortDescription: { ru: shortRu, ua: shortRu, pl: shortRu },
    fullDescription: { ru: cleanFull, ua: cleanFull, pl: cleanFull },
    countryCode: cityResolution.countryCode,
    matchedCityId: cityResolution.cityId,
    resolvedCityLabel: cityResolution.resolvedCityLabel,
    matchedCategoryId,
    tags: Array.from(tagsSet).slice(0, 6),
    nextArrivalDate,
    spotsLeft,
    requiresSanepid,
    locationRequirement,
    shiftType,
    workHours,
    temperatureType,
    polishRequirement,
    requiredDriverCategories: Array.from(driverSet).slice(0, 5),
    hasPit0Bonus,
    acceptedCitizenships,
    acceptedCitizenshipOther,
    factoryName,
    maxAgeLimit,
    detectedBadges,
  };
}

