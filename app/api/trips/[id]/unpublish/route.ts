import { NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { apiError, verifySameOrigin } from '@/lib/trip-api';
import { getTripStore } from '@/lib/trip-store';

export async function POST(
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
  const updated = await store.unpublishTrip(id, user.id);
  if (!updated) {
    return apiError(404, 'TRIP_NOT_FOUND', 'Không tìm thấy lịch trình');
  }

  return NextResponse.json({ trip: updated });
}
