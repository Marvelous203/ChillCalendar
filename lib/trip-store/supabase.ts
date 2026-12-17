import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { computeTripBudget, type CostCategory, type CostUnit } from '../money';
import { buildTripSearchText, defaultPriceDate, flattenCostInputs } from '../trip-service';
import type {
  AuditLogRecord,
  ReportTargetType,
  StopKind,
  TripCostRecord,
  TripDayRecord,
  TripFeedItem,
  TripFeedQuery,
  TripFullDetail,
  TripMediaKind,
  TripMediaRecord,
  TripPlaceRecord,
  TripRecord,
  TripStatus,
  TripStopRecord,
} from '../trip-types';
import {
  decodeTripCursor,
  encodeTripCursor,
  normalizeViText,
  parseSafeMapsCoords,
  validateTripMapUrl,
} from '../vi-text';
import type {
  SaveTripContentInput,
  SaveTripContentResult,
  TripStoreAdapter,
} from './types';

function getServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error('Thiếu NEXT_PUBLIC_SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY');
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface TripRow {
  id: string;
  author_id: string;
  author_name: string;
  slug: string;
  title: string;
  summary: string;
  destination: string;
  province: string;
  days_count: number;
  party_size: number;
  travel_month: number | null;
  tags: string[];
  cover_media_id: string | null;
  status: TripStatus;
  is_sponsored: boolean;
  consent_accepted_at: string | null;
  total_per_person_vnd: number | null;
  search_text: string;
  copied_from: string | null;
  source_room_id: string | null;
  like_count: number;
  save_count: number;
  copy_count: number;
  version: number;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

interface DayRow {
  id: string;
  trip_id: string;
  day_index: number;
  title: string;
  note: string;
}

interface PlaceRow {
  id: string;
  name: string;
  name_norm: string;
  address_text: string;
  province: string;
  map_url: string;
  lat: number | null;
  lng: number | null;
  merged_into: string | null;
  created_by: string | null;
  created_at: string;
}

interface StopRow {
  id: string;
  day_id: string;
  place_id: string | null;
  position: number;
  kind: StopKind;
  start_time: string | null;
  duration_min: number | null;
  note: string;
  rating: number | null;
}

interface CostRow {
  id: string;
  stop_id: string;
  label: string;
  category: CostCategory;
  amount_vnd: number | null;
  amount_max_vnd: number | null;
  unit: CostUnit;
  currency: 'VND';
  price_date: string;
}

interface MediaRow {
  id: string;
  owner_id: string;
  trip_id: string | null;
  stop_id: string | null;
  client_id: string;
  storage_key: string;
  url: string;
  status: 'processing' | 'ready' | 'failed';
  kind: TripMediaKind;
  width: number;
  height: number;
  placeholder: string;
  caption: string;
  position: number;
  created_at: string;
}

function mapTrip(row: TripRow): TripRecord {
  return {
    id: row.id,
    authorId: row.author_id,
    authorName: row.author_name,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    destination: row.destination,
    province: row.province,
    daysCount: row.days_count,
    partySize: row.party_size,
    travelMonth: row.travel_month,
    tags: row.tags ?? [],
    coverMediaId: row.cover_media_id,
    status: row.status,
    isSponsored: row.is_sponsored,
    consentAcceptedAt: row.consent_accepted_at,
    totalPerPersonVnd: row.total_per_person_vnd,
    searchText: row.search_text,
    copiedFrom: row.copied_from,
    sourceRoomId: row.source_room_id,
    likeCount: row.like_count,
    saveCount: row.save_count,
    copyCount: row.copy_count,
    version: row.version,
    publishedAt: row.published_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

function mapPlace(row: PlaceRow): TripPlaceRecord {
  return {
    id: row.id,
    name: row.name,
    nameNorm: row.name_norm,
    addressText: row.address_text,
    province: row.province,
    mapUrl: row.map_url,
    lat: row.lat === null ? null : Number(row.lat),
    lng: row.lng === null ? null : Number(row.lng),
    mergedInto: row.merged_into,
    createdBy: row.created_by,
    createdAt: row.created_at,
  };
}

function mapCost(row: CostRow): TripCostRecord {
  return {
    id: row.id,
    stopId: row.stop_id,
    label: row.label,
    category: row.category,
    amountVnd: row.amount_vnd,
    amountMaxVnd: row.amount_max_vnd,
    unit: row.unit,
    currency: 'VND',
    priceDate: row.price_date,
  };
}

function mapMedia(row: MediaRow): TripMediaRecord {
  return {
    id: row.id,
    ownerId: row.owner_id,
    tripId: row.trip_id,
    stopId: row.stop_id,
    clientId: row.client_id,
    storageKey: row.storage_key,
    url: row.url,
    status: row.status,
    kind: row.kind,
    width: row.width,
    height: row.height,
    placeholder: row.placeholder,
    caption: row.caption,
    position: row.position,
    createdAt: row.created_at,
  };
}

async function hydrateSupabaseTrip(
  sb: ReturnType<typeof getServiceClient>,
  row: TripRow
): Promise<TripFullDetail> {
  const trip = mapTrip(row);

  const [{ data: dayRows }, { data: mediaRows }] = await Promise.all([
    sb.from('trip_days').select('*').eq('trip_id', trip.id).order('day_index', { ascending: true }),
    sb.from('trip_media').select('*').eq('trip_id', trip.id).order('position', { ascending: true }),
  ]);

  const typedDays = (dayRows ?? []) as DayRow[];
  const dayIds = typedDays.map((d) => d.id);

  let stopRows: StopRow[] = [];
  if (dayIds.length > 0) {
    const { data } = await sb
      .from('stops')
      .select('*')
      .in('day_id', dayIds)
      .order('position', { ascending: true });
    stopRows = (data ?? []) as StopRow[];
  }

  const stopIds = stopRows.map((s) => s.id);
  const placeIds = Array.from(
    new Set(stopRows.map((s) => s.place_id).filter((id): id is string => Boolean(id)))
  );

  const [costRes, placeRes] = await Promise.all([
    stopIds.length > 0
      ? sb.from('costs').select('*').in('stop_id', stopIds)
      : Promise.resolve({ data: [] as CostRow[] }),
    placeIds.length > 0
      ? sb.from('trip_places').select('*').in('id', placeIds)
      : Promise.resolve({ data: [] as PlaceRow[] }),
  ]);

  const costByStop = new Map<string, TripCostRecord[]>();
  for (const c of (costRes.data ?? []) as CostRow[]) {
    const list = costByStop.get(c.stop_id) ?? [];
    list.push(mapCost(c));
    costByStop.set(c.stop_id, list);
  }

  const placeMap = new Map<string, TripPlaceRecord>();
  for (const p of (placeRes.data ?? []) as PlaceRow[]) {
    placeMap.set(p.id, mapPlace(p));
  }

  const typedMedia = ((mediaRows ?? []) as MediaRow[]).map(mapMedia);
  const mediaByStop = new Map<string, TripMediaRecord[]>();
  const mediaById = new Map<string, TripMediaRecord>();
  for (const m of typedMedia) {
    mediaById.set(m.id, m);
    if (m.stopId) {
      const list = mediaByStop.get(m.stopId) ?? [];
      list.push(m);
      mediaByStop.set(m.stopId, list);
    }
  }

  const days: TripDayRecord[] = typedDays.map((d) => {
    const dStops = stopRows
      .filter((s) => s.day_id === d.id)
      .sort((a, b) => a.position - b.position)
      .map((s): TripStopRecord => ({
        id: s.id,
        dayId: s.day_id,
        placeId: s.place_id,
        place: s.place_id ? placeMap.get(s.place_id) ?? null : null,
        position: s.position,
        kind: s.kind,
        startTime: s.start_time,
        durationMin: s.duration_min,
        note: s.note,
        rating: s.rating,
        costs: costByStop.get(s.id) ?? [],
        media: (mediaByStop.get(s.id) ?? []).sort((a, b) => a.position - b.position),
      }));

    return {
      id: d.id,
      tripId: d.trip_id,
      dayIndex: d.day_index,
      title: d.title,
      note: d.note,
      stops: dStops,
    };
  });

  let coverMedia = trip.coverMediaId ? mediaById.get(trip.coverMediaId) ?? null : null;
  if (!coverMedia && trip.coverMediaId) {
    const { data } = await sb.from('trip_media').select('*').eq('id', trip.coverMediaId).maybeSingle();
    if (data) coverMedia = mapMedia(data as MediaRow);
  }
  if (!coverMedia) {
    coverMedia = days[0]?.stops[0]?.media[0] ?? null;
  }

  return {
    ...trip,
    coverMedia,
    days,
    budget: computeTripBudget(flattenCostInputs(days), trip.partySize),
  };
}

async function attachFeedCovers(
  sb: ReturnType<typeof getServiceClient>,
  rows: TripRow[]
): Promise<TripFeedItem[]> {
  if (rows.length === 0) return [];
  const tripIds = rows.map((r) => r.id);
  const coverIds = rows
    .map((r) => r.cover_media_id)
    .filter((id): id is string => Boolean(id));

  const [{ data: tripMediaRows }, { data: explicitCovers }] = await Promise.all([
    sb
      .from('trip_media')
      .select('id,trip_id,url,width,height,placeholder,caption,status')
      .in('trip_id', tripIds)
      .eq('status', 'ready')
      .order('position', { ascending: true }),
    coverIds.length > 0
      ? sb
          .from('trip_media')
          .select('id,trip_id,url,width,height,placeholder,caption,status')
          .in('id', coverIds)
      : Promise.resolve({ data: [] as MediaRow[] }),
  ]);

  const byId = new Map<string, MediaRow>();
  const firstByTrip = new Map<string, MediaRow>();
  for (const m of [...((explicitCovers ?? []) as MediaRow[]), ...((tripMediaRows ?? []) as MediaRow[])]) {
    byId.set(m.id, m);
    if (m.trip_id && !firstByTrip.has(m.trip_id)) {
      firstByTrip.set(m.trip_id, m);
    }
  }

  return rows.map((row) => {
    const t = mapTrip(row);
    const cov = (t.coverMediaId ? byId.get(t.coverMediaId) : null) ?? firstByTrip.get(t.id) ?? null;
    return {
      id: t.id,
      slug: t.slug,
      title: t.title,
      summary: t.summary,
      destination: t.destination,
      province: t.province,
      daysCount: t.daysCount,
      partySize: t.partySize,
      travelMonth: t.travelMonth,
      tags: t.tags,
      authorId: t.authorId,
      authorName: t.authorName,
      isSponsored: t.isSponsored,
      totalPerPersonVnd: t.totalPerPersonVnd,
      likeCount: t.likeCount,
      saveCount: t.saveCount,
      copyCount: t.copyCount,
      publishedAt: t.publishedAt,
      coverMedia: cov
        ? {
            id: cov.id,
            url: cov.url,
            width: cov.width,
            height: cov.height,
            placeholder: cov.placeholder,
            caption: cov.caption,
          }
        : null,
    };
  });
}

export const tripSupabaseStore: TripStoreAdapter = {
  async createDraft(input) {
    const sb = getServiceClient();
    const { data: tripRow, error } = await sb
      .from('trips')
      .insert({
        author_id: input.authorId,
        author_name: input.authorName,
        slug: input.slug,
        title: input.title,
        destination: input.destination,
        province: input.province,
        days_count: 1,
        party_size: 2,
        search_text: normalizeViText(`${input.title} ${input.destination} ${input.province}`),
      })
      .select()
      .single();

    if (error || !tripRow) {
      throw new Error(error?.message ?? 'Không thể tạo bản nháp lịch trình');
    }

    await sb.from('trip_days').insert({
      id: input.defaultDayId,
      trip_id: (tripRow as TripRow).id,
      day_index: 1,
      title: 'Ngày 1',
      note: '',
    });

    return hydrateSupabaseTrip(sb, tripRow as TripRow);
  },

  async getTripByIdOrSlug(idOrSlug) {
    const sb = getServiceClient();
    const query = sb.from('trips').select('*').is('deleted_at', null);
    const { data } = UUID_RE.test(idOrSlug)
      ? await query.eq('id', idOrSlug).maybeSingle()
      : await query.eq('slug', idOrSlug).maybeSingle();
    if (!data) return null;
    return hydrateSupabaseTrip(sb, data as TripRow);
  },

  async listTripsByAuthor(authorId) {
    const sb = getServiceClient();
    const { data } = await sb
      .from('trips')
      .select('*')
      .eq('author_id', authorId)
      .is('deleted_at', null)
      .order('updated_at', { ascending: false })
      .limit(40);
    return attachFeedCovers(sb, (data ?? []) as TripRow[]);
  },

  async listPublishedTrips(query: TripFeedQuery) {
    const sb = getServiceClient();
    const limit = Math.min(20, Math.max(1, query.limit ?? 12));
    const cursor = decodeTripCursor(query.cursor);

    let req = sb
      .from('trips')
      .select('*')
      .eq('status', 'published')
      .is('deleted_at', null);

    if (query.province?.trim()) {
      req = req.ilike('province', `%${query.province.trim()}%`);
    }
    if (typeof query.budgetMax === 'number' && Number.isFinite(query.budgetMax)) {
      req = req.not('total_per_person_vnd', 'is', null).lte('total_per_person_vnd', query.budgetMax);
    }
    if (typeof query.days === 'number' && query.days > 0) {
      req = query.days >= 5 ? req.gte('days_count', 5) : req.eq('days_count', query.days);
    }
    if (typeof query.month === 'number' && query.month >= 1 && query.month <= 12) {
      req = req.eq('travel_month', query.month);
    }
    if (query.tag?.trim()) {
      req = req.contains('tags', [query.tag.trim()]);
    }
    if (query.q?.trim()) {
      const tokens = normalizeViText(query.q).split(' ').filter(Boolean).slice(0, 6);
      for (const tok of tokens) {
        req = req.ilike('search_text', `%${tok}%`);
      }
    }

    if (query.sort === 'budget_asc') {
      req = req
        .order('total_per_person_vnd', { ascending: true, nullsFirst: false })
        .order('published_at', { ascending: false });
    } else if (query.sort === 'popular') {
      req = req
        .order('copy_count', { ascending: false })
        .order('like_count', { ascending: false })
        .order('published_at', { ascending: false });
    } else {
      if (cursor) {
        req = req.or(
          `published_at.lt.${cursor.publishedAt},and(published_at.eq.${cursor.publishedAt},id.lt.${cursor.id})`
        );
      }
      req = req.order('published_at', { ascending: false }).order('id', { ascending: false });
    }

    const { data, error } = await req.limit(limit + 1);
    if (error) throw new Error(error.message);

    const rows = (data ?? []) as TripRow[];
    const hasMore = rows.length > limit;
    const slice = rows.slice(0, limit);
    const last = slice[slice.length - 1];

    const items = await attachFeedCovers(sb, slice);
    const nextCursor =
      hasMore && last && (!query.sort || query.sort === 'recent') && last.published_at
        ? encodeTripCursor({ publishedAt: last.published_at, id: last.id })
        : null;

    return { items, nextCursor };
  },

  async saveTripContent(input: SaveTripContentInput): Promise<SaveTripContentResult> {
    const sb = getServiceClient();
    const { data: currentRow } = await sb
      .from('trips')
      .select('*')
      .eq('id', input.tripId)
      .eq('author_id', input.authorId)
      .is('deleted_at', null)
      .maybeSingle();

    if (!currentRow) return { status: 'not_found' };
    if ((currentRow as TripRow).version !== input.version) {
      return { status: 'conflict', latest: await hydrateSupabaseTrip(sb, currentRow as TripRow) };
    }

    const now = new Date().toISOString();
    const today = defaultPriceDate();

    // Khóa lạc quan: cập nhật trips trước với điều kiện version khớp
    const { data: updatedTrip, error: updateErr } = await sb
      .from('trips')
      .update({
        title: input.title,
        summary: input.summary,
        destination: input.destination,
        province: input.province,
        days_count: input.days.length,
        party_size: input.partySize,
        travel_month: input.travelMonth,
        tags: input.tags,
        cover_media_id: input.coverMediaId,
        is_sponsored: input.isSponsored,
        total_per_person_vnd: input.totalPerPersonVnd,
        search_text: input.searchText,
        version: input.version + 1,
        updated_at: now,
      })
      .eq('id', input.tripId)
      .eq('author_id', input.authorId)
      .eq('version', input.version)
      .is('deleted_at', null)
      .select()
      .maybeSingle();

    if (updateErr || !updatedTrip) {
      const { data: latestRow } = await sb.from('trips').select('*').eq('id', input.tripId).maybeSingle();
      if (!latestRow) return { status: 'not_found' };
      return { status: 'conflict', latest: await hydrateSupabaseTrip(sb, latestRow as TripRow) };
    }

    // Đồng bộ theo ID: bảo toàn ngày/điểm dừng/chi phí giữ nguyên
    const { data: oldDays } = await sb.from('trip_days').select('id').eq('trip_id', input.tripId);
    const oldDayIds = ((oldDays ?? []) as Array<{ id: string }>).map((d) => d.id);
    const incomingDayIds = new Set(input.days.map((d) => d.id));
    const removedDayIds = oldDayIds.filter((id) => !incomingDayIds.has(id));

    let oldStopIds: string[] = [];
    if (oldDayIds.length > 0) {
      const { data: oldStops } = await sb.from('stops').select('id,day_id').in('day_id', oldDayIds);
      oldStopIds = ((oldStops ?? []) as Array<{ id: string }>).map((s) => s.id);
    }

    const incomingStopIds = new Set(input.days.flatMap((d) => d.stops.map((s) => s.id)));
    const removedStopIds = oldStopIds.filter((id) => !incomingStopIds.has(id));

    let oldCostIds: string[] = [];
    if (oldStopIds.length > 0) {
      const { data: oldCosts } = await sb.from('costs').select('id').in('stop_id', oldStopIds);
      oldCostIds = ((oldCosts ?? []) as Array<{ id: string }>).map((c) => c.id);
    }
    const incomingCostIds = new Set(
      input.days.flatMap((d) => d.stops.flatMap((s) => s.costs.map((c) => c.id)))
    );
    const removedCostIds = oldCostIds.filter((id) => !incomingCostIds.has(id));

    if (removedCostIds.length > 0) {
      await sb.from('costs').delete().in('id', removedCostIds);
    }
    if (removedStopIds.length > 0) {
      await sb.from('stops').delete().in('id', removedStopIds);
    }
    if (removedDayIds.length > 0) {
      await sb.from('trip_days').delete().in('id', removedDayIds);
    }

    // Upsert ngày
    await sb.from('trip_days').upsert(
      input.days.map((d) => ({
        id: d.id,
        trip_id: input.tripId,
        day_index: d.dayIndex,
        title: d.title,
        note: d.note,
      })),
      { onConflict: 'id' }
    );

    // Resolve places & upsert stops & costs
    const stopRowsToUpsert: Array<Record<string, unknown>> = [];
    const costRowsToUpsert: Array<Record<string, unknown>> = [];
    const mediaUpdates: Array<{
      id: string;
      stop_id: string;
      kind: TripMediaKind;
      caption: string;
      position: number;
    }> = [];

    for (const day of input.days) {
      for (const stop of day.stops) {
        let placeId: string | null = null;
        if (stop.place) {
          const cleanUrl = validateTripMapUrl(stop.place.mapUrl) ?? '';
          const parsedCoords = cleanUrl ? parseSafeMapsCoords(cleanUrl) : null;
          const lat = stop.place.lat ?? parsedCoords?.lat ?? null;
          const lng = stop.place.lng ?? parsedCoords?.lng ?? null;
          const prov = stop.place.province.trim() || input.province.trim();
          const norm = normalizeViText(stop.place.name);

          if (stop.place.id) {
            const { data: existingPlace } = await sb
              .from('trip_places')
              .select('id,created_by')
              .eq('id', stop.place.id)
              .maybeSingle();
            if (existingPlace) {
              placeId = (existingPlace as { id: string }).id;
              if ((existingPlace as { created_by: string | null }).created_by === input.authorId) {
                await sb
                  .from('trip_places')
                  .update({
                    name: stop.place.name,
                    name_norm: norm,
                    address_text: stop.place.addressText,
                    province: prov,
                    map_url: cleanUrl,
                    lat,
                    lng,
                  })
                  .eq('id', placeId);
              }
            }
          }

          if (!placeId) {
            const newPlaceId = stop.place.id ?? randomUUID();
            const { data: insertedPlace } = await sb
              .from('trip_places')
              .insert({
                id: newPlaceId,
                name: stop.place.name,
                name_norm: norm,
                address_text: stop.place.addressText,
                province: prov,
                map_url: cleanUrl,
                lat,
                lng,
                created_by: input.authorId,
              })
              .select('id')
              .single();
            placeId = (insertedPlace as { id: string } | null)?.id ?? null;
          }
        }

        stopRowsToUpsert.push({
          id: stop.id,
          day_id: day.id,
          place_id: placeId,
          position: stop.position,
          kind: stop.kind,
          start_time: stop.startTime,
          duration_min: stop.durationMin,
          note: stop.note,
          rating: stop.rating,
        });

        for (const c of stop.costs) {
          costRowsToUpsert.push({
            id: c.id,
            stop_id: stop.id,
            label: c.label,
            category: c.category,
            amount_vnd: c.amountVnd,
            amount_max_vnd: c.amountMaxVnd,
            unit: c.unit,
            currency: 'VND',
            price_date: c.priceDate || today,
          });
        }

        for (const m of stop.media) {
          mediaUpdates.push({
            id: m.id,
            stop_id: stop.id,
            kind: m.kind,
            caption: m.caption,
            position: m.position,
          });
        }
      }
    }

    if (stopRowsToUpsert.length > 0) {
      await sb.from('stops').upsert(stopRowsToUpsert, { onConflict: 'id' });
    }
    if (costRowsToUpsert.length > 0) {
      await sb.from('costs').upsert(costRowsToUpsert, { onConflict: 'id' });
    }

    // Gỡ stop_id cũ trước rồi gắn lại media hiện hành thuộc owner
    await sb
      .from('trip_media')
      .update({ stop_id: null })
      .eq('trip_id', input.tripId)
      .eq('owner_id', input.authorId);

    for (const m of mediaUpdates) {
      await sb
        .from('trip_media')
        .update({
          trip_id: input.tripId,
          stop_id: m.stop_id,
          kind: m.kind,
          caption: m.caption,
          position: m.position,
        })
        .eq('id', m.id)
        .eq('owner_id', input.authorId);
    }

    return { status: 'ok', trip: await hydrateSupabaseTrip(sb, updatedTrip as TripRow) };
  },

  async publishTrip(input) {
    const sb = getServiceClient();
    const full = await this.getTripByIdOrSlug(input.tripId);
    if (!full || full.authorId !== input.authorId) return null;

    const now = new Date().toISOString();
    const patch: Record<string, unknown> = {
      status: 'published',
      consent_accepted_at: input.consentAcceptedAt,
      search_text: buildTripSearchText(full),
      updated_at: now,
    };
    if (!full.publishedAt) {
      patch.slug = input.slug;
      patch.published_at = now;
    }

    const { data } = await sb
      .from('trips')
      .update(patch)
      .eq('id', input.tripId)
      .eq('author_id', input.authorId)
      .is('deleted_at', null)
      .select()
      .maybeSingle();

    if (!data) return null;
    return hydrateSupabaseTrip(sb, data as TripRow);
  },

  async unpublishTrip(tripId, authorId) {
    const sb = getServiceClient();
    const { data } = await sb
      .from('trips')
      .update({ status: 'draft', updated_at: new Date().toISOString() })
      .eq('id', tripId)
      .eq('author_id', authorId)
      .is('deleted_at', null)
      .select()
      .maybeSingle();
    if (!data) return null;
    return hydrateSupabaseTrip(sb, data as TripRow);
  },

  async softDeleteTrip(tripId, authorId) {
    const sb = getServiceClient();
    const { data } = await sb
      .from('trips')
      .update({
        deleted_at: new Date().toISOString(),
        status: 'hidden',
      })
      .eq('id', tripId)
      .eq('author_id', authorId)
      .is('deleted_at', null)
      .select('id')
      .maybeSingle();
    return Boolean(data);
  },

  async countOwnerMedia(ownerId) {
    const sb = getServiceClient();
    const { count } = await sb
      .from('trip_media')
      .select('id', { count: 'exact', head: true })
      .eq('owner_id', ownerId);
    return count ?? 0;
  },

  async getMediaByClientId(ownerId, clientId) {
    const sb = getServiceClient();
    const { data } = await sb
      .from('trip_media')
      .select('*')
      .eq('owner_id', ownerId)
      .eq('client_id', clientId)
      .maybeSingle();
    return data ? mapMedia(data as MediaRow) : null;
  },

  async createMedia(input) {
    const sb = getServiceClient();
    const { data, error } = await sb
      .from('trip_media')
      .upsert(
        {
          owner_id: input.ownerId,
          trip_id: input.tripId,
          client_id: input.clientId,
          storage_key: input.storageKey,
          url: input.url,
          status: 'ready',
          kind: input.kind,
          width: input.width,
          height: input.height,
          placeholder: input.placeholder,
          caption: input.caption,
        },
        { onConflict: 'owner_id,client_id' }
      )
      .select()
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'Không thể lưu bản ghi ảnh');
    }
    return mapMedia(data as MediaRow);
  },

  async suggestPlaces(qNorm, province) {
    const sb = getServiceClient();
    const tokens = qNorm.split(' ').filter(Boolean).slice(0, 4);
    let req = sb.from('trip_places').select('*').is('merged_into', null);
    if (province?.trim()) {
      req = req.ilike('province', `%${province.trim()}%`);
    }
    for (const tok of tokens) {
      req = req.ilike('name_norm', `%${tok}%`);
    }
    const { data } = await req.limit(8);
    return ((data ?? []) as PlaceRow[]).map(mapPlace);
  },

  async createReport(input) {
    const sb = getServiceClient();
    const { data: existing } = await sb
      .from('reports')
      .select('*')
      .eq('reporter_id', input.reporterId)
      .eq('target_type', input.targetType)
      .eq('target_id', input.targetId)
      .maybeSingle();

    if (existing) {
      const r = existing as {
        id: string;
        reporter_id: string;
        target_type: ReportTargetType;
        target_id: string;
        reason: string;
        detail: string;
        status: 'open' | 'actioned' | 'dismissed';
        created_at: string;
      };
      return {
        duplicate: true,
        report: {
          id: r.id,
          reporterId: r.reporter_id,
          targetType: r.target_type,
          targetId: r.target_id,
          reason: r.reason,
          detail: r.detail,
          status: r.status,
          createdAt: r.created_at,
        },
      };
    }

    const { data, error } = await sb
      .from('reports')
      .insert({
        reporter_id: input.reporterId,
        target_type: input.targetType,
        target_id: input.targetId,
        reason: input.reason,
        detail: input.detail,
      })
      .select()
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'Không thể gửi báo cáo');
    }

    const r = data as {
      id: string;
      reporter_id: string;
      target_type: ReportTargetType;
      target_id: string;
      reason: string;
      detail: string;
      status: 'open' | 'actioned' | 'dismissed';
      created_at: string;
    };

    return {
      duplicate: false,
      report: {
        id: r.id,
        reporterId: r.reporter_id,
        targetType: r.target_type,
        targetId: r.target_id,
        reason: r.reason,
        detail: r.detail,
        status: r.status,
        createdAt: r.created_at,
      },
    };
  },

  async countRecentReportsForTarget(targetType, targetId) {
    const sb = getServiceClient();
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { data } = await sb
      .from('reports')
      .select('reporter_id')
      .eq('target_type', targetType)
      .eq('target_id', targetId)
      .gte('created_at', since);
    const unique = new Set(((data ?? []) as Array<{ reporter_id: string }>).map((r) => r.reporter_id));
    return unique.size;
  },

  async hideTargetTrip(tripId, actorId, reason) {
    const sb = getServiceClient();
    await sb
      .from('trips')
      .update({ status: 'hidden', updated_at: new Date().toISOString() })
      .eq('id', tripId);
    await sb.from('audit_log').insert({
      actor_id: actorId,
      action: 'auto_hide_trip',
      target_type: 'trip',
      target_id: tripId,
      detail: { reason },
    });
  },

  async appendAuditLog(entry: Omit<AuditLogRecord, 'id' | 'createdAt'>) {
    const sb = getServiceClient();
    await sb.from('audit_log').insert({
      actor_id: entry.actorId,
      action: entry.action,
      target_type: entry.targetType,
      target_id: entry.targetId,
      detail: entry.detail,
    });
  },
};
