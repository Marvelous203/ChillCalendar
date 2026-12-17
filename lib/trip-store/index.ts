import { tripFileStore } from './file';
import { tripSupabaseStore } from './supabase';
import type { TripStoreAdapter } from './types';

export function getTripStore(): TripStoreAdapter {
  const hasSupabase =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (process.env.AUTH_MODE !== 'dev' && hasSupabase) {
    return tripSupabaseStore;
  }
  return tripFileStore;
}
