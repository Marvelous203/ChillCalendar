import { NextResponse } from 'next/server';
import type { ZodError } from 'zod';

export function apiError(
  status: number,
  code: string,
  message: string,
  fields?: Record<string, string>
) {
  return NextResponse.json(
    { code, message, fields: fields ?? {} },
    { status }
  );
}

export function zodApiError(err: ZodError, fallback = 'Dữ liệu không hợp lệ') {
  const fields: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.join('.') || '_root';
    if (!fields[key]) fields[key] = issue.message;
  }
  return apiError(400, 'VALIDATION_ERROR', err.issues[0]?.message ?? fallback, fields);
}

/** Kiểm tra Origin cho request thay đổi dữ liệu (CSRF protection bổ sung cho SameSite=Lax). */
export function verifySameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true; // Cho phép non-browser / server calls không có Origin header
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const reqHost = (req.headers.get('host') ?? new URL(req.url).host).toLowerCase();
    return originHost === reqHost;
  } catch {
    return false;
  }
}

interface IdempotencyEntry {
  status: number;
  body: unknown;
  expiresAt: number;
}

const idempotencyCache = new Map<string, IdempotencyEntry>();

export function getIdempotentResponse(scopeKey: string, req: Request): NextResponse | null {
  const key = req.headers.get('idempotency-key')?.trim();
  if (!key || key.length > 120) return null;
  const full = `${scopeKey}:${key}`;
  const hit = idempotencyCache.get(full);
  if (!hit) return null;
  if (hit.expiresAt < Date.now()) {
    idempotencyCache.delete(full);
    return null;
  }
  return NextResponse.json(hit.body, { status: hit.status });
}

export function setIdempotentResponse(
  scopeKey: string,
  req: Request,
  status: number,
  body: unknown
): void {
  const key = req.headers.get('idempotency-key')?.trim();
  if (!key || key.length > 120) return;
  if (idempotencyCache.size > 500) {
    const now = Date.now();
    for (const [k, v] of idempotencyCache.entries()) {
      if (v.expiresAt < now) idempotencyCache.delete(k);
    }
  }
  idempotencyCache.set(`${scopeKey}:${key}`, {
    status,
    body,
    expiresAt: Date.now() + 10 * 60 * 1000,
  });
}

/** Kiểm tra magic bytes thực tế (chỉ nhận JPEG, PNG, WebP — chặn SVG/HTML/EXE đổi đuôi). */
export function detectImageMimeFromMagicBytes(buf: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WEBP: "RIFF" .... "WEBP"
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}
