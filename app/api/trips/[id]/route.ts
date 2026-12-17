import { NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { apiError, verifySameOrigin } from '@/lib/trip-api';
import { getTripStore } from '@/lib/trip-store';

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const store = getTripStore();
  const trip = await store.getTripByIdOrSlug(id);
  if (!trip) {
    return apiError(404, 'TRIP_NOT_FOUND', 'Không tìm thấy lịch trình');
  }

  // Bản nháp hoặc bài bị ẩn chỉ chủ bài mới xem được; người khác nhận 404 để không lộ tồn tại (IDOR)
  if (trip.status !== 'published') {
    const user = await getAuthUser();
    if (!user || user.id !== trip.authorId) {
      return apiError(404, 'TRIP_NOT_FOUND', 'Không tìm thấy lịch trình');
    }
  }

  return NextResponse.json({ trip });
}

export async function DELETE(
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

  const { id } = await context.params;
  const store = getTripStore();
  const deleted = await store.softDeleteTrip(id, user.id);
  if (!deleted) {
    return apiError(404, 'TRIP_NOT_FOUND', 'Không tìm thấy lịch trình');
  }

  await store.appendAuditLog({
    actorId: user.id,
    action: 'soft_delete_trip',
    targetType: 'trip',
    targetId: id,
    detail: null,
  });

  return NextResponse.json({ ok: true });
}
