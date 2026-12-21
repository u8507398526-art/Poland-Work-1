import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type UserCredential,
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

export const GOOGLE_WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets.readonly',
] as const;

const app = initializeApp(firebaseConfig);
export const firestoreDb = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
GOOGLE_WORKSPACE_SCOPES.forEach((scope) => googleProvider.addScope(scope));
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Strictly in-memory OAuth access token cache (never written to localStorage/sessionStorage)
let cachedGoogleSheetsAccessToken: string | null = null;
let cachedGoogleSheetsTokenEmail: string | null = null;

onAuthStateChanged(auth, (user) => {
  if (!user) {
    cachedGoogleSheetsAccessToken = null;
    cachedGoogleSheetsTokenEmail = null;
  } else if (
    cachedGoogleSheetsTokenEmail &&
    user.email &&
    user.email.toLowerCase() !== cachedGoogleSheetsTokenEmail.toLowerCase()
  ) {
    cachedGoogleSheetsAccessToken = null;
    cachedGoogleSheetsTokenEmail = null;
  }
});

export function captureGoogleAccessTokenFromResult(
  result: UserCredential
): string | null {
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const token = credential?.accessToken || null;
  if (token) {
    cachedGoogleSheetsAccessToken = token;
    cachedGoogleSheetsTokenEmail = result.user.email || null;
  }
  return token;
}

export function getGoogleSheetsAccessToken(): string | null {
  return cachedGoogleSheetsAccessToken;
}

export function getGoogleSheetsTokenEmail(): string | null {
  return cachedGoogleSheetsTokenEmail;
}

export function clearGoogleSheetsAccessToken(): void {
  cachedGoogleSheetsAccessToken = null;
  cachedGoogleSheetsTokenEmail = null;
}

export async function requestGoogleSheetsAccessToken(
  options?: { forceConsent?: boolean }
): Promise<{ accessToken: string; email: string | null }> {
  const sheetsProvider = new GoogleAuthProvider();
  GOOGLE_WORKSPACE_SCOPES.forEach((scope) => sheetsProvider.addScope(scope));
  sheetsProvider.setCustomParameters({
    prompt: options?.forceConsent ? 'consent select_account' : 'select_account',
  });

  const result = await signInWithPopup(auth, sheetsProvider);
  const token = captureGoogleAccessTokenFromResult(result);
  if (!token) {
    throw new Error('GOOGLE_SHEETS_TOKEN_MISSING');
  }
  return {
    accessToken: token,
    email: result.user.email || null,
  };
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
