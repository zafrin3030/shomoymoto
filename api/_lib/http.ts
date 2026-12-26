import type { IncomingMessage, ServerResponse } from 'node:http';

export interface ApiRequest extends IncomingMessage {
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
}

export type ApiResponse = ServerResponse<IncomingMessage>;

/**
 * Applies strict security headers on every API JSON response.
 */
export function setApiSecurityHeaders(res: ApiResponse): void {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
}

function getRequestHost(req: ApiRequest): string {
  const fwdHost = req.headers['x-forwarded-host'];
  const raw = Array.isArray(fwdHost) ? fwdHost[0] : fwdHost || req.headers.host || '';
  return raw.split(',')[0].trim().toLowerCase();
}

function getAllowedOrigins(): Set<string> {
  const set = new Set<string>();
  const rawList = [process.env.ALLOWED_ORIGINS || '', process.env.APP_URL || ''];
  for (const entry of rawList) {
    for (const part of entry.split(',')) {
      const trimmed = part.trim().replace(/\/+$/, '');
      if (!trimmed) continue;
      try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          set.add(parsed.origin.toLowerCase());
        }
      } catch {
        // Ignore malformed entries
      }
    }
  }
  return set;
}

/**
 * Configures CORS strictly for same-origin or explicitly configured origins.
 * Never emits wildcard (`*`) on authenticated endpoints.
 */
export function applyCors(req: ApiRequest, res: ApiResponse, allowedMethods: string): void {
  const originHeader = req.headers.origin;
  const origin = Array.isArray(originHeader) ? originHeader[0] : originHeader;
  if (!origin) return;

  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    return;
  }

  const reqHost = getRequestHost(req);
  const isSameHost = Boolean(reqHost) && originUrl.host.toLowerCase() === reqHost;
  const isAllowlisted = getAllowedOrigins().has(originUrl.origin.toLowerCase());

  if (isSameHost || isAllowlisted) {
    res.setHeader('Access-Control-Allow-Origin', originUrl.origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', allowedMethods);
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Max-Age', '600');
  }
}

export function sendJson(res: ApiResponse, statusCode: number, payload: Record<string, unknown>): void {
  setApiSecurityHeaders(res);
  res.statusCode = statusCode;
  res.end(JSON.stringify(payload));
}

export function getQueryParam(req: ApiRequest, key: string): string | undefined {
  if (req.query && key in req.query) {
    const val = req.query[key];
    return Array.isArray(val) ? val[0] : val;
  }
  if (!req.url) return undefined;
  try {
    const parsed = new URL(req.url, 'http://localhost');
    return parsed.searchParams.get(key) ?? undefined;
  } catch {
    return undefined;
  }
}

export class BodyReadError extends Error {
  statusCode: 400 | 413;
  code: 'invalid_json' | 'payload_too_large';

  constructor(statusCode: 400 | 413, code: 'invalid_json' | 'payload_too_large', message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

/**
 * Safely parses JSON request bodies with a strict byte-size ceiling.
 */
export async function readJsonBody(
  req: ApiRequest,
  maxBytes: number,
): Promise<Record<string, unknown>> {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
      const approxBytes = Buffer.byteLength(JSON.stringify(req.body), 'utf8');
      if (approxBytes > maxBytes) {
        throw new BodyReadError(413, 'payload_too_large', 'Request body is too large.');
      }
      return req.body as Record<string, unknown>;
    }
    if (typeof req.body === 'string' || Buffer.isBuffer(req.body)) {
      const rawBuf = typeof req.body === 'string' ? Buffer.from(req.body, 'utf8') : req.body;
      if (rawBuf.length > maxBytes) {
        throw new BodyReadError(413, 'payload_too_large', 'Request body is too large.');
      }
      try {
        const parsed = JSON.parse(rawBuf.toString('utf8')) as unknown;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('Expected JSON object');
        }
        return parsed as Record<string, unknown>;
      } catch {
        throw new BodyReadError(400, 'invalid_json', 'Invalid JSON request body.');
      }
    }
  }

  const chunks: Buffer[] = [];
  let total = 0;

  await new Promise<void>((resolve, reject) => {
    req.on('data', (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buf.length;
      if (total > maxBytes) {
        reject(new BodyReadError(413, 'payload_too_large', 'Request body is too large.'));
        req.destroy();
        return;
      }
      chunks.push(buf);
    });
    req.on('end', resolve);
    req.on('error', () => reject(new BodyReadError(400, 'invalid_json', 'Failed to read request body.')));
  });

  if (total === 0) {
    return {};
  }

  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Expected JSON object');
    }
    return parsed as Record<string, unknown>;
  } catch {
    throw new BodyReadError(400, 'invalid_json', 'Invalid JSON request body.');
  }
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();
const MAX_RATE_BUCKETS = 5000;

/**
 * Best-effort per-instance fixed-window rate limiter.
 */
export function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const existing = rateBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    if (rateBuckets.size >= MAX_RATE_BUCKETS) {
      for (const [k, v] of rateBuckets.entries()) {
        if (v.resetAt <= now) rateBuckets.delete(k);
      }
      if (rateBuckets.size >= MAX_RATE_BUCKETS) {
        rateBuckets.clear();
      }
    }
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }

  if (existing.count >= maxRequests) {
    return false;
  }
  existing.count += 1;
  return true;
}
