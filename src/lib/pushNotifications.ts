import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';
import { app, db } from './firebase';

// Public VAPID key (safe in the client bundle — it identifies the app server
// to the browser push service; it cannot send messages by itself).
const VAPID_PUBLIC_KEY =
  'BDWve_CIXZ7q7DFDjVUCfPjwLfQaAQBCuP86YHJe40TmlNTXbRwykgwiNt4hqkKitEl6pUKxnWsmC2tiZ0v2Fww';

export const NOTIFICATION_PERMISSION_EVENT = 'shomoymoto:notification-permission';

let foregroundHandlerReady = false;
let registrationInFlight: Promise<boolean> | null = null;

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Registers this browser for FCM web push and saves the token under the
 * signed-in user's own Firestore workspace. Safe to call repeatedly:
 * the token document id is a hash of the token, so re-registering the
 * same browser just refreshes updatedAt. Returns false (never throws)
 * when push is unsupported, permission is not granted, or anything fails.
 */
export async function registerPushToken(uid: string): Promise<boolean> {
  if (!uid || !isPushSupported() || Notification.permission !== 'granted') return false;
  if (registrationInFlight) return registrationInFlight;

  registrationInFlight = (async (): Promise<boolean> => {
    try {
      if (!(await isSupported())) return false;

      // Explicit scope so the messaging worker never fights the PWA
      // (vite-plugin-pwa / Workbox) service worker that owns '/'.
      const registration = await navigator.serviceWorker.register(
        '/firebase-messaging-sw.js',
        { scope: '/firebase-cloud-messaging-push-scope' },
      );

      const messaging = getMessaging(app);
      const token = await getToken(messaging, {
        vapidKey: VAPID_PUBLIC_KEY,
        serviceWorkerRegistration: registration,
      });
      if (!token) return false;

      const tokenHash = await sha256Hex(token);
      await updateDoc(doc(db, 'users', uid), { pushEnabled: true }).catch(() => undefined);
      await setDoc(doc(db, 'users', uid, 'pushTokens', tokenHash), {
        token,
        updatedAt: serverTimestamp(),
        userAgent: navigator.userAgent.slice(0, 512),
      });

      if (!foregroundHandlerReady) {
        foregroundHandlerReady = true;
        onMessage(messaging, (payload) => {
          try {
            if (Notification.permission !== 'granted') return;
            const title = payload.notification?.title || 'সময়মতো';
            const body = payload.notification?.body || '';
            new Notification(title, { body, icon: '/pwa-192x192.png' });
          } catch {
            // Foreground notification display is best-effort only.
          }
        });
      }
      return true;
    } catch {
      // Push registration must never break the app (offline, blocked SW,
      // unsupported browser, rules not deployed yet, etc.).
      return false;
    } finally {
      registrationInFlight = null;
    }
  })();

  return registrationInFlight;
}
