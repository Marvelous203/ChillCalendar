import { computeTripBudget, type CostItemInput } from './money';
import type { SaveTripDayInput } from './trip-store/types';
import type { TripDayRecord, TripFullDetail } from './trip-types';
import { todayVN } from './timezone';
import { normalizeViText } from './vi-text';

export function flattenCostInputs(days: ReadonlyArray<SaveTripDayInput | TripDayRecord>): CostItemInput[] {
  const items: CostItemInput[] = [];
  for (const day of days) {
    for (const stop of day.stops) {
      for (const cost of stop.costs) {
        items.push({
          amountVnd: cost.amountVnd,
          amountMaxVnd: cost.amountMaxVnd ?? null,
          unit: cost.unit,
          category: cost.category,
          priceDate: cost.priceDate,
        });
      }
    }
  }
  return items;
}

export function buildTripSearchText(input: {
  title: string;
  summary: string;
  destination: string;
  province: string;
  tags: string[];
  days: ReadonlyArray<{
    title: string;
    note: string;
    stops: ReadonlyArray<{
      note: string;
      place: { name: string; addressText: string } | null;
    }>;
  }>;
}): string {
  const chunks: string[] = [
    input.title,
    input.summary,
    input.destination,
    input.province,
    ...input.tags,
  ];
  for (const day of input.days) {
    chunks.push(day.title, day.note);
    for (const stop of day.stops) {
      chunks.push(stop.note);
      if (stop.place) {
        chunks.push(stop.place.name, stop.place.addressText);
      }
    }
  }
  return normalizeViText(chunks.join(' ')).slice(0, 6000);
}

export function defaultPriceDate(): string {
  return todayVN();
}

export function validatePublishReadiness(trip: TripFullDetail): string[] {
  const errors: string[] = [];
  if (trip.title.trim().length < 5) {
    errors.push('Tiêu đề cần ít nhất 5 ký tự');
  }
  if (!trip.destination.trim()) {
    errors.push('Vui lòng nhập điểm đến chính');
  }
  if (!trip.province.trim()) {
    errors.push('Vui lòng nhập tỉnh/thành phố');
  }
  if (trip.days.length < 1) {
    errors.push('Cần ít nhất 1 ngày trong lịch trình');
  }
  const stopCount = trip.days.reduce((sum, d) => sum + d.stops.length, 0);
  if (stopCount < 1) {
    errors.push('Cần ít nhất 1 điểm dừng để đăng bài');
  }
  for (const day of trip.days) {
    for (const stop of day.stops) {
      for (const m of stop.media) {
        if (m.status !== 'ready') {
          errors.push('Vẫn còn ảnh đang xử lý hoặc bị lỗi, vui lòng chờ hoặc gỡ bỏ');
          break;
        }
      }
    }
  }
  return errors;
}

export function computeTripBudgetFromDetail(trip: {
  days: ReadonlyArray<TripDayRecord>;
  partySize: number;
}) {
  return computeTripBudget(flattenCostInputs(trip.days), trip.partySize);
}
