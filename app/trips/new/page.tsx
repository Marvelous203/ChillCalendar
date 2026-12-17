'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/lib/auth-client';

export default function NewTripPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { toast } = useToast();

  const [title, setTitle] = useState('');
  const [destination, setDestination] = useState('');
  const [province, setProvince] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
  }, [isLoading, user, router]);

  async function handleStart(e: React.FormEvent) {
    e.preventDefault();
    if (title.trim().length < 5) {
      toast('Tiêu đề lịch trình cần ít nhất 5 ký tự', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/trips', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': crypto.randomUUID(),
        },
        body: JSON.stringify({
          title: title.trim(),
          destination: destination.trim(),
          province: province.trim(),
        }),
      });
      const data = (await res.json()) as {
        trip?: { id: string };
        message?: string;
      };
      if (!res.ok || !data.trip) {
        toast(data.message ?? 'Không thể tạo bản nháp lịch trình', 'error');
        return;
      }
      router.replace(`/trips/${data.trip.id}/edit`);
    } finally {
      setSubmitting(false);
    }
  }

  if (isLoading || !user) {
    return (
      <div className="glass-card mx-auto max-w-xl p-8 text-center text-sm text-[var(--muted)]">
        Đang kiểm tra đăng nhập...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="flex items-center justify-between">
        <Link
          href="/trips"
          className="rounded-full border border-[var(--border)] px-3 py-1.5 text-xs text-[var(--muted)] hover:text-[var(--text)]"
        >
          ← Diễn đàn lịch trình
        </Link>
      </div>

      <form onSubmit={handleStart} className="glass-card space-y-4 p-6">
        <div>
          <h1 className="font-display text-2xl font-bold">Đăng lịch trình mới</h1>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Tạo bản nháp trước — mọi thay đổi sau đó được tự động lưu nháp khi bạn soạn.
          </p>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold">Tiêu đề chuyến đi *</label>
          <input
            type="text"
            required
            minLength={5}
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Vd: Đà Lạt 3 ngày 2 đêm ăn sập chợ đêm & săn mây"
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-solid)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--primary)]"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold">Điểm đến</label>
            <input
              type="text"
              maxLength={80}
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="Vd: Đà Lạt, Cầu Đất"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-solid)] px-3.5 py-2 text-sm outline-none focus:border-[var(--primary)]"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold">Tỉnh / Thành phố</label>
            <input
              type="text"
              maxLength={60}
              value={province}
              onChange={(e) => setProvince(e.target.value)}
              placeholder="Vd: Lâm Đồng"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-solid)] px-3.5 py-2 text-sm outline-none focus:border-[var(--primary)]"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-[var(--accent)] py-3 text-sm font-bold text-[var(--accent-fg)] transition hover:opacity-95 disabled:opacity-60"
        >
          {submitting ? 'Đang khởi tạo bản nháp...' : 'Bắt đầu soạn chi tiết →'}
        </button>
      </form>
    </div>
  );
}
