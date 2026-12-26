import { auth } from './firebase';
import {
  loadImageElement,
  readFileAsDataUrl,
  saveLocalMedia,
  type LocalMediaKind,
} from './localMedia';

/**
 * Photo upload categories. Photos are handled separately from PDFs/documents:
 * - Photos upload seamlessly without requiring Google Drive.
 * - Client-side resize/compression runs before upload or local persistence.
 * - Uses the authenticated server presign endpoint (`/api/photo-presign` by default,
 *   or `VITE_PHOTO_UPLOAD_ENDPOINT` override). When unavailable/unconfigured, falls
 *   back gracefully to local device persistence without blocking the user.
 * - Backend provider details are never surfaced in any user-facing UI text.
 */
export type PhotoKind = 'profile_photo' | 'signature' | 'notice_photo' | 'general_photo';

export const PHOTO_MAX_INPUT_BYTES = 5 * 1024 * 1024; // 5 MB raw input bound

const PHOTO_PRESIGN_ENDPOINT =
  (import.meta.env.VITE_PHOTO_UPLOAD_ENDPOINT as string | undefined)?.trim() || '/api/photo-presign';

export interface CompressedPhotoResult {
  dataUrl: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
}

export interface UploadPhotoResult {
  storage: 'remote' | 'local';
  /** Display URL (short-lived signed URL for remote uploads, or optimized data URL locally). */
  url: string;
  /** Private object key metadata to store in Firestore when storage === 'remote'. */
  key?: string;
  dataUrl?: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

interface CompressionPreset {
  maxWidth: number;
  maxHeight: number;
  quality: number;
  preserveAlpha: boolean;
}

const PRESETS: Record<PhotoKind, CompressionPreset> = {
  profile_photo: { maxWidth: 512, maxHeight: 512, quality: 0.85, preserveAlpha: false },
  signature: { maxWidth: 760, maxHeight: 280, quality: 0.88, preserveAlpha: true },
  notice_photo: { maxWidth: 1600, maxHeight: 1600, quality: 0.82, preserveAlpha: false },
  general_photo: { maxWidth: 1600, maxHeight: 1600, quality: 0.82, preserveAlpha: false },
};

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return dataUrl.length;
  const base64Len = dataUrl.length - commaIdx - 1;
  return Math.max(0, Math.round((base64Len * 3) / 4));
}

async function getBearerToken(overrideToken?: string): Promise<string | null> {
  if (overrideToken) return overrideToken;
  const current = auth.currentUser;
  if (!current) return null;
  try {
    return await current.getIdToken();
  } catch {
    return null;
  }
}

/**
 * Validates that a selected file is an image within the size limit.
 */
export function validatePhotoFile(file: File, isBn: boolean): string | null {
  if (!file.type.startsWith('image/')) {
    return isBn
      ? 'অনুগ্রহ করে একটি ছবি নির্বাচন করুন (JPG, PNG বা WebP)।'
      : 'Please choose an image file (JPG, PNG, or WebP).';
  }
  if (file.size <= 0) {
    return isBn ? 'ফাইলটি খালি।' : 'The selected image is empty.';
  }
  if (file.size > PHOTO_MAX_INPUT_BYTES) {
    return isBn
      ? 'ছবির আকার ৫ MB-এর কম হতে হবে।'
      : 'Image size must be under 5 MB.';
  }
  return null;
}

/**
 * Client-side resize and compression before upload/storage.
 * Preserves aspect ratio and keeps PNG transparency for signatures.
 */
export async function compressPhoto(
  file: File,
  kind: PhotoKind,
): Promise<CompressedPhotoResult> {
  const preset = PRESETS[kind];
  const src = await readFileAsDataUrl(file);
  const img = await loadImageElement(src);

  const scale = Math.min(1, preset.maxWidth / img.naturalWidth, preset.maxHeight / img.naturalHeight);
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      dataUrl: src,
      fileName: file.name,
      mimeType: file.type || 'image/jpeg',
      sizeBytes: file.size,
      width: img.naturalWidth,
      height: img.naturalHeight,
    };
  }

  const keepPng =
    preset.preserveAlpha && (file.type === 'image/png' || file.type === 'image/webp');
  const outMime = keepPng ? 'image/png' : 'image/jpeg';

  if (outMime === 'image/png') {
    ctx.clearRect(0, 0, width, height);
  } else {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(img, 0, 0, width, height);

  const dataUrl =
    outMime === 'image/png'
      ? canvas.toDataURL('image/png')
      : canvas.toDataURL('image/jpeg', preset.quality);

  const baseName = file.name.replace(/\.[^.]+$/, '') || kind;
  const ext = outMime === 'image/png' ? 'png' : 'jpg';

  return {
    dataUrl,
    fileName: `${baseName}.${ext}`,
    mimeType: outMime,
    sizeBytes: estimateDataUrlBytes(dataUrl),
    width,
    height,
  };
}

/**
 * Fetches a short-lived signed read URL for an owned private photo key.
 * Returns null gracefully when the endpoint is unavailable or unconfigured.
 */
