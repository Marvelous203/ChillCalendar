import { NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { computeTripBudget } from '@/lib/money';
import { apiError, verifySameOrigin, zodApiError } from '@/lib/trip-api';
import {
  buildTripSearchText,
  defaultPriceDate,
  flattenCostInputs,
} from '@/lib/trip-service';
import { getTripStore } from '@/lib/trip-store';
import type { SaveTripDayInput } from '@/lib/trip-store/types';
import { updateTripContentSchema } from '@/lib/trip-validation';

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(req)) {
    return apiError(403, 'FORBIDDEN_ORIGIN', 'Nguồn yêu cầu không hợp lệ');
  }

  const user = await getAuthUser();
  if (!user) {
    return apiError(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập');
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError(400, 'INVALID_JSON', 'Dữ liệu JSON không hợp lệ');
  }

  const parsed = updateTripContentSchema.safeParse(body);
  if (!parsed.success) {
    return zodApiError(parsed.error);
  }

  const { id } = await context.params;
  const today = defaultPriceDate();

  // Chuẩn hóa dayIndex 1..N và position 0..M trước khi lưu
  const normalizedDays: SaveTripDayInput[] = parsed.data.days.map((d, dIdx) => ({
    id: d.id,
    dayIndex: dIdx + 1,
    title: d.title || `Ngày ${dIdx + 1}`,
    note: d.note,
    stops: d.stops.map((s, sIdx) => ({
      id: s.id,
      position: sIdx,
      kind: s.kind,
      startTime: s.startTime ?? null,
      durationMin: s.durationMin ?? null,
      note: s.note,
      rating: s.rating ?? null,
      place: s.place
        ? {
            id: s.place.id,
            name: s.place.name,
            addressText: s.place.addressText,
            province: s.place.province,
            mapUrl: s.place.mapUrl,
            lat: s.place.lat ?? null,
            lng: s.place.lng ?? null,
          }
        : null,
      costs: s.costs.map((c) => ({
        id: c.id,
        label: c.label,
        category: c.category,
        amountVnd: c.amountVnd,
        amountMaxVnd: c.amountMaxVnd ?? null,
        unit: c.unit,
        priceDate: c.priceDate ?? today,
      })),
      media: s.media.map((m, mIdx) => ({
        id: m.id,
        kind: m.kind,
        caption: m.caption,
        position: mIdx,
      })),
    })),
  }));

  const budget = computeTripBudget(flattenCostInputs(normalizedDays), parsed.data.partySize);
  const searchText = buildTripSearchText({
    title: parsed.data.title,
    summary: parsed.data.summary,
    destination: parsed.data.destination,
    province: parsed.data.province,
    tags: parsed.data.tags,
    days: normalizedDays,
  });

  const store = getTripStore();
  const result = await store.saveTripContent({
    tripId: id,
    authorId: user.id,
    version: parsed.data.version,
    title: parsed.data.title,
    summary: parsed.data.summary,
    destination: parsed.data.destination,
    province: parsed.data.province,
    partySize: parsed.data.partySize,
    travelMonth: parsed.data.travelMonth ?? null,
    tags: parsed.data.tags,
    coverMediaId: parsed.data.coverMediaId ?? null,
    isSponsored: parsed.data.isSponsored,
    totalPerPersonVnd: budget.perPersonVnd,
    searchText,
    days: normalizedDays,
  });

  if (result.status === 'not_found') {
    return apiError(404, 'TRIP_NOT_FOUND', 'Không tìm thấy lịch trình');
  }
  if (result.status === 'conflict') {
    return NextResponse.json(
      {
        code: 'VERSION_CONFLICT',
        message: 'Lịch trình vừa được cập nhật ở nơi khác, vui lòng chọn bản muốn giữ',
        fields: {},
        latest: result.latest,
      },
      { status: 409 }
    );
  }

  return NextResponse.json({ trip: result.trip });
}
