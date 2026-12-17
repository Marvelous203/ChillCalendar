import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { TripsFeedClient } from '@/components/trips/TripsFeedClient';
import { getTripStore } from '@/lib/trip-store';

export const metadata: Metadata = {
  title: 'Diễn đàn lịch trình du lịch — Chill With Me',
  description:
    'Khám phá lịch trình ăn chơi, quán ngon, chi phí thực tế và tạo kèo đi ngay cùng nhóm bạn.',
};

async function TripsFeedLoader() {
  await connection();
  const store = getTripStore();
  const { items, nextCursor } = await store.listPublishedTrips({ limit: 12 });
  return <TripsFeedClient initialItems={items} initialCursor={nextCursor} />;
}

export default function TripsFeedPage() {
  return (
    <Suspense
      fallback={
        <div className="glass-card h-64 animate-pulse bg-[var(--surface-solid)]/50 p-6" />
      }
    >
      <TripsFeedLoader />
    </Suspense>
  );
}
