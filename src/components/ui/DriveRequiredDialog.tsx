import React, { useCallback, useRef, useState } from 'react';
import { FolderLock, ShieldCheck } from 'lucide-react';
import { useAuth, usePreferences, useToast } from '../../app/providers';
import { setGoogleDriveConnectionState } from '../../lib/firestoreApi';
import {
  authorizeGoogleDrive,
  hasActiveDriveToken,
  SHOMOYMOTO_DRIVE_FOLDER_NAME,
} from '../../lib/googleDrive';
import { Button, Modal } from './Primitives';

/**
 * Returns true if the file is a non-image document (PDF, Office, TXT, CSV, etc.).
 * Photos (`image/*`) are handled separately and never require Google Drive.
 */
export function isDocumentFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  if (mime.startsWith('image/')) return false;
  if (mime.length > 0) return true;
  const lower = file.name.toLowerCase();
  return !/\.(jpg|jpeg|png|webp|gif|bmp|avif|heic|heif)$/i.test(lower);
}

/**
 * Strict check: a document upload may proceed ONLY when the user has Google Drive
 * connected AND an active Drive session token in memory.
 */
export function isDriveReadyForDocuments(
  account: { googleDriveConnected?: boolean } | null | undefined,
): boolean {
  return Boolean(account?.googleDriveConnected) && hasActiveDriveToken();
}

interface DriveRequiredDialogProps {
  open: boolean;
  isReauth?: boolean;
  loading?: boolean;
  onConnect: () => void;
  onClose: () => void;
}

/**
 * Blue-cyan bilingual warning modal blocking PDF/document uploads whenever
 * Google Drive is not connected. No bypass and no local fallback.
 */
