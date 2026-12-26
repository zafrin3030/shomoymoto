/**
 * Shared Google Workspace OAuth helper (Spark free plan compatible).
 *
 * Security & privacy design:
 * - Combined least-privilege scopes only:
 *     1. `calendar.events.owned` — create/update/delete events on owned calendars only.
 *     2. `drive.file` — create/open/delete only files created or opened by Shomoymoto.
 * - OAuth access token is cached STRICTLY in memory — NEVER in localStorage,
 *   sessionStorage, or Firestore.
 * - Automatically cleared on sign-out (`onAuthStateChanged`) and on Disconnect.
 * - Because Spark free plan has no server-side backend holding refresh tokens,
 *   a page reload or token expiry (~1 hour) requires a quick re-authorization popup.
 *   We never fake silent background refresh.
 */

import {
  GoogleAuthProvider,
  linkWithPopup,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
} from 'firebase/auth';
import { auth } from './firebase';

export const GOOGLE_CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events.owned';
export const GOOGLE_DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

export const GOOGLE_WORKSPACE_SCOPES = [
  GOOGLE_CALENDAR_SCOPE,
  GOOGLE_DRIVE_SCOPE,
] as const;

let cachedAccessToken: string | null = null;
let tokenExpiresAtMs = 0;

onAuthStateChanged(auth, (user) => {
  if (!user) {
    cachedAccessToken = null;
    tokenExpiresAtMs = 0;
  }
});

export class GoogleWorkspaceAuthError extends Error {
  code: 'no_token' | 'needs_reauth' | 'popup_closed' | 'popup_blocked' | 'api_error';

  constructor(message: string, code: GoogleWorkspaceAuthError['code']) {
    super(message);
    this.name = 'GoogleWorkspaceAuthError';
    this.code = code;
  }
}

export function hasActiveGoogleWorkspaceToken(): boolean {
  return Boolean(cachedAccessToken && Date.now() < tokenExpiresAtMs - 60_000);
}

export function getGoogleWorkspaceToken(): string | null {
  return hasActiveGoogleWorkspaceToken() ? cachedAccessToken : null;
}

export function clearGoogleWorkspaceToken(): void {
  cachedAccessToken = null;
  tokenExpiresAtMs = 0;
}

function createWorkspaceProvider(forceConsent: boolean): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  for (const scope of GOOGLE_WORKSPACE_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({
    ...(forceConsent ? { prompt: 'consent' } : { prompt: 'select_account' }),
  });
  return provider;
}

/**
 * Requests combined Google Workspace scopes (Calendar + Drive `drive.file`) once
 * using Firebase Auth Google provider. Reuses the existing initialized `app`.
 */
export async function authorizeGoogleWorkspace(options?: {
  forceConsent?: boolean;
}): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new GoogleWorkspaceAuthError('Please sign in first.', 'no_token');
  }

  const provider = createWorkspaceProvider(Boolean(options?.forceConsent));
  const hasGoogleProvider = currentUser.providerData.some(
    (p) => p.providerId === 'google.com',
  );

  try {
    const result = hasGoogleProvider
      ? await reauthenticateWithPopup(currentUser, provider)
      : await linkWithPopup(currentUser, provider).catch(async (linkErr: unknown) => {
          const code =
            typeof linkErr === 'object' && linkErr !== null && 'code' in linkErr
              ? String((linkErr as { code?: unknown }).code)
              : '';
          if (code === 'auth/credential-already-in-use' || code === 'auth/provider-already-linked') {
            return signInWithPopup(auth, provider);
          }
          throw linkErr;
        });

    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new GoogleWorkspaceAuthError(
        'Google did not return an access token. Please try connecting again.',
        'no_token',
      );
    }

    cachedAccessToken = credential.accessToken;
    // Standard Google OAuth web access token lifetime is 3600s (~55 min buffer)
    tokenExpiresAtMs = Date.now() + 55 * 60 * 1000;
    return cachedAccessToken;
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new GoogleWorkspaceAuthError(
        'Google permission popup was cancelled.',
        'popup_closed',
      );
    }
    if (code === 'auth/popup-blocked') {
      throw new GoogleWorkspaceAuthError(
        'Popup was blocked by your browser. Allow popups to connect Google Workspace.',
        'popup_blocked',
      );
    }
    if (err instanceof GoogleWorkspaceAuthError) throw err;
    throw new GoogleWorkspaceAuthError(
      err instanceof Error ? err.message : 'Failed to authorize Google Workspace.',
      'api_error',
    );
  }
}
