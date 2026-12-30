import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  firestoreDb,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  AgencyContacts,
  AppDatabase,
  ApplicantType,
  Candidate,
  CandidateDocumentFlag,
  CandidateLocation,
  CandidatePayout,
  CandidateReputationTag,
  Category,
  CitizenshipCode,
  City,
  ContactLogEntry,
  CountryCode,
  DriverCategory,
  LocalizedText,
  PartnerAgency,
  PayoutCurrency,
  PayoutWorkStage,
  PreferredHours,
  RecruiterMessageTemplate,
  RelocationReadiness,
  StartUrgency,
  TelegramSettings,
  Vacancy,
  VacancyLocationRequirement,
  VacancyPolishRequirement,
  VacancyPrivateNote,
  VacancyShiftType,
  VacancyTemperatureType,
  VacancyWorkHours,
} from '../types';
import { createSeedDatabase } from './storageService';

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

function clamp(value: string | undefined | null, maxLen: number): string {
  return (value ?? '').trim().slice(0, maxLen);
}

function sanitizeId(raw: string, prefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return cleaned && VALID_ID_REGEX.test(cleaned) ? cleaned : `${prefix}-${Date.now()}`;
}

function sanitizeLocalized(text: LocalizedText, maxLen: number): LocalizedText {
  return {
    ru: clamp(text.ru, maxLen),
    ua: clamp(text.ua, maxLen),
    pl: clamp(text.pl, maxLen),
  };
}

const ALLOWED_DRIVER_CATEGORIES: DriverCategory[] = ['B', 'C', 'C+E', 'D', 'UDT'];
const ALLOWED_COUNTRIES: CountryCode[] = ['PL', 'CZ', 'LT', 'BE', 'NL', 'DE', 'ES', 'FR'];
const ALLOWED_APPLICANT_TYPES: ApplicantType[] = ['', 'man', 'woman', 'couple', 'two_people'];
const ALLOWED_RELOCATION: RelocationReadiness[] = ['local_only', 'poland_wide', 'eu_wide'];
const ALLOWED_LOCATIONS: CandidateLocation[] = ['in_poland', 'in_eu', 'in_ukraine'];
const ALLOWED_URGENCY: StartUrgency[] = ['asap', '1_2_weeks', 'month', 'browsing'];
const ALLOWED_PREF_HOURS: PreferredHours[] = ['8h', '10_12h', 'any'];
const ALLOWED_VAC_LOC: VacancyLocationRequirement[] = ['in_poland_only', 'accepts_abroad'];
const ALLOWED_VAC_SHIFT: VacancyShiftType[] = ['day_only', 'day_and_night'];
const ALLOWED_VAC_HOURS: VacancyWorkHours[] = ['8h', '10_12h', 'flexible'];
const ALLOWED_VAC_TEMP: VacancyTemperatureType[] = ['warm', 'cool'];
const ALLOWED_VAC_POLISH: VacancyPolishRequirement[] = ['none', 'basic', 'conversational'];
const ALLOWED_REPUTATION_TAGS: CandidateReputationTag[] = [
  'reliable',
  'no_show',
  'left_early',
  'no_answer',
  'vip',
];
const ALLOWED_CITIZENSHIPS: CitizenshipCode[] = ['PL', 'UA', 'BY', 'MD', 'GE', 'OTHER'];
const ALLOWED_DOCUMENT_FLAGS: CandidateDocumentFlag[] = [
  'biometric_passport',
  'pesel_ukr',
  'karta_pobytu',
  'karta_pobytu_stamp',
  'work_visa',
  'karta_polaka',
  'eu_citizen',
  'no_passport',
];

export function sanitizeVacancyPayload(v: Vacancy): Vacancy {
  const id = sanitizeId(v.id, 'vac');
  const parsedSpots =
    v.spotsLeft !== undefined && v.spotsLeft !== null && Number.isFinite(Number(v.spotsLeft))
      ? Math.min(500, Math.max(0, Math.round(Number(v.spotsLeft))))
      : null;
  const requiredDriverCategories = Array.from(
    new Set((v.requiredDriverCategories || []).filter((c) => ALLOWED_DRIVER_CATEGORIES.includes(c)))
  ).slice(0, 5);

  return {
    id,
    title: sanitizeLocalized(v.title, 200),
    cityId: sanitizeId(v.cityId || 'warszawa', 'city').slice(0, 64),
    categoryId: sanitizeId(v.categoryId || 'warehouse', 'cat').slice(0, 64),
    salary: sanitizeLocalized(v.salary, 120),
    tags: v.tags.slice(0, 6),
    shortDescription: sanitizeLocalized(v.shortDescription, 600),
    fullDescription: sanitizeLocalized(v.fullDescription, 4000),
    status: v.status === 'archived' ? 'archived' : 'active',
    createdAt: clamp(v.createdAt || new Date().toISOString(), 64),
    nextArrivalDate: clamp(v.nextArrivalDate, 20),
    spotsLeft: parsedSpots,
    requiresSanepid: Boolean(v.requiresSanepid),
    locationRequirement: ALLOWED_VAC_LOC.includes(v.locationRequirement as VacancyLocationRequirement)
      ? (v.locationRequirement as VacancyLocationRequirement)
      : 'accepts_abroad',
    shiftType: ALLOWED_VAC_SHIFT.includes(v.shiftType as VacancyShiftType)
      ? (v.shiftType as VacancyShiftType)
      : 'day_and_night',
    workHours: ALLOWED_VAC_HOURS.includes(v.workHours as VacancyWorkHours)
      ? (v.workHours as VacancyWorkHours)
      : '10_12h',
    temperatureType: ALLOWED_VAC_TEMP.includes(v.temperatureType as VacancyTemperatureType)
      ? (v.temperatureType as VacancyTemperatureType)
      : 'warm',
    polishRequirement: ALLOWED_VAC_POLISH.includes(v.polishRequirement as VacancyPolishRequirement)
      ? (v.polishRequirement as VacancyPolishRequirement)
      : 'none',
    requiredDriverCategories,
    hasPit0Bonus: Boolean(v.hasPit0Bonus),
    acceptedCitizenships: Array.from(
      new Set(
        (Array.isArray(v.acceptedCitizenships) ? v.acceptedCitizenships : []).filter((c) =>
          ALLOWED_CITIZENSHIPS.includes(c)
        )
      )
    ).slice(0, 6),
    acceptedCitizenshipOther: clamp(v.acceptedCitizenshipOther, 120),
    maxAgeLimit:
      v.maxAgeLimit !== undefined && v.maxAgeLimit !== null && Number.isFinite(Number(v.maxAgeLimit))
        ? Math.min(80, Math.max(18, Math.round(Number(v.maxAgeLimit))))
        : null,
    updatedAt: clamp(v.updatedAt || v.createdAt || new Date().toISOString(), 64),
  };
}

