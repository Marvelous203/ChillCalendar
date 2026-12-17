import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { checkRateLimit, getClientIp } from '@/lib/ratelimit';
import {
  apiError,
  getIdempotentResponse,
  setIdempotentResponse,
  verifySameOrigin,
  zodApiError,
} from '@/lib/trip-api';
import { getTripStore } from '@/lib/trip-store';
import { createTripDraftSchema } from '@/lib/trip-validation';
import { slugifyVi } from '@/lib/vi-text';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const mine = url.searchParams.get('mine') === '1';
  const store = getTripStore();

  if (mine) {
    const user = await getAuthUser();
    if (!user) {
      return apiError(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập');
    }
    const items = await store.listTripsByAuthor(user.id);
    return NextResponse.json({ items, nextCursor: null });
  }

  const budgetRaw = url.searchParams.get('budget_max');
  const daysRaw = url.searchParams.get('days');
  const monthRaw = url.searchParams.get('month');
  const sortRaw = url.searchParams.get('sort');

  const sort =
    sortRaw === 'budget_asc' || sortRaw === 'popular' || sortRaw === 'recent'
      ? sortRaw
      : 'recent';

  const result = await store.listPublishedTrips({
    cursor: url.searchParams.get('cursor') ?? undefined,
    province: url.searchParams.get('province') ?? undefined,
    budgetMax: budgetRaw ? Number(budgetRaw) : undefined,
    days: daysRaw ? Number(daysRaw) : undefined,
    month: monthRaw ? Number(monthRaw) : undefined,
    tag: url.searchParams.get('tag') ?? undefined,
    q: url.searchParams.get('q') ?? undefined,
    sort,
    limit: 12,
  });

  return NextResponse.json(result);
}

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return apiError(403, 'FORBIDDEN_ORIGIN', 'Nguồn yêu cầu không hợp lệ');
  }

  const user = await getAuthUser();
  if (!user) {
    return apiError(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để đăng lịch trình');
  }

  const ip = getClientIp(req);
  const rl = await checkRateLimit(`trips:create:${user.id}:${ip}`, 15, 60);
  if (!rl.ok) {
    return apiError(429, 'RATE_LIMITED', 'Bạn tạo lịch trình quá nhanh, thử lại sau');
  }

  const cached = getIdempotentResponse(`trip:create:${user.id}`, req);
  if (cached) return cached;

  let body: unknown = {};
  try {
    const text = await req.text();
    if (text.trim()) body = JSON.parse(text);
  } catch {
    return apiError(400, 'INVALID_JSON', 'Dữ liệu gửi lên không hợp lệ');
  }

  const parsed = createTripDraftSchema.safeParse(body);
  if (!parsed.success) {
    return zodApiError(parsed.error);
  }

  const title = parsed.data.title ?? 'Lịch trình chuyến đi mới';
  const destination = parsed.data.destination ?? '';
  const province = parsed.data.province ?? '';
  const authorName =
    user.displayName?.trim() || user.email.split('@')[0] || 'Thành viên';

  const store = getTripStore();
  const trip = await store.createDraft({
    authorId: user.id,
    authorName,
    slug: slugifyVi(title),
    title,
    destination,
    province,
    defaultDayId: randomUUID(),
  });

  const payload = { trip };
  setIdempotentResponse(`trip:create:${user.id}`, req, 201, payload);
  return NextResponse.json(payload, { status: 201 });
}
