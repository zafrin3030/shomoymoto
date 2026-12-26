import { randomUUID } from 'node:crypto';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { AuthVerificationError, verifyFirebaseBearerToken } from './_lib/firebaseAuth.js';
import {
  applyCors,
  BodyReadError,
  checkRateLimit,
  getQueryParam,
  readJsonBody,
  sendJson,
  type ApiRequest,
  type ApiResponse,
} from './_lib/http.js';

const MAX_BODY_BYTES = 4 * 1024; // 4 KB JSON request body
const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB max image upload
const PUT_URL_EXPIRES_SEC = 300; // 5 minutes
const GET_URL_EXPIRES_SEC = 600; // 10 minutes
const RATE_LIMIT_MAX = 30;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;

const ALLOWED_KINDS = new Set(['profile_photo', 'signature', 'notice_photo', 'general_photo']);

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const OBJECT_KEY_PATTERN =
  /^users\/[a-zA-Z0-9_-]{1,128}\/(profile_photo|signature|notice_photo|general_photo)\/[a-zA-Z0-9_-]{1,128}\.(jpg|png|webp|gif)$/;

interface StorageConfig {
  bucket: string;
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
}

function getStorageConfig(): StorageConfig | null {
  const accessKeyId = process.env.TIGRIS_ACCESS_KEY_ID?.trim() || '';
  const secretAccessKey = process.env.TIGRIS_SECRET_ACCESS_KEY?.trim() || '';
  if (!accessKeyId || !secretAccessKey) {
    return null;
  }

  return {
    bucket: process.env.TIGRIS_BUCKET?.trim() || 'shomoymoto-photos',
    endpoint: process.env.TIGRIS_ENDPOINT?.trim() || 'https://t3.storage.dev',
    region: process.env.TIGRIS_REGION?.trim() || 'auto',
    accessKeyId,
    secretAccessKey,
  };
}

let cachedClient: S3Client | null = null;
let cachedConfigFingerprint = '';

