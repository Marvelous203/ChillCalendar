import type { CostCategory, CostUnit } from '../money';
import type {
  AuditLogRecord,
  ReportRecord,
  ReportTargetType,
  StopKind,
  TripFeedItem,
  TripFeedQuery,
  TripFullDetail,
  TripMediaKind,
  TripMediaRecord,
  TripPlaceRecord,
  TripRecord,
} from '../trip-types';

export interface SaveTripMediaLink {
  id: string;
  kind: TripMediaKind;
  caption: string;
  position: number;
}

export interface SaveTripPlaceInput {
  id?: string;
  name: string;
  addressText: string;
  province: string;
  mapUrl: string;
  lat: number | null;
  lng: number | null;
}

export interface SaveTripCostInput {
  id: string;
  label: string;
  category: CostCategory;
  amountVnd: number | null;
  amountMaxVnd: number | null;
  unit: CostUnit;
  priceDate: string;
}

export interface SaveTripStopInput {
  id: string;
  position: number;
  kind: StopKind;
  startTime: string | null;
  durationMin: number | null;
  note: string;
  rating: number | null;
  place: SaveTripPlaceInput | null;
  costs: SaveTripCostInput[];
  media: SaveTripMediaLink[];
}

export interface SaveTripDayInput {
  id: string;
  dayIndex: number;
  title: string;
  note: string;
  stops: SaveTripStopInput[];
}

export interface SaveTripContentInput {
  tripId: string;
  authorId: string;
  version: number;
  title: string;
  summary: string;
  destination: string;
  province: string;
  partySize: number;
  travelMonth: number | null;
  tags: string[];
  coverMediaId: string | null;
  isSponsored: boolean;
  totalPerPersonVnd: number | null;
  searchText: string;
  days: SaveTripDayInput[];
}

export type SaveTripContentResult =
  | { status: 'ok'; trip: TripFullDetail }
  | { status: 'not_found' }
  | { status: 'conflict'; latest: TripFullDetail };

export interface TripStoreAdapter {
  createDraft(input: {
    authorId: string;
    authorName: string;
    slug: string;
    title: string;
    destination: string;
    province: string;
    defaultDayId: string;
  }): Promise<TripFullDetail>;

  getTripByIdOrSlug(idOrSlug: string): Promise<TripFullDetail | null>;
  listTripsByAuthor(authorId: string): Promise<TripFeedItem[]>;
  listPublishedTrips(
    query: TripFeedQuery
  ): Promise<{ items: TripFeedItem[]; nextCursor: string | null }>;

  saveTripContent(input: SaveTripContentInput): Promise<SaveTripContentResult>;

  publishTrip(input: {
    tripId: string;
    authorId: string;
    slug: string;
    consentAcceptedAt: string;
  }): Promise<TripFullDetail | null>;

  unpublishTrip(tripId: string, authorId: string): Promise<TripFullDetail | null>;
  softDeleteTrip(tripId: string, authorId: string): Promise<boolean>;

  countOwnerMedia(ownerId: string): Promise<number>;
  getMediaByClientId(ownerId: string, clientId: string): Promise<TripMediaRecord | null>;
  createMedia(input: {
    ownerId: string;
    tripId: string | null;
    clientId: string;
    storageKey: string;
    url: string;
    kind: TripMediaKind;
    width: number;
    height: number;
    placeholder: string;
    caption: string;
  }): Promise<TripMediaRecord>;

  suggestPlaces(qNorm: string, province?: string): Promise<TripPlaceRecord[]>;

  createReport(input: {
    reporterId: string;
    targetType: ReportTargetType;
    targetId: string;
    reason: string;
    detail: string;
  }): Promise<{ report: ReportRecord; duplicate: boolean }>;

  countRecentReportsForTarget(
    targetType: ReportTargetType,
    targetId: string
  ): Promise<number>;

  hideTargetTrip(tripId: string, actorId: string | null, reason: string): Promise<void>;
  appendAuditLog(entry: Omit<AuditLogRecord, 'id' | 'createdAt'>): Promise<void>;

  updateTripBasicMeta?(tripId: string, patch: Partial<TripRecord>): Promise<void>;
}
