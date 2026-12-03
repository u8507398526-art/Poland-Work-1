import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  firestoreDb,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  AgencyContacts,
  AppDatabase,
  Candidate,
  CandidatePayout,
  Category,
  City,
  ContactLogEntry,
  LocalizedText,
  PayoutCurrency,
  TelegramSettings,
  Vacancy,
  VacancyPrivateNote,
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

export function sanitizeVacancyPayload(v: Vacancy): Vacancy {
  const id = sanitizeId(v.id, 'vac');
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

  return {
    id,
    createdAt: clamp(c.createdAt || new Date().toISOString(), 64),
    vacancyId: c.vacancyId ? clamp(c.vacancyId, 128) : null,
    vacancyTitleSnapshot: clamp(c.vacancyTitleSnapshot, 240),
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
    categoryId: clamp(c.categoryId, 64),
    customSphere: clamp(c.customSphere, 120),
    experience: clamp(c.experience, 2000),
    documentStatus: c.documentStatus,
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
    documentExpiryDate: clamp(c.documentExpiryDate, 20),
    documentExpiryType: c.documentExpiryType,
    nextCallDate: clamp(c.nextCallDate, 20),
    contactLogs: logs,
  };
}

export async function checkIsAdminUser(
  uid: string | undefined,
  email: string | null | undefined,
  emailVerified: boolean | undefined
): Promise<boolean> {
  if (!uid || !emailVerified) return false;
  if (email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  try {
    const snap = await getDoc(doc(firestoreDb, 'admins', uid));
    return snap.exists();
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
        .map((d) => d.data() as Vacancy)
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
          return {
            ...raw,
            nextCallDate: raw.nextCallDate ?? '',
            contactLogs: Array.isArray(raw.contactLogs) ? raw.contactLogs : [],
            vacancyTitleSnapshot: raw.vacancyTitleSnapshot ?? '',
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
          note: raw.note || '',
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
  note: string
): Promise<void> {
  const cleanId = sanitizeId(vacancyId, 'vac');
  const cleanFactory = clamp(factoryName, 200);
  const cleanNote = clamp(note, 1500);
  const path = `vacancy_notes/${cleanId}`;
  const ref = doc(firestoreDb, 'vacancy_notes', cleanId);

  try {
    if (!cleanFactory && !cleanNote) {
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) {
        await deleteDoc(ref);
      }
      return;
    }

    const payload: VacancyPrivateNote = {
      vacancyId: cleanId,
      factoryName: cleanFactory,
      note: cleanNote,
      updatedAt: new Date().toISOString(),
    };
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        factoryName: payload.factoryName,
        note: payload.note,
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

  return {
    id,
    candidateId: p.candidateId ? clamp(p.candidateId, 128) : null,
    candidateName: clamp(p.candidateName, 150) || '—',
    vacancyId: p.vacancyId ? clamp(p.vacancyId, 128) : null,
    agencyName: clamp(p.agencyName, 200),
    factoryName: clamp(p.factoryName, 200),
    amount: safeAmount,
    currency: safeCurrency,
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
      });
    } else {
      await setDoc(ref, clean);
    }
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
      documentExpiryDate: clean.documentExpiryDate,
      documentExpiryType: clean.documentExpiryType,
      nextCallDate: clean.nextCallDate,
      contactLogs: clean.contactLogs,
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
    cities: config.cities.slice(0, 60).map((c) => ({
      id: sanitizeId(c.id, 'city').slice(0, 64),
      name: sanitizeLocalized(c.name, 80),
      countryCode:
        c.countryCode && ['PL', 'DE', 'ES', 'FR', 'NO'].includes(c.countryCode)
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
  const [configSnap, telegramSnap, vacSnap, candSnap] = await Promise.all([
    getDoc(doc(firestoreDb, 'public_config', 'agency')),
    getDoc(doc(firestoreDb, 'private_config', 'telegram')),
    getDocs(collection(firestoreDb, 'vacancies')),
    getDocs(collection(firestoreDb, 'candidates')),
  ]);

  // If the cloud database already has config and vacancies, do not overwrite live CRM data
  if (configSnap.exists() && !vacSnap.empty) {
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
