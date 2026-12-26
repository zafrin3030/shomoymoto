export type LocalMediaKind = 'profile_photo' | 'signature';

export interface StoredLocalMedia {
  dataUrl: string;
  fileName: string;
  mimeType: string;
  updatedAt: string;
}

const STORAGE_EVENT = 'shomoymoto:local-media-updated';

function getStorageKey(uid: string, kind: LocalMediaKind): string {
  return `shomoymoto_local_${kind}_${uid}`;
}

export function readLocalMedia(uid: string | undefined, kind: LocalMediaKind): StoredLocalMedia | null {
  if (!uid || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getStorageKey(uid, kind));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredLocalMedia>;
    if (
      typeof parsed.dataUrl === 'string' &&
      parsed.dataUrl.startsWith('data:image/') &&
      typeof parsed.fileName === 'string' &&
      typeof parsed.mimeType === 'string'
    ) {
      return {
        dataUrl: parsed.dataUrl,
        fileName: parsed.fileName,
        mimeType: parsed.mimeType,
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      };
    }
  } catch {
    // ignore invalid localStorage data
  }
  return null;
}

export function saveLocalMedia(
  uid: string | undefined,
  kind: LocalMediaKind,
  media: StoredLocalMedia,
): boolean {
  if (!uid || typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(getStorageKey(uid, kind), JSON.stringify(media));
    window.dispatchEvent(new CustomEvent(STORAGE_EVENT, { detail: { uid, kind } }));
    return true;
  } catch {
    return false;
  }
}

export function clearLocalMedia(uid: string | undefined, kind: LocalMediaKind): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(getStorageKey(uid, kind));
    window.dispatchEvent(new CustomEvent(STORAGE_EVENT, { detail: { uid, kind } }));
  } catch {
    // ignore
  }
}

export function subscribeLocalMediaChanges(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => callback();
  window.addEventListener(STORAGE_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(STORAGE_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}

export function dataUrlToFile(dataUrl: string, fileName: string, mimeType: string): File {
  const parts = dataUrl.split(',');
  const base64 = parts[1] || '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new File([bytes], fileName, { type: mimeType || 'image/jpeg' });
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read image.'));
    img.src = src;
  });
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Optimizes a signature image (keeps aspect ratio & PNG transparency when possible).
 */
export async function optimizeSignatureToDataUrl(
  file: File,
  maxWidth = 760,
  maxHeight = 280,
): Promise<{ dataUrl: string; mimeType: string; fileName: string }> {
  const src = await readFileAsDataUrl(file);
  const img = await loadImageElement(src);
  const scale = Math.min(1, maxWidth / img.naturalWidth, maxHeight / img.naturalHeight);
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { dataUrl: src, mimeType: file.type || 'image/png', fileName: file.name };
  }

  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  const isPng = file.type === 'image/png' || file.type === 'image/webp';
  const outMime = isPng ? 'image/png' : 'image/jpeg';
  const dataUrl = outMime === 'image/png' ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.88);
  const baseName = file.name.replace(/\.[^.]+$/, '') || 'signature';
  const ext = outMime === 'image/png' ? 'png' : 'jpg';
  return { dataUrl, mimeType: outMime, fileName: `${baseName}.${ext}` };
}