function getS3Client(config: StorageConfig): S3Client {
  const fingerprint = `${config.endpoint}|${config.region}|${config.accessKeyId.slice(0, 6)}`;
  if (!cachedClient || cachedConfigFingerprint !== fingerprint) {
    cachedClient = new S3Client({
      region: config.region,
      endpoint: config.endpoint,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
      // Avoid SDK-injected CRC32 query params that can break browser PUT signatures on S3-compatible stores
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
    cachedConfigFingerprint = fingerprint;
  }
  return cachedClient;
}

function isOwnedPhotoKey(key: string, uid: string): boolean {
  if (!key || key.length > 256) return false;
  if (key.includes('..') || key.includes('\\') || key.includes('//')) return false;
  if (!OBJECT_KEY_PATTERN.test(key)) return false;
  return key.startsWith(`users/${uid}/`);
}

/**
 * Vercel Serverless Function: /api/photo-presign
 * Handles private photo presigned PUT, presigned GET, and server-side DELETE
 * strictly scoped to `users/{verifiedUid}/<kind>/<uuid>.<ext>`.
 * Bucket remains strictly private — no public URLs or public ACLs are ever issued.
 *
 * Supported methods/actions:
 * - POST { action: 'put', kind, contentType, sizeBytes } -> { uploadUrl, key, expiresIn, contentType }
 * - POST { action: 'get', key } or GET ?key=...           -> { downloadUrl, key, expiresIn }
 * - POST { action: 'delete', key } or DELETE ?key=...     -> { ok: true, deletedKey }
 */
export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  applyCors(req, res, 'GET, POST, DELETE, OPTIONS');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'GET' && req.method !== 'POST' && req.method !== 'DELETE') {
    sendJson(res, 405, {
      error: 'method_not_allowed',
      messageEn: 'Method not allowed.',
      messageBn: 'এই অনুরোধ পদ্ধতি অনুমোদিত নয়।',
    });
    return;
  }

  let authUser;
  try {
    authUser = await verifyFirebaseBearerToken(req, { requireVerifiedEmail: true });
  } catch (err) {
    if (err instanceof AuthVerificationError) {
      sendJson(res, err.statusCode, {
        error: err.code,
        messageEn:
          err.code === 'email_not_verified'
            ? 'Please verify your email address first.'
            : 'Please sign in to manage photos.',
        messageBn:
          err.code === 'email_not_verified'
            ? 'অনুগ্রহ করে আগে আপনার ইমেইল যাচাই করুন।'
            : 'ছবি ব্যবস্থাপনার জন্য অনুগ্রহ করে আগে লগইন করুন।',
      });
      return;
    }
    sendJson(res, 401, {
      error: 'invalid_token',
      messageEn: 'Authentication failed.',
      messageBn: 'পরিচয় যাচাই করা যায়নি।',
    });
    return;
  }

  if (!checkRateLimit(`photo:${authUser.uid}`, RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_MS)) {
    sendJson(res, 429, {
      error: 'rate_limit',
      messageEn: 'Too many photo requests. Please wait a moment.',
      messageBn: 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ অপেক্ষা করুন।',
    });
    return;
  }

  const config = getStorageConfig();
  if (!config) {
    sendJson(res, 503, {
      error: 'photo_storage_not_configured',
      messageEn: 'Photo upload service is not configured.',
      messageBn: 'ছবি আপলোড সেবা এখনো চালু করা হয়নি।',
    });
    return;
  }

  const client = getS3Client(config);

  let action: string;
  let body: Record<string, unknown> = {};

  if (req.method === 'GET') {
    action = 'get';
  } else if (req.method === 'DELETE') {
    action = 'delete';
  } else {
    try {
      body = await readJsonBody(req, MAX_BODY_BYTES);
    } catch (err) {
      if (err instanceof BodyReadError) {
        sendJson(res, err.statusCode, {
          error: err.code,
          messageEn: 'Invalid request body.',
          messageBn: 'অনুরোধের তথ্য সঠিক নয়।',
        });
        return;
      }
      sendJson(res, 400, { error: 'invalid_json' });
      return;
    }
    action = typeof body.action === 'string' ? body.action.trim().toLowerCase() : 'put';
  }

  try {
    if (action === 'put') {
      const kind = typeof body.kind === 'string' ? body.kind.trim() : '';
      const contentType = typeof body.contentType === 'string' ? body.contentType.trim().toLowerCase() : '';
      const sizeBytes = typeof body.sizeBytes === 'number' ? body.sizeBytes : NaN;

      if (!ALLOWED_KINDS.has(kind)) {
        sendJson(res, 400, {
          error: 'invalid_kind',
          messageEn: 'Unsupported photo category.',
          messageBn: 'অবৈধ ছবির ধরন।',
        });
        return;
      }

      const ext = MIME_TO_EXT[contentType];
      if (!ext) {
        sendJson(res, 400, {
          error: 'invalid_content_type',
          messageEn: 'Only image files (JPG, PNG, WebP, or GIF) are allowed.',
          messageBn: 'শুধুমাত্র ছবি (JPG, PNG, WebP বা GIF) আপলোড করা যাবে।',
        });
        return;
      }

      if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_PHOTO_BYTES) {
        sendJson(res, 400, {
          error: 'invalid_size',
          messageEn: 'Image size must be under 5 MB.',
          messageBn: 'ছবির আকার ৫ MB-এর কম হতে হবে।',
        });
        return;
      }

      // Strictly derive object key server-side from verified UID (never trust client uid or filename)
      const key = `users/${authUser.uid}/${kind}/${randomUUID()}.${ext}`;

      const command = new PutObjectCommand({
        Bucket: config.bucket,
        Key: key,
        ContentType: contentType,
        ContentLength: Math.round(sizeBytes),
      });

      const uploadUrl = await getSignedUrl(client, command, { expiresIn: PUT_URL_EXPIRES_SEC });
      sendJson(res, 200, {
        uploadUrl,
        key,
        contentType,
        expiresIn: PUT_URL_EXPIRES_SEC,
      });
      return;
    }

    if (action === 'get') {
      const key =
        (typeof body.key === 'string' ? body.key : getQueryParam(req, 'key') || '').trim();
      if (!isOwnedPhotoKey(key, authUser.uid)) {
        sendJson(res, 403, {
          error: 'forbidden_key',
          messageEn: 'You do not have permission to access this photo.',
          messageBn: 'এই ছবিটি দেখার অনুমতি আপনার নেই।',
        });
        return;
      }

      const command = new GetObjectCommand({
        Bucket: config.bucket,
        Key: key,
      });
      const downloadUrl = await getSignedUrl(client, command, { expiresIn: GET_URL_EXPIRES_SEC });
      sendJson(res, 200, {
        downloadUrl,
        key,
        expiresIn: GET_URL_EXPIRES_SEC,
      });
      return;
    }

    if (action === 'delete') {
      const key =
        (typeof body.key === 'string' ? body.key : getQueryParam(req, 'key') || '').trim();
      if (!isOwnedPhotoKey(key, authUser.uid)) {
        sendJson(res, 403, {
          error: 'forbidden_key',
          messageEn: 'You do not have permission to delete this photo.',
          messageBn: 'এই ছবিটি মুছে ফেলার অনুমতি আপনার নেই।',
        });
        return;
      }

      await client.send(
        new DeleteObjectCommand({
          Bucket: config.bucket,
          Key: key,
        }),
      );
      sendJson(res, 200, { ok: true, deletedKey: key });
      return;
    }

    sendJson(res, 400, {
      error: 'invalid_action',
      messageEn: 'Unsupported photo action.',
      messageBn: 'অবৈধ অনুরোধ।',
    });
  } catch {
    sendJson(res, 502, {
      error: 'storage_error',
      messageEn: 'Could not process the photo request right now.',
      messageBn: 'এই মুহূর্তে ছবির অনুরোধটি সম্পন্ন করা যায়নি।',
    });
  }
}
