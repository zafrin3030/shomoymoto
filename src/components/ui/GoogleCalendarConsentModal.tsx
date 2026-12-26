import React from 'react';
import { CalendarDays, ShieldCheck } from 'lucide-react';
import { usePreferences } from '../../app/providers';
import { Button, Modal } from './Primitives';

interface Props {
  open: boolean;
  onClose: () => void;
  onAllow: () => void;
  onDecline: () => void;
  isReauth?: boolean;
  loading?: boolean;
  declineLabel?: string;
}

/**
 * Bilingual (English + Bengali) consent explanation modal shown before requesting
 * Google Calendar permission (`calendar.events.owned` scope).
 */
export function GoogleCalendarConsentModal({
  open,
  onClose,
  onAllow,
  onDecline,
  isReauth = false,
  loading = false,
  declineLabel,
}: Props) {
  const { language } = usePreferences();

  const title = isReauth
    ? language === 'bn'
      ? 'Google Calendar পুনরায় অনুমোদন করুন'
      : 'Re-authorize Google Calendar'
    : language === 'bn'
      ? 'Google Calendar রিমাইন্ডার যুক্ত করুন'
      : 'Connect Google Calendar reminders';

  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-lg">
      <div className="space-y-4 text-sm">
        <div className="flex items-start gap-3 rounded-2xl bg-[#1E88E5]/10 p-4 text-[#102A43] dark:bg-[#29B6F6]/12 dark:text-[#FFFFFF]">
          <CalendarDays className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <p className="leading-relaxed">
            {isReauth
              ? language === 'bn'
                ? 'নিরাপত্তার জন্য সময়মতো Google ক্যালেন্ডারের সাময়িক অনুমতি ব্রাউজারে জমা রাখে না। তাই নতুন সেশনে বা অনুমতি বাতিল হলে Google একবার আবার অনুমতি চায়।'
                : 'For your security, সময়মতো never saves temporary Google permissions across browser sessions. After reloading or revoking access, Google asks for a quick reconnect.'
              : language === 'bn'
                ? 'আপনার ব্রাউজার বন্ধ থাকলেও যেন সময়মতো রিমাইন্ডার পান, সেজন্য আমরা আপনার নিজস্ব Google Calendar-এ শুধু এই অ্যাপের তৈরি ইভেন্ট যোগ, পরিবর্তন ও মুছে ফেলার অনুমতি চাইছি।'
                : 'So you still receive alerts when your browser is closed, সময়মতো asks permission to add, update, and remove reminder events on calendars you own.'}
          </p>
        </div>

        <ul className="space-y-2 text-xs text-neutral-600 dark:text-neutral-300">
          <li className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0F7A46] dark:text-[#32D583]" aria-hidden="true" />
            <span>
              {language === 'bn'
                ? 'ব্রাউজার বন্ধ থাকলে Google Calendar অ্যাপ ও ইমেইলের মাধ্যমে রিমাইন্ডার পাঠানো হবে।'
                : 'When your browser is closed, reminders are delivered by the Google Calendar app and email.'}
            </span>
          </li>
          <li className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0F7A46] dark:text-[#32D583]" aria-hidden="true" />
            <span>
              {language === 'bn'
                ? 'Google Calendar সর্বোচ্চ ৫টি রিমাইন্ডার অনুমোদন করে (৪৮ঘ পপআপ, ৪৮ঘ ইমেইল, ৬ঘ, ৩ঘ ও ৩০মি আগে)।'
                : 'Google Calendar allows up to 5 reminders per event (48h popup, 48h email, 6h, 3h, and 30m before deadline).'}
            </span>
          </li>
          <li className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0F7A46] dark:text-[#32D583]" aria-hidden="true" />
            <span>
              {language === 'bn'
                ? 'অনুমতি না দিলেও আপনার টাস্ক সময়মতো-তে ইন-অ্যাপ রিমাইন্ডারসহ সংরক্ষিত হবে।'
                : 'If you decline, your task still saves inside সময়মতো with in-app reminders only.'}
            </span>
          </li>
        </ul>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
          <Button variant="secondary" onClick={onDecline} disabled={loading}>
            {declineLabel ||
              (language === 'bn'
                ? 'শুধু ইন-অ্যাপ রিমাইন্ডার রাখুন'
                : 'Use in-app reminders only')}
          </Button>
          <Button variant="lime" onClick={onAllow} disabled={loading}>
            {loading
              ? language === 'bn'
                ? 'অনুমোদন হচ্ছে...'
                : 'Connecting...'
              : language === 'bn'
                ? 'Google Calendar অনুমতি দিন'
                : 'Allow Google Calendar'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
