import React, { useState } from 'react';
import {
  Bell,
  CalendarDays,
  Check,
  Download,
  PlusSquare,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { usePreferences, useToast } from '../../app/providers';
import { usePWA } from '../../lib/pwa';
import { Button, Modal } from '../ui/Primitives';
import { ShohopathiAvatarBadge } from '../ai/AiAssistant';

const BANNER_DISMISSED_KEY = 'shomoymoto_pwa_banner_dismissed_v1';

/**
 * Guided Install Modal:
 * - On iOS Safari: step-by-step Share → Add to Home Screen → Add instructions.
 * - On other browsers without an active beforeinstallprompt event: browser install guide.
 */
export function PwaInstallGuideModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { language } = usePreferences();
  const isBn = language === 'bn';
  const { isIOS } = usePWA();

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        isIOS
          ? isBn
            ? 'iPhone / iPad-এ সময়মতো ইনস্টল'
            : 'Install সময়মতো on iPhone / iPad'
          : isBn
            ? 'অ্যাপ হিসেবে ইনস্টল করুন'
            : 'Install সময়মতো App'
      }
      description={
        isIOS
          ? isBn
            ? 'Safari থেকে নিচের ৩টি ধাপ অনুসরণ করে হোম স্ক্রিনে যোগ করুন।'
            : 'Follow these 3 quick steps in Safari to add সময়মতো to your Home Screen.'
          : isBn
            ? 'ফোন বা কম্পিউটারে সরাসরি অ্যাপ হিসেবে ইনস্টল করতে পারবেন।'
            : 'Install সময়মতো onto your phone or computer like a regular app.'
      }
      maxWidth="max-w-md"
    >
      <div className="space-y-3">
        {isIOS ? (
          <>
            <div className="flex items-start gap-3 rounded-[22px] border border-[#DCE6EF] bg-[#F4F7FA] p-4 dark:border-[#1B3350] dark:bg-[#050D1A]">
              <span className="bg-brand-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#FFFFFF]">
                <Share className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[14px] font-bold">
                  {isBn ? '১. Share বোতামে ট্যাপ করুন' : '1. Tap Share in Safari'}
                </p>
                <p className="mt-0.5 text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                  {isBn
                    ? 'Safari-র নিচের বা উপরের বারে থাকা Share আইকনে ট্যাপ করুন।'
                    : 'Look for the square-with-arrow Share icon in Safari’s toolbar.'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-[22px] border border-[#DCE6EF] bg-[#F4F7FA] p-4 dark:border-[#1B3350] dark:bg-[#050D1A]">
              <span className="bg-brand-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#FFFFFF]">
                <PlusSquare className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[14px] font-bold">
                  {isBn ? '২. Add to Home Screen বেছে নিন' : '2. Tap “Add to Home Screen”'}
                </p>
                <p className="mt-0.5 text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                  {isBn
                    ? 'তালিকায় নিচে স্ক্রল করে “Add to Home Screen” অপশনটি চাপুন।'
                    : 'Scroll down the share sheet and select Add to Home Screen.'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-[22px] border border-[#DCE6EF] bg-[#F4F7FA] p-4 dark:border-[#1B3350] dark:bg-[#050D1A]">
              <span className="bg-brand-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#FFFFFF]">
                <Check className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[14px] font-bold">
                  {isBn ? '৩. Add ট্যাপ করুন' : '3. Tap “Add”'}
                </p>
                <p className="mt-0.5 text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                  {isBn
                    ? 'উপরের ডানদিকের Add চাপলেই সময়মতো আপনার হোম স্ক্রিনে চলে আসবে।'
                    : 'Tap Add in the top corner to launch সময়মতো like a native app.'}
                </p>
              </div>
            </div>
          </>
        ) : (
          <div className="space-y-3">
            <div className="flex items-start gap-3 rounded-[22px] border border-[#DCE6EF] bg-[#F4F7FA] p-4 dark:border-[#1B3350] dark:bg-[#050D1A]">
              <span className="bg-brand-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#FFFFFF]">
                <Smartphone className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[14px] font-bold">
                  {isBn ? 'Android / Chrome / Edge' : 'Android / Chrome / Edge'}
                </p>
                <p className="mt-0.5 text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                  {isBn
                    ? 'ব্রাউজারের মেনু থেকে “Install App” বা “Add to Home screen” চাপলেই অ্যাপ ইনস্টল হবে।'
                    : 'Open your browser menu and tap “Install App” or “Add to Home screen” to install সময়মতো.'}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-[22px] border border-[#DCE6EF] bg-[#F4F7FA] p-4 dark:border-[#1B3350] dark:bg-[#050D1A]">
              <span className="bg-brand-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#FFFFFF]">
                <Share className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[14px] font-bold">
                  {isBn ? 'iPhone Safari' : 'iPhone Safari'}
                </p>
                <p className="mt-0.5 text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                  {isBn
                    ? 'Share → Add to Home Screen → Add ট্যাপ করুন।'
                    : 'Tap Share → Add to Home Screen → Add.'}
                </p>
              </div>
            </div>
          </div>
        )}

        <Button variant="lime" size="md" onClick={onClose} className="mt-2 w-full">
          {isBn ? 'বুঝেছি' : 'Got it'}
        </Button>
      </div>
    </Modal>
  );
}

