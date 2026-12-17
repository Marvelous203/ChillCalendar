export type CostUnit = 'per_person' | 'per_group';
export type CostCategory = 'food' | 'stay' | 'transport' | 'ticket' | 'shopping' | 'other';

export const COST_CATEGORIES: ReadonlyArray<{ id: CostCategory; label: string }> = [
  { id: 'food', label: 'Ăn uống' },
  { id: 'stay', label: 'Lưu trú' },
  { id: 'transport', label: 'Di chuyển' },
  { id: 'ticket', label: 'Vé / Tham quan' },
  { id: 'shopping', label: 'Mua sắm' },
  { id: 'other', label: 'Khác' },
];

export const MAX_COST_VND = 1_000_000_000;

export interface CostItemInput {
  amountVnd: number | null;
  amountMaxVnd?: number | null;
  unit: CostUnit;
  category: CostCategory;
  priceDate?: string;
}

export interface TripBudgetBreakdown {
  /** Tổng chi phí ước tính mỗi người (VND nguyên); null nếu toàn chuyến chưa có khoản chi nào. */
  perPersonVnd: number | null;
  /** Tổng chi phí ước tính cho cả nhóm (VND nguyên); null nếu chưa có khoản chi nào. */
  groupTotalVnd: number | null;
  /** Có ít nhất 1 khoản dùng khoảng giá (min–max) -> hiển thị "Khoảng ...". */
  hasRange: boolean;
  /** Số khoản có ngày ghi quá 12 tháng. */
  staleCount: number;
  /** Chia theo nhóm chi phí (tính theo người, chưa làm tròn). */
  byCategoryPerPerson: Record<CostCategory, number>;
}

function effectiveAmount(item: CostItemInput): { mid: number; isRange: boolean } | null {
  if (item.amountVnd === null || item.amountVnd === undefined) return null;
  const min = Math.trunc(item.amountVnd);
  if (item.amountMaxVnd !== null && item.amountMaxVnd !== undefined) {
    const max = Math.trunc(item.amountMaxVnd);
    const mid = Math.round((min + max) / 2);
    return { mid, isRange: max > min };
  }
  return { mid: min, isRange: false };
}

function isOlderThan12Months(dateStr: string | undefined, refDate: Date): boolean {
  if (!dateStr) return false;
  const parsed = Date.parse(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(parsed)) return false;
  const diffDays = (refDate.getTime() - parsed) / (1000 * 60 * 60 * 24);
  return diffDays > 365;
}

/**
 * Tính chi phí mỗi người theo công thức Mục 5:
 *   C_người = Σ C_per_person + (Σ C_per_group) / partySize
 * - Phân biệt rõ `null` (chưa ghi giá) vs `0` (miễn phí).
 * - Không làm tròn trước khi cộng.
 */
export function computeTripBudget(
  items: ReadonlyArray<CostItemInput>,
  partySize: number,
  referenceDate = new Date()
): TripBudgetBreakdown {
  const safeParty = Math.max(1, Math.trunc(partySize || 1));
  const byCategoryPerPerson: Record<CostCategory, number> = {
    food: 0,
    stay: 0,
    transport: 0,
    ticket: 0,
    shopping: 0,
    other: 0,
  };

  let sumPerPerson = 0;
  let sumPerGroup = 0;
  let pricedCount = 0;
  let hasRange = false;
  let staleCount = 0;

  for (const item of items) {
    if (isOlderThan12Months(item.priceDate, referenceDate)) {
      staleCount += 1;
    }

    const eff = effectiveAmount(item);
    if (!eff) continue; // NULL = chưa ghi giá, bỏ qua

    pricedCount += 1;
    if (eff.isRange) hasRange = true;

    if (item.unit === 'per_group') {
      sumPerGroup += eff.mid;
      byCategoryPerPerson[item.category] += eff.mid / safeParty;
    } else {
      sumPerPerson += eff.mid;
      byCategoryPerPerson[item.category] += eff.mid;
    }
  }

  if (pricedCount === 0) {
    return {
      perPersonVnd: null,
      groupTotalVnd: null,
      hasRange: false,
      staleCount,
      byCategoryPerPerson,
    };
  }

  const perPersonExact = sumPerPerson + sumPerGroup / safeParty;
  const groupExact = sumPerPerson * safeParty + sumPerGroup;

  return {
    perPersonVnd: Math.round(perPersonExact),
    groupTotalVnd: Math.round(groupExact),
    hasRange,
    staleCount,
    byCategoryPerPerson: {
      food: Math.round(byCategoryPerPerson.food),
      stay: Math.round(byCategoryPerPerson.stay),
      transport: Math.round(byCategoryPerPerson.transport),
      ticket: Math.round(byCategoryPerPerson.ticket),
      shopping: Math.round(byCategoryPerPerson.shopping),
      other: Math.round(byCategoryPerPerson.other),
    },
  };
}

/** Định dạng VND chuẩn (tách `null` -> "Chưa ghi giá", `0` -> "Miễn phí"). */
export function formatVnd(
  amount: number | null | undefined,
  options?: { roundToThousand?: boolean; emptyLabel?: string }
): string {
  if (amount === null || amount === undefined) {
    return options?.emptyLabel ?? 'Chưa ghi giá';
  }
  if (amount === 0) return 'Miễn phí';
  const val = options?.roundToThousand
    ? Math.round(amount / 1000) * 1000
    : Math.round(amount);
  return `${val.toLocaleString('vi-VN')}đ`;
}

/** Hiển thị khoảng giá hoặc 1 mức giá kèm đơn vị. */
export function formatCostLine(
  amountVnd: number | null,
  amountMaxVnd: number | null,
  unit: CostUnit
): string {
  if (amountVnd === null) return 'Chưa ghi giá';
  const unitText = unit === 'per_group' ? '/nhóm' : '/người';
  if (amountVnd === 0 && (amountMaxVnd === null || amountMaxVnd === 0)) {
    return 'Miễn phí';
  }
  if (amountMaxVnd !== null && amountMaxVnd > amountVnd) {
    return `${formatVnd(amountVnd)} – ${formatVnd(amountMaxVnd)} ${unitText}`;
  }
  return `${formatVnd(amountVnd)} ${unitText}`;
}