export async function getPrivatePhotoUrl(
  key: string,
  authToken?: string,
): Promise<string | null> {
  if (!key || !PHOTO_PRESIGN_ENDPOINT) return null;
  const token = await getBearerToken(authToken);
  if (!token) return null;

  try {
    const res = await fetch(PHOTO_PRESIGN_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ action: 'get', key }),
    });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return null;
    const data = (await res.json()) as { downloadUrl?: unknown };
    return typeof data.downloadUrl === 'string' && data.downloadUrl.startsWith('https://')
      ? data.downloadUrl
      : null;
  } catch {
    return null;
  }
}

/**
 * Requests server-side deletion of an owned private photo key.
 * Returns true if confirmed deleted, false otherwise (best-effort cleanup).
 */
export async function deletePrivatePhoto(
  key: string,
  authToken?: string,
): Promise<boolean> {
  if (!key || !PHOTO_PRESIGN_ENDPOINT) return false;
  const token = await getBearerToken(authToken);
  if (!token) return false;

  try {
    const res = await fetch(PHOTO_PRESIGN_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ action: 'delete', key }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Unified photo upload service abstraction.
 *
 * 1. Compresses/resizes client-side without requiring Google Drive.
 * 2. When signed in and `/api/photo-presign` is live & configured, requests a
 *    short-lived presigned PUT URL with the caller's Firebase ID token, uploads
 *    directly, and returns the private object key + display URL.
 * 3. If the endpoint is not yet configured (`404`/`503`) or unreachable, falls back
 *    gracefully to local device persistence so photos always remain seamless.
 */
export async function uploadPhoto(
  file: File,
  kind: PhotoKind,
  options?: {
    uid?: string;
    /** Optional already-cropped/compressed payload (e.g. from ImageCropModal). */
    preProcessed?: { dataUrl: string; fileName: string; mimeType: string };
    /** Optional bearer token override. */
    authToken?: string;
  },
): Promise<UploadPhotoResult> {
  const prepared: CompressedPhotoResult = options?.preProcessed
    ? {
        dataUrl: options.preProcessed.dataUrl,
        fileName: options.preProcessed.fileName,
        mimeType: options.preProcessed.mimeType,
        sizeBytes: estimateDataUrlBytes(options.preProcessed.dataUrl),
        width: 0,
        height: 0,
      }
    : await compressPhoto(file, kind);

  // Cache local preview for instant rendering on this device
  const saveLocalFallback = () => {
    if ((kind === 'profile_photo' || kind === 'signature') && options?.uid) {
      const localKind: LocalMediaKind = kind;
      saveLocalMedia(options.uid, localKind, {
        dataUrl: prepared.dataUrl,
        fileName: prepared.fileName,
        mimeType: prepared.mimeType,
        updatedAt: new Date().toISOString(),
      });
    }
  };

  // Attempt authenticated private presigned upload when endpoint is reachable & configured
  if (PHOTO_PRESIGN_ENDPOINT) {
    const token = await getBearerToken(options?.authToken);
    if (token) {
      try {
        const resBlob = await (await fetch(prepared.dataUrl)).blob();
        const actualSize = resBlob.size || prepared.sizeBytes;
        const presignRes = await fetch(PHOTO_PRESIGN_ENDPOINT, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            action: 'put',
            kind,
            contentType: prepared.mimeType,
            sizeBytes: actualSize,
          }),
        });

        const contentType = presignRes.headers.get('content-type') || '';
        const isJson = contentType.includes('application/json');

        // Endpoint unconfigured (503) or absent in local dev/preview (404 / non-JSON SPA fallback)
        if (presignRes.status === 404 || presignRes.status === 503 || !isJson) {
          saveLocalFallback();
          return {
            storage: 'local',
            url: prepared.dataUrl,
            dataUrl: prepared.dataUrl,
            fileName: prepared.fileName,
            mimeType: prepared.mimeType,
            sizeBytes: actualSize,
          };
        }

        if (presignRes.ok) {
          const payload = (await presignRes.json()) as {
            uploadUrl?: string;
            key?: string;
            contentType?: string;
          };
          if (payload.uploadUrl && payload.key) {
            const putRes = await fetch(payload.uploadUrl, {
              method: 'PUT',
              headers: {
                'Content-Type': payload.contentType || prepared.mimeType,
              },
              body: resBlob,
            });
            if (!putRes.ok) {
              throw new Error('Could not complete photo upload.');
            }
            saveLocalFallback();
            const signedReadUrl = (await getPrivatePhotoUrl(payload.key, token)) || prepared.dataUrl;
            return {
              storage: 'remote',
              key: payload.key,
              url: signedReadUrl,
              dataUrl: prepared.dataUrl,
              fileName: prepared.fileName,
              mimeType: prepared.mimeType,
              sizeBytes: actualSize,
            };
          }
        }
        // On non-configured/unexpected statuses, fall through gracefully to local device save
      } catch (err) {
        if (err instanceof Error && err.message === 'Could not complete photo upload.') {
          // Direct remote PUT failed — surface honest error rather than pretending remote save succeeded
          throw err;
        }
        // Network/CORS failure to reach presign route in local preview: fall back seamlessly
      }
    }
  }

  saveLocalFallback();
  return {
    storage: 'local',
    url: prepared.dataUrl,
    dataUrl: prepared.dataUrl,
    fileName: prepared.fileName,
    mimeType: prepared.mimeType,
    sizeBytes: prepared.sizeBytes,
  };
}
