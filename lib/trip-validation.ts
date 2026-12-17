import { z } from 'zod';
import { MAX_COST_VND } from './money';
import { validateTripMapUrl } from './trip-utils';

const uuidSchema = z.string().uuid('ID không đúng định dạng UUID');

export const createTripDraftSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(5, 'Tiêu đề tối thiểu 5 ký tự')
      .max(120, 'Tiêu đề tối đa 120 ký tự')
      .optional(),
    destination: z.string().trim().max(80, 'Điểm đến tối đa 80 ký tự').optional(),
    province: z.string().trim().max(60, 'Tỉnh thành tối đa 60 ký tự').optional(),
  })
  .strict();

export const placePayloadSchema = z
  .object({
    id: uuidSchema.optional(),
    name: z
      .string()
      .trim()
      .min(1, 'Nhập tên địa điểm')
      .max(120, 'Tên địa điểm tối đa 120 ký tự'),
    addressText: z.string().trim().max(200, 'Địa chỉ tối đa 200 ký tự').default(''),
    province: z.string().trim().max(60, 'Tỉnh thành tối đa 60 ký tự').default(''),
    mapUrl: z
      .string()
      .trim()
      .max(500, 'Link bản đồ tối đa 500 ký tự')
      .default('')
      .refine((v) => validateTripMapUrl(v) !== null, {
        message: 'Chỉ nhận link Google Maps HTTPS hợp lệ (không chứa thông tin đăng nhập)',
      }),
    lat: z.number().min(-90).max(90).nullable().optional(),
    lng: z.number().min(-180).max(180).nullable().optional(),
  })
  .strict();

export const costPayloadSchema = z
  .object({
    id: uuidSchema,
    label: z
      .string()
      .trim()
      .min(1, 'Nhập tên khoản chi')
      .max(100, 'Tên khoản chi tối đa 100 ký tự'),
    category: z
      .enum(['food', 'stay', 'transport', 'ticket', 'shopping', 'other'])
      .default('other'),
    amountVnd: z
      .number()
      .int('Số tiền phải là số nguyên VND')
      .min(0, 'Số tiền không âm')
      .max(MAX_COST_VND, 'Số tiền vượt giới hạn 1 tỷ VND')
      .nullable(),
    amountMaxVnd: z
      .number()
      .int('Số tiền tối đa phải là số nguyên VND')
      .min(0)
      .max(MAX_COST_VND)
      .nullable()
      .optional()
      .default(null),
    unit: z.enum(['per_person', 'per_group']).default('per_person'),
    priceDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày ghi giá không đúng định dạng YYYY-MM-DD')
      .optional(),
  })
  .strict()
  .refine(
    (c) =>
      c.amountMaxVnd === null ||
      (c.amountVnd !== null && c.amountMaxVnd >= c.amountVnd),
    {
      message: 'Giá tối đa phải lớn hơn hoặc bằng giá tối thiểu',
      path: ['amountMaxVnd'],
    }
  );

export const stopMediaLinkSchema = z
  .object({
    id: uuidSchema,
    kind: z.enum(['photo', 'menu', 'bill']).default('photo'),
    caption: z.string().trim().max(200, 'Chú thích tối đa 200 ký tự').default(''),
    position: z.number().int().min(0).max(50).default(0),
  })
  .strict();

export const stopPayloadSchema = z
  .object({
    id: uuidSchema,
    position: z.number().int().min(0).max(200),
    kind: z
      .enum(['food', 'sight', 'stay', 'transport', 'shopping', 'other'])
      .default('other'),
    startTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Giờ bắt đầu dạng HH:MM')
      .nullable()
      .optional()
      .default(null),
    durationMin: z
      .number()
      .int()
      .min(5, 'Thời lượng tối thiểu 5 phút')
      .max(1440, 'Thời lượng tối đa 1440 phút')
      .nullable()
      .optional()
      .default(null),
    note: z.string().trim().max(1000, 'Ghi chú tối đa 1.000 ký tự').default(''),
    rating: z.number().int().min(1).max(5).nullable().optional().default(null),
    place: placePayloadSchema.nullable().default(null),
    costs: z.array(costPayloadSchema).max(20, 'Tối đa 20 khoản chi mỗi điểm dừng').default([]),
    media: z.array(stopMediaLinkSchema).max(10, 'Tối đa 10 ảnh mỗi điểm dừng').default([]),
  })
  .strict();

export const dayPayloadSchema = z
  .object({
    id: uuidSchema,
    dayIndex: z.number().int().min(1).max(30),
    title: z.string().trim().max(120, 'Tiêu đề ngày tối đa 120 ký tự').default(''),
    note: z.string().trim().max(1000, 'Ghi chú ngày tối đa 1.000 ký tự').default(''),
    stops: z.array(stopPayloadSchema).max(40, 'Tối đa 40 điểm dừng mỗi ngày').default([]),
  })
  .strict();

export const updateTripContentSchema = z
  .object({
    version: z.number().int().min(1),
    title: z
      .string()
      .trim()
      .min(5, 'Tiêu đề từ 5 đến 120 ký tự')
      .max(120, 'Tiêu đề từ 5 đến 120 ký tự'),
    summary: z.string().trim().max(500, 'Mô tả tối đa 500 ký tự').default(''),
    destination: z.string().trim().max(80, 'Điểm đến tối đa 80 ký tự').default(''),
    province: z.string().trim().max(60, 'Tỉnh thành tối đa 60 ký tự').default(''),
    partySize: z.number().int().min(1, 'Ít nhất 1 người').max(50, 'Tối đa 50 người').default(2),
    travelMonth: z.number().int().min(1).max(12).nullable().optional().default(null),
    tags: z
      .array(z.string().trim().min(1).max(24))
      .max(8, 'Tối đa 8 thẻ')
      .default([]),
    coverMediaId: uuidSchema.nullable().optional().default(null),
    isSponsored: z.boolean().default(false),
    days: z.array(dayPayloadSchema).min(1, 'Cần ít nhất 1 ngày').max(30, 'Tối đa 30 ngày'),
  })
  .strict()
  .refine(
    (trip) => {
      const totalPhotos = trip.days.reduce(
        (acc, d) => acc + d.stops.reduce((sAcc, s) => sAcc + s.media.length, 0),
        0
      );
      return totalPhotos <= 60;
    },
    { message: 'Mỗi chuyến đi tối đa 60 ảnh', path: ['days'] }
  );

export type UpdateTripContentInput = z.infer<typeof updateTripContentSchema>;

export const publishTripSchema = z
  .object({
    acceptPrivacyConsent: z.literal(true, {
      message: 'Vui lòng đồng ý điều khoản chia sẻ & bảo vệ dữ liệu cá nhân trước khi đăng công khai',
    }),
  })
  .strict();

export const createReportSchema = z
  .object({
    targetType: z.enum(['trip', 'comment', 'media', 'place']),
    targetId: uuidSchema,
    reason: z.enum([
      'spam',
      'unlabeled_ad',
      'wrong_info',
      'sensitive_media',
      'privacy_copyright',
      'other',
    ]),
    detail: z.string().trim().max(500, 'Chi tiết tối đa 500 ký tự').default(''),
  })
  .strict();

export const createRoomFromTripSchema = z
  .object({
    dates: z.array(z.string().regex(/^(\d{4}-\d{2}-\d{2}|W[1-7])$/)).min(1).max(14).optional(),
    from: z.number().int().min(0).max(23).optional(),
    to: z.number().int().min(1).max(24).optional(),
  })
  .strict();
