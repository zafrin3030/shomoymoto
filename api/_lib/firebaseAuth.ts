import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { ApiRequest } from './http.js';

const FIREBASE_JWKS_URL = new URL(
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
);

const firebaseJwks = createRemoteJWKSet(FIREBASE_JWKS_URL, {
  cacheMaxAge: 60 * 60 * 1000, // 1 hour
  cooldownDuration: 30 * 1000,
});

const UID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

export interface VerifiedFirebaseUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
}

export class AuthVerificationError extends Error {
  statusCode: 401 | 403;
  code: 'missing_token' | 'invalid_token' | 'email_not_verified';

  constructor(
    statusCode: 401 | 403,
    code: 'missing_token' | 'invalid_token' | 'email_not_verified',
    message: string,
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

function getFirebaseProjectId(): string {
  return (
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
    'shomoymoto-94e09'
  );
}

/**
 * Cryptographically verifies a Firebase Auth ID token from `Authorization: Bearer`.
 * Derives the caller's UID strictly from the verified token's `sub` claim.
 * Does NOT require a Firebase Admin service account private key.
 */
export async function verifyFirebaseBearerToken(
  req: ApiRequest,
  options?: { requireVerifiedEmail?: boolean },
): Promise<VerifiedFirebaseUser> {
  const authHeader = req.headers.authorization;
  const headerValue = Array.isArray(authHeader) ? authHeader[0] : authHeader;
  if (!headerValue || !headerValue.startsWith('Bearer ')) {
    throw new AuthVerificationError(
      401,
      'missing_token',
      'Missing Authorization Bearer token.',
    );
  }

  const token = headerValue.slice('Bearer '.length).trim();
  if (!token || token.length > 8192) {
    throw new AuthVerificationError(
      401,
      'invalid_token',
      'Malformed Authorization Bearer token.',
    );
  }

  const projectId = getFirebaseProjectId();
  const issuer = `https://securetoken.google.com/${projectId}`;

  try {
    const { payload } = await jwtVerify(token, firebaseJwks, {
      algorithms: ['RS256'],
      issuer,
      audience: projectId,
      clockTolerance: 5,
    });

    const uid = typeof payload.sub === 'string' ? payload.sub : '';
    if (!uid || !UID_PATTERN.test(uid)) {
      throw new AuthVerificationError(401, 'invalid_token', 'Invalid user subject claim.');
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 10) {
      throw new AuthVerificationError(401, 'invalid_token', 'Token auth_time is in the future.');
    }

    const email = typeof payload.email === 'string' ? payload.email : null;
    const emailVerified = payload.email_verified === true;

    if (options?.requireVerifiedEmail && !emailVerified) {
      throw new AuthVerificationError(
        403,
        'email_not_verified',
        'Please verify your email address first.',
      );
    }

    return { uid, email, emailVerified };
  } catch (err) {
    if (err instanceof AuthVerificationError) {
      throw err;
    }
    throw new AuthVerificationError(401, 'invalid_token', 'Invalid or expired Firebase ID token.');
  }
}
