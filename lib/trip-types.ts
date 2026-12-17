import type { CostCategory, CostUnit, TripBudgetBreakdown } from './money';

export type TripStatus = 'draft' | 'published' | 'hidden';
export type StopKind = 'food' | 'sight' | 'stay' | 'transport' | 'shopping' | 'other';
export type TripMediaKind = 'photo' | 'menu' | 'bill';
export type ReportTargetType = 'trip' | 'comment' | 'media' | 'place';

export const STOP_KINDS: ReadonlyArray<{ id: StopKind; label: string; icon: string }> = [
  { id: 'food', label: 'Ăn uống', icon: '🍜' },
  { id: 'sight', label: 'Tham quan', icon: '📸' },
  { id: 'stay', label: 'Lưu trú', icon: '🏨' },
  { id: 'transport', label: 'Di chuyển', icon: '🛵' },
  { id: 'shopping', label: 'Mua sắm', icon: '🛍️' },
  { id: 'other', label: 'Khác', icon: '📍' },
];

export const TRIP_TAG_PRESETS = [
  'chill',
  'ăn vặt',
  'săn mây',
  'gia đình',
  'cặp đôi',
  'phượt',
  'cuối tuần',
  'tiết kiệm',
] as const;

export interface TripPlaceRecord {
  id: string;
  name: string;
  nameNorm: string;
  addressText: string;
  province: string;
  mapUrl: string;
  lat: number | null;
  lng: number | null;
  mergedInto: string | null;
  createdBy: string | null;
  createdAt: string;
}

export interface TripCostRecord {
  id: string;
  stopId: string;
  label: string;
  category: CostCategory;
  amountVnd: number | null;
  amountMaxVnd: number | null;
  unit: CostUnit;
  currency: 'VND';
  priceDate: string;
}

export interface TripMediaRecord {
  id: string;
  ownerId: string;
  tripId: string | null;
  stopId: string | null;
  clientId: string;
  storageKey: string;
  url: string;
  status: 'processing' | 'ready' | 'failed';
  kind: TripMediaKind;
  width: number;
  height: number;
  placeholder: string;
  caption: string;
  position: number;
  createdAt: string;
}

export interface TripStopRecord {
  id: string;
  dayId: string;
  placeId: string | null;
  place: TripPlaceRecord | null;
  position: number;
  kind: StopKind;
  startTime: string | null;
  durationMin: number | null;
  note: string;
  rating: number | null;
  costs: TripCostRecord[];
  media: TripMediaRecord[];
}

export interface TripDayRecord {
  id: string;
  tripId: string;
  dayIndex: number;
  title: string;
  note: string;
  stops: TripStopRecord[];
}

export interface TripRecord {
  id: string;
  authorId: string;
  authorName: string;
  slug: string;
  title: string;
  summary: string;
  destination: string;
  province: string;
  daysCount: number;
  partySize: number;
  travelMonth: number | null;
  tags: string[];
  coverMediaId: string | null;
  status: TripStatus;
  isSponsored: boolean;
  consentAcceptedAt: string | null;
  totalPerPersonVnd: number | null;
  searchText: string;
  copiedFrom: string | null;
  sourceRoomId: string | null;
  likeCount: number;
  saveCount: number;
  copyCount: number;
  version: number;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface TripFullDetail extends TripRecord {
  coverMedia: TripMediaRecord | null;
  days: TripDayRecord[];
  budget: TripBudgetBreakdown;
}

export interface TripFeedItem {
  id: string;
  slug: string;
  title: string;
  summary: string;
  destination: string;
  province: string;
  daysCount: number;
  partySize: number;
  travelMonth: number | null;
  tags: string[];
  authorId: string;
  authorName: string;
  isSponsored: boolean;
  totalPerPersonVnd: number | null;
  likeCount: number;
  saveCount: number;
  copyCount: number;
  publishedAt: string | null;
  coverMedia: Pick<TripMediaRecord, 'id' | 'url' | 'width' | 'height' | 'placeholder' | 'caption'> | null;
}

export interface TripFeedQuery {
  cursor?: string;
  province?: string;
  budgetMax?: number;
  days?: number;
  month?: number;
  tag?: string;
  q?: string;
  sort?: 'recent' | 'budget_asc' | 'popular';
  limit?: number;
}

export interface ReportRecord {
  id: string;
  reporterId: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: string;
  detail: string;
  status: 'open' | 'actioned' | 'dismissed';
  createdAt: string;
}

export interface AuditLogRecord {
  id: number;
  actorId: string | null;
  action: string;
  targetType: string;
  targetId: string;
  detail: Record<string, unknown> | null;
  createdAt: string;
}
