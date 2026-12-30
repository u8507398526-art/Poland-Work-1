export type Language = 'ua' | 'pl' | 'ru';

export interface LocalizedText {
  ua: string;
  pl: string;
  ru: string;
}

export type CountryCode = 'PL' | 'CZ' | 'LT' | 'BE' | 'NL' | 'DE' | 'ES' | 'FR';

export type CitizenshipCode = 'PL' | 'UA' | 'BY' | 'MD' | 'GE' | 'OTHER';

export interface CountryInfo {
  code: CountryCode;
  flag: string;
  name: LocalizedText;
}

export interface City {
  id: string;
  name: LocalizedText;
  countryCode?: CountryCode;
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

export type VacancyLocationRequirement = 'in_poland_only' | 'accepts_abroad';
export type VacancyShiftType = 'day_only' | 'day_and_night';
export type VacancyWorkHours = '8h' | '10_12h' | 'flexible';
export type VacancyTemperatureType = 'warm' | 'cool';
export type VacancyPolishRequirement = 'none' | 'basic' | 'conversational';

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
  nextArrivalDate?: string; // YYYY-MM-DD or ''
  spotsLeft?: number | null; // remaining spots or null if unspecified
  requiresSanepid?: boolean; // true if sanitary book (Sanepid) is required/preferred
  locationRequirement?: VacancyLocationRequirement;
  shiftType?: VacancyShiftType;
  workHours?: VacancyWorkHours;
  temperatureType?: VacancyTemperatureType;
  polishRequirement?: VacancyPolishRequirement;
  requiredDriverCategories?: DriverCategory[];
  hasPit0Bonus?: boolean;
  acceptedCitizenships?: CitizenshipCode[];
  acceptedCitizenshipOther?: string;
  maxAgeLimit?: number | null; // optional published age limit (18..80) for public candidate age filter
  updatedAt?: string;
}

export interface VacancyPrivateNote {
  vacancyId: string;
  factoryName: string;
  agencyName?: string; // strictly admin-only partner company (e.g., "Компания 5") for candidate handover checklists
  note: string;
  maxAgeLimit?: number | null; // strictly admin-only agency age limit (e.g. 45, 50, 55, 60)
  updatedAt: string;
}

export type PayoutCurrency = 'PLN' | 'EUR' | 'USD' | 'UAH';

export type PayoutWorkStage = 'departed' | 'started' | 'completed' | 'left_early';

export interface PartnerAgency {
  id: string;
  name: string;
  coordinatorName: string;
  phone: string;
  messenger: string;
  defaultAmount: number;
  defaultCurrency: PayoutCurrency;
  defaultPaymentTermDays: number;
  factories: string;
  notes: string;
  candidateChecklist?: string; // strictly admin-only handover documents/questionnaire checklist to send to candidates
  createdAt: string;
  updatedAt: string;
}

export interface CandidatePayout {
  id: string;
  candidateId: string | null;
  candidateName: string;
  vacancyId: string | null;
  agencyName: string; // рекрутинговое агентство-партнёр
  factoryName: string;
  amount: number;
  currency: PayoutCurrency;
  workStage: PayoutWorkStage; // контроль отработки (гарантийного срока)
  isPaid: boolean;
  arrivalDate: string; // YYYY-MM-DD or '' (дата передачи / прихода)
  employmentDate: string; // YYYY-MM-DD or '' (дата выхода / трудоустройства)
  paymentTermDays: number; // 0 if unset, or e.g. 14 / 30 days
  dueDate: string; // YYYY-MM-DD or '' (ожидаемая дата оплаты)
  paidDate: string; // YYYY-MM-DD or '' (фактическая дата оплаты)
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

export type CandidateDocumentFlag =
  | 'biometric_passport'
  | 'pesel_ukr'
  | 'karta_pobytu'
  | 'karta_pobytu_stamp'
  | 'work_visa'
  | 'karta_polaka'
  | 'eu_citizen'
  | 'no_passport';

export type PolishLevel = 'none' | 'basic' | 'conversational' | 'fluent';

export type SanepidStatus = 'has' | 'no' | 'willing';

export type DriverCategory = 'B' | 'C' | 'C+E' | 'D' | 'UDT';

export type ApplicantType = 'man' | 'woman' | 'couple' | 'two_people' | '';
export type RelocationReadiness = 'local_only' | 'poland_wide' | 'eu_wide';
export type CandidateLocation = 'in_poland' | 'in_eu' | 'in_ukraine';
export type StartUrgency = 'asap' | '1_2_weeks' | 'month' | 'browsing';
export type PreferredHours = '8h' | '10_12h' | 'any';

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

export type CandidateReputationTag =
  | 'reliable'
  | 'no_show'
  | 'left_early'
  | 'no_answer'
  | 'vip';

export interface Candidate {
  id: string;
  createdAt: string;
  vacancyId: string | null;
  vacancyTitleSnapshot: string;
  interestedVacancyIds?: string[];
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
  categoryIds?: string[];
  customSphere: string;
  applicantType?: ApplicantType;
  citizenship?: CitizenshipCode | '';
  citizenshipOther?: string;
  relocationReadiness?: RelocationReadiness;
  preferredCountries?: CountryCode[];
  currentLocation?: CandidateLocation;
  startUrgency?: StartUrgency;
  nightShiftsOk?: boolean;
  preferredHours?: PreferredHours;
  coldEnvironmentOk?: boolean;
  experience: string;
  documentStatus: DocumentStatus;
  documentFlags?: CandidateDocumentFlag[];
  isStudentUnder26?: boolean;
  studentStudyLocation?: 'none' | 'poland' | 'abroad';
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
  reputationTags?: CandidateReputationTag[];
  offeredVacancyIds?: string[];
  documentExpiryDate: string; // YYYY-MM-DD or ''
  documentExpiryType: DocumentExpiryType;
  nextCallDate: string; // YYYY-MM-DD or ''
  contactLogs: ContactLogEntry[];
  leadSource?: string; // e.g., tiktok, facebook, instagram, telegram, viber, referral, direct
  referredBy?: string; // optional friend name/phone who referred candidate
}

export interface RecruiterMessageTemplate {
  id: string;
  title: string;
  body: string;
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