export function sanitizeCandidatePayload(c: Candidate): Candidate {
  const id = sanitizeId(c.id, 'cand');
  const clampedAge =
    c.age !== null && Number.isFinite(c.age)
      ? Math.min(90, Math.max(16, Math.round(c.age)))
      : null;

  const logs: ContactLogEntry[] = (c.contactLogs || []).slice(0, 30).map((entry) => ({
    id: sanitizeId(entry.id || `log-${Date.now()}`, 'log'),
    date: clamp(entry.date || new Date().toISOString(), 64),
    channel: entry.channel,
    text: clamp(entry.text, 500),
  }));

  const cleanedCategoryIds = Array.from(
    new Set(
      (Array.isArray(c.categoryIds) ? c.categoryIds : c.categoryId ? [c.categoryId] : [])
        .map((x) => clamp(x, 64))
        .filter(Boolean)
    )
  ).slice(0, 10);
  const primaryCategoryId = clamp(c.categoryId || cleanedCategoryIds[0] || '', 64);

  const cleanedCountries = Array.from(
    new Set(
      (Array.isArray(c.preferredCountries) ? c.preferredCountries : []).filter((code) =>
        ALLOWED_COUNTRIES.includes(code)
      )
    )
  ).slice(0, 7);

  const cleanedApplicantType: ApplicantType = ALLOWED_APPLICANT_TYPES.includes(
    (c.applicantType ?? '') as ApplicantType
  )
    ? ((c.applicantType ?? '') as ApplicantType)
    : '';
  const cleanedRelocation: RelocationReadiness = ALLOWED_RELOCATION.includes(
    c.relocationReadiness as RelocationReadiness
  )
    ? (c.relocationReadiness as RelocationReadiness)
    : 'poland_wide';
  const cleanedLocation: CandidateLocation = ALLOWED_LOCATIONS.includes(
    c.currentLocation as CandidateLocation
  )
    ? (c.currentLocation as CandidateLocation)
    : 'in_poland';
  const cleanedUrgency: StartUrgency = ALLOWED_URGENCY.includes(c.startUrgency as StartUrgency)
    ? (c.startUrgency as StartUrgency)
    : 'asap';
  const cleanedPrefHours: PreferredHours = ALLOWED_PREF_HOURS.includes(
    c.preferredHours as PreferredHours
  )
    ? (c.preferredHours as PreferredHours)
    : 'any';

  const cleanedInterestedIds = Array.from(
    new Set(
      (Array.isArray(c.interestedVacancyIds) ? c.interestedVacancyIds : [])
        .map((x) => clamp(x, 128))
        .filter(Boolean)
    )
  ).slice(0, 10);

  const cleanedReputationTags = Array.from(
    new Set(
      (Array.isArray(c.reputationTags) ? c.reputationTags : []).filter((tag) =>
        ALLOWED_REPUTATION_TAGS.includes(tag)
      )
    )
  ).slice(0, 5);

  const cleanedDocumentFlags = Array.from(
    new Set(
      (Array.isArray(c.documentFlags) ? c.documentFlags : []).filter((flag) =>
        ALLOWED_DOCUMENT_FLAGS.includes(flag)
      )
    )
  ).slice(0, 8);

  const cleanedOfferedIds = Array.from(
    new Set(
      (Array.isArray(c.offeredVacancyIds) ? c.offeredVacancyIds : [])
        .map((x) => clamp(x, 128))
        .filter(Boolean)
    )
  ).slice(0, 50);

  const rawStudyLoc = c.studentStudyLocation;
  const cleanedStudentStudyLocation: 'none' | 'poland' | 'abroad' =
    clampedAge !== null && clampedAge >= 26
      ? 'none'
      : rawStudyLoc === 'poland' || rawStudyLoc === 'abroad' || rawStudyLoc === 'none'
        ? rawStudyLoc
        : c.isStudentUnder26
          ? 'poland'
          : 'none';
  const cleanedIsStudentUnder26 =
    clampedAge !== null && clampedAge >= 26
      ? false
      : cleanedStudentStudyLocation !== 'none';

  return {
    id,
    createdAt: clamp(c.createdAt || new Date().toISOString(), 64),
    vacancyId: c.vacancyId ? clamp(c.vacancyId, 128) : null,
    vacancyTitleSnapshot: clamp(c.vacancyTitleSnapshot, 240),
    interestedVacancyIds: cleanedInterestedIds,
    fullName: clamp(c.fullName, 150),
    phone: clamp(c.phone, 40),
    messengers: {
      telegram: Boolean(c.messengers.telegram),
      whatsapp: Boolean(c.messengers.whatsapp),
      viber: Boolean(c.messengers.viber),
    },
    telegramUsername: clamp(c.telegramUsername, 80),
    age: clampedAge,
    currentCity: clamp(c.currentCity, 100),
    categoryId: primaryCategoryId,
    categoryIds: cleanedCategoryIds,
    customSphere: clamp(c.customSphere, 120),
    applicantType: cleanedApplicantType,
    citizenship: ALLOWED_CITIZENSHIPS.includes(c.citizenship as CitizenshipCode)
      ? (c.citizenship as CitizenshipCode)
      : '',
    citizenshipOther: clamp(c.citizenshipOther, 80),
    relocationReadiness: cleanedRelocation,
    preferredCountries: cleanedCountries.length > 0 ? cleanedCountries : ['PL'],
    currentLocation: cleanedLocation,
    startUrgency: cleanedUrgency,
    nightShiftsOk: c.nightShiftsOk === undefined ? true : Boolean(c.nightShiftsOk),
    preferredHours: cleanedPrefHours,
    coldEnvironmentOk: c.coldEnvironmentOk === undefined ? true : Boolean(c.coldEnvironmentOk),
    experience: clamp(c.experience, 2000),
    documentStatus: c.documentStatus,
    documentFlags: cleanedDocumentFlags,
    isStudentUnder26: cleanedIsStudentUnder26,
    studentStudyLocation: cleanedStudentStudyLocation,
    polishLevel: c.polishLevel,
    sanepid: c.sanepid,
    hasDriverLicense: Boolean(c.hasDriverLicense),
    driverCategories: (c.driverCategories || []).slice(0, 5),
    hasOwnCar: Boolean(c.hasOwnCar),
    needsHousing: Boolean(c.needsHousing),
    comment: clamp(c.comment, 1500),
    rodoAccepted: true,
    status: c.status,
    recruiterNotes: clamp(c.recruiterNotes, 3000),
    reputationTags: cleanedReputationTags,
    offeredVacancyIds: cleanedOfferedIds,
    documentExpiryDate: clamp(c.documentExpiryDate, 20),
    documentExpiryType: c.documentExpiryType,
    nextCallDate: clamp(c.nextCallDate, 20),
    contactLogs: logs,
    leadSource: clamp(c.leadSource, 40) || 'direct',
    referredBy: clamp(c.referredBy, 120),
  };
}

