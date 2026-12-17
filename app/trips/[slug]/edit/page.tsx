import { notFound, redirect } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { TripComposerClient } from '@/components/trips/TripComposerClient';
import { getAuthUser } from '@/lib/auth';
import { getTripStore } from '@/lib/trip-store';

async function EditTripLoader({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await connection();
  const { slug } = await params;
  const user = await getAuthUser();
  if (!user) {
    redirect('/login');
  }

  const store = getTripStore();
  const trip = await store.getTripByIdOrSlug(slug);
  if (!trip || trip.authorId !== user.id) {
    notFound();
  }

  return <TripComposerClient initialTrip={trip} />;
}

export default function EditTripPage({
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
      <EditTripLoader params={params} />
    </Suspense>
  );
}