export function DriveRequiredDialog({
  open,
  isReauth = false,
  loading = false,
  onConnect,
  onClose,
}: DriveRequiredDialogProps) {
  const { language } = usePreferences();
  const isBn = language === 'bn';

  const title = isBn
    ? 'গুগল ড্রাইভ সংযোগ প্রয়োজন'
    : 'Google Drive connection required';

  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-lg">
      <div className="space-y-4 text-sm">
        <div className="flex items-start gap-3.5 rounded-[22px] border border-[#29B6F6]/35 bg-gradient-to-br from-[#1E88E5]/10 to-[#29B6F6]/10 p-4 text-[#102A43] dark:border-[#29B6F6]/30 dark:from-[#1E88E5]/18 dark:to-[#29B6F6]/12 dark:text-[#FFFFFF]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1E88E5] to-[#29B6F6] text-[#FFFFFF] shadow-sm">
            <FolderLock className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="space-y-1.5">
            <p className="font-semibold leading-snug">
              {isBn
                ? 'ডকুমেন্ট আপলোডের আগে Google Drive সংযুক্ত করুন'
                : 'Connect Google Drive before uploading documents'}
            </p>
            <p className="text-[13px] leading-relaxed text-[#102A43]/85 dark:text-[#FFFFFF]/85">
              {isBn
                ? `আপনার গোপনীয়তা ও সম্পূর্ণ মালিকানা নিশ্চিত করতে PDF ও সব ডকুমেন্ট শুধু আপনার নিজের Google Drive-এর "${SHOMOYMOTO_DRIVE_FOLDER_NAME}" ফোল্ডারে ব্যক্তিগতভাবে সংরক্ষিত হয়। অন্য কোথাও বা এই ডিভাইসে কোনো ডকুমেন্ট জমা রাখা হয় না।`
                : `To protect your privacy and ownership, PDFs and documents are stored only inside your own Google Drive "${SHOMOYMOTO_DRIVE_FOLDER_NAME}" folder. Documents are never saved elsewhere or locally on this device.`}
            </p>
          </div>
        </div>

        {isReauth && (
          <p className="rounded-xl border border-[#DCE6EF] bg-[#F4F7FA] px-3.5 py-2.5 text-[12px] font-medium text-[#5B7186] dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-[#9FB3C8]">
            {isBn
              ? 'নিরাপত্তার কারণে এই সেশনে আপনার Google Drive অনুমতি পুনরায় চালু করতে হবে।'
              : 'For your security, your Google Drive session needs a quick reconnect before uploading.'}
          </p>
        )}

        <ul className="space-y-2 text-[12px] text-[#5B7186] dark:text-[#9FB3C8]">
          <li className="flex items-start gap-2">
            <ShieldCheck
              className="mt-0.5 h-4 w-4 shrink-0 text-[#1E88E5] dark:text-[#29B6F6]"
              aria-hidden="true"
            />
            <span>
              {isBn
                ? 'ফাইলগুলো ডিফল্টভাবে সম্পূর্ণ ব্যক্তিগত থাকে — শুধু আপনিই দেখতে পারবেন।'
                : 'Files stay private inside your Drive by default — only you can access them.'}
            </span>
          </li>
          <li className="flex items-start gap-2">
            <ShieldCheck
              className="mt-0.5 h-4 w-4 shrink-0 text-[#1E88E5] dark:text-[#29B6F6]"
              aria-hidden="true"
            />
            <span>
              {isBn
                ? 'অ্যাপে শুধু ফাইলের নাম, ধরন ও লিংক তথ্য থাকে; মূল ফাইল আপনার Drive-এই থাকে।'
                : 'The app stores only file metadata and links; the actual document stays in your Drive.'}
            </span>
          </li>
        </ul>

        <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:items-center sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={loading} className="w-full sm:w-auto">
            {isBn ? 'বাতিল করুন' : 'Cancel'}
          </Button>
          <Button variant="lime" onClick={onConnect} disabled={loading} className="w-full sm:w-auto">
            {loading
              ? isBn
                ? 'সংযুক্ত হচ্ছে...'
                : 'Connecting...'
              : isBn
                ? 'গুগল ড্রাইভ সংযুক্ত করুন'
                : 'Connect Google Drive'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/**
 * Shared guard hook for ALL PDF/document upload entry points (button click,
 * file input click, drag-and-drop, paste, assistant attachment).
 */
export function useDocumentUploadGuard() {
  const { account, refreshUserData } = useAuth();
  const { language } = usePreferences();
  const { pushToast } = useToast();
  const isBn = language === 'bn';

  const [open, setOpen] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const onAllowedRef = useRef<(() => void) | null>(null);

  const isDriveReady = isDriveReadyForDocuments(account);
  const isReauth = Boolean(account?.googleDriveConnected);

  /**
   * Call before opening any file picker or processing any document drop/paste.
   * Returns `true` only when Drive is connected and active; otherwise blocks
   * and opens the warning dialog.
   */
  const requireDriveForDocument = useCallback(
    (onAllowed?: () => void): boolean => {
      if (isDriveReadyForDocuments(account)) {
        return true;
      }
      onAllowedRef.current = onAllowed ?? null;
      setOpen(true);
      return false;
    },
    [account],
  );

  const closeDialog = useCallback(() => {
    onAllowedRef.current = null;
    setOpen(false);
  }, []);

  const connectDrive = useCallback(async () => {
    setConnecting(true);
    try {
      await authorizeGoogleDrive({ forceConsent: !account?.googleDriveConnected });
      await setGoogleDriveConnectionState(true);
      await refreshUserData();
      setOpen(false);
      pushToast(
        isBn
          ? 'গুগল ড্রাইভ সফলভাবে সংযুক্ত হয়েছে।'
          : 'Google Drive connected successfully.',
        'success',
      );
      const cb = onAllowedRef.current;
      onAllowedRef.current = null;
      cb?.();
    } catch (err) {
      setOpen(false);
      onAllowedRef.current = null;
      pushToast(
        err instanceof Error
          ? err.message
          : isBn
            ? 'গুগল ড্রাইভ সংযুক্ত করা হয়নি। কোনো ডকুমেন্ট আপলোড করা হয়নি।'
            : 'Google Drive was not connected. No document was uploaded.',
        'info',
      );
    } finally {
      setConnecting(false);
    }
  }, [account?.googleDriveConnected, isBn, pushToast, refreshUserData]);

  return {
    isDriveReady,
    dialogProps: {
      open,
      isReauth,
      loading: connecting,
      onConnect: () => void connectDrive(),
      onClose: closeDialog,
    },
    requireDriveForDocument,
  };
}