export const BOOTSTRAPPED_ADMIN_EMAIL = 'u8507398526@gmail.com';
export const BOOTSTRAPPED_ADMIN_EMAILS = [
  'u8507398526@gmail.com',
  'gurtowaia.n@gmail.com',
] as const;

export interface AdminVerifyResult {
  isAdmin: boolean;
  reason: 'verified' | 'unverified_email' | 'denied' | 'quota' | 'network';
  errorMessage?: string;
}

export async function verifyAdminAccess(
  user: {
    uid: string;
    email: string | null;
    emailVerified: boolean;
    getIdToken: (forceRefresh?: boolean) => Promise<string>;
  } | null
): Promise<AdminVerifyResult> {
  if (!user || !user.uid) {
    return { isAdmin: false, reason: 'denied' };
  }
  if (!user.emailVerified) {
    return { isAdmin: false, reason: 'unverified_email' };
  }

  const probe = async () => {
    await getDoc(doc(firestoreDb, 'private_config', 'telegram'));
  };

  try {
    await user.getIdToken(false);
    await probe();
    return { isAdmin: true, reason: 'verified' };
  } catch (firstErr) {
    const firstMsg = firstErr instanceof Error ? firstErr.message : String(firstErr);
    const firstLower = firstMsg.toLowerCase();
    if (firstLower.includes('quota') || firstLower.includes('resource-exhausted')) {
      return { isAdmin: false, reason: 'quota', errorMessage: firstMsg };
    }
    // Retry once after forcing a fresh ID token (handles post-popup token propagation race)
    try {
      await user.getIdToken(true);
      await new Promise((resolve) => window.setTimeout(resolve, 350));
      await probe();
      return { isAdmin: true, reason: 'verified' };
    } catch (retryErr) {
      const msg =
        retryErr instanceof Error
          ? retryErr.message
          : firstErr instanceof Error
            ? firstErr.message
            : String(retryErr);
      const lower = msg.toLowerCase();
      if (lower.includes('quota') || lower.includes('resource-exhausted')) {
        return { isAdmin: false, reason: 'quota', errorMessage: msg };
      }
      if (lower.includes('permission') || lower.includes('insufficient')) {
        return { isAdmin: false, reason: 'denied', errorMessage: msg };
      }
      return { isAdmin: false, reason: 'network', errorMessage: msg };
    }
  }
}

export async function checkIsAdminUser(
  uid: string | undefined,
  _email: string | null | undefined,
  emailVerified: boolean | undefined
): Promise<boolean> {
  if (!uid || !emailVerified) return false;
  try {
    await getDoc(doc(firestoreDb, 'private_config', 'telegram'));
    return true;
  } catch {
    return false;
  }
}

