import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { TripDetailClient } from '@/components/trips/TripDetailClient';
import { getAuthUser } from '@/lib/auth';
import { formatVnd } from '@/lib/money';
import { getTripStore } from '@/lib/trip-store';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const store = getTripStore();
  const trip = await store.getTripByIdOrSlug(slug);

  if (!trip || trip.status !== 'published') {
    return {
      title: 'Lịch trình du lịch — Chill With Me',
      robots: { index: false, follow: false },
    };
  }

  const budgetText =
    trip.totalPerPersonVnd !== null
      ? `${formatVnd(trip.totalPerPersonVnd, { roundToThousand: true })}/người`
      : 'Chưa ghi giá';
  const desc =
    trip.summary ||
    `Lịch trình ${trip.daysCount} ngày tại ${trip.destination || trip.province} · ${budgetText}`;

  return {
    title: `${trip.title} — Chill With Me`,
    description: desc,
    openGraph: {
      title: trip.title,
      description: desc,
      images: trip.coverMedia ? [{ url: trip.coverMedia.url }] : undefined,
    },
  };
}

async function TripDetailLoader({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await connection();
  const { slug } = await params;
  const store = getTripStore();
  const trip = await store.getTripByIdOrSlug(slug);
  if (!trip) notFound();

  if (trip.status !== 'published') {
    const user = await getAuthUser();
    if (!user || user.id !== trip.authorId) {
      notFound();
    }
  }

  return <TripDetailClient trip={trip} />;
}

export default function TripDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="glass-card h-80 animate-pulse bg-[var(--surface-solid)]/50 p-6" />
      }
    >
      <TripDetailLoader params={params} />
    </Suspense>
  );
}
