/**
 * Google Drive API v3 helper (free-only, Netlify static SPA compatible).
 *
 * Security & privacy design:
 * - Least-privilege scope: `https://www.googleapis.com/auth/drive.file`
 *   (app can ONLY access the `Shomoymoto` folder and files it creates/opens).
 * - Files remain strictly PRIVATE in the user's own Google Drive.
 *   Shomoymoto never sets public (`anyone`) sharing permissions automatically.
 * - OAuth access tokens live strictly in memory (via `googleAuth.ts`) and are
 *   cleared on sign-out or Disconnect.
 * - Firestore stores file metadata only (`users/{uid}/documents`), never raw blobs.
 */

import {
  authorizeGoogleWorkspace,
  clearGoogleWorkspaceToken,
  getGoogleWorkspaceToken,
  GOOGLE_DRIVE_SCOPE,
  hasActiveGoogleWorkspaceToken,
} from './googleAuth';

export const GOOGLE_DRIVE_SCOPES = [GOOGLE_DRIVE_SCOPE] as const;
export const SHOMOYMOTO_DRIVE_FOLDER_NAME = 'Shomoymoto';

export const DRIVE_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024; // 10 MB
export const DRIVE_IMAGE_MAX_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_DOCUMENT_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'text/plain',
  'text/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]);

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const ALLOWED_DOC_EXTENSIONS = new Set([
  '.pdf',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.txt',
  '.csv',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
]);

const ALLOWED_IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';

let cachedFolderId: string | null = null;

export const DRIVE_STORAGE_MANAGEMENT_URL = 'https://drive.google.com/drive/quota';

export class DriveIntegrationError extends Error {
  code:
    | 'no_token'
    | 'needs_reauth'
    | 'quota_exceeded'
    | 'rate_limit'
    | 'api_error'
    | 'not_found'
    | 'validation_error';

  constructor(message: string, code: DriveIntegrationError['code']) {
    super(message);
    this.name = 'DriveIntegrationError';
    this.code = code;
  }
}

interface GoogleApiErrorPayload {
  error?: {
    code?: number;
    message?: string;
    errors?: Array<{ reason?: string; message?: string; domain?: string }>;
  };
}

function classifyDriveApiError(status: number, rawBody: string): {
  code: 'needs_reauth' | 'quota_exceeded' | 'rate_limit' | 'not_found' | 'api_error';
  message: string;
} {
  let reasons: string[] = [];
  let apiMessage = '';
  try {
    const parsed = JSON.parse(rawBody) as GoogleApiErrorPayload;
    apiMessage = parsed.error?.message || '';
    reasons = (parsed.error?.errors || [])
      .map((e) => (e.reason || '').toLowerCase())
      .filter(Boolean);
  } catch {
    apiMessage = rawBody;
  }

  const combined = `${reasons.join(' ')} ${apiMessage}`.toLowerCase();

  if (
    status === 507 ||
    reasons.includes('storagequotaexceeded') ||
    reasons.includes('quotaexceeded') ||
    reasons.includes('insufficientstorage') ||
    /storage\s*quota|quota\s*exceeded|drive\s*(is\s*)?full|not\s*enough\s*storage/.test(combined)
  ) {
    return {
      code: 'quota_exceeded',
      message: 'Google Drive storage is full. Free up space in your Drive and try again.',
    };
  }

  if (
    status === 429 ||
    reasons.includes('ratelimitexceeded') ||
    reasons.includes('userratelimitexceeded') ||
    reasons.includes('dailylimitexceeded')
  ) {
    return {
      code: 'rate_limit',
      message: 'Google Drive temporarily limited requests. Please wait a moment and try again.',
    };
  }

  if (
    status === 401 ||
    (status === 403 &&
      (reasons.includes('invalidcredentials') ||
        reasons.includes('autherror') ||
        reasons.includes('insufficientpermissions') ||
        reasons.includes('forbidden') ||
        reasons.length === 0))
  ) {
    return {
      code: 'needs_reauth',
      message:
        'Google Drive permission expired or was revoked. Please reconnect in Settings or try again.',
    };
  }

  if (status === 404 || status === 410) {
    return {
      code: 'not_found',
      message: 'The linked file no longer exists in Google Drive.',
    };
  }

  return {
    code: 'api_error',
    message: apiMessage || `Google Drive API error (${status}).`,
  };
}

