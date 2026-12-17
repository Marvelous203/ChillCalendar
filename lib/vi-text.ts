import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  buildPlaceSearchMapsUrl,
  normalizeViText,
  parseSafeMapsCoords,
  validateTripMapUrl,
} from './trip-utils';

export {
  buildPlaceSearchMapsUrl,
  normalizeViText,
  parseSafeMapsCoords,
  validateTripMapUrl,
};

/** Tạo slug URL an toàn từ tiêu đề tiếng Việt kèm hậu tố ngẫu nhiên ngắn. */
export function slugifyVi(title: string, suffix?: string): string {
  const base = normalizeViText(title).replace(/\s+/g, '-').slice(0, 60) || 'lich-trinh';
  const rand = suffix ?? randomBytes(3).toString('hex');
  return `${base.replace(/^-+|-+$/g, '')}-${rand}`;
}

export interface TripCursor {
  publishedAt: string;
  id: string;
}

function getCursorSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    'dev-trip-cursor-secret'
  );
}

export function encodeTripCursor(cursor: TripCursor): string {
  const payload = Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
  const sig = createHmac('sha256', getCursorSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function decodeTripCursor(token: string | null | undefined): TripCursor | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  const expected = createHmac('sha256', getCursorSecret()).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Partial<TripCursor>;
    if (
      typeof parsed.publishedAt === 'string' &&
      typeof parsed.id === 'string' &&
      !Number.isNaN(Date.parse(parsed.publishedAt))
    ) {
      return { publishedAt: parsed.publishedAt, id: parsed.id };
    }
    return null;
  } catch {
    return null;
  }
}
