import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth, usePreferences, useToast } from '../../app/providers';
import {
  createDocumentMetadata,
  deleteDocumentMetadata,
  listDocuments,
  setGoogleDriveConnectionState,
} from '../../lib/firestoreApi';
import {
  authorizeGoogleDrive,
  deleteDriveFile,
  downloadDriveFileBlob,
  DRIVE_DOCUMENT_MAX_BYTES,
  DriveIntegrationError,
  formatFileSize,
  getDriveFileViewUrl,
  hasActiveDriveToken,
  SHOMOYMOTO_DRIVE_FOLDER_NAME,
  uploadFileToShomoymotoDrive,
  validateDriveUploadFile,
} from '../../lib/googleDrive';
import { formatDateTimeInZone } from '../../lib/timezone';
import type { DocumentCategory, UserDocumentRecord } from '../../types/models';
import { GoogleDriveConsentModal } from '../../components/ui/GoogleDriveConsentModal';
import { DriveRequiredDialog, useDocumentUploadGuard } from '../../components/ui/DriveRequiredDialog';
import { DriveQuotaDialog, type DriveWarningReason } from '../../components/ui/DriveQuotaDialog';
import {
  Button,
  EmptyState,
  Field,
  Input,
  Modal,
  Select,
  SkeletonRows,
  Textarea,
} from '../../components/ui/Primitives';

const CATEGORIES: { value: DocumentCategory; en: string; bn: string }[] = [
  { value: 'academic', en: 'Academic', bn: 'একাডেমিক' },
  { value: 'career', en: 'Career / CV', bn: 'ক্যারিয়ার / সিভি' },
  { value: 'personal', en: 'Personal', bn: 'ব্যক্তিগত' },
  { value: 'identity', en: 'Identity', bn: 'পরিচয়পত্র' },
  { value: 'receipt', en: 'Receipts', bn: 'রশিদ' },
  { value: 'profile_photo', en: 'Profile Photo', bn: 'প্রোফাইল ছবি' },
  { value: 'signature', en: 'Signature', bn: 'স্বাক্ষর' },
  { value: 'other', en: 'Other', bn: 'অন্যান্য' },
];

