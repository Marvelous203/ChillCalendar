import { NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { apiError } from '@/lib/trip-api';
import { getTripStore } from '@/lib/trip-store';
import { normalizeViText } from '@/lib/vi-text';

export async function GET(req: Request) {
  const user = await getAuthUser();
  if (!user) {
    return apiError(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập');
  }

  const url = new URL(req.url);
  const q = url.searchParams.get('q') ?? '';
  const province = url.searchParams.get('province') ?? undefined;
  const qNorm = normalizeViText(q);
  if (qNorm.length < 2) {
    return NextResponse.json({ places: [] });
  }

  const store = getTripStore();
  const places = await store.suggestPlaces(qNorm, province);
  return NextResponse.json({ places });
}