export function hasActiveDriveToken(): boolean {
  return hasActiveGoogleWorkspaceToken();
}

export function clearDriveToken(): void {
  cachedFolderId = null;
  clearGoogleWorkspaceToken();
}

export async function authorizeGoogleDrive(options?: {
  forceConsent?: boolean;
}): Promise<string> {
  try {
    return await authorizeGoogleWorkspace(options);
  } catch (err) {
    throw new DriveIntegrationError(
      err instanceof Error ? err.message : 'Failed to authorize Google Drive.',
      'api_error',
    );
  }
}

export interface FileLikeForValidation {
  name: string;
  type: string;
  size: number;
}

/**
 * Pure validation helper for Document, Photo, and Signature uploads.
 * Validates non-empty size, maximum byte bound, MIME type, and file extension.
 */
export function validateDriveUploadFile(
  file: FileLikeForValidation,
  options?: { imageOnly?: boolean; maxBytes?: number },
): string | null {
  const imageOnly = Boolean(options?.imageOnly);
  const maxBytes = options?.maxBytes ?? (imageOnly ? DRIVE_IMAGE_MAX_BYTES : DRIVE_DOCUMENT_MAX_BYTES);

  if (!file.name || !file.name.trim()) {
    return 'File name is missing.';
  }
  if (file.size <= 0) {
    return 'File is empty.';
  }
  if (file.size > maxBytes) {
    const maxMb = (maxBytes / (1024 * 1024)).toFixed(0);
    return `File exceeds the ${maxMb} MB limit.`;
  }

  const lowerName = file.name.toLowerCase();
  const dotIdx = lowerName.lastIndexOf('.');
  const ext = dotIdx >= 0 ? lowerName.slice(dotIdx) : '';

  const allowedMimes = imageOnly ? ALLOWED_IMAGE_MIME_TYPES : ALLOWED_DOCUMENT_MIME_TYPES;
  const allowedExts = imageOnly ? ALLOWED_IMAGE_EXTENSIONS : ALLOWED_DOC_EXTENSIONS;

  const mime = (file.type || '').toLowerCase();
  const mimeOk = mime ? allowedMimes.has(mime) : false;
  const extOk = ext ? allowedExts.has(ext) : false;

  if (!mimeOk && !extOk) {
    return imageOnly
      ? 'Only JPG, PNG, or WEBP images are allowed.'
      : 'Unsupported file type. Allowed: PDF, JPG, PNG, WEBP, GIF, DOC/DOCX, XLS/XLSX, PPT/PPTX, TXT, CSV.';
  }
  if (mime && !mimeOk) {
    return imageOnly
      ? 'Only JPG, PNG, or WEBP images are allowed.'
      : 'Unsupported file MIME type.';
  }

  return null;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getDriveFileViewUrl(driveFileId: string): string {
  return `https://drive.google.com/file/d/${encodeURIComponent(driveFileId)}/view`;
}

async function driveFetch(url: string, init: RequestInit): Promise<Response> {
  const token = getGoogleWorkspaceToken();
  if (!token) {
    throw new DriveIntegrationError(
      'Google Drive session expired. Re-authorize once to continue.',
      'needs_reauth',
    );
  }
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init.headers ?? {}),
    },
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const classified = classifyDriveApiError(res.status, errText);
    if (classified.code === 'needs_reauth') {
      clearDriveToken();
    }
    throw new DriveIntegrationError(classified.message, classified.code);
  }
  return res;
}

/**
 * Finds or creates the private "Shomoymoto" folder in the user's Google Drive.
 */
