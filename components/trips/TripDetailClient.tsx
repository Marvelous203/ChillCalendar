'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/lib/auth-client';
import { COST_CATEGORIES, formatCostLine, formatVnd } from '@/lib/money';
import { STOP_KINDS, type TripFullDetail } from '@/lib/trip-types';
import { buildPlaceSearchMapsUrl } from '@/lib/trip-utils';

const REPORT_REASONS = [
  { id: 'wrong_info', label: 'Thông tin sai lệch / quán đã đóng cửa' },
  { id: 'unlabeled_ad', label: 'Quảng cáo không gắn nhãn Hợp tác' },
  { id: 'spam', label: 'Spam / nội dung rác' },
  { id: 'sensitive_media', label: 'Hình ảnh nhạy cảm / phản cảm' },
  { id: 'privacy_copyright', label: 'Vi phạm quyền riêng tư / bản quyền' },
  { id: 'other', label: 'Lý do khác' },
] as const;

export function TripDetailClient({ trip }: { trip: TripFullDetail }) {
  const router = useRouter();
  const { user } = useAuth();
  const { toast } = useToast();

  const isOwner = Boolean(user && user.id === trip.authorId);
  const [collapsedDays, setCollapsedDays] = useState<Set<string>>(new Set());
  const [showFlatMap, setShowFlatMap] = useState(false);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<string>('wrong_info');
  const [reportDetail, setReportDetail] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const flatStops = trip.days.flatMap((d) =>
    d.stops
      .filter((s) => s.place && s.place.name.trim())
      .map((s) => ({
        dayIndex: d.dayIndex,
        stopId: s.id,
        name: s.place!.name,
        addressText: s.place!.addressText,
        mapUrl:
          s.place!.mapUrl ||
          buildPlaceSearchMapsUrl(s.place!.name, s.place!.addressText || trip.province),
      }))
  );

  function toggleDay(dayId: string) {
    setCollapsedDays((prev) => {
      const next = new Set(prev);
      if (next.has(dayId)) next.delete(dayId);
      else next.add(dayId);
      return next;
    });
  }

  async function handleCreateRoom() {
    if (!user) {
      toast('Vui lòng đăng nhập để tạo kèo đi theo lịch trình này', 'info');
      router.push('/login');
      return;
    }
    setCreatingRoom(true);
    try {
      const res = await fetch(`/api/trips/${trip.id}/room`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `room-${trip.id}-${user.id}`,
        },
        body: JSON.stringify({}),
      });
      const data = (await res.json()) as { code?: string; message?: string };
      if (!res.ok || !data.code) {
        toast(data.message ?? 'Không thể tạo kèo từ lịch trình', 'error');
        return;
      }
      toast(`Đã tạo phòng #${data.code} với sẵn lịch trình!`, 'success');
      router.push(`/e/${data.code}`);
    } finally {
      setCreatingRoom(false);
    }
  }

  async function handleDelete() {
    if (!confirm('Xóa lịch trình này? Bài viết sẽ không hiển thị trên bảng tin nữa.')) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/trips/${trip.id}`, { method: 'DELETE' });
      if (!res.ok) {
        toast('Không thể xóa lịch trình', 'error');
        return;
      }
      toast('Đã xóa lịch trình', 'success');
      router.push('/trips');
    } finally {
      setDeleting(false);
    }
  }

  async function handleSubmitReport(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      toast('Vui lòng đăng nhập để báo cáo', 'info');
      router.push('/login');
      return;
    }
    setSubmittingReport(true);
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetType: 'trip',
          targetId: trip.id,
          reason: reportReason,
          detail: reportDetail,
        }),
      });
      const data = (await res.json()) as { duplicate?: boolean; message?: string };
      if (!res.ok) {
        toast(data.message ?? 'Không thể gửi báo cáo', 'error');
        return;
      }
      toast(
        data.duplicate
          ? 'Bạn đã báo cáo bài này trước đó rồi'
          : 'Đã ghi nhận báo cáo, cảm ơn bạn đã đóng góp!',
        'success'
      );
      setReportOpen(false);
      setReportDetail('');
    } finally {
      setSubmittingReport(false);
    }
  }

  const budget = trip.budget;

  return (
    <div className="space-y-5">
      {/* Header bài viết */}
      <div className="glass-card space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Link
              href="/trips"
              className="rounded-full border border-[var(--border)] px-3 py-1 text-[var(--muted)] hover:text-[var(--text)]"
            >
              ← Bảng tin
            </Link>
            {trip.province && (
              <span className="rounded-full bg-[var(--primary)]/15 px-3 py-1 font-semibold text-[var(--primary)]">
                {trip.province}
              </span>
            )}
            <span className="rounded-full border border-[var(--border)] px-3 py-1 text-[var(--muted)] tabular-nums">
              {trip.daysCount} ngày · {trip.partySize} người
              {trip.travelMonth ? ` · Tháng ${trip.travelMonth}` : ''}
            </span>
            {trip.isSponsored && (
              <span className="rounded-full border border-amber-400/50 bg-amber-500/15 px-3 py-1 font-semibold text-amber-300">
                Hợp tác quảng cáo
              </span>
            )}
            {trip.status !== 'published' && (
              <span className="rounded-full border border-dashed border-[var(--accent)] px-3 py-1 font-semibold text-[var(--accent)]">
                Bản nháp (chỉ mình bạn xem được)
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isOwner && (
              <>
                <Link
                  href={`/trips/${trip.id}/edit`}
                  className="rounded-full border border-[var(--border)] bg-[var(--surface-solid)] px-3.5 py-1.5 text-xs font-semibold hover:border-[var(--primary)]"
                >
                  Chỉnh sửa
                </Link>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="rounded-full border border-rose-500/40 px-3.5 py-1.5 text-xs font-semibold text-rose-400 hover:bg-rose-500/10 disabled:opacity-50"
                >
                  Xóa
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="rounded-full border border-[var(--border)] px-3 py-1.5 text-xs text-[var(--muted)] hover:text-[var(--text)]"
            >
              Báo cáo
            </button>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-bold sm:text-3xl">{trip.title}</h1>
            {trip.summary && (
              <p className="max-w-2xl text-sm text-[var(--muted)]">{trip.summary}</p>
            )}
            <p className="text-xs text-[var(--muted)]">
              Đăng bởi <strong className="text-[var(--text)]">{trip.authorName}</strong>
              {trip.destination ? ` · Điểm đến: ${trip.destination}` : ''}
            </p>
            {trip.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {trip.tags.map((t) => (
                  <Link
                    key={t}
                    href={`/trips?tag=${encodeURIComponent(t)}`}
                    className="rounded-full border border-[var(--border)] px-2.5 py-0.5 text-[11px] text-[var(--muted)] hover:border-[var(--primary)]"
                  >
                    #{t}
                  </Link>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleCreateRoom}
            disabled={creatingRoom}
            className="shrink-0 rounded-2xl bg-[var(--accent)] px-5 py-3 text-sm font-bold text-[var(--accent-fg)] shadow-lg transition hover:opacity-95 disabled:opacity-60"
          >
            {creatingRoom ? 'Đang tạo phòng...' : '🚀 Tạo kèo từ lịch trình'}
          </button>
        </div>
      </div>

      {/* Thanh tổng chi phí cố định ở trên */}
      <div className="sticky top-16 z-20 rounded-2xl border border-[var(--border)] bg-[var(--surface-solid)]/95 p-4 shadow-lg backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              Chi phí dự kiến ({trip.partySize} người)
            </p>
            <div className="flex flex-wrap items-baseline gap-2.5">
              <p className="font-display text-lg font-bold text-[var(--accent)] tabular-nums">
                {budget.perPersonVnd !== null
                  ? `${budget.hasRange ? 'Khoảng ' : ''}${formatVnd(budget.perPersonVnd, {
                      roundToThousand: true,
                    })}/người`
                  : 'Chưa ghi giá'}
              </p>
              {budget.groupTotalVnd !== null && trip.partySize > 1 && (
                <span className="text-xs text-[var(--muted)] tabular-nums">
                  (Tổng cả nhóm:{' '}
                  {formatVnd(budget.groupTotalVnd, { roundToThousand: true })})
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {COST_CATEGORIES.map((cat) => {
              const amount = budget.byCategoryPerPerson[cat.id];
              if (!amount) return null;
              return (
                <span
                  key={cat.id}
                  className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[11px] tabular-nums"
                >
                  {cat.label}: <strong>{formatVnd(amount, { roundToThousand: true })}</strong>
                </span>
              );
            })}
            {flatStops.length > 0 && (
              <button
                type="button"
                onClick={() => setShowFlatMap((v) => !v)}
                className="rounded-full border border-[var(--primary)]/50 bg-[var(--primary)]/15 px-3 py-1 text-xs font-semibold text-[var(--primary)]"
              >
                🗺️ Bản đồ phẳng ({flatStops.length})
              </button>
            )}
          </div>
        </div>

        {budget.staleCount > 0 && (
          <p className="mt-2 text-[11px] text-amber-400">
            Lưu ý: Gồm {budget.staleCount} khoản chi có ngày ghi cách đây hơn 12 tháng.
          </p>
        )}
      </div>

      {/* Bản đồ phẳng: danh sách điểm dừng theo thứ tự có nút Mở bản đồ */}
      {showFlatMap && flatStops.length > 0 && (
        <div className="glass-card space-y-2 p-4">
          <h2 className="font-display text-sm font-bold">
            Danh sách địa điểm theo thứ tự ({flatStops.length} điểm)
          </h2>
          <div className="divide-y divide-[var(--border)]">
            {flatStops.map((s, idx) => (
              <div key={s.stopId} className="flex items-center justify-between gap-3 py-2 text-xs">
                <div className="min-w-0">
                  <p className="truncate font-semibold">
                    {idx + 1}. [N{s.dayIndex}] {s.name}
                  </p>
                  {s.addressText && (
                    <p className="truncate text-[11px] text-[var(--muted)]">{s.addressText}</p>
                  )}
                </div>
                <a
                  href={s.mapUrl}
                  target="_blank"
                  rel="noopener noreferrer nofollow ugc"
                  className="shrink-0 rounded-lg border border-[var(--primary)]/50 px-2.5 py-1 text-[11px] font-semibold text-[var(--primary)] hover:bg-[var(--primary)]/10"
                >
                  Mở bản đồ ↗
                </a>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Timeline từng ngày */}
      <div className="space-y-4">
        {trip.days.map((day) => {
          const isCollapsed = collapsedDays.has(day.id);
          return (
            <section key={day.id} className="glass-card overflow-hidden">
              <button
                type="button"
                onClick={() => toggleDay(day.id)}
                className="flex w-full items-center justify-between gap-3 border-b border-[var(--border)]/60 px-5 py-4 text-left hover:bg-[var(--surface-solid)]/40"
              >
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--primary)]">
                    Ngày {day.dayIndex} · {day.stops.length} điểm dừng
                  </span>
                  <h2 className="font-display text-base font-bold">
                    {day.title || `Ngày ${day.dayIndex}`}
                  </h2>
                  {day.note && <p className="mt-0.5 text-xs text-[var(--muted)]">{day.note}</p>}
                </div>
                <span className="text-xs text-[var(--muted)]">
                  {isCollapsed ? 'Mở rộng ▾' : 'Thu gọn ▴'}
                </span>
              </button>

              {!isCollapsed && (
                <div className="space-y-4 p-4 sm:p-5">
                  {day.stops.length === 0 ? (
                    <p className="text-xs text-[var(--muted)]">Chưa có điểm dừng nào trong ngày này.</p>
                  ) : (
                    day.stops.map((stop) => {
                      const kindInfo =
                        STOP_KINDS.find((k) => k.id === stop.kind) ?? STOP_KINDS[STOP_KINDS.length - 1];
                      const place = stop.place;
                      const safeMapUrl = place
                        ? place.mapUrl ||
                          buildPlaceSearchMapsUrl(
                            place.name,
                            place.addressText || place.province || trip.province
                          )
                        : null;

                      return (
                        <div
                          key={stop.id}
                          className="rounded-2xl border border-[var(--border)] bg-[var(--surface-solid)]/80 p-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="rounded-full bg-[var(--bg)] px-2.5 py-0.5 font-semibold">
                                  {kindInfo.icon} {kindInfo.label}
                                </span>
                                {stop.startTime && (
                                  <span className="font-bold text-[var(--primary)] tabular-nums">
                                    {stop.startTime}
                                  </span>
                                )}
                                {stop.durationMin && (
                                  <span className="text-[var(--muted)] tabular-nums">
                                    ({stop.durationMin} phút)
                                  </span>
                                )}
                                {stop.rating && (
                                  <span className="text-amber-400">
                                    {'★'.repeat(stop.rating)}
                                  </span>
                                )}
                              </div>

                              <h3 className="font-display text-base font-bold">
                                {place?.name || `Điểm dừng #${stop.position + 1}`}
                              </h3>

                              {place?.addressText && (
                                <p className="text-xs text-[var(--muted)]">{place.addressText}</p>
                              )}
                            </div>

                            {safeMapUrl && (
                              <a
                                href={safeMapUrl}
                                target="_blank"
                                rel="noopener noreferrer nofollow ugc"
                                className="rounded-xl border border-[var(--primary)]/50 bg-[var(--primary)]/10 px-3 py-1.5 text-xs font-semibold text-[var(--primary)] hover:bg-[var(--primary)]/20"
                              >
                                Mở bản đồ ↗
                              </a>
                            )}
                          </div>

                          {stop.note && (
                            <p className="mt-2 whitespace-pre-line text-sm text-[var(--text)]/90">
                              {stop.note}
                            </p>
                          )}

                          {stop.costs.length > 0 && (
                            <div className="mt-3 flex flex-wrap gap-2">
                              {stop.costs.map((c) => {
                                const stale =
                                  Date.now() - Date.parse(`${c.priceDate}T00:00:00Z`) >
                                  365 * 24 * 60 * 60 * 1000;
                                return (
                                  <span
                                    key={c.id}
                                    className={`inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-xs ${
                                      stale ? 'opacity-65' : ''
                                    }`}
                                  >
                                    <span>{c.label}:</span>
                                    <strong className="text-[var(--accent)] tabular-nums">
                                      {formatCostLine(c.amountVnd, c.amountMaxVnd, c.unit)}
                                    </strong>
                                    <span className="text-[10px] text-[var(--muted)]">
                                      ({c.priceDate})
                                    </span>
                                  </span>
                                );
                              })}
                            </div>
                          )}

                          {stop.media.length > 0 && (
                            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                              {stop.media.map((m) => (
                                <button
                                  key={m.id}
                                  type="button"
                                  onClick={() => setLightboxUrl(m.url)}
                                  className="group relative overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg)] text-left"
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={m.url}
                                    alt={m.caption || place?.name || trip.title}
                                    width={m.width}
                                    height={m.height}
                                    loading="lazy"
                                    className="aspect-square w-full object-cover transition group-hover:scale-105"
                                  />
                                  {m.kind !== 'photo' && (
                                    <span className="absolute left-1.5 top-1.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                      {m.kind === 'menu' ? 'Thực đơn' : 'Hóa đơn'}
                                    </span>
                                  )}
                                  {m.caption && (
                                    <span className="block truncate px-2 py-1 text-[11px] text-[var(--muted)]">
                                      {m.caption}
                                    </span>
                                  )}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Lightbox xem ảnh */}
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightboxUrl}
            alt="Ảnh lịch trình"
            className="max-h-[90vh] max-w-[92vw] rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}

      {/* Modal báo cáo */}
      {reportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSubmitReport}
            className="w-full max-w-md space-y-4 rounded-3xl border border-[var(--border)] bg-[var(--surface-solid)] p-6 shadow-2xl"
          >
            <h3 className="font-display text-lg font-bold">Báo cáo lịch trình</h3>
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[var(--muted)]">Lý do</label>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs"
              >
                {REPORT_REASONS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[var(--muted)]">
                Chi tiết thêm (tùy chọn)
              </label>
              <textarea
                rows={3}
                value={reportDetail}
                onChange={(e) => setReportDetail(e.target.value)}
                maxLength={500}
                placeholder="Mô tả rõ điểm sai hoặc vấn đề..."
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="rounded-xl border border-[var(--border)] px-4 py-2 text-xs font-semibold"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={submittingReport}
                className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-bold text-[var(--accent-fg)] disabled:opacity-60"
              >
                {submittingReport ? 'Đang gửi...' : 'Gửi báo cáo'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
