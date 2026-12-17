import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import {
  generateSecretToken,
  getAuthUser,
  hashParticipantToken,
} from '@/lib/auth';
import { WEEKDAY_KEYS } from '@/lib/dates';
import { checkRateLimit, getClientIp } from '@/lib/ratelimit';
import { newRoomCode } from '@/lib/room-code';
import { getStore } from '@/lib/store';
import {
  apiError,
  getIdempotentResponse,
  setIdempotentResponse,
  verifySameOrigin,
  zodApiError,
} from '@/lib/trip-api';
import { getTripStore } from '@/lib/trip-store';
import type { StopKind } from '@/lib/trip-types';
import { createRoomFromTripSchema } from '@/lib/trip-validation';
import type { ItineraryStop } from '@/lib/types';

function mapStopCategory(kind: StopKind): ItineraryStop['category'] {
  if (kind === 'food') return 'food';
  if (kind === 'sight') return 'checkin';
  if (kind === 'other') return 'cafe';
  return 'play';
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(req)) {
    return apiError(403, 'FORBIDDEN_ORIGIN', 'Nguồn yêu cầu không hợp lệ');
  }

  const user = await getAuthUser();
  if (!user) {
    return apiError(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để tạo phòng đi chơi');
  }

  const ip = getClientIp(req);
  const rl = await checkRateLimit(`trips:room:${user.id}:${ip}`, 10, 60);
  if (!rl.ok) {
    return apiError(429, 'RATE_LIMITED', 'Thao tác quá nhanh, vui lòng thử lại sau');
  }

  const { id } = await context.params;
  const cached = getIdempotentResponse(`trip:room:${user.id}:${id}`, req);
  if (cached) return cached;

  let body: unknown = {};
  try {
    const raw = await req.text();
    if (raw.trim()) body = JSON.parse(raw);
  } catch {
    return apiError(400, 'INVALID_JSON', 'Dữ liệu không hợp lệ');
  }

  const parsed = createRoomFromTripSchema.safeParse(body);
  if (!parsed.success) {
    return zodApiError(parsed.error);
  }

  const tripStore = getTripStore();
  const trip = await tripStore.getTripByIdOrSlug(id);
  if (!trip || (trip.status !== 'published' && trip.authorId !== user.id)) {
    return apiError(404, 'TRIP_NOT_FOUND', 'Không tìm thấy lịch trình');
  }

  const roomStore = getStore();
  const existingCount = await roomStore.countEventsByOwner(user.id);
  if (existingCount >= 50) {
    return apiError(400, 'EVENT_LIMIT_REACHED', 'Mỗi tài khoản tạo tối đa 50 sự kiện');
  }

  let code = newRoomCode(6);
  for (let i = 0; i < 5; i++) {
    const exists = await roomStore.getEventByCode(code);
    if (!exists) break;
    code = newRoomCode(6);
  }

  const dates = parsed.data.dates ?? [...WEEKDAY_KEYS];
  const hourFrom = parsed.data.from ?? 8;
  const hourTo = parsed.data.to ?? 22;
  const title = trip.title.slice(0, 80);
  const note = `Dựa trên lịch trình của ${trip.authorName} (/trips/${trip.slug})`.slice(0, 300);

  const event = await roomStore.createEvent({
    code,
    ownerId: user.id,
    title,
    note,
    dates: Array.from(new Set(dates)).sort(),
    hourFrom,
    hourTo,
    visibility: 'link',
    finalizePolicy: 'any_member',
    inviteToken: generateSecretToken(),
  });

  // Tự động thêm chủ phòng + chụp lại (snapshot) lịch trình thành 1 lộ trình trong phòng
  const hostName = user.displayName?.trim() || user.email.split('@')[0] || 'Chủ phòng';
  const hostParticipant = await roomStore.createParticipant(
    event.id,
    hashParticipantToken(generateSecretToken()),
    hostName.slice(0, 40),
    'approved',
    user.id
  );

  const stopsSnapshot: ItineraryStop[] = [];
  for (const day of trip.days) {
    for (const stop of day.stops) {
      if (stopsSnapshot.length >= 20) break;
      stopsSnapshot.push({
        id: randomUUID(),
        category: mapStopCategory(stop.kind),
        time: stop.startTime ?? `N${day.dayIndex}`,
        name: (stop.place?.name || stop.note || `Điểm dừng N${day.dayIndex}`).slice(0, 80),
        addr: (stop.place?.addressText || trip.destination || trip.province).slice(0, 160),
        link: stop.place?.mapUrl ?? '',
        lat: stop.place?.lat ?? undefined,
        lng: stop.place?.lng ?? undefined,
        imageUrl: stop.media[0]?.url ?? '',
      });
    }
  }

  if (stopsSnapshot.length > 0) {
    const firstPlace = trip.days[0]?.stops[0]?.place;
    await roomStore.createPlace({
      eventId: event.id,
      participantId: hostParticipant.id,
      type: 'itinerary',
      name: `Lộ trình: ${trip.title}`.slice(0, 80),
      addr: (trip.destination || trip.province).slice(0, 160),
      link: firstPlace?.mapUrl ?? '',
      imageUrl: trip.coverMedia?.url ?? '',
      note: `Sao chép snapshot ${stopsSnapshot.length} điểm dừng từ diễn đàn`.slice(0, 200),
      stops: stopsSnapshot,
    });
  }

  const payload = { code: event.code, eventId: event.id };
  setIdempotentResponse(`trip:room:${user.id}:${id}`, req, 201, payload);
  return NextResponse.json(payload, { status: 201 });
}
