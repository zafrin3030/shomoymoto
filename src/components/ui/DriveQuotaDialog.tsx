import React from 'react';
import { ExternalLink, HardDrive, RefreshCw, ShieldAlert } from 'lucide-react';
import { usePreferences } from '../../app/providers';
import { DRIVE_STORAGE_MANAGEMENT_URL, SHOMOYMOTO_DRIVE_FOLDER_NAME } from '../../lib/googleDrive';
import { Button, Modal } from './Primitives';

export type DriveWarningReason = 'quota_exceeded' | 'rate_limit' | 'upload_error';

interface DriveQuotaDialogProps {
  open: boolean;
  reason: DriveWarningReason;
  detailMessage?: string;
  retrying?: boolean;
  onRetry?: () => void;
  onClose: () => void;
}

/**
 * Blue-cyan bilingual warning dialog shown when Google Drive storage is full,
 * rate-limited, or rejects a document upload. Never falls back to local storage.
 */
export function DriveQuotaDialog({
  open,
  reason,
  detailMessage,
  retrying = false,
  onRetry,
  onClose,
}: DriveQuotaDialogProps) {
  const { language } = usePreferences();
  const isBn = language === 'bn';

  const isQuota = reason === 'quota_exceeded';
  const isRateLimit = reason === 'rate_limit';

  const title = isQuota
    ? isBn
      ? 'গুগল ড্রাইভ স্টোরেজ পূর্ণ'
      : 'Google Drive storage is full'
    : isRateLimit
      ? isBn
        ? 'সাময়িক সীমা অতিক্রম করেছে'
        : 'Google Drive request limit reached'
      : isBn
        ? 'ডকুমেন্ট আপলোড সম্পন্ন হয়নি'
        : 'Document upload could not complete';

  const heading = isQuota
    ? isBn
      ? 'আপনার Google Drive-এ পর্যাপ্ত খালি জায়গা নেই'
      : 'Your Google Drive does not have enough free space'
    : isRateLimit
      ? isBn
        ? 'Google Drive সাময়িকভাবে অনুরোধ সীমিত করেছে'
        : 'Google Drive temporarily limited uploads'
      : isBn
        ? 'Google Drive-এ ফাইল সংরক্ষণ করা যায়নি'
        : 'The file could not be saved to Google Drive';

  const description = isQuota
    ? isBn
      ? `আপনার গোপনীয়তা ও সম্পূর্ণ মালিকানা ধরে রাখতে PDF ও সব ডকুমেন্ট শুধু আপনার নিজের Google Drive-এর "${SHOMOYMOTO_DRIVE_FOLDER_NAME}" ফোল্ডারেই রাখা হয়। অন্য কোথাও বা এই ডিভাইসে কোনো ডকুমেন্ট সংরক্ষণ করা হয়নি। অনুগ্রহ করে Drive-এ কিছু জায়গা খালি করে আবার চেষ্টা করুন।`
      : `To keep your privacy and full ownership, PDFs and documents stay strictly inside your own Google Drive "${SHOMOYMOTO_DRIVE_FOLDER_NAME}" folder. No copy was saved locally or anywhere else. Free up space in Google Drive and retry.`
    : isRateLimit
      ? isBn
        ? 'একসাথে অনেক অনুরোধের কারণে Google Drive সাময়িকভাবে আপলোড থামিয়ে দিয়েছে। আপনার কোনো ডকুমেন্ট এই ডিভাইসে জমা রাখা হয়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।'
        : 'Google Drive temporarily slowed down requests. No document was saved locally or elsewhere. Please wait a moment and try again.'
      : isBn
        ? `Google Drive-এ আপলোড ব্যর্থ হয়েছে। নিরাপত্তার জন্য কোনো ডকুমেন্ট এই ডিভাইসে সংরক্ষণ করা হয়নি।${detailMessage ? ` (${detailMessage})` : ''}`
        : `Uploading to Google Drive failed. For your privacy, no document was saved locally or elsewhere.${detailMessage ? ` (${detailMessage})` : ''}`;

  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-lg">
      <div className="space-y-4 text-sm">
        <div className="flex items-start gap-3.5 rounded-[22px] border border-[#29B6F6]/40 bg-gradient-to-br from-[#1E88E5]/10 to-[#29B6F6]/12 p-4 text-[#102A43] dark:border-[#29B6F6]/30 dark:from-[#1E88E5]/20 dark:to-[#29B6F6]/12 dark:text-[#FFFFFF]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1E88E5] to-[#29B6F6] text-[#FFFFFF] shadow-sm">
            {isQuota ? (
              <HardDrive className="h-5 w-5" aria-hidden="true" />
            ) : (
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            )}
          </span>
          <div className="space-y-1.5">
            <p className="font-semibold leading-snug">{heading}</p>
            <p className="text-[13px] leading-relaxed text-[#102A43]/85 dark:text-[#FFFFFF]/85">
              {description}
            </p>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={retrying}
            className="w-full sm:w-auto"
          >
            {isBn ? 'বন্ধ করুন' : 'Close'}
          </Button>
          <a
            href={DRIVE_STORAGE_MANAGEMENT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full border border-[#1E88E5]/40 bg-[#FFFFFF] px-4 text-[13px] font-semibold text-[#1E88E5] transition-colors hover:bg-[#1E88E5]/8 dark:border-[#29B6F6]/40 dark:bg-[#0C1B2E] dark:text-[#29B6F6] dark:hover:bg-[#29B6F6]/10 sm:w-auto"
          >
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            <span>{isBn ? 'গুগল ড্রাইভ স্টোরেজ দেখুন' : 'Manage Drive storage'}</span>
          </a>
          {onRetry && (
            <Button
              type="button"
              variant="lime"
              onClick={onRetry}
              disabled={retrying}
              className="w-full sm:w-auto"
            >
              <RefreshCw className={`h-4 w-4 ${retrying ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>
                {retrying
                  ? isBn
                    ? 'চেষ্টা হচ্ছে...'
                    : 'Retrying...'
                  : isBn
                    ? 'আবার চেষ্টা করুন'
                    : 'Retry'}
              </span>
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
