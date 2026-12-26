import React from 'react';
import { FolderLock, ShieldCheck } from 'lucide-react';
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
 * Bilingual (English + বাংলা) consent explanation modal shown before requesting
 * Google Drive permission (`drive.file` scope — least privilege).
 */
export function GoogleDriveConsentModal({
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
      ? 'Google Drive পুনরায় অনুমোদন করুন'
      : 'Re-authorize Google Drive'
    : language === 'bn'
      ? 'আপনার Google Drive-এ ফাইল সংরক্ষণ করুন'
      : 'Connect your Google Drive storage';

  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-lg">
      <div className="space-y-4 text-sm">
        <div className="flex items-start gap-3 rounded-2xl bg-[#1E88E5]/10 p-4 text-[#102A43] dark:bg-[#29B6F6]/12 dark:text-[#FFFFFF]">
          <FolderLock className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <p className="leading-relaxed">
            {isReauth
              ? language === 'bn'
                ? 'নিরাপত্তার জন্য সময়মতো কখনোই Google লগইন অনুমতি ব্রাউজারে স্থায়ীভাবে জমা রাখে না। পেজ রিলোড হলে বা মেয়াদ শেষ হলে আবার একবার অনুমতি দিতে হয়।'
                : 'For your security, সময়মতো never saves temporary Google permission across browser reloads. After refreshing or if permission expires, Google asks for a quick one-click reconnect.'
              : language === 'bn'
                ? 'আপনার PDF ও সব ডকুমেন্ট আপনার নিজস্ব Google Drive-এর "Shomoymoto" ফোল্ডারে ব্যক্তিগতভাবে সংরক্ষিত হবে। আমরা শুধু এই অ্যাপের তৈরি ফাইলগুলোই অ্যাক্সেস করি।'
                : 'Your PDFs and documents are saved privately inside a "Shomoymoto" folder in your own Google Drive. সময়মতো only accesses files it creates.'}
          </p>
        </div>

        <ul className="space-y-2 text-xs text-neutral-600 dark:text-neutral-300">
          <li className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0F7A46] dark:text-[#32D583]" aria-hidden="true" />
            <span>
              {language === 'bn'
                ? 'ফাইলগুলো ডিফল্টভাবে সম্পূর্ণ ব্যক্তিগত থাকে — আপনি নিজে শেয়ার না করা পর্যন্ত পাবলিক হয় না।'
                : 'Files stay private by default in your Drive — never shared publicly unless you explicitly share them.'}
            </span>
          </li>
          <li className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0F7A46] dark:text-[#32D583]" aria-hidden="true" />
            <span>
              {language === 'bn'
                ? 'অ্যাপে শুধু ফাইলের নাম, ধরন ও আকারের তালিকা থাকে; মূল ফাইল আপনার Drive-এই সংরক্ষিত হয়।'
                : 'Your workspace only tracks file names, types, and sizes — original files stay in your Drive.'}
            </span>
          </li>
          <li className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0F7A46] dark:text-[#32D583]" aria-hidden="true" />
            <span>
              {language === 'bn'
                ? 'একবার অনুমতি দিলে এই সেশনে পরবর্তী আপলোডগুলোতে আর জিজ্ঞাসা করা হবে না।'
                : 'Once granted, subsequent uploads in this session proceed silently without asking again.'}
            </span>
          </li>
        </ul>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
          <Button variant="secondary" onClick={onDecline} disabled={loading}>
            {declineLabel || (language === 'bn' ? 'এখন নয়' : 'Not now')}
          </Button>
          <Button variant="lime" onClick={onAllow} disabled={loading}>
            {loading
              ? language === 'bn'
                ? 'অনুমোদন হচ্ছে...'
                : 'Connecting...'
              : language === 'bn'
                ? 'Google Drive অনুমতি দিন'
                : 'Allow Google Drive'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