/**
 * Header / Page Install App pill button.
 * - Automatically hides when already running in standalone installed mode.
 * - Fires native beforeinstallprompt when available, or opens iOS / browser install guide.
 */
export function PwaInstallButton({
  compact = false,
  variant = 'secondary',
  alwaysShowGuide = false,
}: {
  compact?: boolean;
  variant?: 'lime' | 'secondary';
  alwaysShowGuide?: boolean;
}) {
  const { language } = usePreferences();
  const isBn = language === 'bn';
  const { isInstallable, isInstalled, isIOS, install } = usePWA();
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled) return null;
  if (!alwaysShowGuide && !isInstallable && !isIOS) return null;

  const handlePress = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setGuideOpen(true);
  };

  const label = isBn ? 'অ্যাপ ইনস্টল' : 'Install App';

  return (
    <>
      <Button
        variant={variant}
        size="sm"
        onClick={() => void handlePress()}
        aria-label={label}
        title={label}
        className={compact ? 'px-3 sm:px-4' : ''}
      >
        <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className={compact ? 'hidden sm:inline' : ''}>{label}</span>
      </Button>
      <PwaInstallGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </>
  );
}

/**
 * Dismissible floating Install App banner shown only when installable or on iOS Safari
 * (and hidden automatically once installed as standalone).
 */
export function PwaInstallBanner() {
  const { language } = usePreferences();
  const isBn = language === 'bn';
  const { isInstallable, isInstalled, isIOS, install } = usePWA();
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem(BANNER_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled || dismissed || (!isInstallable && !isIOS)) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(BANNER_DISMISSED_KEY, '1');
    } catch {
      // ignore storage failure
    }
  };

  const handleAction = async () => {
    if (isInstallable) {
      await install();
    } else {
      setGuideOpen(true);
    }
  };

  return (
    <>
      <div className="sm-rise-in fixed bottom-24 left-3 right-3 z-30 mx-auto max-w-md md:bottom-6 md:left-6 md:right-auto">
        <div className="surface-card flex items-center justify-between gap-3 border border-[#29B6F6]/40 bg-[#FFFFFF]/95 px-4 py-3 shadow-[0_14px_34px_-10px_rgba(30,136,229,0.34)] backdrop-blur-md dark:border-[#29B6F6]/40 dark:bg-[#0C1B2E]/95">
          <div className="flex min-w-0 items-center gap-3">
            <ShohopathiAvatarBadge size="sm" animated={false} />
            <div className="min-w-0">
              <p className="truncate text-[14px] font-bold text-[#102A43] dark:text-[#FFFFFF]">
                {isBn ? 'সময়মতো অ্যাপ ইনস্টল করুন' : 'Install সময়মতো app'}
              </p>
              <p className="truncate text-[12px] text-[#5B7186] dark:text-[#9FB3C8]">
                {isIOS
                  ? isBn
                    ? 'Safari থেকে হোম স্ক্রিনে যোগ করুন'
                    : 'Add to your iPhone Home Screen'
                  : isBn
                    ? 'ইন্টারনেট না থাকলেও কিছু পেজ খুলবে'
                    : 'Quick open & works offline'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <Button variant="lime" size="sm" onClick={() => void handleAction()}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isBn ? 'ইনস্টল' : 'Install'}</span>
            </Button>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss install banner"
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#5B7186] hover:bg-[#1E88E5]/10 dark:text-[#9FB3C8]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
      <PwaInstallGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </>
  );
}

