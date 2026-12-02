export type Language = 'ua' | 'pl' | 'ru';

export interface LocalizedText {
  ua: string;
  pl: string;
  ru: string;
}

export interface City {
  id: string;
  name: LocalizedText;
}

export interface Category {
  id: string;
  name: LocalizedText;
}

export interface AgencyContacts {
  phone: string;
  telegram: string;
  whatsapp: string;
  viber: string;
  workingHours: LocalizedText;
}

export type VacancyTag =
  | 'housing'
  | 'noExperience'
  | 'forMen'
  | 'forWomen'
  | 'forCouples'
  | 'urgent';

export type VacancyStatus = 'active' | 'archived';

export interface Vacancy {
  id: string;
  title: LocalizedText;
  cityId: string;
  categoryId: string;
  salary: LocalizedText;
  tags: VacancyTag[];
  shortDescription: LocalizedText;
  fullDescription: LocalizedText;
  status: VacancyStatus;
  createdAt: string;
}

export interface VacancyPrivateNote {
  vacancyId: string;
  factoryName: string;
  note: string;
  updatedAt: string;
}

export type PayoutCurrency = 'PLN' | 'EUR' | 'USD' | 'UAH';

export interface CandidatePayout {
  id: string;
  candidateId: string | null;
  candidateName: string;
  vacancyId: string | null;
  factoryName: string;
  amount: number;
  currency: PayoutCurrency;
  isPaid: boolean;
  arrivalDate: string; // YYYY-MM-DD or '' (дата прихода / приезда)
  employmentDate: string; // YYYY-MM-DD or '' (дата трудоустройства)
  paidDate: string; // YYYY-MM-DD or '' (дата оплаты)
  note: string;
  createdAt: string;
  updatedAt: string;
}

export type DocumentStatus =
  | 'pesel_ukr'
  | 'karta_pobytu'
  | 'work_visa'
  | 'biometrics'
  | 'eu_citizen'
  | 'other';

export type PolishLevel = 'none' | 'basic' | 'conversational' | 'fluent';

export type SanepidStatus = 'has' | 'no' | 'willing';

export type DriverCategory = 'B' | 'C' | 'C+E' | 'D' | 'UDT';

export type CandidateStatus =
  | 'new'
  | 'in_progress'
  | 'reserve'
  | 'employed'
  | 'rejected';

export type DocumentExpiryType =
  | 'work_visa'
  | 'karta_pobytu'
  | 'biometrics'
  | 'pesel_ukr'
  | 'work_permit'
  | 'other';

export type ContactLogChannel = 'phone' | 'telegram' | 'whatsapp' | 'viber' | 'note';

export interface ContactLogEntry {
  id: string;
  date: string; // ISO string
  channel: ContactLogChannel;
  text: string;
}

export interface Candidate {
  id: string;
  createdAt: string;
  vacancyId: string | null;
  vacancyTitleSnapshot: string;
  fullName: string;
  phone: string;
  messengers: {
    telegram: boolean;
    whatsapp: boolean;
    viber: boolean;
  };
  telegramUsername: string;
  age: number | null;
  currentCity: string;
  categoryId: string;
  customSphere: string;
  experience: string;
  documentStatus: DocumentStatus;
  polishLevel: PolishLevel;
  sanepid: SanepidStatus;
  hasDriverLicense: boolean;
  driverCategories: DriverCategory[];
  hasOwnCar: boolean;
  needsHousing: boolean;
  comment: string;
  rodoAccepted: boolean;
  // CRM fields
  status: CandidateStatus;
  recruiterNotes: string;
  documentExpiryDate: string; // YYYY-MM-DD or ''
  documentExpiryType: DocumentExpiryType;
  nextCallDate: string; // YYYY-MM-DD or ''
  contactLogs: ContactLogEntry[];
}

export interface TelegramSettings {
  botToken: string;
  chatId: string;
  enabled: boolean;
}

export interface AdminConfig {
  username: string;
  password: string;
  telegram: TelegramSettings;
}

export interface AppDatabase {
  version: number;
  cities: City[];
  categories: Category[];
  contacts: AgencyContacts;
  vacancies: Vacancy[];
  candidates: Candidate[];
  adminConfig: AdminConfig;
}
