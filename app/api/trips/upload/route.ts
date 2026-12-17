import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import type sharpType from 'sharp';

function getSharp(): typeof sharpType {
  // Dùng createRequire từ package.json để tránh Turbopack tạo NTFS junction trên Windows
  const req = createRequire(path.join(process.cwd(), 'package.json'));
  return req('sharp') as typeof sharpType;
}
import { getAuthUser } from '@/lib/auth';
import { checkRateLimit, getClientIp } from '@/lib/ratelimit';
import {
  apiError,
  detectImageMimeFromMagicBytes,
  verifySameOrigin,
} from '@/lib/trip-api';
import { getTripStore } from '@/lib/trip-store';
import type { TripMediaKind } from '@/lib/trip-types';

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB tối đa từ server
const MAX_INPUT_PIXELS = 50_000_000;      // Chống ảnh nén bom (~50MP)
const MAX_MEDIA_PER_USER = 500;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return apiError(403, 'FORBIDDEN_ORIGIN', 'Nguồn yêu cầu không hợp lệ');
  }

  const user = await getAuthUser();
  if (!user) {
    return apiError(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để tải ảnh');
  }

  const ip = getClientIp(req);
  const rl = await checkRateLimit(`trips:upload:${user.id}:${ip}`, 30, 60);
  if (!rl.ok) {
    return apiError(429, 'RATE_LIMITED', 'Tải ảnh quá nhanh, vui lòng thử lại sau ít phút');
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return apiError(400, 'INVALID_FORM', 'Dữ liệu tải lên không hợp lệ');
  }

  const file = formData.get('file');
  if (!(file instanceof Blob)) {
    return apiError(400, 'MISSING_FILE', 'Thiếu file ảnh');
  }
  if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
    return apiError(400, 'FILE_TOO_LARGE', 'Ảnh vượt quá giới hạn 8 MB');
  }

  const rawClientId = String(formData.get('clientId') ?? '').trim();
  const clientId = UUID_RE.test(rawClientId) ? rawClientId : randomUUID();

  const rawTripId = String(formData.get('tripId') ?? '').trim();
  const tripId = UUID_RE.test(rawTripId) ? rawTripId : null;

  const rawKind = String(formData.get('kind') ?? 'photo').trim();
  const kind: TripMediaKind =
    rawKind === 'menu' || rawKind === 'bill' ? rawKind : 'photo';

  const caption = String(formData.get('caption') ?? '').trim().slice(0, 200);

  const store = getTripStore();
  const existing = await store.getMediaByClientId(user.id, clientId);
  if (existing) {
    return NextResponse.json({ media: existing }, { status: 200 });
  }

  const currentCount = await store.countOwnerMedia(user.id);
  if (currentCount >= MAX_MEDIA_PER_USER) {
    return apiError(403, 'QUOTA_EXCEEDED', 'Tài khoản đã đạt hạn mức 500 ảnh');
  }

  const rawBuffer = Buffer.from(await file.arrayBuffer());
  const mime = detectImageMimeFromMagicBytes(rawBuffer);
  if (!mime) {
    return apiError(
      400,
      'UNSUPPORTED_IMAGE_FORMAT',
      'Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP hợp lệ'
    );
  }

  // Mã hóa lại toàn bộ ảnh bằng sharp ở server:
  // 1) giới hạn điểm ảnh chống ảnh nén bom,
  // 2) tự xoay theo EXIF trước khi xóa sạch EXIF (kể cả GPS),
  // 3) thu tối đa 2048px, xuất WebP + tạo placeholder nhỏ.
  let outBuffer: Buffer;
  let width = 0;
  let height = 0;
  let placeholder = '';

  try {
    const sharp = getSharp();
    const pipeline = sharp(rawBuffer, {
      limitInputPixels: MAX_INPUT_PIXELS,
      failOn: 'error',
    })
      .rotate()
      .resize({
        width: 2048,
        height: 2048,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: 82 });

    const { data, info } = await pipeline.toBuffer({ resolveWithObject: true });
    outBuffer = data;
    width = info.width;
    height = info.height;

    const thumb = await sharp(data)
      .resize(16, 16, { fit: 'inside' })
      .webp({ quality: 45 })
      .toBuffer();
    placeholder = `data:image/webp;base64,${thumb.toString('base64')}`;
  } catch {
    return apiError(400, 'IMAGE_PROCESSING_FAILED', 'Ảnh bị hỏng hoặc vượt kích thước điểm ảnh cho phép');
  }

  const storageKey = `trips/${user.id}/${randomUUID()}.webp`;
  let publicUrl = '';

  const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (process.env.AUTH_MODE !== 'dev' && sbUrl && sbKey) {
    const sb = createClient(sbUrl, sbKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await sb.storage
      .from('trip-photos')
      .upload(storageKey, outBuffer, {
        contentType: 'image/webp',
        cacheControl: '31536000',
        upsert: false,
      });
    if (error) {
      return apiError(500, 'STORAGE_UPLOAD_FAILED', 'Không thể lưu ảnh lên máy chủ lưu trữ');
    }
    const { data } = sb.storage.from('trip-photos').getPublicUrl(storageKey);
    publicUrl = data.publicUrl;
  } else {
    const diskPath = path.join(process.cwd(), 'public', 'uploads', storageKey);
    await fs.mkdir(path.dirname(diskPath), { recursive: true });
    await fs.writeFile(diskPath, outBuffer);
    publicUrl = `/uploads/${storageKey}`;
  }

  const media = await store.createMedia({
    ownerId: user.id,
    tripId,
    clientId,
    storageKey,
    url: publicUrl,
    kind,
    width,
    height,
    placeholder,
    caption,
  });

  return NextResponse.json({ media }, { status: 201 });
}