/**
 * Shown right after PWA installation succeeds (if Notification permission is 'default')
 * with clear Bangla/English explanation keeping both App Notifications and Google Calendar active.
 */
export function PostInstallNotificationModal() {
  const { language } = usePreferences();
  const isBn = language === 'bn';
  const { justInstalled, dismissPostInstallPrompt, requestAppNotifications } = usePWA();
  const { pushToast } = useToast();

  const handleEnable = async () => {
    const result = await requestAppNotifications();
    if (result === 'granted') {
      pushToast(
        isBn
          ? 'অ্যাপ নোটিফিকেশন চালু হয়েছে। Google Calendar রিমাইন্ডারও সচল থাকবে।'
          : 'App notifications enabled alongside your Google Calendar reminders.',
        'success',
      );
    } else if (result === 'denied') {
      pushToast(
        isBn
          ? 'ব্রাউজার সেটিংস থেকে পরে নোটিফিকেশন চালু করতে পারবেন।'
          : 'You can enable notifications later from browser settings.',
        'info',
      );
    }
  };

  return (
    <Modal
      open={justInstalled}
      onClose={dismissPostInstallPrompt}
      title={isBn ? 'অ্যাপ নোটিফিকেশন চালু করুন' : 'Enable app notifications'}
      description={
        isBn
          ? 'সময়মতো এখন আপনার ডিভাইসে ইনস্টল হয়েছে!'
          : 'সময়মতো is now installed on your device!'
      }
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-[24px] border border-[#DCE6EF] bg-[#F4F7FA] p-4 dark:border-[#1B3350] dark:bg-[#050D1A]">
          <span className="bg-brand-gradient flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#FFFFFF]">
            <Bell className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="space-y-1.5 text-[13px] leading-[1.55] text-[#5B7186] dark:text-[#9FB3C8]">
            <p className="font-semibold text-[#102A43] dark:text-[#FFFFFF]">
              {isBn
                ? 'কাজের ডেডলাইন ও রিমাইন্ডার সরাসরি ডিভাইসে পান।'
                : 'Get deadline and exam reminders directly on your device.'}
            </p>
            <p>
              {isBn
                ? 'আপনার Google Calendar পপআপ ও ইমেইল রিমাইন্ডার আগের মতোই চালু থাকবে — অ্যাপ নোটিফিকেশন এর পাশাপাশি কাজ করবে।'
                : 'Your Google Calendar popup and email reminders remain active — app notifications work together alongside them.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-[20px] border border-[#DCE6EF] px-4 py-3 text-[12px] text-[#5B7186] dark:border-[#1B3350] dark:text-[#9FB3C8]">
          <CalendarDays className="h-4 w-4 shrink-0 text-[#1E88E5] dark:text-[#29B6F6]" aria-hidden="true" />
          <span>
            {isBn
              ? 'Google Calendar + অ্যাপ নোটিফিকেশন একসাথে সচল থাকবে'
              : 'Google Calendar + App notifications stay active together'}
          </span>
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <Button variant="secondary" size="sm" onClick={dismissPostInstallPrompt}>
            {isBn ? 'পরে করব' : 'Maybe later'}
          </Button>
          <Button variant="lime" size="sm" onClick={() => void handleEnable()}>
            <Bell className="h-4 w-4" aria-hidden="true" />
            {isBn ? 'নোটিফিকেশন চালু করুন' : 'Enable notifications'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/**
 * Settings / Notifications App Install + Browser Notification Control Card.
 */
export function PwaSettingsCard() {
  const { language } = usePreferences();
  const isBn = language === 'bn';
  const { pushToast } = useToast();
  const {
    isInstallable,
    isInstalled,
    isIOS,
    notificationPermission,
    install,
    requestAppNotifications,
  } = usePWA();
  const [guideOpen, setGuideOpen] = useState(false);

  const handleInstall = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setGuideOpen(true);
  };

  const handleEnableNotifications = async () => {
    const res = await requestAppNotifications();
    if (res === 'granted') {
      pushToast(
        isBn
          ? 'অ্যাপ নোটিফিকেশন চালু হয়েছে (Google Calendar রিমাইন্ডারসহ)।'
          : 'App notifications enabled alongside Google Calendar reminders.',
        'success',
      );
    } else if (res === 'denied') {
      pushToast(
        isBn
          ? 'ব্রাউজার থেকে নোটিফিকেশন ব্লক করা আছে — সাইট সেটিংস থেকে চালু করুন।'
          : 'Notifications are blocked in browser site settings.',
        'info',
      );
    }
  };

  return (
    <div className="surface-card wave-card-alt border border-[#DCE6EF] bg-[#FFFFFF] p-6 dark:border-[#1B3350] dark:bg-[#0C1B2E]">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <ShohopathiAvatarBadge size="md" animated={false} />
          <div>
            <h2 className="text-[18px] leading-[24px] font-semibold text-[#102A43] dark:text-[#FFFFFF]">
              {isBn ? 'মোবাইল অ্যাপ ও নোটিফিকেশন' : 'App Install & Notifications'}
            </h2>
            <p className="mt-1 text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
              {isBn
                ? 'সময়মতো অ্যাপ হিসেবে ইনস্টল করুন এবং Google Calendar-এর পাশাপাশি ডিভাইস রিমাইন্ডার পান।'
                : 'Install সময়মতো on your device and keep both App Notifications and Google Calendar reminders active.'}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex items-center justify-between gap-3 rounded-[22px] border border-[#DCE6EF] bg-[#F4F7FA] p-4 dark:border-[#1B3350] dark:bg-[#050D1A]">
          <div>
            <p className="text-[14px] font-semibold">
              {isInstalled
                ? isBn
                  ? 'অ্যাপ ইনস্টল সম্পন্ন'
                  : 'App installed'
                : isBn
                  ? 'হোম স্ক্রিনে যোগ করুন'
                  : 'Install as app'}
            </p>
            <p className="text-[12px] text-[#5B7186] dark:text-[#9FB3C8]">
              {isInstalled
                ? isBn
                  ? 'অ্যাপ হিসেবে চালু আছে'
                  : 'Running as an installed app'
                : isIOS
                  ? 'Safari Share → Add to Home Screen'
                  : isBn
                    ? 'ইন্টারনেট না থাকলেও কিছু পেজ খুলবে'
                    : 'Opens even without internet'}
            </p>
          </div>
          {!isInstalled && (
            <Button variant="lime" size="sm" onClick={() => void handleInstall()}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {isBn ? 'ইনস্টল' : 'Install'}
            </Button>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 rounded-[22px] border border-[#DCE6EF] bg-[#F4F7FA] p-4 dark:border-[#1B3350] dark:bg-[#050D1A]">
          <div>
            <p className="text-[14px] font-semibold">
              {isBn ? 'অ্যাপ নোটিফিকেশন' : 'App notifications'}
            </p>
            <p className="text-[12px] text-[#5B7186] dark:text-[#9FB3C8]">
              {notificationPermission === 'granted'
                ? isBn
                  ? 'সক্রিয় (Google Calendar-সহ)'
                  : 'Active (with Google Calendar)'
                : notificationPermission === 'denied'
                  ? isBn
                    ? 'ব্রাউজার সেটিংস থেকে অনুমতি দিন'
                    : 'Allow in browser settings'
                  : notificationPermission === 'unsupported'
                    ? isBn
                      ? 'এই ব্রাউজারে সমর্থিত নয়'
                      : 'Not supported on this browser'
                    : isBn
                      ? 'ডিভাইস পপআপ রিমাইন্ডার'
                      : 'Device deadline alerts'}
            </p>
          </div>
          {notificationPermission === 'default' && (
            <Button variant="secondary" size="sm" onClick={() => void handleEnableNotifications()}>
              <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              {isBn ? 'চালু করুন' : 'Enable'}
            </Button>
          )}
        </div>
      </div>

      <PwaInstallGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  );
}

/**
 * Calm non-intrusive offline indicator badge when navigator.onLine is false.
 */
export function OfflineIndicator() {
  const { language } = usePreferences();
  const isBn = language === 'bn';
  const { isOnline } = usePWA();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-24 left-3 z-40 inline-flex items-center gap-2 rounded-full border border-[#29B6F6]/45 bg-[#0C1B2E]/95 px-3.5 py-1.5 text-[12px] font-semibold text-[#FFFFFF] shadow-[0_8px_22px_rgba(5,13,26,0.55)] backdrop-blur-md md:bottom-4 md:left-4"
    >
      <WifiOff className="h-3.5 w-3.5 text-[#29B6F6]" aria-hidden="true" />
      <span>
        {isBn
          ? 'ইন্টারনেট নেই — সংরক্ষিত পেজ খোলা আছে'
          : 'No internet — saved pages stay available'}
      </span>
    </div>
  );
}
