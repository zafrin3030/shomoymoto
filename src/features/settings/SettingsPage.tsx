import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { deleteUser, GoogleAuthProvider, linkWithPopup } from 'firebase/auth';
import {
  CalendarDays,
  Download,
  ExternalLink,
  FolderLock,
  Image as ImageIcon,
  RotateCcw,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth, usePreferences, useToast } from '../../app/providers';
import { auth, mapAuthError } from '../../lib/firebase';
import {
  exportUserWorkspaceData,
  listEvents,
  listTasks,
  permanentlyDeleteEvent,
  permanentlyDeleteTask,
  purgeUserFirestoreData,
  restoreEvent,
  restoreTask,
  setGoogleCalendarConnectionState,
  setGoogleDriveConnectionState,
  setProfileMediaDriveMetadata,
  updatePrivateProfileDetails,
  updateUserPreferences,
} from '../../lib/firestoreApi';
import {
  authorizeGoogleCalendar,
  clearCalendarToken,
  hasActiveCalendarToken,
} from '../../lib/googleCalendar';
import {
  clearDriveToken,
  deleteDriveFile,
  downloadDriveFileBlob,
  DriveIntegrationError,
  getDriveFileViewUrl,
  hasActiveDriveToken,
  SHOMOYMOTO_DRIVE_FOLDER_NAME,
  authorizeGoogleDrive,
} from '../../lib/googleDrive';
import { GoogleCalendarConsentModal } from '../../components/ui/GoogleCalendarConsentModal';
import { GoogleDriveConsentModal } from '../../components/ui/GoogleDriveConsentModal';
import { ImageCropModal } from '../../components/settings/ImageCropModal';
import { clearLocalMedia, readFileAsDataUrl, readLocalMedia } from '../../lib/localMedia';
import { deletePrivatePhoto, getPrivatePhotoUrl, uploadPhoto, validatePhotoFile } from '../../lib/photoUpload';
import { formatDateTimeInZone, SUPPORTED_TIMEZONES } from '../../lib/timezone';
import type { CalendarEventRecord, Language, TaskRecord, ThemeMode } from '../../types/models';
import {
  Button,
  ConfirmModal,
  Field,
  Input,
  Select,
  SkeletonRows,
  Textarea,
} from '../../components/ui/Primitives';
import { PwaSettingsCard } from '../../components/pwa/PwaInstallExperience';
import { AlarmSettingsCard } from '../../lib/alarms';

type SettingsTab = 'profile' | 'security' | 'recycle';

