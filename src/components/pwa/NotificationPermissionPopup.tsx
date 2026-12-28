import React, { useCallback, useEffect, useState } from 'react';
import { Bell, X } from 'lucide-react';
import { useAuth, usePreferences } from '../../app/providers';
import {
  NOTIFICATION_PERMISSION_EVENT,
  isPushSupported,
  registerPushToken,
} from '../../lib/pushNotifications';

const DISMISSED_KEY = 'shomoymoto_notification_popup_dismissed_v1';

function wasDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

function rememberDismissed(): void {
  try {
    localStorage.setItem(DISMISSED_KEY, '1');
  } catch {
    // Storage may be unavailable in restricted contexts; the popup then
    // simply follows the browser permission state.
  }
}

/**
 * One-time visitor popup asking to allow notifications.
 * - Shown only while the browser permission is still undecided ('default')
 *   and the visitor has never dismissed/answered this popup before.
 * - Allow → browser permission prompt; if granted and signed in, the FCM
 *   token is registered right away (and again on every later login).
 * - Deny / close → remembered forever, never nagged again.
 * Also owns token registration whenever a signed-in user already has
 * permission granted (login, or permission granted elsewhere in the app).
 */
export function NotificationPermissionPopup() {
  const { language } = usePreferences();
  const isBn = language === 'bn';
  const { user } = useAuth();
  const [visible, setVisible] = useState(false);
  const [asking, setAsking] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  // Register the push token on login when permission is already granted,
  // and whenever permission becomes granted elsewhere (e.g. post-install
  // modal or browser settings + refocus).
  useEffect(() => {
    if (!user) return;
    const tryRegister = () => {
      if (isPushSupported() && Notification.permission === 'granted') {
        void registerPushToken(user.uid);
      }
    };
    tryRegister();
    window.addEventListener(NOTIFICATION_PERMISSION_EVENT, tryRegister);
    window.addEventListener('focus', tryRegister);
    return () => {
      window.removeEventListener(NOTIFICATION_PERMISSION_EVENT, tryRegister);
      window.removeEventListener('focus', tryRegister);
    };
  }, [user]);

  useEffect(() => {
    if (!isPushSupported()) return;
    if (Notification.permission !== 'default') return;
    if (wasDismissed()) return;
    const timer = window.setTimeout(() => setVisible(true), 1200);
    return () => window.clearTimeout(timer);
  }, []);

  const dismiss = useCallback(() => {
    rememberDismissed();
    setVisible(false);
  }, []);

  const handleAllow = useCallback(async () => {
    if (asking) return;
    setAsking(true);
    try {
      const result = await Notification.requestPermission();
      rememberDismissed();
      if (result === 'granted') setShowGuide(true);
      else setVisible(false);
      window.dispatchEvent(new Event(NOTIFICATION_PERMISSION_EVENT));
      if (result === 'granted' && user) {
        void registerPushToken(user.uid);
      }
    } catch {
      rememberDismissed();
      setVisible(false);
    } finally {
      setAsking(false);
    }
  }, [asking, user]);

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label={isBn ? 'নোটিফিকেশন চালু করুন' : 'Allow notifications'}
      className="fixed inset-x-4 bottom-24 z-[70] mx-auto max-w-md rounded-[24px] border border-[#DCE6EF] bg-white p-4 shadow-xl dark:border-[#1B3350] dark:bg-[#0C1B2E] sm:bottom-6"
    >
      <div className="flex items-start gap-3">
        <span className="bg-brand-gradient flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#FFFFFF]">
          <Bell className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold text-[#102A43] dark:text-white">
            {isBn ? 'নোটিফিকেশন চালু করুন' : 'Allow notifications'}
          </p>
          <p className="mt-0.5 text-[13px] leading-[1.55] text-[#5B7186] dark:text-[#9FB3C8]">
            {isBn
              ? 'কাজ, পরীক্ষা ও অ্যালার্মের রিমাইন্ডার সময়মতো পেতে নোটিফিকেশন চালু করুন।'
              : 'Get task, exam and alarm reminders on time, even when the app is closed.'}
          </p>
          {showGuide && (
            <div className="mt-2 rounded-2xl bg-[#EAF4FD] p-3 text-[13px] leading-[1.55] text-[#102A43] dark:bg-[#12314F] dark:text-white">
              {isBn
                ? 'স্ক্রিনে পপ-আপ দেখতে ফোনের Settings > Apps > সময়মতো > Notifications-এ গিয়ে Floating notifications / Pop on screen চালু করুন।'
                : 'To see pop-ups on screen, open phone Settings > Apps > Shomoymoto > Notifications and turn on Floating notifications / Pop on screen.'}
              <button type="button" onClick={() => setVisible(false)} className="bg-brand-gradient mt-2 block rounded-full px-4 py-2 text-[13px] font-bold text-[#FFFFFF]">
                {isBn ? 'বুঝেছি' : 'Got it'}
              </button>
            </div>
          )}
          {!showGuide && (
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleAllow()}
              disabled={asking}
              className="bg-brand-gradient rounded-full px-4 py-2 text-[13px] font-bold text-[#FFFFFF] disabled:opacity-60"
            >
              {isBn ? 'চালু করুন' : 'Allow'}
            </button>
            <button
              type="button"
              onClick={dismiss}
              className="rounded-full border border-[#DCE6EF] px-4 py-2 text-[13px] font-semibold text-[#102A43] dark:border-[#1B3350] dark:text-white"
            >
              {isBn ? 'এখন নয়' : 'Not now'}
            </button>
          </div>
          )}
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
          className="shrink-0 rounded-full p-1 text-[#5B7186] dark:text-[#9FB3C8]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
