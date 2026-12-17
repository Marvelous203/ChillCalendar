'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useToast } from '@/components/Toast';
import {
  COST_CATEGORIES,
  computeTripBudget,
  formatVnd,
  type CostCategory,
  type CostUnit,
} from '@/lib/money';
import {
  STOP_KINDS,
  TRIP_TAG_PRESETS,
  type StopKind,
  type TripFullDetail,
  type TripMediaKind,
  type TripMediaRecord,
  type TripPlaceRecord,
} from '@/lib/trip-types';
import { parseSafeMapsCoords, validateTripMapUrl } from '@/lib/trip-utils';

interface DraftCost {
  id: string;
  label: string;
  category: CostCategory;
  amountVnd: number | null;
  amountMaxVnd: number | null;
  unit: CostUnit;
  priceDate: string;
}

interface DraftPlace {
  id?: string;
  name: string;
  addressText: string;
  province: string;
  mapUrl: string;
  lat: number | null;
  lng: number | null;
}

interface DraftMedia {
  id: string;
  url: string;
  width: number;
  height: number;
  kind: TripMediaKind;
  caption: string;
}

interface DraftStop {
  id: string;
  kind: StopKind;
  startTime: string;
  durationMin: string;
  rating: number | null;
  note: string;
  place: DraftPlace;
  costs: DraftCost[];
  media: DraftMedia[];
}

interface DraftDay {
  id: string;
  title: string;
  note: string;
  stops: DraftStop[];
}

function defaultCategoryForKind(kind: StopKind): CostCategory {
  if (kind === 'food') return 'food';
  if (kind === 'stay') return 'stay';
  if (kind === 'transport') return 'transport';
  if (kind === 'sight') return 'ticket';
  if (kind === 'shopping') return 'shopping';
  return 'other';
}

function mapDetailToDraft(trip: TripFullDetail): {
  title: string;
  summary: string;
  destination: string;
  province: string;
  partySize: number;
  travelMonth: string;
  tags: string[];
  coverMediaId: string | null;
  isSponsored: boolean;
  days: DraftDay[];
} {
  return {
    title: trip.title,
    summary: trip.summary,
    destination: trip.destination,
    province: trip.province,
    partySize: trip.partySize,
    travelMonth: trip.travelMonth ? String(trip.travelMonth) : '',
    tags: trip.tags,
    coverMediaId: trip.coverMediaId,
    isSponsored: trip.isSponsored,
    days: trip.days.map((d) => ({
      id: d.id,
      title: d.title,
      note: d.note,
      stops: d.stops.map((s) => ({
        id: s.id,
        kind: s.kind,
        startTime: s.startTime ?? '',
        durationMin: s.durationMin !== null ? String(s.durationMin) : '',
        rating: s.rating,
        note: s.note,
        place: s.place
          ? {
              id: s.place.id,
              name: s.place.name,
              addressText: s.place.addressText,
              province: s.place.province,
              mapUrl: s.place.mapUrl,
              lat: s.place.lat,
              lng: s.place.lng,
            }
          : {
              name: '',
              addressText: '',
              province: trip.province,
              mapUrl: '',
              lat: null,
              lng: null,
            },
        costs: s.costs.map((c) => ({
          id: c.id,
          label: c.label,
          category: c.category,
          amountVnd: c.amountVnd,
          amountMaxVnd: c.amountMaxVnd,
          unit: c.unit,
          priceDate: c.priceDate,
        })),
        media: s.media.map((m) => ({
          id: m.id,
          url: m.url,
          width: m.width,
          height: m.height,
          kind: m.kind,
          caption: m.caption,
        })),
      })),
    })),
  };
}