export function DocumentsPage() {
  const { language, timezone } = usePreferences();
  const { account, refreshUserData } = useAuth();
  const { pushToast } = useToast();
  const docGuard = useDocumentUploadGuard();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [docs, setDocs] = useState<UserDocumentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | DocumentCategory>('all');

  // Upload modal state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [category, setCategory] = useState<DocumentCategory>('academic');
  const [notes, setNotes] = useState('');
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState('');
  const [driveWarning, setDriveWarning] = useState<{
    open: boolean;
    reason: DriveWarningReason;
    detailMessage?: string;
  }>({ open: false, reason: 'quota_exceeded' });

  // Consent modal state
  const [consentOpen, setConsentOpen] = useState(false);
  const [consentLoading, setConsentLoading] = useState(false);
  const [pendingAction, setPendingAction] = useState<
    | { type: 'upload' }
    | { type: 'download'; doc: UserDocumentRecord }
    | { type: 'delete_drive'; doc: UserDocumentRecord }
    | null
  >(null);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<UserDocumentRecord | null>(null);
  const [alsoDeleteDrive, setAlsoDeleteDrive] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const fetchDocs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const items = await listDocuments(100);
      setDocs(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load documents.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchDocs();
  }, [fetchDocs]);

  const openUploadModalWithFile = useCallback((initialFile: File | null = null) => {
    setFormError('');
    setNotes('');
    if (initialFile) {
      const err = validateDriveUploadFile(initialFile, { maxBytes: DRIVE_DOCUMENT_MAX_BYTES });
      if (err) {
        setSelectedFile(null);
        setFormError(err);
      } else {
        setSelectedFile(initialFile);
      }
    } else {
      setSelectedFile(null);
    }
    setUploadOpen(true);
  }, []);

  const handleOpenUploadTrigger = () => {
    // Strictly block BEFORE modal or file picker opens if Drive is not connected
    if (!docGuard.requireDriveForDocument(() => openUploadModalWithFile(null))) {
      return;
    }
    openUploadModalWithFile(null);
  };

  const handleIncomingDocumentFile = (file: File) => {
    if (!docGuard.requireDriveForDocument(() => openUploadModalWithFile(file))) {
      return;
    }
    openUploadModalWithFile(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setFormError('');
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (!docGuard.requireDriveForDocument(() => openUploadModalWithFile(file))) {
      setSelectedFile(null);
      e.target.value = '';
      return;
    }
    const err = validateDriveUploadFile(file, { maxBytes: DRIVE_DOCUMENT_MAX_BYTES });
    if (err) {
      setFormError(err);
      setSelectedFile(null);
      e.target.value = '';
      return;
    }
    setSelectedFile(file);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    setIsDraggingFile(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIsDraggingFile(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.files || e.dataTransfer.files.length === 0) return;
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files[0];
    if (file) {
      handleIncomingDocumentFile(file);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const files = e.clipboardData?.files;
    if (!files || files.length === 0) return;
    e.preventDefault();
    const file = files[0];
    if (file) {
      handleIncomingDocumentFile(file);
    }
  };

  const performUpload = async () => {
    if (!selectedFile) return;
    setUploading(true);
    setFormError('');
    try {
      const uploaded = await uploadFileToShomoymotoDrive(selectedFile, {
        existingFolderId: account?.googleDriveFolderId,
        maxBytes: DRIVE_DOCUMENT_MAX_BYTES,
      });
      await setGoogleDriveConnectionState(true, uploaded.folderId);
      await createDocumentMetadata({
        name: uploaded.name,
        mimeType: uploaded.mimeType,
        sizeBytes: uploaded.sizeBytes,
        driveFileId: uploaded.driveFileId,
        webViewLink: uploaded.webViewLink,
        category,
        notes,
      });
      await refreshUserData();
      setUploadOpen(false);
      setSelectedFile(null);
      setNotes('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      pushToast(
        language === 'bn'
          ? 'ফাইলটি আপনার Google Drive-এর Shomoymoto ফোল্ডারে ব্যক্তিগতভাবে সংরক্ষিত হয়েছে।'
          : 'File uploaded privately to your Google Drive "Shomoymoto" folder.',
        'success',
      );
      await fetchDocs();
    } catch (err) {
      if (err instanceof DriveIntegrationError && err.code === 'needs_reauth') {
        setPendingAction({ type: 'upload' });
        setConsentOpen(true);
        return;
      }
      if (err instanceof DriveIntegrationError && err.code === 'quota_exceeded') {
        setDriveWarning({ open: true, reason: 'quota_exceeded' });
        return;
      }
      if (err instanceof DriveIntegrationError && err.code === 'rate_limit') {
        setDriveWarning({ open: true, reason: 'rate_limit' });
        return;
      }
      const message =
        err instanceof Error
          ? err.message
          : language === 'bn'
            ? 'আপলোড সম্পন্ন করা যায়নি।'
            : 'Upload failed.';
      setFormError(message);
      setDriveWarning({
        open: true,
        reason: 'upload_error',
        detailMessage: message.slice(0, 180),
      });
    } finally {
      setUploading(false);
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setFormError(
        language === 'bn' ? 'দয়া করে একটি ফাইল নির্বাচন করুন।' : 'Please choose a file to upload.',
      );
      return;
    }
    const validationErr = validateDriveUploadFile(selectedFile, {
      maxBytes: DRIVE_DOCUMENT_MAX_BYTES,
    });
    if (validationErr) {
      setFormError(validationErr);
      return;
    }

    if (!docGuard.requireDriveForDocument(() => { void performUpload(); })) {
      return;
    }

    await performUpload();
  };

  const performDownload = async (docItem: UserDocumentRecord) => {
    setDownloadingId(docItem.id);
    try {
      const blob = await downloadDriveFileBlob(docItem.driveFileId);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = docItem.name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      if (err instanceof DriveIntegrationError && err.code === 'needs_reauth') {
        setPendingAction({ type: 'download', doc: docItem });
        setConsentOpen(true);
        return;
      }
      pushToast(
        err instanceof Error ? err.message : 'Could not download file from Google Drive.',
        'error',
      );
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDownloadClick = (docItem: UserDocumentRecord) => {
    if (!hasActiveDriveToken()) {
      setPendingAction({ type: 'download', doc: docItem });
      setConsentOpen(true);
      return;
    }
    void performDownload(docItem);
  };

  const performDelete = async (docItem: UserDocumentRecord, removeRemote: boolean) => {
    setDeleting(true);
    let driveDeleted = false;
    let driveErrorNote = '';
    try {
      if (removeRemote) {
        if (!hasActiveDriveToken()) {
          setDeleting(false);
          setPendingAction({ type: 'delete_drive', doc: docItem });
          setConsentOpen(true);
          return;
        }
        try {
          await deleteDriveFile(docItem.driveFileId);
          driveDeleted = true;
        } catch (err) {
          if (err instanceof DriveIntegrationError && err.code === 'not_found') {
            driveDeleted = true;
          } else {
            driveErrorNote = ' (Could not delete from Google Drive — remove manually if needed.)';
          }
        }
      }

      await deleteDocumentMetadata(docItem.id, docItem.name);
      setDeleteTarget(null);
      setAlsoDeleteDrive(false);
      pushToast(
        removeRemote && driveDeleted
          ? language === 'bn'
            ? 'ডকুমেন্ট এবং Google Drive ফাইল উভয়ই মুছে ফেলা হয়েছে।'
            : 'Document removed from সময়মতো and deleted from Google Drive.'
          : language === 'bn'
            ? `তালিকা থেকে সরানো হয়েছে।${driveErrorNote}`
            : `Document metadata removed.${driveErrorNote}`,
        'info',
      );
      await fetchDocs();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleConsentAllow = async () => {
    const action = pendingAction;
    setConsentLoading(true);
    try {
      await authorizeGoogleDrive({ forceConsent: !account?.googleDriveConnected });
      await setGoogleDriveConnectionState(true);
      await refreshUserData();
      setConsentOpen(false);
      setPendingAction(null);
      if (action?.type === 'upload') {
        await performUpload();
      } else if (action?.type === 'download') {
        await performDownload(action.doc);
      } else if (action?.type === 'delete_drive') {
        await performDelete(action.doc, true);
      }
    } catch (err) {
      setConsentOpen(false);
      setPendingAction(null);
      pushToast(
        err instanceof Error
          ? `${err.message} No files were uploaded or changed.`
          : 'Google Drive permission was declined. No files were uploaded or changed.',
        'info',
      );
    } finally {
      setConsentLoading(false);
    }
  };

  const handleConsentDecline = () => {
    setConsentOpen(false);
    setPendingAction(null);
    pushToast(
      language === 'bn'
        ? 'Google Drive অনুমতি দেওয়া হয়নি। কোনো ফাইল আপলোড করা হয়নি।'
        : 'Google Drive permission declined. No files were uploaded or modified.',
      'info',
    );
  };

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return docs.filter((item) => {
      if (catFilter !== 'all' && item.category !== catFilter) return false;
      if (
        q &&
        !item.name.toLowerCase().includes(q) &&
        !(item.notes || '').toLowerCase().includes(q) &&
        !item.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [docs, search, catFilter]);

  const catLabel = (cat: DocumentCategory) => {
    const match = CATEGORIES.find((c) => c.value === cat);
    return match ? (language === 'bn' ? match.bn : match.en) : cat;
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onPaste={handlePaste}
      className={`space-y-6 rounded-3xl transition-shadow ${
        isDraggingFile ? 'ring-2 ring-[#1E88E5] ring-offset-4 dark:ring-[#29B6F6] dark:ring-offset-[#050D1A]' : ''
      }`}
    >
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-[28px] leading-[36px] font-extrabold tracking-tight">
            {language === 'bn' ? 'ডকুমেন্টস' : 'Documents'}
          </h1>
          <p className="mt-2 text-[16px] leading-[1.55] text-[#5B7186] dark:text-[#9FB3C8]">
            {language === 'bn'
              ? `PDF ও সব ডকুমেন্ট শুধু আপনার নিজস্ব Google Drive-এর "${SHOMOYMOTO_DRIVE_FOLDER_NAME}" ফোল্ডারে ব্যক্তিগতভাবে সংরক্ষিত হয়।`
              : `PDFs and documents are saved strictly inside your own Google Drive "${SHOMOYMOTO_DRIVE_FOLDER_NAME}" folder.`}
          </p>
        </div>
        <Button variant="lime" onClick={handleOpenUploadTrigger}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {language === 'bn' ? 'ফাইল আপলোড' : 'Upload file'}
        </Button>
      </div>

      {/* Filters & Search */}
      <div className="surface-card flex flex-col gap-3 border border-[#DCE6EF] bg-[#FFFFFF] p-4 dark:border-[#1B3350] dark:bg-[#0C1B2E] sm:flex-row sm:items-center">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={
            language === 'bn'
              ? 'ফাইলের নাম বা নোট দিয়ে খুঁজুন...'
              : 'Search documents by filename or note...'
          }
          className="flex-1"
        />
        <Select
          aria-label="Filter by category"
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value as 'all' | DocumentCategory)}
          className="w-full sm:w-auto sm:min-w-[170px]"
        >
          <option value="all">{language === 'bn' ? 'সব ক্যাটাগরি' : 'All categories'}</option>
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {language === 'bn' ? c.bn : c.en}
            </option>
          ))}
        </Select>
      </div>

      {error && (
        <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <SkeletonRows count={4} />
      ) : filteredDocs.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title={language === 'bn' ? 'কোনো ডকুমেন্ট পাওয়া যায়নি' : 'No documents uploaded yet'}
          description={
            language === 'bn'
              ? 'PDF, সিভি, সার্টিফিকেট বা অন্যান্য ডকুমেন্ট আপলোড করুন (সর্বোচ্চ ১০ MB)। আপলোডের আগে Google Drive সংযুক্ত করা বাধ্যতামূলক।'
              : 'Upload PDFs, CVs, certificates, or documents (max 10 MB). Google Drive must be connected before uploading.'
          }
          action={
            <Button variant="lime" size="sm" onClick={handleOpenUploadTrigger}>
              <Upload className="h-4 w-4" aria-hidden="true" />
              {language === 'bn' ? 'প্রথম ফাইল আপলোড করুন' : 'Upload first file'}
            </Button>
          }
        />
      ) : (
        <div className="surface-card overflow-hidden border border-[#DCE6EF] bg-[#FFFFFF] dark:border-[#1B3350] dark:bg-[#0C1B2E]">
          <ul className="divide-y divide-[#DCE6EF] dark:divide-[#1B3350]">
            {filteredDocs.map((docItem) => {
              const isImage = docItem.mimeType.startsWith('image/');
              const viewUrl = docItem.webViewLink || getDriveFileViewUrl(docItem.driveFileId);
              return (
                <li
                  key={docItem.id}
                  className="flex flex-col justify-between gap-4 px-5 py-4 transition-colors hover:bg-neutral-50 dark:hover:bg-[#191919] sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 items-start gap-3.5">
                    <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-neutral-100 text-[#102A43] dark:bg-[#0C1B2E] dark:text-[#29B6F6]">
                      {isImage ? (
                        <ImageIcon className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <FileText className="h-4 w-4" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{docItem.name}</p>
                      {docItem.notes && (
                        <p className="mt-0.5 line-clamp-1 text-xs text-neutral-500 dark:text-neutral-400">
                          {docItem.notes}
                        </p>
                      )}
                      <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                        <span>{catLabel(docItem.category)}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono tabular-nums">{formatFileSize(docItem.sizeBytes)}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono tabular-nums">
                          {docItem.createdAt?.toDate
                            ? formatDateTimeInZone(docItem.createdAt.toDate(), timezone, language)
                            : ''}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5 pl-13 sm:justify-end sm:pl-0">
                    <a
                      href={viewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-neutral-200 px-3 text-xs font-semibold text-[#102A43] transition-colors hover:bg-neutral-100 dark:border-[#2E2E2E] dark:text-white dark:hover:bg-[#262626]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      {language === 'bn' ? 'খুলুন' : 'Open'}
                    </a>
                    <button
                      type="button"
                      onClick={() => handleDownloadClick(docItem)}
                      disabled={downloadingId === docItem.id}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-neutral-200 px-3 text-xs font-semibold text-[#102A43] transition-colors hover:bg-neutral-100 disabled:opacity-50 dark:border-[#2E2E2E] dark:text-white dark:hover:bg-[#262626]"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      {downloadingId === docItem.id
                        ? '...'
                        : language === 'bn'
                          ? 'ডাউনলোড'
                          : 'Download'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteTarget(docItem);
                        setAlsoDeleteDrive(false);
                      }}
                      title="Delete"
                      aria-label={`Delete ${docItem.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Upload Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title={language === 'bn' ? 'Google Drive-এ ফাইল আপলোড' : 'Upload to Google Drive'}
        description={
          language === 'bn'
            ? 'PDF, JPG, PNG, WEBP, GIF, DOC/DOCX, XLS/XLSX, PPT/PPTX, TXT বা CSV (সর্বোচ্চ ১০ MB)।'
            : 'Allowed: PDF, JPG, PNG, WEBP, GIF, DOC/DOCX, XLS/XLSX, PPT/PPTX, TXT, CSV (max 10 MB).'
        }
      >
        <form onSubmit={(e) => void handleUploadSubmit(e)} className="space-y-4">
          <Field label={language === 'bn' ? 'ফাইল নির্বাচন করুন *' : 'Choose file *'} htmlFor="doc-file">
            <input
              ref={fileInputRef}
              id="doc-file"
              type="file"
              onClick={(e) => {
                if (!docGuard.isDriveReady) {
                  e.preventDefault();
                  setUploadOpen(false);
                  docGuard.requireDriveForDocument(() => openUploadModalWithFile(null));
                }
              }}
              onChange={handleFileChange}
              accept=".pdf,.jpg,.jpeg,.png,.webp,.gif,.txt,.csv,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
              className="block w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-[#102A43] file:mr-3 file:rounded-lg file:border-0 file:bg-[#1E88E5] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-white dark:file:bg-[#1E88E5] dark:file:text-[#FFFFFF]"
            />
            {selectedFile && (
              <p className="mt-1.5 font-mono text-xs tabular-nums text-neutral-500">
                {selectedFile.name} · {formatFileSize(selectedFile.size)}
              </p>
            )}
          </Field>

          <Field label={language === 'bn' ? 'ক্যাটাগরি' : 'Category'} htmlFor="doc-cat">
            <Select
              id="doc-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value as DocumentCategory)}
            >
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {language === 'bn' ? c.bn : c.en}
                </option>
              ))}
            </Select>
          </Field>

          <Field label={language === 'bn' ? 'সংক্ষিপ্ত নোট (ঐচ্ছিক)' : 'Short note (optional)'} htmlFor="doc-notes">
            <Textarea
              id="doc-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={500}
            />
          </Field>

          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            {language === 'bn'
              ? 'ফাইলটি আপনার নিজস্ব Google Drive-এ ব্যক্তিগতভাবে সংরক্ষিত হবে। কোনো পাবলিক শেয়ার লিংক তৈরি হবে না।'
              : 'Saved privately inside your Google Drive "Shomoymoto" folder. No public sharing link is created.'}
          </p>

          {formError && (
            <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:bg-red-950/40 dark:text-red-300">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <Button variant="secondary" onClick={() => setUploadOpen(false)}>
              {language === 'bn' ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button type="submit" variant="lime" disabled={uploading}>
              <Upload className="h-4 w-4" aria-hidden="true" />
              {uploading
                ? language === 'bn'
                  ? 'আপলোড হচ্ছে...'
                  : 'Uploading...'
                : language === 'bn'
                  ? 'আপলোড করুন'
                  : 'Upload'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal (with optional remote Drive delete) */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={language === 'bn' ? 'ডকুমেন্ট মুছে ফেলবেন?' : 'Delete document?'}
      >
        <div className="space-y-4 text-sm">
          <p className="text-neutral-600 dark:text-neutral-300">
            {language === 'bn'
              ? `"${deleteTarget?.name ?? ''}" তালিকা থেকে মুছে ফেলা হবে।`
              : `This removes "${deleteTarget?.name ?? ''}" from your documents list.`}
          </p>
          <label className="flex items-start gap-2.5 rounded-2xl border border-neutral-200 p-3.5 text-xs dark:border-[#262626]">
            <input
              type="checkbox"
              checked={alsoDeleteDrive}
              onChange={(e) => setAlsoDeleteDrive(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-red-600"
            />
            <span>
              <strong className="block text-sm text-[#102A43] dark:text-white">
                {language === 'bn'
                  ? 'আমার Google Drive থেকেও স্থায়ীভাবে মুছে ফেলুন'
                  : 'Also permanently delete this file from my Google Drive'}
              </strong>
              <span className="text-neutral-500 dark:text-neutral-400">
                {language === 'bn'
                  ? 'টিক না দিলে ফাইলটি আপনার Google Drive-এ সুরক্ষিত থাকবে।'
                  : 'Leave unchecked to keep the actual file inside your Google Drive.'}
              </span>
            </span>
          </label>
          <div className="flex items-center justify-end gap-2.5 pt-1">
            <Button variant="secondary" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              {language === 'bn' ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button
              variant="danger"
              disabled={deleting}
              onClick={() => {
                if (deleteTarget) {
                  void performDelete(deleteTarget, alsoDeleteDrive);
                }
              }}
            >
              {deleting
                ? language === 'bn'
                  ? 'মুছে ফেলা হচ্ছে...'
                  : 'Deleting...'
                : language === 'bn'
                  ? 'নিশ্চিত করে মুছুন'
                  : 'Confirm delete'}
            </Button>
          </div>
        </div>
      </Modal>

      <GoogleDriveConsentModal
        open={consentOpen}
        onClose={handleConsentDecline}
        onAllow={() => void handleConsentAllow()}
        onDecline={handleConsentDecline}
        isReauth={Boolean(account?.googleDriveConnected)}
        loading={consentLoading}
      />

      <DriveRequiredDialog {...docGuard.dialogProps} />

      <DriveQuotaDialog
        open={driveWarning.open}
        reason={driveWarning.reason}
        detailMessage={driveWarning.detailMessage}
        retrying={uploading}
        onRetry={
          selectedFile
            ? () => {
                setDriveWarning((prev) => ({ ...prev, open: false }));
                if (docGuard.requireDriveForDocument(() => { void performUpload(); })) {
                  void performUpload();
                }
              }
            : undefined
        }
        onClose={() => setDriveWarning((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
