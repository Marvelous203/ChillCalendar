import { extractCoordsFromMapsUrl } from './maps';

/**
 * Chuẩn hóa chuỗi tiếng Việt để tìm kiếm có dấu & không dấu:
 * chuyển thường, bỏ dấu, đổi đ -> d, loại bỏ ký tự đặc biệt thừa, gộp khoảng trắng.
 */
export function normalizeViText(input: string): string {
  return input
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ALLOWED_TRIP_MAP_HOSTS = new Set([
  'www.google.com',
  'maps.google.com',
  'maps.app.goo.gl',
  'goo.gl',
]);

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'g_ep',
  'entry',
  'coh',
  'ucbcb',
]);

/**
 * Kiểm tra & làm sạch URL bản đồ Google Maps theo quy tắc Mục 4:
 * - Chỉ nhận https://
 * - Không chứa username/password trong URL
 * - Độ dài <= 500
 * - So khớp host chính xác
 * - Bỏ tham số theo dõi
 */
export function validateTripMapUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.length > 500) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_TRIP_MAP_HOSTS.has(host)) return null;

  if (host === 'www.google.com' && !parsed.pathname.startsWith('/maps')) {
    return null;
  }
  if (host === 'goo.gl' && !parsed.pathname.startsWith('/maps')) {
    return null;
  }

  for (const key of Array.from(parsed.searchParams.keys())) {
    if (TRACKING_PARAMS.has(key.toLowerCase())) {
      parsed.searchParams.delete(key);
    }
  }

  const cleaned = parsed.toString();
  return cleaned.length <= 500 ? cleaned : null;
}

/** Đọc tọa độ từ URL Google Maps dài nếu có (không gọi mạng). */
export function parseSafeMapsCoords(rawUrl: string): { lat: number; lng: number } | null {
  const safe = validateTripMapUrl(rawUrl);
  if (!safe) return null;
  const coords = extractCoordsFromMapsUrl(safe);
  if (!coords) return null;
  if (
    Number.isNaN(coords.lat) ||
    Number.isNaN(coords.lng) ||
    coords.lat < -90 ||
    coords.lat > 90 ||
    coords.lng < -180 ||
    coords.lng > 180
  ) {
    return null;
  }
  return {
    lat: Number(coords.lat.toFixed(6)),
    lng: Number(coords.lng.toFixed(6)),
  };
}

/** Tạo link tìm kiếm Google Maps chính thức khi người đăng không có sẵn link. */
export function buildPlaceSearchMapsUrl(name: string, addressText?: string): string {
  const q = [name.trim(), addressText?.trim()].filter(Boolean).join(' ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}