export function SettingsPage() {
  const { t, theme, language, timezone, setTheme, setLanguage, setTimezone } = usePreferences();
  const { user, account, privateProfile, refreshUserData } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState<SettingsTab>('profile');
  const [displayName, setDisplayName] = useState(account?.displayName || '');
  const [phone, setPhone] = useState(privateProfile?.phone || '');
  const [dob, setDob] = useState(privateProfile?.dateOfBirth || '');
  const [bio, setBio] = useState(privateProfile?.bio || '');
  const [quietEnabled, setQuietEnabled] = useState(Boolean(account?.quietHoursEnabled));
  const [quietStart, setQuietStart] = useState(account?.quietHoursStart || '23:00');
  const [quietEnd, setQuietEnd] = useState(account?.quietHoursEnd || '07:00');
  const [saving, setSaving] = useState(false);

  const [deletedTasks, setDeletedTasks] = useState<TaskRecord[]>([]);
  const [deletedEvents, setDeletedEvents] = useState<CalendarEventRecord[]>([]);
  const [loadingBin, setLoadingBin] = useState(false);

  const [exporting, setExporting] = useState(false);
  const [linking, setLinking] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  const [gcalConsentOpen, setGcalConsentOpen] = useState(false);
  const [gcalConnecting, setGcalConnecting] = useState(false);
  const [gcalDisconnectOpen, setGcalDisconnectOpen] = useState(false);
  const [gcalDisconnecting, setGcalDisconnecting] = useState(false);
  const [, setGcalTokenTick] = useState(0);

  const [driveConsentOpen, setDriveConsentOpen] = useState(false);
  const [driveConnecting, setDriveConnecting] = useState(false);
  const [driveDisconnectOpen, setDriveDisconnectOpen] = useState(false);
  const [driveDisconnecting, setDriveDisconnecting] = useState(false);
  const [pendingDriveAction, setPendingDriveAction] = useState<
    | { type: 'connect' }
    | { type: 'preview'; kind: 'profile_photo' | 'signature'; fileId: string }
    | null
  >(null);

  const [uploadingMedia, setUploadingMedia] = useState<'profile_photo' | 'signature' | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [signaturePreviewUrl, setSignaturePreviewUrl] = useState<string | null>(null);
  const [localPhotoDataUrl, setLocalPhotoDataUrl] = useState<string | null>(
    () => readLocalMedia(user?.uid, 'profile_photo')?.dataUrl ?? null,
  );
  const [localSignatureDataUrl, setLocalSignatureDataUrl] = useState<string | null>(
    () => readLocalMedia(user?.uid, 'signature')?.dataUrl ?? null,
  );
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [cropFileName, setCropFileName] = useState('profile-photo.jpg');
  const [removeMediaTarget, setRemoveMediaTarget] = useState<'profile_photo' | 'signature' | null>(
    null,
  );
  const [removingMedia, setRemovingMedia] = useState(false);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const sigInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setLocalPhotoDataUrl(readLocalMedia(user?.uid, 'profile_photo')?.dataUrl ?? null);
    setLocalSignatureDataUrl(readLocalMedia(user?.uid, 'signature')?.dataUrl ?? null);
  }, [user?.uid]);

  useEffect(() => {
    let active = true;
    const loadRemotePhotos = async () => {
      if (account?.profilePhotoObjectKey && !readLocalMedia(user?.uid, 'profile_photo')) {
        const signed = await getPrivatePhotoUrl(account.profilePhotoObjectKey);
        if (active && signed) setLocalPhotoDataUrl(signed);
      }
      if (account?.signatureObjectKey && !readLocalMedia(user?.uid, 'signature')) {
        const signed = await getPrivatePhotoUrl(account.signatureObjectKey);
        if (active && signed) setLocalSignatureDataUrl(signed);
      }
    };
    void loadRemotePhotos();
    return () => {
      active = false;
    };
  }, [account?.profilePhotoObjectKey, account?.signatureObjectKey, user?.uid]);

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
      if (signaturePreviewUrl) URL.revokeObjectURL(signaturePreviewUrl);
    };
  }, [photoPreviewUrl, signaturePreviewUrl]);

  useEffect(() => {
    setDisplayName(account?.displayName || user?.displayName || '');
    setPhone(privateProfile?.phone || '');
    setDob(privateProfile?.dateOfBirth || '');
    setBio(privateProfile?.bio || '');
    setQuietEnabled(Boolean(account?.quietHoursEnabled));
    setQuietStart(account?.quietHoursStart || '23:00');
    setQuietEnd(account?.quietHoursEnd || '07:00');
  }, [account, privateProfile, user]);

  const loadRecycleBin = useCallback(async () => {
    setLoadingBin(true);
    try {
      const [tasksRes, evs] = await Promise.all([
        listTasks({ includeDeleted: true, pageSize: 50 }),
        listEvents(true),
      ]);
      setDeletedTasks(tasksRes.items);
      setDeletedEvents(evs);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not load recycle bin.', 'error');
    } finally {
      setLoadingBin(false);
    }
  }, [pushToast]);

  useEffect(() => {
    if (tab === 'recycle') {
      void loadRecycleBin();
    }
  }, [tab, loadRecycleBin]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      pushToast(
        language === 'bn' ? 'প্রদর্শিত নাম আবশ্যক।' : 'Display name is required.',
        'error',
      );
      return;
    }
    setSaving(true);
    try {
      await updateUserPreferences({
        displayName: displayName.trim(),
        language,
        theme,
        timezone,
        quietHoursEnabled: quietEnabled,
        quietHoursStart: quietStart,
        quietHoursEnd: quietEnd,
      });
      await updatePrivateProfileDetails({ phone, dateOfBirth: dob, bio });
      await refreshUserData();
      pushToast(t.settings.savedToast, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const hasGoogle = Boolean(
    user?.providerData?.some((p) => p.providerId === 'google.com'),
  );

  const handleLinkGoogle = async () => {
    if (!auth.currentUser) return;
    setLinking(true);
    try {
      const provider = new GoogleAuthProvider();
      await linkWithPopup(auth.currentUser, provider);
      await refreshUserData();
      pushToast('Google account linked successfully.', 'success');
    } catch (err) {
      pushToast(mapAuthError(err), 'error');
    } finally {
      setLinking(false);
    }
  };

  const gcalConnected = Boolean(account?.googleCalendarConnected);
  const gcalTokenActive = hasActiveCalendarToken();

  const handleGcalAllow = async () => {
    setGcalConnecting(true);
    try {
      await authorizeGoogleCalendar({ forceConsent: !gcalConnected });
      await setGoogleCalendarConnectionState(true);
      await refreshUserData();
      setGcalTokenTick((n) => n + 1);
      setGcalConsentOpen(false);
      pushToast(
        language === 'bn'
          ? 'Google Calendar সফলভাবে সংযুক্ত হয়েছে।'
          : 'Google Calendar connected for reminders.',
        'success',
      );
    } catch (err) {
      setGcalConsentOpen(false);
      pushToast(
        err instanceof Error ? err.message : 'Google Calendar permission was not granted.',
        'info',
      );
    } finally {
      setGcalConnecting(false);
    }
  };

  const handleGcalDisconnect = async () => {
    setGcalDisconnecting(true);
    try {
      clearCalendarToken();
      await setGoogleCalendarConnectionState(false);
      await refreshUserData();
      setGcalTokenTick((n) => n + 1);
      setGcalDisconnectOpen(false);
      pushToast(
        language === 'bn'
          ? 'Google Calendar সংযোগ বিচ্ছিন্ন করা হয়েছে। পূর্বের ইভেন্টগুলো আপনার ক্যালেন্ডারেই থাকবে।'
          : 'Google Calendar disconnected. Existing events remain untouched in your Google Calendar.',
        'info',
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not disconnect Google Calendar.', 'error');
    } finally {
      setGcalDisconnecting(false);
    }
  };

  const driveConnected = Boolean(account?.googleDriveConnected);
  const driveTokenActive = hasActiveDriveToken();

  const saveSeamlessPhoto = async (
    kind: 'profile_photo' | 'signature',
    file: File,
    preProcessed?: { dataUrl: string; fileName: string; mimeType: string },
  ) => {
    setUploadingMedia(kind);
    try {
      const previousKey =
        kind === 'profile_photo'
          ? account?.profilePhotoObjectKey
          : account?.signatureObjectKey;
      const result = await uploadPhoto(file, kind, {
        uid: user?.uid,
        preProcessed,
      });
      if (result.storage === 'remote' && result.key) {
        if (kind === 'profile_photo') {
          await setProfileMediaDriveMetadata({
            profilePhotoObjectKey: result.key,
            profilePhotoFileName: result.fileName,
          });
        } else {
          await setProfileMediaDriveMetadata({
            signatureObjectKey: result.key,
            signatureFileName: result.fileName,
          });
        }
        if (previousKey && previousKey !== result.key) {
          void deletePrivatePhoto(previousKey);
        }
        await refreshUserData();
      }
      if (kind === 'profile_photo') {
        setLocalPhotoDataUrl(result.url);
      } else {
        setLocalSignatureDataUrl(result.url);
      }
      pushToast(
        kind === 'profile_photo'
          ? language === 'bn'
            ? 'প্রোফাইল ছবি আপডেট হয়েছে।'
            : 'Profile photo updated.'
          : language === 'bn'
            ? 'স্বাক্ষরের ছবি আপডেট হয়েছে।'
            : 'Signature updated.',
        'success',
      );
    } catch (err) {
      pushToast(
        err instanceof Error
          ? err.message
          : language === 'bn'
            ? 'ছবিটি সংরক্ষণ করা যায়নি।'
            : 'Could not save image.',
        'error',
      );
    } finally {
      setUploadingMedia(null);
      if (photoInputRef.current) photoInputRef.current.value = '';
      if (sigInputRef.current) sigInputRef.current.value = '';
    }
  };

  const handleMediaFileSelected = async (
    kind: 'profile_photo' | 'signature',
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const err = validatePhotoFile(file, language === 'bn');
    if (err) {
      pushToast(err, 'error');
      return;
    }
    try {
      if (kind === 'profile_photo') {
        const dataUrl = await readFileAsDataUrl(file);
        setCropFileName(file.name);
        setCropSrc(dataUrl);
      } else {
        await saveSeamlessPhoto('signature', file);
      }
    } catch (errObj) {
      pushToast(
        errObj instanceof Error
          ? errObj.message
          : language === 'bn'
            ? 'ছবিটি প্রক্রিয়া করা যায়নি।'
            : 'Could not process image.',
        'error',
      );
    }
  };

  const runLoadMediaPreview = async (kind: 'profile_photo' | 'signature', fileId: string) => {
    try {
      const blob = await downloadDriveFileBlob(fileId);
      const url = URL.createObjectURL(blob);
      if (kind === 'profile_photo') {
        setPhotoPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      } else {
        setSignaturePreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      }
    } catch (err) {
      if (err instanceof DriveIntegrationError && err.code === 'needs_reauth') {
        setPendingDriveAction({ type: 'preview', kind, fileId });
        setDriveConsentOpen(true);
        return;
      }
      pushToast(err instanceof Error ? err.message : 'Could not load preview.', 'error');
    }
  };

  const handleConfirmRemoveMedia = async () => {
    if (!removeMediaTarget) return;
    const fileId =
      removeMediaTarget === 'profile_photo'
        ? account?.profilePhotoDriveFileId
        : account?.signatureDriveFileId;
    const objectKey =
      removeMediaTarget === 'profile_photo'
        ? account?.profilePhotoObjectKey
        : account?.signatureObjectKey;
    setRemovingMedia(true);
    try {
      if (objectKey) {
        await deletePrivatePhoto(objectKey).catch(() => {});
      }
      if (fileId && hasActiveDriveToken()) {
        await deleteDriveFile(fileId).catch(() => {});
      }
      clearLocalMedia(user?.uid, removeMediaTarget);
      if (removeMediaTarget === 'profile_photo') {
        setLocalPhotoDataUrl(null);
        if (fileId || objectKey) {
          await setProfileMediaDriveMetadata({
            ...(fileId ? { profilePhotoDriveFileId: null } : {}),
            ...(objectKey ? { profilePhotoObjectKey: null } : {}),
            profilePhotoFileName: null,
          });
        }
        setPhotoPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return null;
        });
      } else {
        setLocalSignatureDataUrl(null);
        if (fileId || objectKey) {
          await setProfileMediaDriveMetadata({
            ...(fileId ? { signatureDriveFileId: null } : {}),
            ...(objectKey ? { signatureObjectKey: null } : {}),
            signatureFileName: null,
          });
        }
        setSignaturePreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return null;
        });
      }
      await refreshUserData();
      setRemoveMediaTarget(null);
      pushToast(
        language === 'bn' ? 'প্রোফাইল থেকে সরানো হয়েছে।' : 'Removed from profile.',
        'info',
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Remove failed.', 'error');
    } finally {
      setRemovingMedia(false);
    }
  };

  const handleDriveConsentAllow = async () => {
    const action = pendingDriveAction;
    setDriveConnecting(true);
    try {
      await authorizeGoogleDrive({ forceConsent: !driveConnected });
      await setGoogleDriveConnectionState(true);
      await refreshUserData();
      setGcalTokenTick((n) => n + 1);
      setDriveConsentOpen(false);
      setPendingDriveAction(null);

      if (action?.type === 'preview') {
        await runLoadMediaPreview(action.kind, action.fileId);
      } else {
        pushToast(
          language === 'bn'
            ? 'গুগল ড্রাইভ সফলভাবে সংযুক্ত হয়েছে।'
            : 'Google Drive connected.',
          'success',
        );
      }
    } catch (err) {
      setDriveConsentOpen(false);
      setPendingDriveAction(null);
      pushToast(
        err instanceof Error ? err.message : 'Google Drive permission was not granted.',
        'info',
      );
    } finally {
      setDriveConnecting(false);
    }
  };

  const handleDriveDisconnect = async () => {
    setDriveDisconnecting(true);
    try {
      clearDriveToken();
      await setGoogleDriveConnectionState(false);
      await refreshUserData();
      setGcalTokenTick((n) => n + 1);
      setDriveDisconnectOpen(false);
      pushToast(
        language === 'bn'
          ? 'Google Drive সংযোগ বিচ্ছিন্ন হয়েছে। আপনার Drive ফাইলগুলো মুছে ফেলা হয়নি।'
          : 'Google Drive disconnected. Existing files remain untouched in your Google Drive.',
        'info',
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not disconnect Google Drive.', 'error');
    } finally {
      setDriveDisconnecting(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const data = await exportUserWorkspaceData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `shomoymoto-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      pushToast('Workspace data exported.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Export failed.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!auth.currentUser) return;
    setDeletingAccount(true);
    try {
      await purgeUserFirestoreData();
      await deleteUser(auth.currentUser);
      pushToast('Account and workspace data deleted.', 'info');
      navigate('/');
    } catch (err) {
      pushToast(mapAuthError(err), 'error');
    } finally {
      setDeletingAccount(false);
      setDeleteOpen(false);
    }
  };

  const tabs: { id: SettingsTab; label: string }[] = [
    { id: 'profile', label: t.settings.tabProfile },
    { id: 'security', label: t.settings.tabSecurity },
    { id: 'recycle', label: t.settings.tabRecycle },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">{t.settings.title}</h1>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
          {t.settings.subtitle}
        </p>
      </div>

      <PwaSettingsCard />
      <AlarmSettingsCard />

      {/* Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 rounded-2xl bg-neutral-200/70 p-1 dark:bg-[#0C1B2E]">
        {tabs.map((tb) => (
          <button
            key={tb.id}
            type="button"
            onClick={() => setTab(tb.id)}
            className={`whitespace-nowrap shrink-0 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              tab === tb.id
                ? 'bg-[#102A43] text-white dark:bg-brand-gradient dark:text-[#FFFFFF]'
                : 'text-neutral-700 hover:text-[#102A43] dark:text-neutral-400 dark:hover:text-white'
            }`}
          >
            {tb.label}
          </button>
        ))}
      </div>

      {tab === 'profile' && (
        <form
          onSubmit={(e) => void handleSaveProfile(e)}
          className="max-w-3xl space-y-6 rounded-3xl border border-neutral-200 bg-white p-6 dark:border-[#262626] dark:bg-[#0C1B2E] sm:p-8"
        >
          <div className="max-w-sm">
            <Field label={`${t.auth.displayName} *`} htmlFor="set-name">
              <Input
                id="set-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={100}
                required
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Theme" htmlFor="set-theme">
              <Select
                id="set-theme"
                value={theme}
                onChange={(e) => setTheme(e.target.value as ThemeMode)}
              >
                <option value="dark">Dark</option>
                <option value="light">Light</option>
              </Select>
            </Field>
            <Field label={t.auth.languageLabel} htmlFor="set-lang">
              <Select
                id="set-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value as Language)}
              >
                <option value="en">English</option>
                <option value="bn">বাংলা</option>
              </Select>
            </Field>
            <Field label={t.auth.timezoneLabel} htmlFor="set-tz">
              <Select
                id="set-tz"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              >
                {SUPPORTED_TIMEZONES.map((z) => (
                  <option key={z.value} value={z.value}>
                    {z.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="border-t border-neutral-200 pt-6 dark:border-[#262626]">
            <div>
              <h2 className="text-sm font-bold">
                {language === 'bn'
                  ? 'প্রোফাইল ছবি ও স্বাক্ষর'
                  : 'Profile photo & signature'}
              </h2>
              <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                {language === 'bn'
                  ? 'JPG, PNG বা WebP (সর্বোচ্চ ৫ MB)। ছবি স্বয়ংক্রিয়ভাবে ছোট ও অপটিমাইজ করে সংরক্ষণ করা হয়।'
                  : 'JPG, PNG, or WebP (max 5 MB). Images are resized and optimized automatically.'}
              </p>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Profile Photo */}
              <div className="rounded-2xl border border-neutral-200 p-4 dark:border-[#262626]">
                <div className="flex items-center gap-3">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-neutral-100 dark:bg-[#050D1A]">
                    {localPhotoDataUrl || photoPreviewUrl ? (
                      <img
                        src={localPhotoDataUrl || photoPreviewUrl || ''}
                        alt={language === 'bn' ? 'প্রোফাইল প্রিভিউ' : 'Profile preview'}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <ImageIcon className="h-5 w-5 text-neutral-500" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold">
                      {language === 'bn' ? 'প্রোফাইল ছবি' : 'Profile photo'}
                    </p>
                    <p className="truncate text-[12px] text-[#5B7186] dark:text-[#9FB3C8]">
                      {account?.profilePhotoObjectKey || localPhotoDataUrl
                        ? language === 'bn'
                          ? 'সংরক্ষিত'
                          : 'Saved'
                        : account?.profilePhotoFileName ||
                          (language === 'bn' ? 'যুক্ত করা হয়নি' : 'Not uploaded')}
                    </p>
                  </div>
                </div>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleMediaFileSelected('profile_photo', e)}
                  className="sr-only"
                  aria-label={language === 'bn' ? 'প্রোফাইল ছবি আপলোড করুন' : 'Upload profile photo'}
                />
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={uploadingMedia === 'profile_photo'}
                    onClick={() => photoInputRef.current?.click()}
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    {uploadingMedia === 'profile_photo'
                      ? '...'
                      : localPhotoDataUrl ||
                          account?.profilePhotoObjectKey ||
                          account?.profilePhotoDriveFileId
                        ? language === 'bn'
                          ? 'বদলান'
                          : 'Change'
                        : language === 'bn'
                          ? 'আপলোড'
                          : 'Upload'}
                  </Button>
                  {account?.profilePhotoDriveFileId && (
                    <>
                      {!photoPreviewUrl && !localPhotoDataUrl && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            if (account.profilePhotoDriveFileId) {
                              if (!hasActiveDriveToken()) {
                                setPendingDriveAction({
                                  type: 'preview',
                                  kind: 'profile_photo',
                                  fileId: account.profilePhotoDriveFileId,
                                });
                                setDriveConsentOpen(true);
                              } else {
                                void runLoadMediaPreview('profile_photo', account.profilePhotoDriveFileId);
                              }
                            }
                          }}
                        >
                          {language === 'bn' ? 'প্রিভিউ' : 'Preview'}
                        </Button>
                      )}
                      <a
                        href={getDriveFileViewUrl(account.profilePhotoDriveFileId)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-8 items-center gap-1 rounded-full px-2 text-xs font-semibold text-neutral-600 hover:text-[#102A43] dark:text-neutral-300 dark:hover:text-white"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    </>
                  )}
                  {(account?.profilePhotoDriveFileId ||
                    account?.profilePhotoObjectKey ||
                    localPhotoDataUrl) && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setRemoveMediaTarget('profile_photo')}
                      aria-label={language === 'bn' ? 'প্রোফাইল ছবি সরান' : 'Remove profile photo'}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-red-500" aria-hidden="true" />
                    </Button>
                  )}
                </div>
              </div>

              {/* Signature */}
              <div className="rounded-2xl border border-neutral-200 p-4 dark:border-[#262626]">
                <div className="flex items-center gap-3">
                  <div className="flex h-14 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-neutral-100 dark:bg-[#050D1A]">
                    {signaturePreviewUrl || localSignatureDataUrl ? (
                      <img
                        src={signaturePreviewUrl || localSignatureDataUrl || ''}
                        alt={language === 'bn' ? 'স্বাক্ষর প্রিভিউ' : 'Signature preview'}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <ImageIcon className="h-5 w-5 text-neutral-500" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold">
                      {language === 'bn' ? 'স্বাক্ষর' : 'Signature'}
                    </p>
                    <p className="truncate text-[12px] text-[#5B7186] dark:text-[#9FB3C8]">
                      {account?.signatureObjectKey || localSignatureDataUrl
                        ? language === 'bn'
                          ? 'সংরক্ষিত'
                          : 'Saved'
                        : account?.signatureFileName ||
                          (language === 'bn' ? 'যুক্ত করা হয়নি' : 'Not uploaded')}
                    </p>
                  </div>
                </div>
                <input
                  ref={sigInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleMediaFileSelected('signature', e)}
                  className="sr-only"
                  aria-label={language === 'bn' ? 'স্বাক্ষর আপলোড করুন' : 'Upload signature'}
                />
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={uploadingMedia === 'signature'}
                    onClick={() => sigInputRef.current?.click()}
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    {uploadingMedia === 'signature'
                      ? '...'
                      : localSignatureDataUrl ||
                          account?.signatureObjectKey ||
                          account?.signatureDriveFileId
                        ? language === 'bn'
                          ? 'বদলান'
                          : 'Change'
                        : language === 'bn'
                          ? 'আপলোড'
                          : 'Upload'}
                  </Button>
                  {account?.signatureDriveFileId && (
                    <>
                      {!signaturePreviewUrl && !localSignatureDataUrl && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            if (account.signatureDriveFileId) {
                              if (!hasActiveDriveToken()) {
                                setPendingDriveAction({
                                  type: 'preview',
                                  kind: 'signature',
                                  fileId: account.signatureDriveFileId,
                                });
                                setDriveConsentOpen(true);
                              } else {
                                void runLoadMediaPreview('signature', account.signatureDriveFileId);
                              }
                            }
                          }}
                        >
                          {language === 'bn' ? 'প্রিভিউ' : 'Preview'}
                        </Button>
                      )}
                      <a
                        href={getDriveFileViewUrl(account.signatureDriveFileId)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-8 items-center gap-1 rounded-full px-2 text-xs font-semibold text-neutral-600 hover:text-[#102A43] dark:text-neutral-300 dark:hover:text-white"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    </>
                  )}
                  {(account?.signatureDriveFileId ||
                    account?.signatureObjectKey ||
                    localSignatureDataUrl) && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setRemoveMediaTarget('signature')}
                      aria-label={language === 'bn' ? 'স্বাক্ষর সরান' : 'Remove signature'}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-red-500" aria-hidden="true" />
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-neutral-200 pt-6 dark:border-[#262626]">
            <h2 className="text-[18px] font-semibold">
              {language === 'bn' ? 'ব্যক্তিগত তথ্য' : 'Personal details'}
            </h2>
            <p className="mt-1 text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
              {language === 'bn'
                ? 'এই তথ্য শুধু আপনার নিজের অ্যাকাউন্টেই দৃশ্যমান।'
                : 'These details are private to your account.'}
            </p>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label={t.auth.phoneOpt} htmlFor="set-phone">
                <Input
                  id="set-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  maxLength={32}
                />
              </Field>
              <Field label={t.auth.dobOpt} htmlFor="set-dob">
                <Input
                  id="set-dob"
                  type="date"
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                />
              </Field>
            </div>
            <div className="mt-4">
              <Field label="Short bio (optional)" htmlFor="set-bio">
                <Textarea
                  id="set-bio"
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  maxLength={500}
                />
              </Field>
            </div>
          </div>

          <div className="border-t border-neutral-200 pt-6 dark:border-[#262626]">
            <label className="flex items-center gap-2.5 text-sm font-semibold">
              <input
                type="checkbox"
                checked={quietEnabled}
                onChange={(e) => setQuietEnabled(e.target.checked)}
                className="h-4 w-4 rounded accent-[#1E88E5]"
              />
              {t.settings.quietHours}
            </label>
            {quietEnabled && (
              <div className="mt-3 grid max-w-sm grid-cols-2 gap-4">
                <Field label="Start (24h)" htmlFor="quiet-start">
                  <Input
                    id="quiet-start"
                    type="time"
                    value={quietStart}
                    onChange={(e) => setQuietStart(e.target.value)}
                  />
                </Field>
                <Field label="End (24h)" htmlFor="quiet-end">
                  <Input
                    id="quiet-end"
                    type="time"
                    value={quietEnd}
                    onChange={(e) => setQuietEnd(e.target.value)}
                  />
                </Field>
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <Button type="submit" variant="lime" disabled={saving}>
              {saving ? t.common.loading : t.settings.savePrefs}
            </Button>
          </div>
        </form>
      )}

      {tab === 'security' && (
        <div className="max-w-3xl space-y-5">
          <section className="rounded-3xl border border-neutral-200 bg-white p-6 dark:border-[#262626] dark:bg-[#0C1B2E]">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-base font-bold">Connected sign-in providers</h2>
                <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                  Signed in as <span className="font-mono">{user?.email}</span>
                </p>
              </div>
              {hasGoogle ? (
                <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#0F7A46] dark:text-[#32D583]">
                  <Shield className="h-4 w-4" aria-hidden="true" />
                  {t.settings.googleLinked}
                </span>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleLinkGoogle()}
                  disabled={linking}
                >
                  {linking ? t.common.loading : t.settings.linkGoogle}
                </Button>
              )}
            </div>
          </section>

          <section className="rounded-3xl border border-neutral-200 bg-white p-6 dark:border-[#262626] dark:bg-[#0C1B2E]">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-[#1565C0] dark:text-[#29B6F6]" aria-hidden="true" />
                  <h2 className="text-base font-bold">
                    {language === 'bn' ? 'Google Calendar রিমাইন্ডার' : 'Google Calendar reminders'}
                  </h2>
                </div>
                <p className="text-sm text-neutral-600 dark:text-neutral-400">
                  {language === 'bn'
                    ? 'ব্রাউজার বন্ধ থাকলেও Google Calendar পপআপ রিমাইন্ডার পাঠায়। Google Calendar প্রতি ইভেন্টে সর্বোচ্চ ৫টি রিমাইন্ডার রাখে — ৫টির বেশি বেছে নিলে সময়মতো অ্যাপে সবগুলো থাকবে এবং সবচেয়ে কাছের ৫টি Google Calendar-এ পাঠানো হবে।'
                    : 'Sends reminders through Google Calendar even when your browser is closed. Google Calendar supports up to 5 reminders per event — if you pick more than 5, all stay active in this app and the 5 closest to the start time are sent to Google Calendar.'}
                </p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  <span>
                    {language === 'bn' ? 'অবস্থা: ' : 'Status: '}
                    <strong className={gcalConnected ? 'text-[#0F7A46] dark:text-[#32D583]' : 'text-[#102A43] dark:text-white'}>
                      {gcalConnected
                        ? language === 'bn'
                          ? 'সংযুক্ত'
                          : 'Connected'
                        : language === 'bn'
                          ? 'সংযুক্ত নয়'
                          : 'Not connected'}
                    </strong>
                  </span>
                  {gcalConnected && account?.googleCalendarConnectedAt?.toDate && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono tabular-nums">
                        {formatDateTimeInZone(account.googleCalendarConnectedAt.toDate(), timezone, language)}
                      </span>
                    </>
                  )}
                  {gcalConnected && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span>
                        {gcalTokenActive
                          ? language === 'bn'
                            ? 'এই সেশনে সক্রিয়'
                            : 'Active in this session'
                          : language === 'bn'
                            ? 'পরবর্তী সিঙ্কে দ্রুত পুনরায় অনুমোদন লাগবে'
                            : 'Quick re-auth needed on next sync'}
                      </span>
                    </>
                  )}
                </p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {language === 'bn'
                    ? 'নিরাপত্তার জন্য Google-এর সাময়িক অনুমতি সংরক্ষণ করা হয় না। পেজ রিলোড হলে বা অনুমতি বাতিল হলে পুনরায় সংযুক্ত করুন।'
                    : 'For security, temporary Google access is never saved across sessions. Reloading or revoking access requires a quick reconnect.'}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {gcalConnected ? (
                  <>
                    {!gcalTokenActive && (
                      <Button
                        variant="lime"
                        size="sm"
                        onClick={() => setGcalConsentOpen(true)}
                      >
                        {language === 'bn' ? 'পুনরায় অনুমোদন' : 'Reconnect'}
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setGcalDisconnectOpen(true)}
                    >
                      {language === 'bn' ? 'বিচ্ছিন্ন করুন' : 'Disconnect'}
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="lime"
                    size="sm"
                    onClick={() => setGcalConsentOpen(true)}
                  >
                    {language === 'bn' ? 'সংযুক্ত করুন' : 'Connect'}
                  </Button>
                )}
              </div>
            </div>
          </section>

          <section className="rounded-3xl border border-neutral-200 bg-white p-6 dark:border-[#262626] dark:bg-[#0C1B2E]">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <FolderLock className="h-4 w-4 text-[#1565C0] dark:text-[#29B6F6]" aria-hidden="true" />
                  <h2 className="text-base font-bold">
                    {language === 'bn' ? 'Google Drive স্টোরেজ' : 'Google Drive storage'}
                  </h2>
                </div>
                <p className="text-sm text-neutral-600 dark:text-neutral-400">
                  {language === 'bn'
                    ? `আপনার PDF ও সব ডকুমেন্ট শুধু আপনার নিজস্ব Google Drive-এর "${SHOMOYMOTO_DRIVE_FOLDER_NAME}" ফোল্ডারে ব্যক্তিগতভাবে সংরক্ষিত হয়।`
                    : `Stores your PDFs and documents privately inside your own Google Drive "${SHOMOYMOTO_DRIVE_FOLDER_NAME}" folder.`}
                </p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  <span>
                    {language === 'bn' ? 'অবস্থা: ' : 'Status: '}
                    <strong className={driveConnected ? 'text-[#0F7A46] dark:text-[#32D583]' : 'text-[#102A43] dark:text-white'}>
                      {driveConnected
                        ? language === 'bn'
                          ? 'সংযুক্ত'
                          : 'Connected'
                        : language === 'bn'
                          ? 'সংযুক্ত নয়'
                          : 'Not connected'}
                    </strong>
                  </span>
                  {driveConnected && account?.googleDriveConnectedAt?.toDate && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono tabular-nums">
                        {formatDateTimeInZone(account.googleDriveConnectedAt.toDate(), timezone, language)}
                      </span>
                    </>
                  )}
                  {driveConnected && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span>
                        {driveTokenActive
                          ? language === 'bn'
                            ? 'এই সেশনে সক্রিয়'
                            : 'Active in this session'
                          : language === 'bn'
                            ? 'পরবর্তী আপলোডে দ্রুত পুনরায় অনুমোদন লাগবে'
                            : 'Quick re-auth needed on next upload'}
                      </span>
                    </>
                  )}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {driveConnected ? (
                  <>
                    {!driveTokenActive && (
                      <Button
                        variant="lime"
                        size="sm"
                        onClick={() => {
                          setPendingDriveAction({ type: 'connect' });
                          setDriveConsentOpen(true);
                        }}
                      >
                        {language === 'bn' ? 'পুনরায় অনুমোদন' : 'Reconnect'}
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setDriveDisconnectOpen(true)}
                    >
                      {language === 'bn' ? 'বিচ্ছিন্ন করুন' : 'Disconnect'}
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="lime"
                    size="sm"
                    onClick={() => {
                      setPendingDriveAction({ type: 'connect' });
                      setDriveConsentOpen(true);
                    }}
                  >
                    {language === 'bn' ? 'সংযুক্ত করুন' : 'Connect'}
                  </Button>
                )}
              </div>
            </div>
          </section>

          <section className="rounded-3xl border border-neutral-200 bg-white p-6 dark:border-[#262626] dark:bg-[#0C1B2E]">
            <h2 className="text-base font-bold">{t.settings.pushTitle}</h2>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              {t.settings.pushDesc}
            </p>
            <p className="mt-3 text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
              {language === 'bn' ? 'ব্রাউজার অনুমতি: ' : 'Browser permission: '}
              <strong className="text-[#102A43] dark:text-white">
                {typeof window !== 'undefined' && 'Notification' in window
                  ? window.Notification.permission
                  : language === 'bn'
                    ? 'সমর্থিত নয়'
                    : 'Not supported'}
              </strong>
            </p>
            <div className="mt-3 rounded-2xl bg-[#EAF4FD] p-3 text-[13px] leading-[1.55] text-[#102A43] dark:bg-[#12314F] dark:text-white">
              {language === 'bn'
                ? 'স্ক্রিনে পপ-আপ দেখতে ফোনের Settings > Apps > সময়মতো > Notifications-এ গিয়ে Floating notifications / Pop on screen চালু করুন।'
                : 'To see pop-ups on screen, open phone Settings > Apps > Shomoymoto > Notifications and turn on Floating notifications / Pop on screen.'}
            </div>
          </section>

          <section className="rounded-3xl border border-neutral-200 bg-white p-6 dark:border-[#262626] dark:bg-[#0C1B2E]">
            <h2 className="text-base font-bold">{t.settings.exportBtn}</h2>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              {t.settings.exportNote}
            </p>
            <div className="mt-4">
              <Button variant="secondary" size="sm" onClick={() => void handleExport()} disabled={exporting}>
                <Download className="h-4 w-4" aria-hidden="true" />
                {exporting ? t.common.loading : t.settings.exportBtn}
              </Button>
            </div>
          </section>

          <section className="rounded-3xl border border-red-200 bg-red-50/60 p-6 dark:border-red-900/60 dark:bg-red-950/20">
            <h2 className="text-base font-bold text-red-700 dark:text-red-300">
              {t.settings.deleteAccountBtn}
            </h2>
            <p className="mt-1 text-sm text-red-700/80 dark:text-red-300/80">
              {t.settings.deleteAccountDesc}
            </p>
            <div className="mt-4">
              <Button variant="danger" size="sm" onClick={() => setDeleteOpen(true)}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                {t.settings.deleteAccountBtn}
              </Button>
            </div>
          </section>
        </div>
      )}

      {tab === 'recycle' && (
        <div className="max-w-3xl space-y-4">
          {loadingBin ? (
            <SkeletonRows count={3} />
          ) : deletedTasks.length === 0 && deletedEvents.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-neutral-300 p-10 text-center text-sm text-neutral-500 dark:border-[#262626]">
              {t.settings.recycleEmpty}
            </div>
          ) : (
            <ul className="divide-y divide-neutral-200 overflow-hidden rounded-3xl border border-neutral-200 bg-white dark:divide-[#262626] dark:border-[#262626] dark:bg-[#0C1B2E]">
              {deletedTasks.map((task) => (
                <li key={`t-${task.id}`} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <p className="text-sm font-semibold">{task.title}</p>
                    <p className="text-xs text-neutral-500">
                      Task · {task.deletedAt?.toDate ? formatDateTimeInZone(task.deletedAt.toDate(), timezone, language) : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={async () => {
                        await restoreTask(task.id, task.title);
                        pushToast('Task restored.', 'success');
                        await loadRecycleBin();
                      }}
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> {t.settings.restore}
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={async () => {
                        await permanentlyDeleteTask(task.id);
                        pushToast('Task permanently deleted.', 'info');
                        await loadRecycleBin();
                      }}
                    >
                      {t.settings.deleteForever}
                    </Button>
                  </div>
                </li>
              ))}
              {deletedEvents.map((ev) => (
                <li key={`e-${ev.id}`} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <p className="text-sm font-semibold">{ev.title}</p>
                    <p className="text-xs text-neutral-500">
                      Event · {ev.deletedAt?.toDate ? formatDateTimeInZone(ev.deletedAt.toDate(), timezone, language) : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={async () => {
                        await restoreEvent(ev.id, ev.title);
                        pushToast('Event restored.', 'success');
                        await loadRecycleBin();
                      }}
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> {t.settings.restore}
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={async () => {
                        await permanentlyDeleteEvent(ev.id);
                        pushToast('Event permanently deleted.', 'info');
                        await loadRecycleBin();
                      }}
                    >
                      {t.settings.deleteForever}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <GoogleCalendarConsentModal
        open={gcalConsentOpen}
        onClose={() => setGcalConsentOpen(false)}
        onAllow={() => void handleGcalAllow()}
        onDecline={() => setGcalConsentOpen(false)}
        isReauth={gcalConnected}
        loading={gcalConnecting}
        declineLabel={language === 'bn' ? 'বাতিল' : 'Not now'}
      />

      <ConfirmModal
        open={gcalDisconnectOpen}
        onClose={() => setGcalDisconnectOpen(false)}
        onConfirm={() => void handleGcalDisconnect()}
        title={
          language === 'bn'
            ? 'Google Calendar সংযোগ বিচ্ছিন্ন করবেন?'
            : 'Disconnect Google Calendar?'
        }
        description={
          language === 'bn'
            ? 'এতে ভবিষ্যতের টাস্ক বা ইভেন্ট Google Calendar-এ যুক্ত হবে না। আপনার Google Calendar-এ ইতোমধ্যে থাকা ইভেন্টগুলো মুছে ফেলা হবে না।'
            : 'Future tasks and events will stop syncing to Google Calendar. Existing events already in your Google Calendar will NOT be deleted.'
        }
        confirmLabel={language === 'bn' ? 'বিচ্ছিন্ন করুন' : 'Disconnect'}
        cancelLabel={t.common.cancel}
        loading={gcalDisconnecting}
      />

      <GoogleDriveConsentModal
        open={driveConsentOpen}
        onClose={() => {
          setDriveConsentOpen(false);
          setPendingDriveAction(null);
        }}
        onAllow={() => void handleDriveConsentAllow()}
        onDecline={() => {
          setDriveConsentOpen(false);
          setPendingDriveAction(null);
        }}
        isReauth={driveConnected}
        loading={driveConnecting}
        declineLabel={language === 'bn' ? 'বাতিল' : 'Not now'}
      />

      <ConfirmModal
        open={driveDisconnectOpen}
        onClose={() => setDriveDisconnectOpen(false)}
        onConfirm={() => void handleDriveDisconnect()}
        title={
          language === 'bn'
            ? 'Google Drive সংযোগ বিচ্ছিন্ন করবেন?'
            : 'Disconnect Google Drive?'
        }
        description={
          language === 'bn'
            ? 'ভবিষ্যতের ফাইল আপলোড বন্ধ হবে। আপনার Google Drive-এর "Shomoymoto" ফোল্ডারে থাকা ফাইলগুলো মুছে ফেলা হবে না।'
            : 'Future uploads will pause until reconnected. Existing files inside your Google Drive "Shomoymoto" folder will NOT be deleted.'
        }
        confirmLabel={language === 'bn' ? 'বিচ্ছিন্ন করুন' : 'Disconnect'}
        cancelLabel={t.common.cancel}
        loading={driveDisconnecting}
      />

      <ConfirmModal
        open={Boolean(removeMediaTarget)}
        onClose={() => setRemoveMediaTarget(null)}
        onConfirm={() => void handleConfirmRemoveMedia()}
        title={
          language === 'bn'
            ? removeMediaTarget === 'profile_photo'
              ? 'প্রোফাইল ছবি সরাবেন?'
              : 'স্বাক্ষরের ছবি সরাবেন?'
            : removeMediaTarget === 'profile_photo'
              ? 'Remove profile photo?'
              : 'Remove signature image?'
        }
        description={
          language === 'bn'
            ? 'এটি আপনার প্রোফাইল থেকে ছবিটি সরিয়ে দেবে এবং Drive সেশন চালু থাকলে Google Drive ফাইলটিও মুছে ফেলবে।'
            : 'This removes the image from your profile and deletes the Drive file if your session is active.'
        }
        confirmLabel={language === 'bn' ? 'সরান' : 'Remove'}
        cancelLabel={t.common.cancel}
        loading={removingMedia}
      />

      <ConfirmModal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => void handleDeleteAccount()}
        title="Permanently delete your account?"
        description="This immediately removes your tasks, events, notifications, activity logs, bookmarks, and profile. You may be asked to re-authenticate if your session is old."
        confirmLabel={t.settings.deleteAccountBtn}
        cancelLabel={t.common.cancel}
        loading={deletingAccount}
      />

      <ImageCropModal
        open={Boolean(cropSrc)}
        imageSrc={cropSrc}
        fileName={cropFileName}
        isBn={language === 'bn'}
        onCancel={() => setCropSrc(null)}
        onConfirm={(cropped) => {
          setCropSrc(null);
          const placeholderFile = new File([], cropped.fileName, { type: cropped.mimeType });
          void saveSeamlessPhoto('profile_photo', placeholderFile, cropped);
        }}
      />
    </div>
  );
}