export function subscribePublicConfig(
  onData: (config: { cities: City[]; categories: Category[]; contacts: AgencyContacts } | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'public_config/agency';
  return onSnapshot(
    doc(firestoreDb, 'public_config', 'agency'),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data() as {
        cities: City[];
        categories: Category[];
        contacts: AgencyContacts;
      };
      onData({
        cities: data.cities || [],
        categories: data.categories || [],
        contacts: data.contacts,
      });
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

function normalizeVacancyDoc(raw: Partial<Vacancy>): Vacancy {
  return {
    ...raw,
    nextArrivalDate: raw.nextArrivalDate || '',
    spotsLeft:
      typeof raw.spotsLeft === 'number' && Number.isFinite(raw.spotsLeft)
        ? raw.spotsLeft
        : null,
    requiresSanepid: Boolean(raw.requiresSanepid),
    locationRequirement: ALLOWED_VAC_LOC.includes(
      raw.locationRequirement as VacancyLocationRequirement
    )
      ? (raw.locationRequirement as VacancyLocationRequirement)
      : 'accepts_abroad',
    shiftType: ALLOWED_VAC_SHIFT.includes(raw.shiftType as VacancyShiftType)
      ? (raw.shiftType as VacancyShiftType)
      : 'day_and_night',
    workHours: ALLOWED_VAC_HOURS.includes(raw.workHours as VacancyWorkHours)
      ? (raw.workHours as VacancyWorkHours)
      : '10_12h',
    temperatureType: ALLOWED_VAC_TEMP.includes(
      raw.temperatureType as VacancyTemperatureType
    )
      ? (raw.temperatureType as VacancyTemperatureType)
      : 'warm',
    polishRequirement: ALLOWED_VAC_POLISH.includes(
      raw.polishRequirement as VacancyPolishRequirement
    )
      ? (raw.polishRequirement as VacancyPolishRequirement)
      : 'none',
    requiredDriverCategories: Array.isArray(raw.requiredDriverCategories)
      ? raw.requiredDriverCategories.filter((c) => ALLOWED_DRIVER_CATEGORIES.includes(c))
      : [],
    hasPit0Bonus: Boolean(raw.hasPit0Bonus),
    acceptedCitizenships: Array.isArray(raw.acceptedCitizenships)
      ? raw.acceptedCitizenships.filter((c) => ALLOWED_CITIZENSHIPS.includes(c))
      : [],
    acceptedCitizenshipOther: raw.acceptedCitizenshipOther ?? '',
    maxAgeLimit:
      typeof raw.maxAgeLimit === 'number' &&
      Number.isFinite(raw.maxAgeLimit) &&
      raw.maxAgeLimit >= 18 &&
      raw.maxAgeLimit <= 80
        ? Math.round(raw.maxAgeLimit)
        : null,
    updatedAt: raw.updatedAt || raw.createdAt || '',
  } as Vacancy;
}

export async function fetchPublicConfigOnce(): Promise<{
  cities: City[];
  categories: Category[];
  contacts: AgencyContacts;
} | null> {
  const snap = await getDoc(doc(firestoreDb, 'public_config', 'agency'));
  if (!snap.exists()) return null;
  const data = snap.data() as {
    cities: City[];
    categories: Category[];
    contacts: AgencyContacts;
  };
  return {
    cities: data.cities || [],
    categories: data.categories || [],
    contacts: data.contacts,
  };
}

export async function fetchActiveVacanciesOnce(): Promise<Vacancy[]> {
  const q = query(collection(firestoreDb, 'vacancies'), where('status', '==', 'active'));
  const snapshot = await getDocs(q);
  return snapshot.docs
    .map((d) => normalizeVacancyDoc(d.data() as Partial<Vacancy>))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function subscribeVacancies(
  isAdmin: boolean,
  onData: (vacancies: Vacancy[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'vacancies';
  const ref = isAdmin
    ? collection(firestoreDb, 'vacancies')
    : query(collection(firestoreDb, 'vacancies'), where('status', '==', 'active'));

  return onSnapshot(
    ref,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => normalizeVacancyDoc(d.data() as Partial<Vacancy>))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeCandidates(
  onData: (candidates: Candidate[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'candidates';
  return onSnapshot(
    collection(firestoreDb, 'candidates'),
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => {
          const raw = d.data() as Partial<Candidate>;
          const hydratedCategoryIds = Array.isArray(raw.categoryIds)
            ? raw.categoryIds
            : raw.categoryId
              ? [raw.categoryId]
              : [];
          return {
            ...raw,
            categoryIds: hydratedCategoryIds,
            applicantType: raw.applicantType ?? '',
            citizenship: ALLOWED_CITIZENSHIPS.includes(raw.citizenship as CitizenshipCode)
              ? (raw.citizenship as CitizenshipCode)
              : '',
            citizenshipOther: raw.citizenshipOther ?? '',
            relocationReadiness: raw.relocationReadiness,
            preferredCountries: Array.isArray(raw.preferredCountries)
              ? raw.preferredCountries
              : undefined,
            currentLocation: raw.currentLocation,
            startUrgency: raw.startUrgency,
            nightShiftsOk: raw.nightShiftsOk,
            preferredHours: raw.preferredHours,
            coldEnvironmentOk: raw.coldEnvironmentOk,
            nextCallDate: raw.nextCallDate ?? '',
            contactLogs: Array.isArray(raw.contactLogs) ? raw.contactLogs : [],
            vacancyTitleSnapshot: raw.vacancyTitleSnapshot ?? '',
            interestedVacancyIds: Array.isArray(raw.interestedVacancyIds)
              ? raw.interestedVacancyIds
              : [],
            reputationTags: Array.isArray(raw.reputationTags)
              ? raw.reputationTags.filter((tag) => ALLOWED_REPUTATION_TAGS.includes(tag))
              : [],
            documentFlags: Array.isArray(raw.documentFlags)
              ? raw.documentFlags.filter((flag) => ALLOWED_DOCUMENT_FLAGS.includes(flag))
              : [],
            isStudentUnder26: Boolean(raw.isStudentUnder26),
            studentStudyLocation:
              raw.studentStudyLocation === 'poland' ||
              raw.studentStudyLocation === 'abroad' ||
              raw.studentStudyLocation === 'none'
                ? raw.studentStudyLocation
                : undefined,
            offeredVacancyIds: Array.isArray(raw.offeredVacancyIds)
              ? raw.offeredVacancyIds.filter((id): id is string => typeof id === 'string')
              : [],
            leadSource: raw.leadSource || 'direct',
            referredBy: raw.referredBy || '',
          } as Candidate;
        })
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribePrivateTelegram(
  onData: (telegram: TelegramSettings) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'private_config/telegram';
  return onSnapshot(
    doc(firestoreDb, 'private_config', 'telegram'),
    (snap) => {
      if (!snap.exists()) {
        onData({ botToken: '', chatId: '', enabled: false });
        return;
      }
      const data = snap.data() as { telegram?: TelegramSettings };
      onData({
        botToken: data.telegram?.botToken || '',
        chatId: data.telegram?.chatId || '',
        enabled: Boolean(data.telegram?.enabled),
      });
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribePrivateMessageTemplates(
  onData: (
    templates: RecruiterMessageTemplate[] | null,
    handoverIntro?: string
  ) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'private_config/templates';
  return onSnapshot(
    doc(firestoreDb, 'private_config', 'templates'),
    (snap) => {
      if (!snap.exists()) {
        onData(null, '');
        return;
      }
      const data = snap.data() as { templates?: unknown; handoverIntro?: unknown };
      const savedIntro =
        typeof data.handoverIntro === 'string' ? clamp(data.handoverIntro, 1500) : '';
      if (!Array.isArray(data.templates)) {
        onData(null, savedIntro);
        return;
      }
      const cleaned: RecruiterMessageTemplate[] = data.templates
        .slice(0, 20)
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item, idx) => ({
          id: sanitizeId(String(item.id || `tpl-${idx + 1}`), 'tpl'),
          title: clamp(String(item.title || ''), 120),
          body: clamp(String(item.body || ''), 2000),
        }))
        .filter((item) => item.title && item.body);
      onData(cleaned, savedIntro);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function savePrivateMessageTemplatesToCloud(
  templates: RecruiterMessageTemplate[],
  handoverIntro?: string
): Promise<void> {
  const path = 'private_config/templates';
  const cleaned = templates
    .slice(0, 20)
    .map((item, idx) => ({
      id: sanitizeId(item.id || `tpl-${idx + 1}`, 'tpl'),
      title: clamp(item.title, 120),
      body: clamp(item.body, 2000),
    }))
    .filter((item) => item.title && item.body);

  const payload: {
    templates: RecruiterMessageTemplate[];
    handoverIntro?: string;
    updatedAt: string;
  } = {
    templates: cleaned,
    updatedAt: new Date().toISOString(),
  };

  if (typeof handoverIntro === 'string') {
    payload.handoverIntro = clamp(handoverIntro, 1500);
  }

  try {
    await setDoc(doc(firestoreDb, 'private_config', 'templates'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeVacancyNotes(
  onData: (notes: Record<string, VacancyPrivateNote>) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'vacancy_notes';
  return onSnapshot(
    collection(firestoreDb, 'vacancy_notes'),
    (snapshot) => {
      const map: Record<string, VacancyPrivateNote> = {};
      snapshot.docs.forEach((d) => {
        const raw = d.data() as Partial<VacancyPrivateNote>;
        const id = raw.vacancyId || d.id;
        map[id] = {
          vacancyId: id,
          factoryName: raw.factoryName || '',
          agencyName: raw.agencyName || '',
          note: raw.note || '',
          maxAgeLimit:
            typeof raw.maxAgeLimit === 'number' && Number.isFinite(raw.maxAgeLimit)
              ? raw.maxAgeLimit
              : null,
          updatedAt: raw.updatedAt || '',
        };
      });
      onData(map);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function saveVacancyNoteToCloud(
  vacancyId: string,
  factoryName: string,
  note: string,
  maxAgeLimit?: number | null,
  agencyName?: string
): Promise<void> {
  const cleanId = sanitizeId(vacancyId, 'vac');
  const cleanFactory = clamp(factoryName, 200);
  const cleanAgency = clamp(agencyName || '', 200);
  const cleanNote = clamp(note, 1500);
  const cleanMaxAge =
    maxAgeLimit !== undefined && maxAgeLimit !== null && Number.isFinite(Number(maxAgeLimit))
      ? Math.min(80, Math.max(18, Math.round(Number(maxAgeLimit))))
      : null;
  const path = `vacancy_notes/${cleanId}`;
  const ref = doc(firestoreDb, 'vacancy_notes', cleanId);

  try {
    if (!cleanFactory && !cleanAgency && !cleanNote && cleanMaxAge === null) {
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) {
        await deleteDoc(ref);
      }
      return;
    }

    const payload: VacancyPrivateNote = {
      vacancyId: cleanId,
      factoryName: cleanFactory,
      agencyName: cleanAgency,
      note: cleanNote,
      maxAgeLimit: cleanMaxAge,
      updatedAt: new Date().toISOString(),
    };
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        factoryName: payload.factoryName,
        agencyName: payload.agencyName || '',
        note: payload.note,
        maxAgeLimit: payload.maxAgeLimit ?? null,
        updatedAt: payload.updatedAt,
      });
    } else {
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteVacancyNoteFromCloud(vacancyId: string): Promise<void> {
  const cleanId = sanitizeId(vacancyId, 'vac');
  const path = `vacancy_notes/${cleanId}`;
  try {
    const ref = doc(firestoreDb, 'vacancy_notes', cleanId);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await deleteDoc(ref);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const ALLOWED_PAYOUT_CURRENCIES: PayoutCurrency[] = ['PLN', 'EUR', 'USD', 'UAH'];
const ALLOWED_WORK_STAGES: PayoutWorkStage[] = ['departed', 'started', 'completed', 'left_early'];

export function sanitizeCandidatePayoutPayload(p: CandidatePayout): CandidatePayout {
  const id = sanitizeId(p.id, 'pay');
  const nowIso = new Date().toISOString();
  const parsedAmount = Number(p.amount);
  const safeAmount =
    Number.isFinite(parsedAmount) && parsedAmount >= 0
      ? Math.min(1000000, Math.round(parsedAmount * 100) / 100)
      : 0;
  const safeCurrency: PayoutCurrency = ALLOWED_PAYOUT_CURRENCIES.includes(p.currency)
    ? p.currency
    : 'PLN';
  const parsedTerm = Number(p.paymentTermDays);
  const safeTermDays =
    Number.isFinite(parsedTerm) && parsedTerm >= 0
      ? Math.min(365, Math.round(parsedTerm))
      : 0;
  const safeStage: PayoutWorkStage = ALLOWED_WORK_STAGES.includes(p.workStage)
    ? p.workStage
    : p.isPaid
      ? 'completed'
      : p.employmentDate
        ? 'started'
        : 'departed';

  return {
    id,
    candidateId: p.candidateId ? clamp(p.candidateId, 128) : null,
    candidateName: clamp(p.candidateName, 150) || '—',
    vacancyId: p.vacancyId ? clamp(p.vacancyId, 128) : null,
    agencyName: clamp(p.agencyName, 200),
    factoryName: clamp(p.factoryName, 200),
    amount: safeAmount,
    currency: safeCurrency,
    workStage: safeStage,
    isPaid: Boolean(p.isPaid),
    arrivalDate: clamp(p.arrivalDate, 20),
    employmentDate: clamp(p.employmentDate, 20),
    paymentTermDays: safeTermDays,
    dueDate: clamp(p.dueDate, 20),
    paidDate: clamp(p.paidDate, 20),
    note: clamp(p.note, 1000),
    createdAt: clamp(p.createdAt || nowIso, 64),
    updatedAt: clamp(p.updatedAt || nowIso, 64),
  };
}

export function subscribeCandidatePayouts(
  onData: (payouts: CandidatePayout[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'candidate_payouts';
  return onSnapshot(
    collection(firestoreDb, 'candidate_payouts'),
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => {
          const raw = d.data() as Partial<CandidatePayout>;
          const inferredStage: PayoutWorkStage = ALLOWED_WORK_STAGES.includes(
            raw.workStage as PayoutWorkStage
          )
            ? (raw.workStage as PayoutWorkStage)
            : raw.isPaid
              ? 'completed'
              : raw.employmentDate
                ? 'started'
                : 'departed';
          return {
            id: raw.id || d.id,
            candidateId: raw.candidateId ?? null,
            candidateName: raw.candidateName || '',
            vacancyId: raw.vacancyId ?? null,
            agencyName: raw.agencyName || '',
            factoryName: raw.factoryName || '',
            amount: typeof raw.amount === 'number' && Number.isFinite(raw.amount) ? raw.amount : 0,
            currency: ALLOWED_PAYOUT_CURRENCIES.includes(raw.currency as PayoutCurrency)
              ? (raw.currency as PayoutCurrency)
              : 'PLN',
            workStage: inferredStage,
            isPaid: Boolean(raw.isPaid),
            arrivalDate: raw.arrivalDate || '',
            employmentDate: raw.employmentDate || '',
            paymentTermDays:
              typeof raw.paymentTermDays === 'number' && Number.isFinite(raw.paymentTermDays)
                ? raw.paymentTermDays
                : 0,
            dueDate: raw.dueDate || '',
            paidDate: raw.paidDate || '',
            note: raw.note || '',
            createdAt: raw.createdAt || '',
            updatedAt: raw.updatedAt || '',
          } as CandidatePayout;
        })
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function saveCandidatePayoutToCloud(payout: CandidatePayout): Promise<void> {
  const clean = sanitizeCandidatePayoutPayload({
    ...payout,
    updatedAt: new Date().toISOString(),
  });
  const path = `candidate_payouts/${clean.id}`;
  try {
    const ref = doc(firestoreDb, 'candidate_payouts', clean.id);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        candidateId: clean.candidateId,
        candidateName: clean.candidateName,
        vacancyId: clean.vacancyId,
        agencyName: clean.agencyName,
        factoryName: clean.factoryName,
        amount: clean.amount,
        currency: clean.currency,
        workStage: clean.workStage,
        isPaid: clean.isPaid,
        arrivalDate: clean.arrivalDate,
        employmentDate: clean.employmentDate,
        paymentTermDays: clean.paymentTermDays,
        dueDate: clean.dueDate,
        paidDate: clean.paidDate,
        note: clean.note,
        updatedAt: clean.updatedAt,
      });
    } else {
      await setDoc(ref, clean);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCandidatePayoutFromCloud(payoutId: string): Promise<void> {
  const cleanId = sanitizeId(payoutId, 'pay');
  const path = `candidate_payouts/${cleanId}`;
  try {
    const ref = doc(firestoreDb, 'candidate_payouts', cleanId);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await deleteDoc(ref);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function sanitizePartnerAgencyPayload(a: PartnerAgency): PartnerAgency {
  const id = sanitizeId(a.id, 'ag');
  const nowIso = new Date().toISOString();
  const parsedAmount = Number(a.defaultAmount);
  const safeAmount =
    Number.isFinite(parsedAmount) && parsedAmount >= 0
      ? Math.min(1000000, Math.round(parsedAmount * 100) / 100)
      : 0;
  const safeCurrency: PayoutCurrency = ALLOWED_PAYOUT_CURRENCIES.includes(a.defaultCurrency)
    ? a.defaultCurrency
    : 'PLN';
  const parsedTerm = Number(a.defaultPaymentTermDays);
  const safeTermDays =
    Number.isFinite(parsedTerm) && parsedTerm >= 0
      ? Math.min(365, Math.round(parsedTerm))
      : 14;

  return {
    id,
    name: clamp(a.name, 200) || '—',
    coordinatorName: clamp(a.coordinatorName, 150),
    phone: clamp(a.phone, 40),
    messenger: clamp(a.messenger, 120),
    defaultAmount: safeAmount,
    defaultCurrency: safeCurrency,
    defaultPaymentTermDays: safeTermDays,
    factories: clamp(a.factories, 1000),
    notes: clamp(a.notes, 1500),
    candidateChecklist: clamp(a.candidateChecklist || '', 4000),
    createdAt: clamp(a.createdAt || nowIso, 64),
    updatedAt: clamp(a.updatedAt || nowIso, 64),
  };
}

export function subscribePartnerAgencies(
  onData: (agencies: PartnerAgency[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'partner_agencies';
  return onSnapshot(
    collection(firestoreDb, 'partner_agencies'),
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => {
          const raw = d.data() as Partial<PartnerAgency>;
          return {
            id: raw.id || d.id,
            name: raw.name || '',
            coordinatorName: raw.coordinatorName || '',
            phone: raw.phone || '',
            messenger: raw.messenger || '',
            defaultAmount:
              typeof raw.defaultAmount === 'number' && Number.isFinite(raw.defaultAmount)
                ? raw.defaultAmount
                : 0,
            defaultCurrency: ALLOWED_PAYOUT_CURRENCIES.includes(
              raw.defaultCurrency as PayoutCurrency
            )
              ? (raw.defaultCurrency as PayoutCurrency)
              : 'PLN',
            defaultPaymentTermDays:
              typeof raw.defaultPaymentTermDays === 'number' &&
              Number.isFinite(raw.defaultPaymentTermDays)
                ? raw.defaultPaymentTermDays
                : 14,
            factories: raw.factories || '',
            notes: raw.notes || '',
            candidateChecklist: raw.candidateChecklist || '',
            createdAt: raw.createdAt || '',
            updatedAt: raw.updatedAt || '',
          } as PartnerAgency;
        })
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function savePartnerAgencyToCloud(agency: PartnerAgency): Promise<void> {
  const clean = sanitizePartnerAgencyPayload({
    ...agency,
    updatedAt: new Date().toISOString(),
  });
  const path = `partner_agencies/${clean.id}`;
  try {
    const ref = doc(firestoreDb, 'partner_agencies', clean.id);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        name: clean.name,
        coordinatorName: clean.coordinatorName,
        phone: clean.phone,
        messenger: clean.messenger,
        defaultAmount: clean.defaultAmount,
        defaultCurrency: clean.defaultCurrency,
        defaultPaymentTermDays: clean.defaultPaymentTermDays,
        factories: clean.factories,
        notes: clean.notes,
        candidateChecklist: clean.candidateChecklist || '',
        updatedAt: clean.updatedAt,
      });
    } else {
      await setDoc(ref, clean);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePartnerAgencyFromCloud(agencyId: string): Promise<void> {
  const cleanId = sanitizeId(agencyId, 'ag');
  const path = `partner_agencies/${cleanId}`;
  try {
    const ref = doc(firestoreDb, 'partner_agencies', cleanId);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await deleteDoc(ref);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveVacancyToCloud(vacancy: Vacancy): Promise<void> {
  const clean = sanitizeVacancyPayload(vacancy);
  const path = `vacancies/${clean.id}`;
  try {
    const ref = doc(firestoreDb, 'vacancies', clean.id);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        title: clean.title,
        cityId: clean.cityId,
        categoryId: clean.categoryId,
        salary: clean.salary,
        tags: clean.tags,
        shortDescription: clean.shortDescription,
        fullDescription: clean.fullDescription,
        status: clean.status,
        nextArrivalDate: clean.nextArrivalDate || '',
        spotsLeft: clean.spotsLeft ?? null,
        requiresSanepid: Boolean(clean.requiresSanepid),
        locationRequirement: clean.locationRequirement || 'accepts_abroad',
        shiftType: clean.shiftType || 'day_and_night',
        workHours: clean.workHours || '10_12h',
        temperatureType: clean.temperatureType || 'warm',
        polishRequirement: clean.polishRequirement || 'none',
        requiredDriverCategories: clean.requiredDriverCategories || [],
        hasPit0Bonus: Boolean(clean.hasPit0Bonus),
        acceptedCitizenships: clean.acceptedCitizenships || [],
        acceptedCitizenshipOther: clean.acceptedCitizenshipOther || '',
        maxAgeLimit: clean.maxAgeLimit ?? null,
        updatedAt: new Date().toISOString(),
      });
    } else {
      await setDoc(ref, clean);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateVacancyAgeLimitInCloud(
  vacancyId: string,
  maxAgeLimit: number | null
): Promise<void> {
  const safeId = sanitizeId(vacancyId, 'vac');
  const cleanLimit =
    maxAgeLimit !== null && Number.isFinite(Number(maxAgeLimit))
      ? Math.min(80, Math.max(18, Math.round(Number(maxAgeLimit))))
      : null;
  const path = `vacancies/${safeId}`;
  try {
    await updateDoc(doc(firestoreDb, 'vacancies', safeId), {
      maxAgeLimit: cleanLimit,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteVacancyFromCloud(vacancyId: string): Promise<void> {
  const path = `vacancies/${vacancyId}`;
  try {
    await deleteDoc(doc(firestoreDb, 'vacancies', vacancyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createCandidateInCloud(candidate: Candidate): Promise<void> {
  const clean = sanitizeCandidatePayload({
    ...candidate,
    status: 'new',
    recruiterNotes: '',
    reputationTags: [],
    documentExpiryDate: '',
    nextCallDate: '',
    contactLogs: [],
  });
  const path = `candidates/${clean.id}`;
  try {
    await setDoc(doc(firestoreDb, 'candidates', clean.id), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCandidateInCloud(candidate: Candidate): Promise<void> {
  const clean = sanitizeCandidatePayload(candidate);
  const path = `candidates/${clean.id}`;
  try {
    await updateDoc(doc(firestoreDb, 'candidates', clean.id), {
      status: clean.status,
      recruiterNotes: clean.recruiterNotes,
      reputationTags: clean.reputationTags || [],
      offeredVacancyIds: clean.offeredVacancyIds || [],
      documentStatus: clean.documentStatus,
      documentFlags: clean.documentFlags || [],
      isStudentUnder26: Boolean(clean.isStudentUnder26),
      studentStudyLocation: clean.studentStudyLocation || 'none',
      documentExpiryDate: clean.documentExpiryDate,
      documentExpiryType: clean.documentExpiryType,
      nextCallDate: clean.nextCallDate,
      contactLogs: clean.contactLogs,
      citizenship: clean.citizenship || '',
      citizenshipOther: clean.citizenshipOther || '',
      leadSource: clean.leadSource || 'direct',
      referredBy: clean.referredBy || '',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCandidateFromCloud(candidateId: string): Promise<void> {
  const path = `candidates/${candidateId}`;
  try {
    await deleteDoc(doc(firestoreDb, 'candidates', candidateId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function savePublicConfigToCloud(config: {
  cities: City[];
  categories: Category[];
  contacts: AgencyContacts;
}): Promise<void> {
  const path = 'public_config/agency';
  const payload = {
    cities: config.cities.slice(0, 120).map((c) => ({
      id: sanitizeId(c.id, 'city').slice(0, 64),
      name: sanitizeLocalized(c.name, 80),
      countryCode:
        c.countryCode && ALLOWED_COUNTRIES.includes(c.countryCode)
          ? c.countryCode
          : 'PL',
    })),
    categories: config.categories.slice(0, 40).map((c) => ({
      id: sanitizeId(c.id, 'cat').slice(0, 64),
      name: sanitizeLocalized(c.name, 80),
    })),
    contacts: {
      phone: clamp(config.contacts.phone, 40),
      telegram: clamp(config.contacts.telegram, 100),
      whatsapp: clamp(config.contacts.whatsapp, 40),
      viber: clamp(config.contacts.viber, 40),
      workingHours: sanitizeLocalized(config.contacts.workingHours, 120),
    },
    updatedAt: new Date().toISOString(),
  };

  try {
    await setDoc(doc(firestoreDb, 'public_config', 'agency'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function savePrivateTelegramToCloud(telegram: TelegramSettings): Promise<void> {
  const path = 'private_config/telegram';
  const payload = {
    telegram: {
      botToken: clamp(telegram.botToken, 200),
      chatId: clamp(telegram.chatId, 80),
      enabled: Boolean(telegram.enabled),
    },
    updatedAt: new Date().toISOString(),
  };

  try {
    await setDoc(doc(firestoreDb, 'private_config', 'telegram'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function seedCloudDatabaseIfEmpty(): Promise<boolean> {
  // Fast check: 1 read instead of scanning entire vacancies & candidates collections on every login
  const configSnap = await getDoc(doc(firestoreDb, 'public_config', 'agency'));
  if (configSnap.exists()) {
    return false;
  }

  const [telegramSnap, vacSnap, candSnap] = await Promise.all([
    getDoc(doc(firestoreDb, 'private_config', 'telegram')),
    getDocs(query(collection(firestoreDb, 'vacancies'), limit(1))),
    getDocs(query(collection(firestoreDb, 'candidates'), limit(1))),
  ]);

  // If vacancies already exist in cloud, do not overwrite live CRM data
  if (!vacSnap.empty) {
    return false;
  }

  const seed = createSeedDatabase();
  let didSeed = false;

  if (!configSnap.exists()) {
    await savePublicConfigToCloud({
      cities: seed.cities,
      categories: seed.categories,
      contacts: seed.contacts,
    });
    didSeed = true;
  }

  if (!telegramSnap.exists()) {
    await savePrivateTelegramToCloud(seed.adminConfig.telegram);
    didSeed = true;
  }

  if (vacSnap.empty) {
    for (const v of seed.vacancies) {
      const clean = sanitizeVacancyPayload(v);
      const path = `vacancies/${clean.id}`;
      try {
        await setDoc(doc(firestoreDb, 'vacancies', clean.id), clean);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    }
    didSeed = true;
  }

  if (candSnap.empty) {
    for (const c of seed.candidates) {
      const clean = sanitizeCandidatePayload(c);
      const path = `candidates/${clean.id}`;
      try {
        await setDoc(doc(firestoreDb, 'candidates', clean.id), clean);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    }
    didSeed = true;
  }

  return didSeed;
}

export async function replaceCloudDatabase(
  newDb: AppDatabase,
  wipeExisting: boolean
): Promise<void> {
  if (wipeExisting) {
    const [existingVacs, existingCands] = await Promise.all([
      getDocs(collection(firestoreDb, 'vacancies')),
      getDocs(collection(firestoreDb, 'candidates')),
    ]);
    const delBatch = writeBatch(firestoreDb);
    existingVacs.docs.forEach((d) => delBatch.delete(d.ref));
    existingCands.docs.forEach((d) => delBatch.delete(d.ref));
    try {
      await delBatch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'batch_wipe');
    }
  }

  await savePublicConfigToCloud({
    cities: newDb.cities,
    categories: newDb.categories,
    contacts: newDb.contacts,
  });

  await savePrivateTelegramToCloud(newDb.adminConfig.telegram);

  for (const v of newDb.vacancies) {
    await saveVacancyToCloud(v);
  }

  for (const c of newDb.candidates) {
    const clean = sanitizeCandidatePayload(c);
    const path = `candidates/${clean.id}`;
    try {
      const ref = doc(firestoreDb, 'candidates', clean.id);
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) {
        await updateDoc(ref, {
          status: clean.status,
          recruiterNotes: clean.recruiterNotes,
          documentExpiryDate: clean.documentExpiryDate,
          documentExpiryType: clean.documentExpiryType,
          nextCallDate: clean.nextCallDate,
          contactLogs: clean.contactLogs,
        });
      } else {
        await setDoc(ref, clean);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
}