export async function ensureShomoymotoFolder(existingFolderId?: string | null): Promise<string> {
  if (existingFolderId) {
    try {
      const checkRes = await driveFetch(
        `${DRIVE_FILES_API}/${encodeURIComponent(existingFolderId)}?fields=id,trashed,mimeType`,
        { method: 'GET' },
      );
      const meta = (await checkRes.json()) as { id?: string; trashed?: boolean; mimeType?: string };
      if (meta.id && !meta.trashed && meta.mimeType === 'application/vnd.google-apps.folder') {
        cachedFolderId = meta.id;
        return meta.id;
      }
    } catch {
      // Folder deleted or inaccessible; fall through to search/create
    }
  }

  if (cachedFolderId) {
    return cachedFolderId;
  }

  const query = encodeURIComponent(
    `name='${SHOMOYMOTO_DRIVE_FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`,
  );
  const listRes = await driveFetch(
    `${DRIVE_FILES_API}?q=${query}&fields=files(id,name)&pageSize=5`,
    { method: 'GET' },
  );
  const listData = (await listRes.json()) as { files?: { id: string; name: string }[] };
  if (listData.files && listData.files.length > 0 && listData.files[0].id) {
    cachedFolderId = listData.files[0].id;
    return cachedFolderId;
  }

  const createRes = await driveFetch(`${DRIVE_FILES_API}?fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: SHOMOYMOTO_DRIVE_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
      description: 'Private documents stored by Shomoymoto (সময়মতো)',
    }),
  });
  const created = (await createRes.json()) as { id?: string };
  if (!created.id) {
    throw new DriveIntegrationError('Google Drive did not return a folder ID.', 'api_error');
  }
  cachedFolderId = created.id;
  return created.id;
}

export interface UploadedDriveFileResult {
  driveFileId: string;
  folderId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  webViewLink: string;
}

/**
 * Uploads a single validated file privately into the user's "Shomoymoto" folder.
 */
export async function uploadFileToShomoymotoDrive(
  file: File,
  options?: { existingFolderId?: string | null; imageOnly?: boolean; maxBytes?: number; customName?: string },
): Promise<UploadedDriveFileResult> {
  const err = validateDriveUploadFile(file, {
    imageOnly: options?.imageOnly,
    maxBytes: options?.maxBytes,
  });
  if (err) {
    throw new DriveIntegrationError(err, 'validation_error');
  }

  const folderId = await ensureShomoymotoFolder(options?.existingFolderId);
  const safeName = (options?.customName || file.name).trim().slice(0, 200);
  const mimeType = file.type || 'application/octet-stream';

  const metadata = {
    name: safeName,
    parents: [folderId],
    mimeType,
  };

  const formData = new FormData();
  formData.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json; charset=UTF-8' }),
  );
  formData.append('file', file);

  const res = await driveFetch(
    `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id,name,mimeType,size,webViewLink`,
    {
      method: 'POST',
      body: formData,
    },
  );
  const data = (await res.json()) as {
    id?: string;
    name?: string;
    mimeType?: string;
    size?: string;
    webViewLink?: string;
  };
  if (!data.id) {
    throw new DriveIntegrationError('Google Drive upload did not return a file ID.', 'api_error');
  }

  return {
    driveFileId: data.id,
    folderId,
    name: data.name || safeName,
    mimeType: data.mimeType || mimeType,
    sizeBytes: data.size ? Number(data.size) : file.size,
    webViewLink: data.webViewLink || getDriveFileViewUrl(data.id),
  };
}

/**
 * Downloads a private Drive file's bytes using the active in-memory token.
 * Useful for downloading files or rendering private photo/signature previews.
 */
export async function downloadDriveFileBlob(driveFileId: string): Promise<Blob> {
  const res = await driveFetch(
    `${DRIVE_FILES_API}/${encodeURIComponent(driveFileId)}?alt=media`,
    { method: 'GET' },
  );
  return res.blob();
}

/**
 * Permanently deletes a file created by Shomoymoto from the user's Google Drive.
 */
export async function deleteDriveFile(driveFileId: string): Promise<void> {
  await driveFetch(`${DRIVE_FILES_API}/${encodeURIComponent(driveFileId)}`, {
    method: 'DELETE',
  });
}
