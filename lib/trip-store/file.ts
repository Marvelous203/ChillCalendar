import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { computeTripBudget } from '../money';
import { buildTripSearchText, defaultPriceDate, flattenCostInputs } from '../trip-service';
import type {
  AuditLogRecord,
  ReportRecord,
  ReportTargetType,
  TripCostRecord,
  TripDayRecord,
  TripFeedItem,
  TripFeedQuery,
  TripFullDetail,
  TripMediaKind,
  TripMediaRecord,
  TripPlaceRecord,
  TripRecord,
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

interface StoredDay {
  id: string;
  tripId: string;
  dayIndex: number;
  title: string;
  note: string;
}

interface StoredStop {
  id: string;
  dayId: string;
  placeId: string | null;
  position: number;
  kind: TripStopRecord['kind'];
  startTime: string | null;
  durationMin: number | null;
  note: string;
  rating: number | null;
}

interface TripsDbShape {
  trips: TripRecord[];
  days: StoredDay[];
  places: TripPlaceRecord[];
  stops: StoredStop[];
  costs: TripCostRecord[];
  media: TripMediaRecord[];
  reports: ReportRecord[];
  auditLogs: AuditLogRecord[];
}

const TRIPS_DB_PATH = path.join(process.cwd(), 'data', 'trips-db.json');
let writeLock: Promise<void> = Promise.resolve();

async function readTripsDb(): Promise<TripsDbShape> {
  try {
    const raw = await fs.readFile(TRIPS_DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<TripsDbShape>;
    return {
      trips: parsed.trips ?? [],
      days: parsed.days ?? [],
      places: parsed.places ?? [],
      stops: parsed.stops ?? [],
      costs: parsed.costs ?? [],
      media: parsed.media ?? [],
      reports: parsed.reports ?? [],
      auditLogs: parsed.auditLogs ?? [],
    };
  } catch {
    return {
      trips: [],
      days: [],
      places: [],
      stops: [],
      costs: [],
      media: [],
      reports: [],
      auditLogs: [],
    };
  }
}

async function withTripsDb<T>(mutator: (db: TripsDbShape) => T | Promise<T>): Promise<T> {
  const prev = writeLock;
  let release!: () => void;
  writeLock = new Promise<void>((res) => {
    release = res;
  });
  await prev;
  try {
    const db = await readTripsDb();
    const res = await mutator(db);
    await fs.mkdir(path.dirname(TRIPS_DB_PATH), { recursive: true });
    await fs.writeFile(TRIPS_DB_PATH, JSON.stringify(db, null, 2), 'utf8');
    return res;
  } finally {
    release();
  }
}

function hydrateTrip(db: TripsDbShape, trip: TripRecord): TripFullDetail {
  const placeMap = new Map(db.places.map((p) => [p.id, p]));
  const mediaByStop = new Map<string, TripMediaRecord[]>();
  const mediaById = new Map<string, TripMediaRecord>();

  for (const m of db.media) {
    mediaById.set(m.id, m);
    if (m.tripId === trip.id && m.stopId) {
      const list = mediaByStop.get(m.stopId) ?? [];
      list.push(m);
      mediaByStop.set(m.stopId, list);
    }
  }

  const tripDays = db.days
    .filter((d) => d.tripId === trip.id)
    .sort((a, b) => a.dayIndex - b.dayIndex);

  const days: TripDayRecord[] = tripDays.map((d) => {
    const dayStops = db.stops
      .filter((s) => s.dayId === d.id)
      .sort((a, b) => a.position - b.position)
      .map((s): TripStopRecord => {
        const stopCosts = db.costs.filter((c) => c.stopId === s.id);
        const stopMedia = (mediaByStop.get(s.id) ?? []).sort((a, b) => a.position - b.position);
        const rawPlace = s.placeId ? placeMap.get(s.placeId) ?? null : null;
        const resolvedPlace =
          rawPlace?.mergedInto ? placeMap.get(rawPlace.mergedInto) ?? rawPlace : rawPlace;
        return {
          ...s,
          place: resolvedPlace,
          costs: stopCosts,
          media: stopMedia,
        };
      });

    return {
      ...d,
      stops: dayStops,
    };
  });

  const firstStopMedia = days[0]?.stops[0]?.media[0] ?? null;
  const coverMedia =
    (trip.coverMediaId ? mediaById.get(trip.coverMediaId) ?? null : null) ?? firstStopMedia;

  const budget = computeTripBudget(flattenCostInputs(days), trip.partySize);

  return {
    ...trip,
    coverMedia,
    days,
    budget,
  };
}

function toFeedItem(db: TripsDbShape, trip: TripRecord): TripFeedItem {
  let cover = trip.coverMediaId
    ? db.media.find((m) => m.id === trip.coverMediaId) ?? null
    : null;
  if (!cover) {
    cover = db.media.find((m) => m.tripId === trip.id && m.status === 'ready') ?? null;
  }

  return {
    id: trip.id,
    slug: trip.slug,
    title: trip.title,
    summary: trip.summary,
    destination: trip.destination,
    province: trip.province,
    daysCount: trip.daysCount,
    partySize: trip.partySize,
    travelMonth: trip.travelMonth,
    tags: trip.tags,
    authorId: trip.authorId,
    authorName: trip.authorName,
    isSponsored: trip.isSponsored,
    totalPerPersonVnd: trip.totalPerPersonVnd,
    likeCount: trip.likeCount,
    saveCount: trip.saveCount,
    copyCount: trip.copyCount,
    publishedAt: trip.publishedAt,
    coverMedia: cover
      ? {
          id: cover.id,
          url: cover.url,
          width: cover.width,
          height: cover.height,
          placeholder: cover.placeholder,
          caption: cover.caption,
        }
      : null,
  };
}

export const tripFileStore: TripStoreAdapter = {
  async createDraft(input) {
    return withTripsDb((db) => {
      const now = new Date().toISOString();
      const trip: TripRecord = {
        id: randomUUID(),
        authorId: input.authorId,
        authorName: input.authorName,
        slug: input.slug,
        title: input.title,
        summary: '',
        destination: input.destination,
        province: input.province,
        daysCount: 1,
        partySize: 2,
        travelMonth: null,
        tags: [],
        coverMediaId: null,
        status: 'draft',
        isSponsored: false,
        consentAcceptedAt: null,
        totalPerPersonVnd: null,
        searchText: normalizeViText(`${input.title} ${input.destination} ${input.province}`),
        copiedFrom: null,
        sourceRoomId: null,
        likeCount: 0,
        saveCount: 0,
        copyCount: 0,
        version: 1,
        publishedAt: null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      db.trips.push(trip);
      db.days.push({
        id: input.defaultDayId,
        tripId: trip.id,
        dayIndex: 1,
        title: 'Ngày 1',
        note: '',
      });
      return hydrateTrip(db, trip);
    });
  },

  async getTripByIdOrSlug(idOrSlug) {
    const db = await readTripsDb();
    const trip = db.trips.find(
      (t) => !t.deletedAt && (t.id === idOrSlug || t.slug === idOrSlug)
    );
    if (!trip) return null;
    return hydrateTrip(db, trip);
  },

  async listTripsByAuthor(authorId) {
    const db = await readTripsDb();
    return db.trips
      .filter((t) => !t.deletedAt && t.authorId === authorId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((t) => toFeedItem(db, t));
  },

  async listPublishedTrips(query: TripFeedQuery) {
    const db = await readTripsDb();
    const limit = Math.min(20, Math.max(1, query.limit ?? 12));
    const qNorm = query.q ? normalizeViText(query.q) : '';
    const provNorm = query.province ? normalizeViText(query.province) : '';
    const tagNorm = query.tag ? normalizeViText(query.tag) : '';
    const cursor = decodeTripCursor(query.cursor);

    let list = db.trips.filter((t) => !t.deletedAt && t.status === 'published');

    if (provNorm) {
      list = list.filter((t) => normalizeViText(t.province).includes(provNorm));
    }
    if (typeof query.budgetMax === 'number' && Number.isFinite(query.budgetMax)) {
      list = list.filter(
        (t) => t.totalPerPersonVnd !== null && t.totalPerPersonVnd <= query.budgetMax!
      );
    }
    if (typeof query.days === 'number' && query.days > 0) {
      list = list.filter((t) =>
        query.days! >= 5 ? t.daysCount >= 5 : t.daysCount === query.days
      );
    }
    if (typeof query.month === 'number' && query.month >= 1 && query.month <= 12) {
      list = list.filter((t) => t.travelMonth === query.month);
    }
    if (tagNorm) {
      list = list.filter((t) => t.tags.some((tag) => normalizeViText(tag) === tagNorm));
    }
    if (qNorm) {
      const tokens = qNorm.split(' ').filter(Boolean);
      list = list.filter((t) => tokens.every((tok) => t.searchText.includes(tok)));
    }

    if (query.sort === 'budget_asc') {
      list.sort((a, b) => {
        const av = a.totalPerPersonVnd ?? Number.MAX_SAFE_INTEGER;
        const bv = b.totalPerPersonVnd ?? Number.MAX_SAFE_INTEGER;
        if (av !== bv) return av - bv;
        return (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '');
      });
    } else if (query.sort === 'popular') {
      list.sort((a, b) => {
        const scoreDiff = b.likeCount + b.copyCount * 2 - (a.likeCount + a.copyCount * 2);
        if (scoreDiff !== 0) return scoreDiff;
        return (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '');
      });
    } else {
      list.sort((a, b) => {
        const pubCmp = (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '');
        if (pubCmp !== 0) return pubCmp;
        return b.id.localeCompare(a.id);
      });
    }

    if (cursor && (!query.sort || query.sort === 'recent')) {
      list = list.filter((t) => {
        const p = t.publishedAt ?? '';
        return p < cursor.publishedAt || (p === cursor.publishedAt && t.id < cursor.id);
      });
    }

    const slice = list.slice(0, limit);
    const last = slice[slice.length - 1];
    const hasMore = list.length > limit;
    const nextCursor =
      hasMore && last && (!query.sort || query.sort === 'recent') && last.publishedAt
        ? encodeTripCursor({ publishedAt: last.publishedAt, id: last.id })
        : null;

    return {
      items: slice.map((t) => toFeedItem(db, t)),
      nextCursor,
    };
  },

  async saveTripContent(input: SaveTripContentInput): Promise<SaveTripContentResult> {
    return withTripsDb((db) => {
      const trip = db.trips.find(
        (t) => !t.deletedAt && t.id === input.tripId && t.authorId === input.authorId
      );
      if (!trip) return { status: 'not_found' };

      if (trip.version !== input.version) {
        return { status: 'conflict', latest: hydrateTrip(db, trip) };
      }

      const now = new Date().toISOString();
      const today = defaultPriceDate();

      // 1. Giữ/so khớp địa điểm theo id hoặc tạo mới
      const resolvePlaceId = (
        placeInput: SaveTripContentInput['days'][number]['stops'][number]['place']
      ): string | null => {
        if (!placeInput) return null;
        const cleanUrl = validateTripMapUrl(placeInput.mapUrl) ?? '';
        const parsedCoords = cleanUrl ? parseSafeMapsCoords(cleanUrl) : null;
        const lat = placeInput.lat ?? parsedCoords?.lat ?? null;
        const lng = placeInput.lng ?? parsedCoords?.lng ?? null;
        const prov = placeInput.province.trim() || input.province.trim();
        const norm = normalizeViText(placeInput.name);

        if (placeInput.id) {
          const existing = db.places.find((p) => p.id === placeInput.id);
          if (existing) {
            if (existing.createdBy === input.authorId) {
              existing.name = placeInput.name;
              existing.nameNorm = norm;
              existing.addressText = placeInput.addressText;
              existing.province = prov;
              existing.mapUrl = cleanUrl;
              existing.lat = lat;
              existing.lng = lng;
            }
            return existing.id;
          }
        }

        const created: TripPlaceRecord = {
          id: placeInput.id ?? randomUUID(),
          name: placeInput.name,
          nameNorm: norm,
          addressText: placeInput.addressText,
          province: prov,
          mapUrl: cleanUrl,
          lat,
          lng,
          mergedInto: null,
          createdBy: input.authorId,
          createdAt: now,
        };
        db.places.push(created);
        return created.id;
      };

      // 2. Xóa ngày/điểm dừng/chi phí không còn trong payload nhưng GIỮ nguyên cái còn tồn tại (bảo toàn ID)
      const existingDays = db.days.filter((d) => d.tripId === trip.id);
      const existingDayIds = new Set(existingDays.map((d) => d.id));
      const incomingDayIds = new Set(input.days.map((d) => d.id));

      const removedDayIds = new Set(
        existingDays.filter((d) => !incomingDayIds.has(d.id)).map((d) => d.id)
      );
      db.days = db.days.filter((d) => !removedDayIds.has(d.id));

      const oldStops = db.stops.filter((s) => existingDayIds.has(s.dayId));
      const oldStopIds = new Set(oldStops.map((s) => s.id));
      const incomingStopIds = new Set(input.days.flatMap((d) => d.stops.map((s) => s.id)));
      const removedStopIds = new Set(
        oldStops.filter((s) => !incomingStopIds.has(s.id) || removedDayIds.has(s.dayId)).map((s) => s.id)
      );
      db.stops = db.stops.filter((s) => !removedStopIds.has(s.id));

      const incomingCostIds = new Set(
        input.days.flatMap((d) => d.stops.flatMap((s) => s.costs.map((c) => c.id)))
      );
      db.costs = db.costs.filter(
        (c) => !oldStopIds.has(c.stopId) || (!removedStopIds.has(c.stopId) && incomingCostIds.has(c.id))
      );

      // Gỡ liên kết media khỏi trip cũ nếu không còn gắn trong stops
      const incomingMediaMap = new Map<
        string,
        { stopId: string; kind: TripMediaKind; caption: string; position: number }
      >();

      for (const day of input.days) {
        const existingDay = db.days.find((d) => d.id === day.id && d.tripId === trip.id);
        if (existingDay) {
          existingDay.dayIndex = day.dayIndex;
          existingDay.title = day.title;
          existingDay.note = day.note;
        } else {
          db.days.push({
            id: day.id,
            tripId: trip.id,
            dayIndex: day.dayIndex,
            title: day.title,
            note: day.note,
          });
        }

        for (const stop of day.stops) {
          const placeId = resolvePlaceId(stop.place);
          const existingStop = db.stops.find((s) => s.id === stop.id);
          if (existingStop) {
            existingStop.dayId = day.id;
            existingStop.placeId = placeId;
            existingStop.position = stop.position;
            existingStop.kind = stop.kind;
            existingStop.startTime = stop.startTime;
            existingStop.durationMin = stop.durationMin;
            existingStop.note = stop.note;
            existingStop.rating = stop.rating;
          } else {
            db.stops.push({
              id: stop.id,
              dayId: day.id,
              placeId,
              position: stop.position,
              kind: stop.kind,
              startTime: stop.startTime,
              durationMin: stop.durationMin,
              note: stop.note,
              rating: stop.rating,
            });
          }

          for (const cost of stop.costs) {
            const existingCost = db.costs.find((c) => c.id === cost.id);
            if (existingCost) {
              existingCost.stopId = stop.id;
              existingCost.label = cost.label;
              existingCost.category = cost.category;
              existingCost.amountVnd = cost.amountVnd;
              existingCost.amountMaxVnd = cost.amountMaxVnd;
              existingCost.unit = cost.unit;
              existingCost.priceDate = cost.priceDate || existingCost.priceDate || today;
            } else {
              db.costs.push({
                id: cost.id,
                stopId: stop.id,
                label: cost.label,
                category: cost.category,
                amountVnd: cost.amountVnd,
                amountMaxVnd: cost.amountMaxVnd,
                unit: cost.unit,
                currency: 'VND',
                priceDate: cost.priceDate || today,
              });
            }
          }

          for (const mediaLink of stop.media) {
            incomingMediaMap.set(mediaLink.id, {
              stopId: stop.id,
              kind: mediaLink.kind,
              caption: mediaLink.caption,
              position: mediaLink.position,
            });
          }
        }
      }

      for (const m of db.media) {
        if (m.ownerId !== input.authorId) continue;
        const linked = incomingMediaMap.get(m.id);
        if (linked) {
          m.tripId = trip.id;
          m.stopId = linked.stopId;
          m.kind = linked.kind;
          m.caption = linked.caption;
          m.position = linked.position;
        } else if (m.tripId === trip.id) {
          m.stopId = null;
        }
      }

      trip.title = input.title;
      trip.summary = input.summary;
      trip.destination = input.destination;
      trip.province = input.province;
      trip.daysCount = input.days.length;
      trip.partySize = input.partySize;
      trip.travelMonth = input.travelMonth;
      trip.tags = input.tags;
      trip.coverMediaId = input.coverMediaId;
      trip.isSponsored = input.isSponsored;
      trip.totalPerPersonVnd = input.totalPerPersonVnd;
      trip.searchText = input.searchText;
      trip.version += 1;
      trip.updatedAt = now;

      return { status: 'ok', trip: hydrateTrip(db, trip) };
    });
  },

  async publishTrip(input) {
    return withTripsDb((db) => {
      const trip = db.trips.find(
        (t) => !t.deletedAt && t.id === input.tripId && t.authorId === input.authorId
      );
      if (!trip) return null;
      const now = new Date().toISOString();
      if (!trip.publishedAt) {
        trip.slug = input.slug;
        trip.publishedAt = now;
      }
      trip.status = 'published';
      trip.consentAcceptedAt = input.consentAcceptedAt;
      trip.updatedAt = now;
      trip.searchText = buildTripSearchText(hydrateTrip(db, trip));
      return hydrateTrip(db, trip);
    });
  },

  async unpublishTrip(tripId, authorId) {
    return withTripsDb((db) => {
      const trip = db.trips.find(
        (t) => !t.deletedAt && t.id === tripId && t.authorId === authorId
      );
      if (!trip) return null;
      trip.status = 'draft';
      trip.updatedAt = new Date().toISOString();
      return hydrateTrip(db, trip);
    });
  },

  async softDeleteTrip(tripId, authorId) {
    return withTripsDb((db) => {
      const trip = db.trips.find(
        (t) => !t.deletedAt && t.id === tripId && t.authorId === authorId
      );
      if (!trip) return false;
      trip.deletedAt = new Date().toISOString();
      trip.status = 'hidden';
      return true;
    });
  },

  async countOwnerMedia(ownerId) {
    const db = await readTripsDb();
    return db.media.filter((m) => m.ownerId === ownerId).length;
  },

  async getMediaByClientId(ownerId, clientId) {
    const db = await readTripsDb();
    return db.media.find((m) => m.ownerId === ownerId && m.clientId === clientId) ?? null;
  },

  async createMedia(input) {
    return withTripsDb((db) => {
      const existing = db.media.find(
        (m) => m.ownerId === input.ownerId && m.clientId === input.clientId
      );
      if (existing) return existing;

      const media: TripMediaRecord = {
        id: randomUUID(),
        ownerId: input.ownerId,
        tripId: input.tripId,
        stopId: null,
        clientId: input.clientId,
        storageKey: input.storageKey,
        url: input.url,
        status: 'ready',
        kind: input.kind,
        width: input.width,
        height: input.height,
        placeholder: input.placeholder,
        caption: input.caption,
        position: 0,
        createdAt: new Date().toISOString(),
      };
      db.media.push(media);
      return media;
    });
  },

  async suggestPlaces(qNorm, province) {
    const db = await readTripsDb();
    const provNorm = province ? normalizeViText(province) : '';
    const tokens = qNorm.split(' ').filter(Boolean);
    return db.places
      .filter((p) => {
        if (p.mergedInto) return false;
        if (provNorm && !normalizeViText(p.province).includes(provNorm)) return false;
        return tokens.every((t) => p.nameNorm.includes(t));
      })
      .slice(0, 8);
  },

  async createReport(input) {
    return withTripsDb((db) => {
      const existing = db.reports.find(
        (r) =>
          r.reporterId === input.reporterId &&
          r.targetType === input.targetType &&
          r.targetId === input.targetId
      );
      if (existing) return { report: existing, duplicate: true };

      const report: ReportRecord = {
        id: randomUUID(),
        reporterId: input.reporterId,
        targetType: input.targetType,
        targetId: input.targetId,
        reason: input.reason,
        detail: input.detail,
        status: 'open',
        createdAt: new Date().toISOString(),
      };
      db.reports.push(report);
      return { report, duplicate: false };
    });
  },

  async countRecentReportsForTarget(targetType: ReportTargetType, targetId: string) {
    const db = await readTripsDb();
    const since = Date.now() - 24 * 60 * 60 * 1000;
    const distinctReporters = new Set(
      db.reports
        .filter(
          (r) =>
            r.targetType === targetType &&
            r.targetId === targetId &&
            Date.parse(r.createdAt) >= since
        )
        .map((r) => r.reporterId)
    );
    return distinctReporters.size;
  },

  async hideTargetTrip(tripId, actorId, reason) {
    return withTripsDb((db) => {
      const trip = db.trips.find((t) => t.id === tripId);
      if (trip) {
        trip.status = 'hidden';
        trip.updatedAt = new Date().toISOString();
      }
      db.auditLogs.push({
        id: db.auditLogs.length + 1,
        actorId,
        action: 'auto_hide_trip',
        targetType: 'trip',
        targetId: tripId,
        detail: { reason },
        createdAt: new Date().toISOString(),
      });
    });
  },

  async appendAuditLog(entry) {
    return withTripsDb((db) => {
      db.auditLogs.push({
        ...entry,
        id: db.auditLogs.length + 1,
        createdAt: new Date().toISOString(),
      });
    });
  },
};
