'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth-client';
import { formatVnd } from '@/lib/money';
import { TRIP_TAG_PRESETS, type TripFeedItem } from '@/lib/trip-types';

export function TripsFeedClient({ initialItems, initialCursor }: {
  initialItems: TripFeedItem[];
  initialCursor: string | null;
}) {
  const { user } = useAuth();
  const [tab, setTab] = useState<'public' | 'mine'>('public');
  const [items, setItems] = useState<TripFeedItem[]>(initialItems);
  const [cursor, setCursor] = useState<string | null>(initialCursor);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const [q, setQ] = useState('');
  const [province, setProvince] = useState('');
  const [budgetMax, setBudgetMax] = useState('');
  const [days, setDays] = useState('');
  const [month, setMonth] = useState('');
  const [tag, setTag] = useState('');
  const [sort, setSort] = useState<'recent' | 'budget_asc' | 'popular'>('recent');

  const fetchList = useCallback(
    async (opts: { reset?: boolean; nextCursor?: string | null; mode?: 'public' | 'mine' }) => {
      const mode = opts.mode ?? tab;
      if (opts.reset) setLoading(true);
      else setLoadingMore(true);

      try {
        const params = new URLSearchParams();
        if (mode === 'mine') {
          params.set('mine', '1');
        } else {
          if (q.trim()) params.set('q', q.trim());
          if (province.trim()) params.set('province', province.trim());
          if (budgetMax) params.set('budget_max', budgetMax);
          if (days) params.set('days', days);
          if (month) params.set('month', month);
          if (tag) params.set('tag', tag);
          if (sort !== 'recent') params.set('sort', sort);
          if (!opts.reset && opts.nextCursor) params.set('cursor', opts.nextCursor);
        }

        const res = await fetch(`/api/trips?${params.toString()}`);
        if (!res.ok) return;
        const data = (await res.json()) as {
          items: TripFeedItem[];
          nextCursor: string | null;
        };
        if (opts.reset) {
          setItems(data.items);
        } else {
          setItems((prev) => {
            const seen = new Set(prev.map((x) => x.id));
            return [...prev, ...data.items.filter((x) => !seen.has(x.id))];
          });
        }
        setCursor(data.nextCursor);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [tab, q, province, budgetMax, days, month, tag, sort]
  );

  useEffect(() => {
    const delay = tab === 'mine' ? 0 : 250;
    const timer = setTimeout(() => {
      void fetchList({ reset: true, mode: tab });
    }, delay);
    return () => clearTimeout(timer);
  }, [tab, q, province, budgetMax, days, month, tag, sort, fetchList]);

  return (
    <div className="space-y-6">
      <div className="glass-card flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
        <div>
          <span className="inline-block rounded-full bg-[var(--primary)]/15 px-3 py-1 text-xs font-semibold text-[var(--primary)]">
            Diễn đàn lịch trình · Kết nối Hẹn Giờ Rảnh
          </span>
          <h1 className="mt-2 font-display text-2xl font-bold sm:text-3xl">
            Lịch trình đi chơi thực tế
          </h1>
          <p className="mt-1 text-xs text-[var(--muted)] sm:text-sm">
            Xem quán ngon, giá tiền thực tế, link Google Maps và tạo kèo đi ngay chỉ với 1 chạm.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {user && (
            <div className="inline-flex rounded-full border border-[var(--border)] bg-[var(--bg)] p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setTab('public')}
                className={`rounded-full px-3 py-1.5 transition ${
                  tab === 'public'
                    ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                    : 'text-[var(--muted)]'
                }`}
              >
                Bảng tin
              </button>
              <button
                type="button"
                onClick={() => setTab('mine')}
                className={`rounded-full px-3 py-1.5 transition ${
                  tab === 'mine'
                    ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                    : 'text-[var(--muted)]'
                }`}
              >
                Bài của tôi
              </button>
            </div>
          )}

          <Link
            href={user ? '/trips/new' : '/login'}
            className="rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-bold text-[var(--accent-fg)] shadow-sm transition hover:opacity-90 sm:text-sm"
          >
            + Đăng lịch trình
          </Link>
        </div>
      </div>

      {tab === 'public' && (
        <div className="glass-card space-y-3 p-4">
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm: da lat, bún bò, săn mây..."
              className="rounded-xl border border-[var(--border)] bg-[var(--surface-solid)] px-3 py-2 text-xs outline-none focus:border-[var(--primary)] sm:col-span-2"
            />
            <input
              type="text"
              value={province}
              onChange={(e) => setProvince(e.target.value)}
              placeholder="Tỉnh / Thành (vd: Lâm Đồng)"
              className="rounded-xl border border-[var(--border)] bg-[var(--surface-solid)] px-3 py-2 text-xs outline-none focus:border-[var(--primary)]"
            />
            <select
              value={budgetMax}
              onChange={(e) => setBudgetMax(e.target.value)}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface-solid)] px-3 py-2 text-xs outline-none focus:border-[var(--primary)]"
            >
              <option value="">Ngân sách / người (tất cả)</option>
              <option value="500000">Dưới 500.000đ</option>
              <option value="1000000">Dưới 1.000.000đ</option>
              <option value="2000000">Dưới 2.000.000đ</option>
              <option value="5000000">Dưới 5.000.000đ</option>
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={days}
                onChange={(e) => setDays(e.target.value)}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-solid)] px-2.5 py-2 text-xs outline-none"
              >
                <option value="">Số ngày</option>
                <option value="1">1 ngày</option>
                <option value="2">2 ngày</option>
                <option value="3">3 ngày</option>
                <option value="4">4 ngày</option>
                <option value="5">5+ ngày</option>
              </select>
              <select
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-solid)] px-2.5 py-2 text-xs outline-none"
              >
                <option value="">Tháng</option>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    Tháng {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTag('')}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                  tag === ''
                    ? 'border-[var(--primary)] bg-[var(--primary)]/15 text-[var(--primary)]'
                    : 'border-[var(--border)] text-[var(--muted)]'
                }`}
              >
                Tất cả thẻ
              </button>
              {TRIP_TAG_PRESETS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTag(tag === t ? '' : t)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                    tag === t
                      ? 'border-[var(--primary)] bg-[var(--primary)]/15 text-[var(--primary)]'
                      : 'border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  #{t}
                </button>
              ))}
            </div>

            <select
              value={sort}
              onChange={(e) =>
                setSort(e.target.value as 'recent' | 'budget_asc' | 'popular')
              }
              className="rounded-xl border border-[var(--border)] bg-[var(--surface-solid)] px-2.5 py-1.5 text-xs outline-none"
            >
              <option value="recent">Mới nhất</option>
              <option value="budget_asc">Tiết kiệm nhất</option>
              <option value="popular">Phổ biến</option>
            </select>
          </div>
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="glass-card h-72 animate-pulse bg-[var(--surface-solid)]/60" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="glass-card p-10 text-center">
          <p className="font-display text-base font-bold">
            {tab === 'mine' ? 'Bạn chưa có lịch trình nào' : 'Chưa tìm thấy lịch trình phù hợp'}
          </p>
          <p className="mt-1 text-xs text-[var(--muted)]">
            {tab === 'mine'
              ? 'Hãy chia sẻ chuyến đi gần nhất của bạn để bạn bè dễ dàng tạo kèo theo!'
              : 'Thử bỏ bớt bộ lọc hoặc đăng lịch trình đầu tiên cho điểm đến này.'}
          </p>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => {
              const targetHref =
                tab === 'mine' && !item.publishedAt
                  ? `/trips/${item.id}/edit`
                  : `/trips/${item.slug}`;
              return (
                <article
                  key={item.id}
                  className="glass-card flex flex-col overflow-hidden transition hover:border-[var(--primary)]/50"
                >
                  <Link href={targetHref} className="block">
                    {item.coverMedia ? (
                      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--bg)]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.coverMedia.url}
                          alt={item.coverMedia.caption || item.title}
                          width={item.coverMedia.width}
                          height={item.coverMedia.height}
                          loading="lazy"
                          className="h-full w-full object-cover transition duration-300 hover:scale-[1.03]"
                        />
                      </div>
                    ) : (
                      <div className="flex aspect-[16/10] w-full items-center justify-center bg-gradient-to-br from-[var(--primary)]/15 to-[var(--accent)]/15 text-xs text-[var(--muted)]">
                        🗺️ {item.destination || item.province || 'Lịch trình'}
                      </div>
                    )}
                  </Link>

                  <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                    <div>
                      <div className="mb-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                        {item.province && (
                          <span className="rounded-full bg-[var(--primary)]/15 px-2 py-0.5 font-semibold text-[var(--primary)]">
                            {item.province}
                          </span>
                        )}
                        <span className="rounded-full border border-[var(--border)] px-2 py-0.5 text-[var(--muted)] tabular-nums">
                          {item.daysCount} ngày · {item.partySize} người
                        </span>
                        {item.isSponsored && (
                          <span className="rounded-full border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 font-semibold text-amber-300">
                            Hợp tác quảng cáo
                          </span>
                        )}
                        {tab === 'mine' && !item.publishedAt && (
                          <span className="rounded-full border border-dashed border-[var(--border)] px-2 py-0.5 text-[var(--muted)]">
                            Bản nháp
                          </span>
                        )}
                      </div>

                      <Link href={targetHref}>
                        <h2 className="line-clamp-2 font-display text-base font-bold hover:text-[var(--primary)]">
                          {item.title}
                        </h2>
                      </Link>

                      {item.summary && (
                        <p className="mt-1 line-clamp-2 text-xs text-[var(--muted)]">
                          {item.summary}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2 border-t border-[var(--border)] pt-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[var(--muted)]">Bởi {item.authorName}</span>
                        <span className="font-bold text-[var(--accent)] tabular-nums">
                          {item.totalPerPersonVnd !== null
                            ? `${formatVnd(item.totalPerPersonVnd, { roundToThousand: true })}/người`
                            : 'Chưa ghi giá'}
                        </span>
                      </div>
                      {tab === 'mine' && (
                        <div className="flex gap-2">
                          <Link
                            href={`/trips/${item.id}/edit`}
                            className="flex-1 rounded-lg border border-[var(--border)] py-1.5 text-center text-xs font-semibold hover:border-[var(--primary)]"
                          >
                            Chỉnh sửa
                          </Link>
                          {item.publishedAt && (
                            <Link
                              href={`/trips/${item.slug}`}
                              className="flex-1 rounded-lg bg-[var(--primary)]/15 py-1.5 text-center text-xs font-semibold text-[var(--primary)]"
                            >
                              Xem bài
                            </Link>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {tab === 'public' && cursor && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => fetchList({ reset: false, nextCursor: cursor, mode: 'public' })}
                disabled={loadingMore}
                className="rounded-full border border-[var(--border)] bg-[var(--surface-solid)] px-6 py-2.5 text-xs font-semibold hover:border-[var(--primary)] disabled:opacity-50"
              >
                {loadingMore ? 'Đang tải thêm...' : 'Xem thêm lịch trình'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
