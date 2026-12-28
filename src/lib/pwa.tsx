import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { NOTIFICATION_PERMISSION_EVENT } from './pushNotifications';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type AppNotificationStatus = NotificationPermission | 'unsupported';

interface PwaContextValue {
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  isOnline: boolean;
  justInstalled: boolean;
  notificationPermission: AppNotificationStatus;
  install: () => Promise<boolean>;
  dismissPostInstallPrompt: () => void;
  requestAppNotifications: () => Promise<AppNotificationStatus>;
}

const PwaContext = createContext<PwaContextValue | null>(null);

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function detectIOS(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent.toLowerCase();
  const isAppleTouch = /iphone|ipad|ipod/.test(ua);
  const isIpadDesktopUA = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return isAppleTouch || isIpadDesktopUA;
}

function readNotificationStatus(): AppNotificationStatus {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(detectStandalone);
  const [isIOS, setIsIOS] = useState<boolean>(detectIOS);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [justInstalled, setJustInstalled] = useState<boolean>(false);
  const [notificationPermission, setNotificationPermission] = useState<AppNotificationStatus>(
    readNotificationStatus,
  );

  useEffect(() => {
    setIsInstalled(detectStandalone());
    setIsIOS(detectIOS());
    setNotificationPermission(readNotificationStatus());

    const mql = window.matchMedia('(display-mode: standalone)');
    const onDisplayChange = (e: MediaQueryListEvent) => {
      if (e.matches) setIsInstalled(true);
    };
    mql.addEventListener?.('change', onDisplayChange);

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      const currentPerm = readNotificationStatus();
      setNotificationPermission(currentPerm);
      if (currentPerm === 'default') {
        setJustInstalled(true);
      }
    };

    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      mql.removeEventListener?.('change', onDisplayChange);
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const install = useCallback(async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setDeferredPrompt(null);
        const currentPerm = readNotificationStatus();
        setNotificationPermission(currentPerm);
        if (currentPerm === 'default') {
          setJustInstalled(true);
        }
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [deferredPrompt]);

  const dismissPostInstallPrompt = useCallback(() => {
    setJustInstalled(false);
  }, []);

  const requestAppNotifications = useCallback(async (): Promise<AppNotificationStatus> => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      return 'unsupported';
    }
    try {
      const result = await Notification.requestPermission();
      setNotificationPermission(result);
      setJustInstalled(false);
      // Let the push registration effect pick up a fresh grant immediately.
      window.dispatchEvent(new Event(NOTIFICATION_PERMISSION_EVENT));
      if (result === 'granted') {
        try {
          new Notification('সময়মতো', {
            body: 'অ্যাপ নোটিফিকেশন চালু হয়েছে — Google Calendar রিমাইন্ডারের সাথেই চলবে।',
            icon: '/pwa-192x192.png',
          });
        } catch {
          // Some browsers require serviceWorker.showNotification; ignore silent fallback
        }
      }
      return result;
    } catch {
      const status = readNotificationStatus();
      setNotificationPermission(status);
      return status;
    }
  }, []);

  const value = useMemo<PwaContextValue>(
    () => ({
      isInstallable: Boolean(deferredPrompt),
      isInstalled,
      isIOS,
      isOnline,
      justInstalled,
      notificationPermission,
      install,
      dismissPostInstallPrompt,
      requestAppNotifications,
    }),
    [
      deferredPrompt,
      isInstalled,
      isIOS,
      isOnline,
      justInstalled,
      notificationPermission,
      install,
      dismissPostInstallPrompt,
      requestAppNotifications,
    ],
  );

  return <PwaContext.Provider value={value}>{children}</PwaContext.Provider>;
}

export function usePWA(): PwaContextValue {
  const ctx = useContext(PwaContext);
  if (!ctx) throw new Error('usePWA must be used inside PwaProvider');
  return ctx;
}
