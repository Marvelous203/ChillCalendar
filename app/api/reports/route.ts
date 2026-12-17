import { NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { checkRateLimit, getClientIp } from '@/lib/ratelimit';
import { apiError, verifySameOrigin, zodApiError } from '@/lib/trip-api';
import { getTripStore } from '@/lib/trip-store';
import { createReportSchema } from '@/lib/trip-validation';

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return apiError(403, 'FORBIDDEN_ORIGIN', 'Nguồn yêu cầu không hợp lệ');
  }

  const user = await getAuthUser();
  if (!user) {
    return apiError(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để gửi báo cáo');
  }

  const ip = getClientIp(req);
  const rl = await checkRateLimit(`reports:${user.id}:${ip}`, 15, 3600);
  if (!rl.ok) {
    return apiError(429, 'RATE_LIMITED', 'Bạn gửi báo cáo quá nhanh, thử lại sau');
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError(400, 'INVALID_JSON', 'Dữ liệu không hợp lệ');
  }

  const parsed = createReportSchema.safeParse(body);
  if (!parsed.success) {
    return zodApiError(parsed.error);
  }

  const store = getTripStore();
  const { report, duplicate } = await store.createReport({
    reporterId: user.id,
    targetType: parsed.data.targetType,
    targetId: parsed.data.targetId,
    reason: parsed.data.reason,
    detail: parsed.data.detail,
  });

  if (!duplicate && parsed.data.targetType === 'trip') {
    const recentCount = await store.countRecentReportsForTarget('trip', parsed.data.targetId);
    const threshold =
      parsed.data.reason === 'sensitive_media' || parsed.data.reason === 'privacy_copyright'
        ? 3
        : 5;
    if (recentCount >= threshold) {
      await store.hideTargetTrip(
        parsed.data.targetId,
        null,
        `Đạt ngưỡng ${recentCount} báo cáo trong 24h (${parsed.data.reason})`
      );
    }
  }

  return NextResponse.json({ report, duplicate }, { status: duplicate ? 200 : 201 });
}
