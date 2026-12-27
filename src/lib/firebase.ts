import { initializeApp } from 'firebase/app';
import { browserLocalPersistence, getAuth, setPersistence } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import type { Language } from '../types/models';

// Standard enum per project guidelines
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

// Production Firebase web config for সময়মতো (shomoymoto-94e09)
const viteEnv = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env ?? {};

const firebaseConfig = {
  apiKey: viteEnv.VITE_FIREBASE_API_KEY || 'AIzaSyDAdfLPAR99gkBWqSP9_1tebbX7S2_i9aI',
  authDomain: viteEnv.VITE_FIREBASE_AUTH_DOMAIN || 'shomoymoto-94e09.firebaseapp.com',
  projectId: viteEnv.VITE_FIREBASE_PROJECT_ID || 'shomoymoto-94e09',
  storageBucket: viteEnv.VITE_FIREBASE_STORAGE_BUCKET || 'shomoymoto-94e09.firebasestorage.app',
  messagingSenderId: viteEnv.VITE_FIREBASE_MESSAGING_SENDER_ID || '404061866834',
  appId: viteEnv.VITE_FIREBASE_APP_ID || '1:404061866834:web:c3a476c8105fdba845488b',
};

const firestoreDatabaseId = viteEnv.VITE_FIREBASE_FIRESTORE_DATABASE_ID || '(default)';

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    firebaseConfig.appId &&
    !firebaseConfig.projectId.startsWith('YOUR_'),
);

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
// Connect to the project's default Firestore database (or explicit env override)
export const db = viteEnv.VITE_FIREBASE_FIRESTORE_DATABASE_ID
  ? getFirestore(app, viteEnv.VITE_FIREBASE_FIRESTORE_DATABASE_ID)
  : getFirestore(app);
export const storage = getStorage(app);

// Keep user session persisted locally across reloads
void setPersistence(auth, browserLocalPersistence).catch(() => {
  // Ignore persistence errors in restricted sandbox iframes
});

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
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
  console.error('Firestore Error:', JSON.stringify(errInfo));
  // Never surface raw JSON / auth details to users — simple message only.
  const raw = errInfo.error.toLowerCase();
  const friendly = raw.includes('permission') || raw.includes('insufficient')
    ? 'You do not have permission for this. Please sign in again and try.'
    : raw.includes('offline') || raw.includes('unavailable') || raw.includes('network')
      ? 'No internet connection. Please check your connection and try again.'
      : 'Something went wrong. Please try again in a moment.';
  const err = new Error(friendly) as Error & { code?: string };
  err.code = raw.includes('permission') ? 'permission-denied' : 'firestore-error';
  throw err;
}

export function isPermissionDeniedError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions');
}

export function formatReadableError(error: unknown, fallback: string, language: Language = 'en'): string {
  if (!error) return fallback;
  const isBn = language === 'bn';
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.startsWith('{') && raw.includes('"operationType"')) {
    try {
      const parsed = JSON.parse(raw) as FirestoreErrorInfo;
      if (parsed.error.includes('permission-denied') || parsed.error.includes('insufficient permissions')) {
        return isBn
          ? 'অনুমতি পাওয়া যায়নি। আপনার অ্যাকাউন্ট দিয়ে আবার সাইন ইন করে চেষ্টা করুন।'
          : 'Permission denied. Please verify your email or make sure you are signed into your own account.';
      }
      if (parsed.error.includes('offline') || parsed.error.includes('unavailable')) {
        return isBn
          ? 'ইন্টারনেট সংযোগ পাওয়া যাচ্ছে না। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
          : 'Network unavailable. Please check your connection and try again.';
      }
      return fallback;
    } catch {
      return fallback;
    }
  }
  if (raw.startsWith('{') || raw.includes('"authInfo"') || raw.includes('operationType')
      || /permission-denied|insufficient permissions|firestore|firebase/i.test(raw)) {
    return /permission|insufficient/i.test(raw)
      ? (isBn ? 'অনুমতি পাওয়া যায়নি। আবার সাইন ইন করে চেষ্টা করুন।' : 'Permission denied. Please sign in again and try.')
      : fallback;
  }
  return raw && raw.length <= 180 ? raw : fallback;
}

