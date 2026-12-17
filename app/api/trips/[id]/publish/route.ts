import { NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { apiError, verifySameOrigin, zodApiError } from '@/lib/trip-api';
import { validatePublishReadiness } from '@/lib/trip-service';
import { getTripStore } from '@/lib/trip-store';
import { publishTripSchema } from '@/lib/trip-validation';
import { slugifyVi } from '@/lib/vi-text';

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

  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    return apiError(400, 'INVALID_JSON', 'Dữ liệu không hợp lệ');
  }

  const parsed = publishTripSchema.safeParse(body);
  if (!parsed.success) {
    return zodApiError(parsed.error);
  }

  const { id } = await context.params;
  const store = getTripStore();
  const existing = await store.getTripByIdOrSlug(id);
  if (!existing || existing.authorId !== user.id) {
    return apiError(404, 'TRIP_NOT_FOUND', 'Không tìm thấy lịch trình');
  }

  const errors = validatePublishReadiness(existing);
  if (errors.length > 0) {
    return apiError(400, 'PUBLISH_REQUIREMENTS_NOT_MET', errors[0], {
      requirements: errors.join('; '),
    });
  }

  const published = await store.publishTrip({
    tripId: existing.id,
    authorId: user.id,
    slug: existing.publishedAt ? existing.slug : slugifyVi(existing.title),
    consentAcceptedAt: new Date().toISOString(),
  });

  if (!published) {
    return apiError(404, 'TRIP_NOT_FOUND', 'Không tìm thấy lịch trình');
  }

  return NextResponse.json({ trip: published });
}