export function TripComposerClient({ initialTrip }: { initialTrip: TripFullDetail }) {
  const router = useRouter();
  const { toast } = useToast();

  const initialState = useMemo(() => mapDetailToDraft(initialTrip), [initialTrip]);

  const [version, setVersion] = useState(initialTrip.version);
  const [status, setStatus] = useState(initialTrip.status);
  const [slug, setSlug] = useState(initialTrip.slug);

  const [title, setTitle] = useState(initialState.title);
  const [summary, setSummary] = useState(initialState.summary);
  const [destination, setDestination] = useState(initialState.destination);
  const [province, setProvince] = useState(initialState.province);
  const [partySize, setPartySize] = useState(initialState.partySize);
  const [travelMonth, setTravelMonth] = useState(initialState.travelMonth);
  const [tags, setTags] = useState<string[]>(initialState.tags);
  const [customTag, setCustomTag] = useState('');
  const [coverMediaId, setCoverMediaId] = useState<string | null>(initialState.coverMediaId);
  const [isSponsored, setIsSponsored] = useState(initialState.isSponsored);
  const [days, setDays] = useState<DraftDay[]>(initialState.days);

  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [conflictTrip, setConflictTrip] = useState<TripFullDetail | null>(null);

  const [acceptConsent, setAcceptConsent] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [uploadingStopId, setUploadingStopId] = useState<string | null>(null);

  // Gợi ý địa điểm có sẵn từ trip_places
  const [placeSuggestions, setPlaceSuggestions] = useState<{
    stopId: string;
    items: TripPlaceRecord[];
  } | null>(null);

  const budgetPreview = useMemo(() => {
    const items = days.flatMap((d) =>
      d.stops.flatMap((s) =>
        s.costs.map((c) => ({
          amountVnd: c.amountVnd,
          amountMaxVnd: c.amountMaxVnd,
          unit: c.unit,
          category: c.category,
          priceDate: c.priceDate,
        }))
      )
    );
    return computeTripBudget(items, partySize);
  }, [days, partySize]);

  const payloadSnapshot = useMemo(
    () => ({
      version,
      title: title.trim(),
      summary: summary.trim(),
      destination: destination.trim(),
      province: province.trim(),
      partySize,
      travelMonth: travelMonth ? Number(travelMonth) : null,
      tags,
      coverMediaId,
      isSponsored,
      days: days.map((d, dIdx) => ({
        id: d.id,
        dayIndex: dIdx + 1,
        title: d.title.trim() || `Ngày ${dIdx + 1}`,
        note: d.note.trim(),
        stops: d.stops.map((s, sIdx) => ({
          id: s.id,
          position: sIdx,
          kind: s.kind,
          startTime: s.startTime.trim() || null,
          durationMin: s.durationMin ? Number(s.durationMin) : null,
          note: s.note.trim(),
          rating: s.rating,
          place: s.place.name.trim()
            ? {
                ...(s.place.id ? { id: s.place.id } : {}),
                name: s.place.name.trim(),
                addressText: s.place.addressText.trim(),
                province: s.place.province.trim() || province.trim(),
                mapUrl: s.place.mapUrl.trim(),
                lat: s.place.lat,
                lng: s.place.lng,
              }
            : null,
          costs: s.costs
            .filter((c) => c.label.trim().length > 0)
            .map((c) => ({
              id: c.id,
              label: c.label.trim(),
              category: c.category,
              amountVnd: c.amountVnd,
              amountMaxVnd: c.amountMaxVnd,
              unit: c.unit,
              priceDate: c.priceDate,
            })),
          media: s.media.map((m, mIdx) => ({
            id: m.id,
            kind: m.kind,
            caption: m.caption.trim(),
            position: mIdx,
          })),
        })),
      })),
    }),
    [version, title, summary, destination, province, partySize, travelMonth, tags, coverMediaId, isSponsored, days]
  );

  const isFirstMount = useRef(true);

  const saveContent = useCallback(
    async (overrideVersion?: number): Promise<boolean> => {
      if (title.trim().length < 5) {
        setSaveError('Tiêu đề cần ít nhất 5 ký tự để lưu');
        return false;
      }

      setSaving(true);
      setSaveError(null);
      try {
        const body =
          typeof overrideVersion === 'number'
            ? { ...payloadSnapshot, version: overrideVersion }
            : payloadSnapshot;

        const res = await fetch(`/api/trips/${initialTrip.id}/content`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const data = (await res.json()) as {
          trip?: TripFullDetail;
          latest?: TripFullDetail;
          message?: string;
        };

        if (res.status === 409 && data.latest) {
          setConflictTrip(data.latest);
          setSaveError('Bản trên máy chủ đã thay đổi, vui lòng chọn bản muốn giữ');
          return false;
        }
        if (!res.ok || !data.trip) {
          setSaveError(data.message ?? 'Chưa lưu được thay đổi');
          return false;
        }

        setVersion(data.trip.version);
        setSlug(data.trip.slug);
        setStatus(data.trip.status);
        setConflictTrip(null);
        setDirty(false);
        setLastSavedAt(
          new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
        );
        return true;
      } catch {
        setSaveError('Lỗi kết nối khi lưu');
        return false;
      } finally {
        setSaving(false);
      }
    },
    [initialTrip.id, payloadSnapshot, title]
  );

  // Tự lưu nháp sau ~1.8 giây ngừng gõ
  useEffect(() => {
    if (isFirstMount.current) {
      isFirstMount.current = false;
      return;
    }
    if (!dirty || conflictTrip) return;
    const t = setTimeout(() => {
      void saveContent();
    }, 1800);
    return () => clearTimeout(t);
  }, [dirty, conflictTrip, saveContent]);

  function markDirty() {
    setDirty(true);
  }

  function applyServerVersion(latest: TripFullDetail) {
    const mapped = mapDetailToDraft(latest);
    setVersion(latest.version);
    setStatus(latest.status);
    setSlug(latest.slug);
    setTitle(mapped.title);
    setSummary(mapped.summary);
    setDestination(mapped.destination);
    setProvince(mapped.province);
    setPartySize(mapped.partySize);
    setTravelMonth(mapped.travelMonth);
    setTags(mapped.tags);
    setCoverMediaId(mapped.coverMediaId);
    setIsSponsored(mapped.isSponsored);
    setDays(mapped.days);
    setConflictTrip(null);
    setDirty(false);
    setSaveError(null);
  }

  function updateDay(dayId: string, updater: (d: DraftDay) => DraftDay) {
    setDays((prev) => prev.map((d) => (d.id === dayId ? updater(d) : d)));
    markDirty();
  }

  function addDay() {
    if (days.length >= 30) {
      toast('Tối đa 30 ngày', 'error');
      return;
    }
    setDays((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        title: `Ngày ${prev.length + 1}`,
        note: '',
        stops: [],
      },
    ]);
    markDirty();
  }

  function addStop(dayId: string) {
    updateDay(dayId, (d) => ({
      ...d,
      stops: [
        ...d.stops,
        {
          id: crypto.randomUUID(),
          kind: 'food',
          startTime: '',
          durationMin: '',
          rating: null,
          note: '',
          place: {
            name: '',
            addressText: '',
            province,
            mapUrl: '',
            lat: null,
            lng: null,
          },
          costs: [],
          media: [],
        },
      ],
    }));
  }

  function moveStop(dayId: string, index: number, delta: -1 | 1) {
    updateDay(dayId, (d) => {
      const target = index + delta;
      if (target < 0 || target >= d.stops.length) return d;
      const copy = [...d.stops];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return { ...d, stops: copy };
    });
  }

  async function queryPlaceSuggest(stopId: string, q: string) {
    if (q.trim().length < 2) {
      setPlaceSuggestions(null);
      return;
    }
    try {
      const params = new URLSearchParams({ q: q.trim() });
      if (province.trim()) params.set('province', province.trim());
      const res = await fetch(`/api/places/suggest?${params.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as { places: TripPlaceRecord[] };
      setPlaceSuggestions({ stopId, items: data.places });
    } catch {
      // bỏ qua gợi ý khi lỗi mạng
    }
  }

  async function handleUploadStopPhoto(dayId: string, stopId: string, files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploadingStopId(stopId);
    try {
      for (const file of Array.from(files).slice(0, 4)) {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('clientId', crypto.randomUUID());
        fd.append('tripId', initialTrip.id);
        fd.append('kind', 'photo');

        const res = await fetch('/api/trips/upload', { method: 'POST', body: fd });
        const data = (await res.json()) as { media?: TripMediaRecord; message?: string };
        if (!res.ok || !data.media) {
          toast(data.message ?? 'Tải ảnh thất bại', 'error');
          continue;
        }
        const uploaded = data.media;
        updateDay(dayId, (d) => ({
          ...d,
          stops: d.stops.map((s) =>
            s.id !== stopId
              ? s
              : {
                  ...s,
                  media: [
                    ...s.media,
                    {
                      id: uploaded.id,
                      url: uploaded.url,
                      width: uploaded.width,
                      height: uploaded.height,
                      kind: uploaded.kind,
                      caption: uploaded.caption,
                    },
                  ].slice(0, 10),
                }
          ),
        }));
        if (!coverMediaId) {
          setCoverMediaId(uploaded.id);
        }
      }
      toast('Đã tải ảnh lên (đã xóa EXIF GPS an toàn)', 'success');
    } finally {
      setUploadingStopId(null);
    }
  }

  async function handlePublish() {
    if (!acceptConsent) {
      toast('Vui lòng tick đồng ý điều khoản dữ liệu cá nhân trước khi đăng', 'error');
      return;
    }
    const saved = await saveContent();
    if (!saved) return;

    setPublishing(true);
    try {
      const res = await fetch(`/api/trips/${initialTrip.id}/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ acceptPrivacyConsent: true }),
      });
      const data = (await res.json()) as { trip?: TripFullDetail; message?: string };
      if (!res.ok || !data.trip) {
        toast(data.message ?? 'Chưa đủ điều kiện đăng bài', 'error');
        return;
      }
      toast('Đã đăng lịch trình lên diễn đàn!', 'success');
      router.push(`/trips/${data.trip.slug}`);
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Thanh trạng thái trên cùng */}
      <div className="glass-card sticky top-16 z-20 flex flex-wrap items-center justify-between gap-3 p-4 shadow-lg">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Link
            href={status === 'published' ? `/trips/${slug}` : '/trips'}
            className="rounded-full border border-[var(--border)] px-3 py-1.5 text-[var(--muted)] hover:text-[var(--text)]"
          >
            ← Quay lại
          </Link>
          <span className="font-semibold">
            {saving
              ? 'Đang tự lưu nháp...'
              : saveError
                ? saveError
                : dirty
                  ? 'Có thay đổi chưa lưu'
                  : lastSavedAt
                    ? `Đã lưu nháp lúc ${lastSavedAt}`
                    : 'Sẵn sàng soạn'}
          </span>
          <span className="rounded-full border border-[var(--border)] px-2.5 py-0.5 text-[11px] text-[var(--muted)] tabular-nums">
            {budgetPreview.perPersonVnd !== null
              ? `${formatVnd(budgetPreview.perPersonVnd, { roundToThousand: true })}/người`
              : 'Chưa ghi giá'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void saveContent()}
            disabled={saving}
            className="rounded-xl border border-[var(--border)] bg-[var(--surface-solid)] px-3.5 py-2 text-xs font-semibold hover:border-[var(--primary)] disabled:opacity-50"
          >
            Lưu nháp (v{version})
          </button>
          <button
            type="button"
            onClick={handlePublish}
            disabled={publishing || saving}
            className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-bold text-[var(--accent-fg)] transition hover:opacity-95 disabled:opacity-60"
          >
            {publishing
              ? 'Đang đăng...'
              : status === 'published'
                ? 'Cập nhật bài đăng'
                : 'Đăng lên diễn đàn'}
          </button>
        </div>
      </div>

      {/* Cảnh báo xung đột phiên bản 409 */}
      {conflictTrip && (
        <div className="rounded-2xl border border-amber-400/60 bg-amber-500/15 p-4 text-xs">
          <p className="font-bold text-amber-200">
            Phát hiện bản lưu mới hơn (version {conflictTrip.version}) trên máy chủ!
          </p>
          <p className="mt-1 text-amber-100/80">
            Có thể bạn đang mở bài này ở tab khác. Hãy chọn giữ bản trên máy chủ hoặc ghi đè bằng bản hiện tại.
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => applyServerVersion(conflictTrip)}
              className="rounded-lg bg-amber-400 px-3 py-1.5 font-bold text-black"
            >
              Tải bản mới từ máy chủ
            </button>
            <button
              type="button"
              onClick={() => void saveContent(conflictTrip.version)}
              className="rounded-lg border border-amber-300/60 px-3 py-1.5 font-semibold text-amber-100"
            >
              Ghi đè bằng bản của tôi
            </button>
          </div>
        </div>
      )}

      {/* Thông tin tổng quan */}
      <div className="glass-card space-y-4 p-5">
        <h1 className="font-display text-lg font-bold">Thông tin chuyến đi</h1>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1 sm:col-span-2">
            <label className="block text-xs font-semibold">Tiêu đề * (5–120 ký tự)</label>
            <input
              type="text"
              value={title}
              maxLength={120}
              onChange={(e) => {
                setTitle(e.target.value);
                markDirty();
              }}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-solid)] px-3.5 py-2 text-sm outline-none focus:border-[var(--primary)]"
            />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <label className="block text-xs font-semibold">Tóm tắt ngắn (tối đa 500 ký tự)</label>
            <textarea
              rows={2}
              value={summary}
              maxLength={500}
              onChange={(e) => {
                setSummary(e.target.value);
                markDirty();
              }}
              placeholder="Điểm nhấn, phương tiện, lưu ý thời tiết..."
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-solid)] px-3.5 py-2 text-sm outline-none focus:border-[var(--primary)]"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold">Điểm đến chính *</label>
            <input
              type="text"
              value={destination}
              maxLength={80}
              onChange={(e) => {
                setDestination(e.target.value);
                markDirty();
              }}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-solid)] px-3 py-2 text-xs outline-none focus:border-[var(--primary)]"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold">Tỉnh / Thành phố *</label>
            <input
              type="text"
              value={province}
              maxLength={60}
              onChange={(e) => {
                setProvince(e.target.value);
                markDirty();
              }}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-solid)] px-3 py-2 text-xs outline-none focus:border-[var(--primary)]"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold">Số người trong nhóm (chia tiền nhóm)</label>
            <input
              type="number"
              min={1}
              max={50}
              value={partySize}
              onChange={(e) => {
                setPartySize(Math.max(1, Math.min(50, Number(e.target.value) || 1)));
                markDirty();
              }}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-solid)] px-3 py-2 text-xs outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold">Tháng đi (tùy chọn)</label>
            <select
              value={travelMonth}
              onChange={(e) => {
                setTravelMonth(e.target.value);
                markDirty();
              }}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-solid)] px-3 py-2 text-xs outline-none"
            >
              <option value="">-- Không ghi --</option>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  Tháng {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-semibold">Thẻ phân loại ({tags.length}/8)</label>
          <div className="flex flex-wrap gap-1.5">
            {TRIP_TAG_PRESETS.map((t) => {
              const active = tags.includes(t);
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    if (active) setTags((p) => p.filter((x) => x !== t));
                    else if (tags.length < 8) setTags((p) => [...p, t]);
                    markDirty();
                  }}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                    active
                      ? 'border-[var(--primary)] bg-[var(--primary)]/20 text-[var(--primary)]'
                      : 'border-[var(--border)] text-[var(--muted)]'
                  }`}
                >
                  #{t}
                </button>
              );
            })}
            <div className="flex items-center gap-1">
              <input
                type="text"
                value={customTag}
                maxLength={24}
                onChange={(e) => setCustomTag(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const v = customTag.trim();
                    if (v && !tags.includes(v) && tags.length < 8) {
                      setTags((p) => [...p, v]);
                      setCustomTag('');
                      markDirty();
                    }
                  }
                }}
                placeholder="+ thêm thẻ..."
                className="w-28 rounded-full border border-[var(--border)] bg-[var(--surface-solid)] px-2.5 py-1 text-[11px] outline-none"
              />
            </div>
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={isSponsored}
            onChange={(e) => {
              setIsSponsored(e.target.checked);
              markDirty();
            }}
            className="h-4 w-4 rounded accent-[var(--accent)]"
          />
          <span>
            <strong>Hợp tác quảng cáo</strong> (bắt buộc tick nếu quán/tour có tài trợ hoặc tặng miễn phí)
          </span>
        </label>
      </div>

      {/* Các ngày & Điểm dừng */}
      <div className="space-y-4">
        {days.map((day, dayIdx) => (
          <section key={day.id} className="glass-card space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <span className="rounded-full bg-[var(--primary)]/15 px-3 py-1 text-xs font-bold text-[var(--primary)]">
                  Ngày {dayIdx + 1}
                </span>
                <input
                  type="text"
                  value={day.title}
                  maxLength={120}
                  onChange={(e) =>
                    updateDay(day.id, (d) => ({ ...d, title: e.target.value }))
                  }
                  placeholder={`Tiêu đề Ngày ${dayIdx + 1}`}
                  className="min-w-[200px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-solid)] px-3 py-1.5 text-sm font-semibold outline-none focus:border-[var(--primary)]"
                />
              </div>
              {days.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setDays((prev) => prev.filter((x) => x.id !== day.id));
                    markDirty();
                  }}
                  className="rounded-lg border border-rose-500/40 px-2.5 py-1 text-xs text-rose-400"
                >
                  Xóa ngày
                </button>
              )}
            </div>

            <div className="space-y-3">
              {day.stops.map((stop, stopIdx) => {
                const mapValid =
                  !stop.place.mapUrl.trim() || validateTripMapUrl(stop.place.mapUrl) !== null;
                return (
                  <div
                    key={stop.id}
                    className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-solid)]/80 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-[var(--muted)]">
                          #{stopIdx + 1}
                        </span>
                        <select
                          value={stop.kind}
                          onChange={(e) =>
                            updateDay(day.id, (d) => ({
                              ...d,
                              stops: d.stops.map((s) =>
                                s.id === stop.id ? { ...s, kind: e.target.value as StopKind } : s
                              ),
                            }))
                          }
                          className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-xs font-semibold"
                        >
                          {STOP_KINDS.map((k) => (
                            <option key={k.id} value={k.id}>
                              {k.icon} {k.label}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={stop.startTime}
                          placeholder="08:30"
                          maxLength={5}
                          onChange={(e) =>
                            updateDay(day.id, (d) => ({
                              ...d,
                              stops: d.stops.map((s) =>
                                s.id === stop.id ? { ...s, startTime: e.target.value } : s
                              ),
                            }))
                          }
                          className="w-20 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-xs tabular-nums"
                        />
                        <input
                          type="number"
                          min={5}
                          max={1440}
                          value={stop.durationMin}
                          placeholder="Phút"
                          onChange={(e) =>
                            updateDay(day.id, (d) => ({
                              ...d,
                              stops: d.stops.map((s) =>
                                s.id === stop.id ? { ...s, durationMin: e.target.value } : s
                              ),
                            }))
                          }
                          className="w-20 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-xs tabular-nums"
                        />
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveStop(day.id, stopIdx, -1)}
                          disabled={stopIdx === 0}
                          className="rounded-lg border border-[var(--border)] px-2 py-1 text-xs disabled:opacity-35"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          onClick={() => moveStop(day.id, stopIdx, 1)}
                          disabled={stopIdx === day.stops.length - 1}
                          className="rounded-lg border border-[var(--border)] px-2 py-1 text-xs disabled:opacity-35"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateDay(day.id, (d) => ({
                              ...d,
                              stops: d.stops.filter((s) => s.id !== stop.id),
                            }))
                          }
                          className="rounded-lg border border-rose-500/40 px-2 py-1 text-xs text-rose-400"
                        >
                          ✕
                        </button>
                      </div>
                    </div>

                    {/* Địa điểm & Google Maps */}
                    <div className="relative grid gap-2 sm:grid-cols-2">
                      <div className="relative">
                        <input
                          type="text"
                          value={stop.place.name}
                          maxLength={120}
                          placeholder="Tên quán / địa điểm (gõ để gợi ý quán đã có)..."
                          onChange={(e) => {
                            const val = e.target.value;
                            updateDay(day.id, (d) => ({
                              ...d,
                              stops: d.stops.map((s) =>
                                s.id === stop.id
                                  ? { ...s, place: { ...s.place, id: undefined, name: val } }
                                  : s
                              ),
                            }));
                            void queryPlaceSuggest(stop.id, val);
                          }}
                          className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs outline-none focus:border-[var(--primary)]"
                        />
                        {placeSuggestions &&
                          placeSuggestions.stopId === stop.id &&
                          placeSuggestions.items.length > 0 && (
                            <div className="absolute left-0 right-0 top-9 z-30 max-h-44 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface-solid)] p-1 shadow-xl">
                              {placeSuggestions.items.map((p) => (
                                <button
                                  key={p.id}
                                  type="button"
                                  onClick={() => {
                                    updateDay(day.id, (d) => ({
                                      ...d,
                                      stops: d.stops.map((s) =>
                                        s.id === stop.id
                                          ? {
                                              ...s,
                                              place: {
                                                id: p.id,
                                                name: p.name,
                                                addressText: p.addressText,
                                                province: p.province,
                                                mapUrl: p.mapUrl,
                                                lat: p.lat,
                                                lng: p.lng,
                                              },
                                            }
                                          : s
                                      ),
                                    }));
                                    setPlaceSuggestions(null);
                                  }}
                                  className="block w-full rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--primary)]/15"
                                >
                                  <strong>{p.name}</strong>
                                  {p.addressText && (
                                    <span className="block truncate text-[10px] text-[var(--muted)]">
                                      {p.addressText}
                                    </span>
                                  )}
                                </button>
                              ))}
                            </div>
                          )}
                      </div>

                      <input
                        type="text"
                        value={stop.place.addressText}
                        maxLength={200}
                        placeholder="Địa chỉ (số nhà, đường, phường - không đăng nhà riêng)"
                        onChange={(e) => {
                          const val = e.target.value;
                          updateDay(day.id, (d) => ({
                            ...d,
                            stops: d.stops.map((s) =>
                              s.id === stop.id
                                ? { ...s, place: { ...s.place, addressText: val } }
                                : s
                            ),
                          }));
                        }}
                        className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs outline-none"
                      />

                      <div className="sm:col-span-2">
                        <input
                          type="url"
                          value={stop.place.mapUrl}
                          maxLength={500}
                          placeholder="Dán link Google Maps (https://maps.app.goo.gl/... hoặc https://www.google.com/maps/...)"
                          onChange={(e) => {
                            const val = e.target.value;
                            const coords = parseSafeMapsCoords(val);
                            updateDay(day.id, (d) => ({
                              ...d,
                              stops: d.stops.map((s) =>
                                s.id === stop.id
                                  ? {
                                      ...s,
                                      place: {
                                        ...s.place,
                                        mapUrl: val,
                                        lat: coords?.lat ?? s.place.lat,
                                        lng: coords?.lng ?? s.place.lng,
                                      },
                                    }
                                  : s
                              ),
                            }));
                          }}
                          className={`w-full rounded-xl border bg-[var(--bg)] px-3 py-2 text-xs outline-none ${
                            mapValid ? 'border-[var(--border)]' : 'border-rose-500'
                          }`}
                        />
                        {!mapValid && (
                          <p className="mt-1 text-[11px] text-rose-400">
                            Chỉ nhận link Google Maps HTTPS hợp lệ (không nhận rút gọn lạ hay chứa mật khẩu).
                          </p>
                        )}
                      </div>
                    </div>

                    <textarea
                      rows={2}
                      value={stop.note}
                      maxLength={1000}
                      placeholder="Review món ngon, góc chụp, kinh nghiệm cần tránh..."
                      onChange={(e) => {
                        const val = e.target.value;
                        updateDay(day.id, (d) => ({
                          ...d,
                          stops: d.stops.map((s) =>
                            s.id === stop.id ? { ...s, note: val } : s
                          ),
                        }));
                      }}
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs outline-none"
                    />

                    {/* Chi phí điểm dừng */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-[var(--muted)]">
                          Chi phí (VND nguyên · để trống = Chưa ghi giá, nhập 0 = Miễn phí)
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateDay(day.id, (d) => ({
                              ...d,
                              stops: d.stops.map((s) =>
                                s.id !== stop.id
                                  ? s
                                  : {
                                      ...s,
                                      costs: [
                                        ...s.costs,
                                        {
                                          id: crypto.randomUUID(),
                                          label: 'Chi phí',
                                          category: defaultCategoryForKind(stop.kind),
                                          amountVnd: null,
                                          amountMaxVnd: null,
                                          unit: 'per_person',
                                          priceDate: new Date().toISOString().slice(0, 10),
                                        },
                                      ],
                                    }
                              ),
                            }))
                          }
                          className="rounded-lg border border-[var(--border)] px-2.5 py-1 text-[11px] font-semibold hover:border-[var(--primary)]"
                        >
                          + Khoản chi
                        </button>
                      </div>

                      {stop.costs.map((cost) => (
                        <div key={cost.id} className="grid gap-1.5 sm:grid-cols-6">
                          <input
                            type="text"
                            value={cost.label}
                            maxLength={100}
                            placeholder="Tên khoản (vd: Bún bò)"
                            onChange={(e) => {
                              const val = e.target.value;
                              updateDay(day.id, (d) => ({
                                ...d,
                                stops: d.stops.map((s) =>
                                  s.id !== stop.id
                                    ? s
                                    : {
                                        ...s,
                                        costs: s.costs.map((c) =>
                                          c.id === cost.id ? { ...c, label: val } : c
                                        ),
                                      }
                                ),
                              }));
                            }}
                            className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-xs sm:col-span-2"
                          />
                          <input
                            type="number"
                            min={0}
                            max={1000000000}
                            value={cost.amountVnd === null ? '' : cost.amountVnd}
                            placeholder="Giá VND (trống=chưa ghi)"
                            onChange={(e) => {
                              const raw = e.target.value;
                              const val = raw === '' ? null : Math.max(0, Math.trunc(Number(raw)));
                              updateDay(day.id, (d) => ({
                                ...d,
                                stops: d.stops.map((s) =>
                                  s.id !== stop.id
                                    ? s
                                    : {
                                        ...s,
                                        costs: s.costs.map((c) =>
                                          c.id === cost.id ? { ...c, amountVnd: val } : c
                                        ),
                                      }
                                ),
                              }));
                            }}
                            className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-xs tabular-nums"
                          />
                          <select
                            value={cost.unit}
                            onChange={(e) => {
                              const val = e.target.value as CostUnit;
                              updateDay(day.id, (d) => ({
                                ...d,
                                stops: d.stops.map((s) =>
                                  s.id !== stop.id
                                    ? s
                                    : {
                                        ...s,
                                        costs: s.costs.map((c) =>
                                          c.id === cost.id ? { ...c, unit: val } : c
                                        ),
                                      }
                                ),
                              }));
                            }}
                            className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-xs"
                          >
                            <option value="per_person">/ người</option>
                            <option value="per_group">/ cả nhóm</option>
                          </select>
                          <select
                            value={cost.category}
                            onChange={(e) => {
                              const val = e.target.value as CostCategory;
                              updateDay(day.id, (d) => ({
                                ...d,
                                stops: d.stops.map((s) =>
                                  s.id !== stop.id
                                    ? s
                                    : {
                                        ...s,
                                        costs: s.costs.map((c) =>
                                          c.id === cost.id ? { ...c, category: val } : c
                                        ),
                                      }
                                ),
                              }));
                            }}
                            className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-xs"
                          >
                            {COST_CATEGORIES.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.label}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              updateDay(day.id, (d) => ({
                                ...d,
                                stops: d.stops.map((s) =>
                                  s.id !== stop.id
                                    ? s
                                    : { ...s, costs: s.costs.filter((c) => c.id !== cost.id) }
                                ),
                              }))
                            }
                            className="rounded-lg border border-rose-500/40 px-2 py-1 text-xs text-rose-400"
                          >
                            Xóa
                          </button>
                        </div>
                      ))}
                    </div>

                    {/* Ảnh điểm dừng */}
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[var(--muted)]">
                          Ảnh ({stop.media.length}/10 · Nhớ che số thẻ/SĐT trên hóa đơn trước khi tải)
                        </span>
                        <label className="cursor-pointer rounded-lg border border-[var(--primary)]/50 px-2.5 py-1 text-[11px] font-semibold text-[var(--primary)] hover:bg-[var(--primary)]/10">
                          {uploadingStopId === stop.id ? 'Đang xử lý ảnh...' : '+ Thêm ảnh'}
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            multiple
                            disabled={uploadingStopId === stop.id || stop.media.length >= 10}
                            onChange={(e) => {
                              void handleUploadStopPhoto(day.id, stop.id, e.target.files);
                              e.target.value = '';
                            }}
                            className="hidden"
                          />
                        </label>
                      </div>

                      {stop.media.length > 0 && (
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {stop.media.map((m) => (
                            <div
                              key={m.id}
                              className="space-y-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-1.5"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={m.url}
                                alt={m.caption || 'Ảnh'}
                                className="aspect-square w-full rounded-lg object-cover"
                              />
                              <select
                                value={m.kind}
                                onChange={(e) => {
                                  const kind = e.target.value as TripMediaKind;
                                  updateDay(day.id, (d) => ({
                                    ...d,
                                    stops: d.stops.map((s) =>
                                      s.id !== stop.id
                                        ? s
                                        : {
                                            ...s,
                                            media: s.media.map((x) =>
                                              x.id === m.id ? { ...x, kind } : x
                                            ),
                                          }
                                    ),
                                  }));
                                }}
                                className="w-full rounded border border-[var(--border)] bg-[var(--surface-solid)] px-1 py-0.5 text-[10px]"
                              >
                                <option value="photo">Ảnh kỷ niệm</option>
                                <option value="menu">Thực đơn (menu)</option>
                                <option value="bill">Hóa đơn</option>
                              </select>
                              <div className="flex gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCoverMediaId(m.id);
                                    markDirty();
                                  }}
                                  className={`flex-1 rounded px-1 py-0.5 text-[10px] font-semibold ${
                                    coverMediaId === m.id
                                      ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                                      : 'border border-[var(--border)] text-[var(--muted)]'
                                  }`}
                                >
                                  {coverMediaId === m.id ? 'Ảnh bìa' : 'Đặt bìa'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateDay(day.id, (d) => ({
                                      ...d,
                                      stops: d.stops.map((s) =>
                                        s.id !== stop.id
                                          ? s
                                          : { ...s, media: s.media.filter((x) => x.id !== m.id) }
                                      ),
                                    }))
                                  }
                                  className="rounded border border-rose-500/40 px-1.5 py-0.5 text-[10px] text-rose-400"
                                >
                                  Xóa
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => addStop(day.id)}
                className="w-full rounded-xl border border-dashed border-[var(--primary)]/50 py-2.5 text-xs font-semibold text-[var(--primary)] hover:bg-[var(--primary)]/10"
              >
                + Thêm điểm dừng vào Ngày {dayIdx + 1}
              </button>
            </div>
          </section>
        ))}

        <button
          type="button"
          onClick={addDay}
          className="w-full rounded-2xl border border-dashed border-[var(--border)] py-3 text-xs font-semibold hover:border-[var(--primary)]"
        >
          + Thêm Ngày {days.length + 1}
        </button>
      </div>

      {/* Đồng ý dữ liệu cá nhân (NĐ 356/2025 - không tích sẵn) & Đăng bài */}
      <div className="glass-card space-y-3 p-5">
        <label className="flex items-start gap-2.5 text-xs">
          <input
            type="checkbox"
            checked={acceptConsent}
            onChange={(e) => setAcceptConsent(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[var(--accent)]"
          />
          <span className="text-[var(--muted)]">
            <strong className="text-[var(--text)]">Điều khoản đăng bài công khai:</strong> Tôi xác nhận mình sở hữu quyền đối với các ảnh đã tải, không đăng địa chỉ nhà riêng/số thẻ/thông tin nhạy cảm của cá nhân khác, và đồng ý để Chill With Me hiển thị lịch trình công khai (bạn có thể gỡ bài hoặc xóa tài khoản bất cứ lúc nào).
          </span>
        </label>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={handlePublish}
            disabled={publishing || saving}
            className="rounded-xl bg-[var(--accent)] px-6 py-2.5 text-sm font-bold text-[var(--accent-fg)] transition hover:opacity-95 disabled:opacity-60"
          >
            {publishing
              ? 'Đang kiểm tra & đăng...'
              : status === 'published'
                ? 'Cập nhật bài đang hiển thị'
                : 'Đăng lịch trình công khai'}
          </button>
        </div>
      </div>
    </div>
  );
}