/**
 * Friendly BN/EN authentication error messages — never shows raw Firebase error codes.
 */
export function mapAuthError(error: unknown, language: Language = 'en'): string {
  const isBn = language === 'bn';
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-email':
      return isBn
        ? 'অনুগ্রহ করে একটি সঠিক ইমেইল ঠিকানা লিখুন।'
        : 'Please enter a valid email address.';
    case 'auth/user-disabled':
      return isBn
        ? 'এই অ্যাকাউন্টটি সাময়িকভাবে বন্ধ আছে।'
        : 'This account has been disabled.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
      return isBn
        ? 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।'
        : 'Incorrect email or password.';
    case 'auth/email-already-in-use':
      return isBn
        ? 'এই ইমেইল দিয়ে আগেই একটি অ্যাকাউন্ট তৈরি করা আছে। অনুগ্রহ করে লগইন করুন।'
        : 'An account already exists with this email. Please sign in instead.';
    case 'auth/weak-password':
      return isBn
        ? 'পাসওয়ার্ড অন্তত ৮ অক্ষরের হতে হবে এবং অক্ষর ও সংখ্যা থাকতে হবে।'
        : 'Please choose a stronger password (at least 8 characters with letters and numbers).';
    case 'auth/too-many-requests':
      return isBn
        ? 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ অপেক্ষা করে আবার চেষ্টা করুন।'
        : 'Too many attempts. Please wait a moment and try again.';
    case 'auth/popup-closed-by-user':
      return isBn
        ? 'গুগল সাইন-ইন সম্পন্ন হওয়ার আগেই উইন্ডোটি বন্ধ হয়ে গেছে।'
        : 'Sign-in window was closed before finishing.';
    case 'auth/popup-blocked':
      return isBn
        ? 'ব্রাউজার পপ-আপ ব্লক করেছে। পপ-আপ অনুমতি দিয়ে আবার চেষ্টা করুন।'
        : 'Your browser blocked the sign-in popup. Please allow popups and try again.';
    case 'auth/credential-already-in-use':
    case 'auth/account-exists-with-different-credential':
      return isBn
        ? 'এই ইমেইলটি অন্য একটি সাইন-ইন পদ্ধতির সাথে যুক্ত। সেই পদ্ধতিতে লগইন করুন।'
        : 'This email is already linked to a different sign-in method. Please sign in using that method.';
    case 'auth/provider-already-linked':
      return isBn
        ? 'এই অ্যাকাউন্টের সাথে গুগল আগে থেকেই যুক্ত আছে।'
        : 'Google is already linked to this account.';
    case 'auth/requires-recent-login':
      return isBn
        ? 'নিরাপত্তার জন্য সাইন আউট করে আবার লগইন করুন।'
        : 'For your security, please sign out and sign back in before continuing.';
    case 'auth/operation-not-allowed':
      return isBn
        ? 'এই সাইন-ইন পদ্ধতিটি এখনো চালু করা হয়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।'
        : 'This sign-in option is not enabled right now. Please try another option or try again later.';
    case 'auth/unauthorized-domain':
      return isBn
        ? 'এই ওয়েব ঠিকানাটি এখনো সাইন-ইনের জন্য অনুমোদিত নয়। অনুমোদিত ডোমেইন থেকে চেষ্টা করুন।'
        : 'This web address is not yet authorized for sign-in. Please open the app from an authorized domain.';
    case 'auth/network-request-failed':
      return isBn
        ? 'ইন্টারনেট সংযোগে সমস্যা হয়েছে। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
        : 'Network error while connecting. Please check your internet connection and try again.';
    default:
      return isBn
        ? 'সাইন-ইন সম্পন্ন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
        : 'Could not complete sign-in. Please try again.';
  }
}

// Startup Firestore connectivity check (non-blocking)
export async function testConnection(): Promise<boolean> {
  if (!isFirebaseConfigured) return false;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firestore client appears offline.');
      return false;
    }
    // Permission denied simply confirms the backend responded and default-deny rules are active.
    return true;
  }
}

void testConnection();

export const firebasePublicSummary = {
  projectId: firebaseConfig.projectId,
  firestoreDatabaseId,
  authDomain: firebaseConfig.authDomain,
  sparkFreeOnly: true,
};
