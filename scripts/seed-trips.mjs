import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { computeTripBudget } from '../lib/money.ts';

const DB_PATH = path.join(process.cwd(), 'data', 'trips-db.json');
const SEED_UPLOAD_DIR = path.join(process.cwd(), 'public', 'uploads', 'trips', 'seed');
const SEED_AUTHOR_ID = '00000000-0000-4000-8000-000000000001';

function normalizeViText(input) {
  return input
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function generateCoverWebp(filename, bg1, bg2, badge, heading, sub) {
  await fs.mkdir(SEED_UPLOAD_DIR, { recursive: true });
  const esc = (s) =>
    String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="750" viewBox="0 0 1200 750">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg1}"/>
        <stop offset="100%" stop-color="${bg2}"/>
      </linearGradient>
    </defs>
    <rect width="1200" height="750" fill="url(#g)"/>
    <circle cx="980" cy="140" r="220" fill="rgba(255,255,255,0.08)"/>
    <circle cx="180" cy="640" r="260" fill="rgba(255,255,255,0.06)"/>
    <rect x="80" y="96" rx="22" ry="22" width="260" height="44" fill="rgba(255,255,255,0.16)"/>
    <text x="104" y="125" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="700" fill="#FFFFFF">${esc(badge)}</text>
    <text x="80" y="420" font-family="Segoe UI, Arial, sans-serif" font-size="56" font-weight="800" fill="#FFFFFF">${esc(heading)}</text>
    <text x="80" y="485" font-family="Segoe UI, Arial, sans-serif" font-size="28" font-weight="500" fill="rgba(255,255,255,0.88)">${esc(sub)}</text>
    <text x="80" y="665" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="600" fill="rgba(255,255,255,0.7)">Chill With Me · Diễn đàn lịch trình thực tế</text>
  </svg>`;

  const webpBuf = await sharp(Buffer.from(svg))
    .webp({ quality: 84 })
    .toBuffer();

  const thumbBuf = await sharp(webpBuf)
    .resize(16, 16, { fit: 'inside' })
    .webp({ quality: 45 })
    .toBuffer();

  const outPath = path.join(SEED_UPLOAD_DIR, filename);
  await fs.writeFile(outPath, webpBuf);

  return {
    storageKey: `trips/seed/${filename}`,
    url: `/uploads/trips/seed/${filename}`,
    width: 1200,
    height: 750,
    placeholder: `data:image/webp;base64,${thumbBuf.toString('base64')}`,
  };
}

const SAMPLE_TRIPS = [
  {
    slug: 'seed-da-lat-3n2d-san-may',
    title: 'Đà Lạt 3 ngày 2 đêm săn mây Cầu Đất & ăn sập chợ đêm',
    summary:
      'Lịch trình nhẹ nhàng cho nhóm 4 bạn: sáng săn mây uống cà phê đồi chè, trưa ăn lẩu gà lá é, tối lượn hồ Xuân Hương & bánh tráng nướng.',
    destination: 'Đà Lạt',
    province: 'Lâm Đồng',
    partySize: 4,
    travelMonth: 12,
    tags: ['săn mây', 'chill', 'ăn vặt'],
    authorName: 'Minh Anh',
    isSponsored: false,
    cover: {
      file: 'dalat-cover.webp',
      bg1: '#0F3D3E',
      bg2: '#136F63',
      badge: 'LÂM ĐỒNG · 3N2Đ',
      heading: 'Đà Lạt Săn Mây',
      sub: 'Cầu Đất · Lẩu gà lá é · Hồ Xuân Hương',
    },
    days: [
      {
        title: 'Ngày 1: Tới Đà Lạt · Cà phê đồi thông · Lẩu gà lá é',
        note: 'Nhận phòng sớm gửi balo, thuê xe tay ga đi loanh quanh trung tâm.',
        stops: [
          {
            kind: 'stay',
            startTime: '10:00',
            durationMin: 45,
            rating: 5,
            note: 'Homestay gần trung tâm, 2 phòng đôi có ban công ngắm thung lũng.',
            place: {
              name: 'Nhà Có Cửa Sổ Xanh Homestay',
              addressText: 'Đường Hùng Vương, Phường 10, Đà Lạt',
              province: 'Lâm Đồng',
              mapUrl: 'https://www.google.com/maps/place/Da+Lat/@11.940419,108.458313,14z',
              lat: 11.940419,
              lng: 108.458313,
            },
            costs: [
              {
                label: '2 phòng × 2 đêm',
                category: 'stay',
                amountVnd: 2400000,
                amountMaxVnd: null,
                unit: 'per_group',
                priceDate: '2026-12-01',
              },
            ],
          },
          {
            kind: 'food',
            startTime: '12:00',
            durationMin: 75,
            rating: 5,
            note: 'Nước dùng ngọt thanh, gà ta chắc thịt, 1 nồi lớn 4 người ăn no nê.',
            place: {
              name: 'Lẩu Gà Lá É Tao Ngộ',
              addressText: '5 Đường 3 Tháng 4, Phường 3, Đà Lạt',
              province: 'Lâm Đồng',
              mapUrl: 'https://www.google.com/maps/search/?api=1&query=Lau+Ga+La+E+Tao+Ngo+Da+Lat',
              lat: 11.9345,
              lng: 108.4452,
            },
            costs: [
              {
                label: 'Nồi lẩu lớn + bún + nước',
                category: 'food',
                amountVnd: 440000,
                amountMaxVnd: 520000,
                unit: 'per_group',
                priceDate: '2026-12-01',
              },
            ],
          },
          {
            kind: 'sight',
            startTime: '16:30',
            durationMin: 90,
            rating: 4,
            note: 'Đi dạo quanh hồ lúc hoàng hôn, thuê đạp vịt hoặc ăn bánh tráng nướng ven hồ.',
            place: {
              name: 'Hồ Xuân Hương',
              addressText: 'Phường 1, TP. Đà Lạt',
              province: 'Lâm Đồng',
              mapUrl: 'https://www.google.com/maps/place/Xuan+Huong+Lake/@11.9416,108.4419,15z',
              lat: 11.9416,
              lng: 108.4419,
            },
            costs: [
              {
                label: 'Đi dạo quanh hồ',
                category: 'sight',
                amountVnd: 0,
                amountMaxVnd: null,
                unit: 'per_person',
                priceDate: '2026-12-01',
              },
            ],
          },
        ],
      },
      {
        title: 'Ngày 2: Săn mây Cầu Đất · Vườn dâu · Nướng ngói',
        note: 'Dậy 4h30 sáng xuất phát hướng Cầu Đất để kịp đón bình minh trên biển mây.',
        stops: [
          {
            kind: 'sight',
            startTime: '05:15',
            durationMin: 120,
            rating: 5,
            note: 'Trời lạnh dưới 14 độ, nhớ mặc áo phao. Quán ngay đồi chè có view mây tràn.',
            place: {
              name: 'Đồi Chè Cầu Đất & Thảm Mây',
              addressText: 'Xã Xuân Trường, TP. Đà Lạt',
              province: 'Lâm Đồng',
              mapUrl: 'https://www.google.com/maps/search/?api=1&query=Doi+Che+Cau+Dat+Da+Lat',
              lat: 11.8386,
              lng: 108.5672,
            },
            costs: [
              {
                label: 'Combo vào cổng + ly cà phê nóng',
                category: 'ticket',
                amountVnd: 95000,
                amountMaxVnd: null,
                unit: 'per_person',
                priceDate: '2026-12-01',
              },
            ],
          },
          {
            kind: 'transport',
            startTime: '08:00',
            durationMin: 30,
            rating: 5,
            note: 'Thuê 2 xe tay ga đi 3 ngày, chạy êm lên dốc Cầu Đất.',
            place: {
              name: 'Thuê xe máy trung tâm Đà Lạt',
              addressText: 'Phường 1, Đà Lạt',
              province: 'Lâm Đồng',
              mapUrl: '',
              lat: null,
              lng: null,
            },
            costs: [
              {
                label: '2 xe tay ga 3 ngày + xăng',
                category: 'transport',
                amountVnd: 760000,
                amountMaxVnd: null,
                unit: 'per_group',
                priceDate: '2026-12-01',
              },
            ],
          },
        ],
      },
      {
        title: 'Ngày 3: Bánh mì xíu mại · Mua đặc sản · Ra sân bay',
        note: 'Ăn sáng nhẹ rồi ghé chợ Đà Lạt mua mứt dâu, hồng treo gió.',
        stops: [
          {
            kind: 'food',
            startTime: '07:30',
            durationMin: 45,
            rating: 5,
            note: 'Xíu mại béo vừa, chén nóng hổi chấm bánh mì giòn rụm.',
            place: {
              name: 'Bánh Mì Xíu Mại Hoàng Diệu',
              addressText: '37 Hoàng Diệu, Phường 5, Đà Lạt',
              province: 'Lâm Đồng',
              mapUrl: 'https://www.google.com/maps/search/?api=1&query=Banh+Mi+Xiu+Mai+Hoang+Dieu+Da+Lat',
              lat: 11.9421,
              lng: 108.4314,
            },
            costs: [
              {
                label: 'Bánh mì xíu mại + sữa đậu nành',
                category: 'food',
                amountVnd: 40000,
                amountMaxVnd: 50000,
                unit: 'per_person',
                priceDate: '2026-12-01',
              },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: 'seed-an-vat-sai-gon-buoi-toi',
    title: 'Ăn vặt Sài Gòn một buổi tối dưới 300k/người (Quận 1 – Quận 10)',
    summary:
      'Tour ăn đêm gọn lẹ từ 18h đến 22h30: bột chiên, phá lấu, trà sữa và dạo phố đi bộ cho team văn phòng xả stress.',
    destination: 'Quận 1 & Quận 10',
    province: 'TP. Hồ Chí Minh',
    partySize: 2,
    travelMonth: 11,
    tags: ['ăn vặt', 'tiết kiệm', 'cuối tuần'],
    authorName: 'Phát',
    isSponsored: false,
    cover: {
      file: 'saigon-cover.webp',
      bg1: '#7C2D12',
      bg2: '#EA580C',
      badge: 'TP. HCM · 1 BUỔI TỐI',
      heading: 'Food Tour Sài Gòn',
      sub: 'Bột chiên · Phá lấu · Trà mãng cầu · Phố đi bộ',
    },
    days: [
      {
        title: 'Tối thứ 6: Ăn no từ 18:00 đến 22:30',
        note: 'Đi xe máy gửi 1 chỗ gần chợ Hồ Thị Kỷ rồi đi bộ ăn rất tiện.',
        stops: [
          {
            kind: 'food',
            startTime: '18:30',
            durationMin: 60,
            rating: 5,
            note: 'Bột chiên giòn rụm, 2 trứng thêm tóp mỡ, nước tương pha vừa miệng.',
            place: {
              name: 'Bột Chiên Đạt Thành',
              addressText: '277 Võ Văn Tần, Quận 3, TP. HCM',
              province: 'TP. Hồ Chí Minh',
              mapUrl: 'https://www.google.com/maps/search/?api=1&query=Bot+Chien+Dat+Thanh+Quan+3',
              lat: 10.7725,
              lng: 106.6873,
            },
            costs: [
              {
                label: 'Bột chiên 2 trứng + trà đá',
                category: 'food',
                amountVnd: 45000,
                amountMaxVnd: 65000,
                unit: 'per_person',
                priceDate: '2026-11-20',
              },
            ],
          },
          {
            kind: 'food',
            startTime: '19:45',
            durationMin: 60,
            rating: 4,
            note: 'Chợ Hồ Thị Kỷ đông vui, thử thêm nem nướng và trà tắc khổng lồ.',
            place: {
              name: 'Phố Ẩm Thực Hồ Thị Kỷ',
              addressText: 'Hẻm 52 Hồ Thị Kỷ, Quận 10, TP. HCM',
              province: 'TP. Hồ Chí Minh',
              mapUrl: 'https://www.google.com/maps/search/?api=1&query=Cho+Ho+Thi+Ky+Quan+10',
              lat: 10.7642,
              lng: 106.6776,
            },
            costs: [
              {
                label: 'Ăn vặt chia nhau 2 người',
                category: 'food',
                amountVnd: 180000,
                amountMaxVnd: null,
                unit: 'per_group',
                priceDate: '2026-11-20',
              },
            ],
          },
          {
            kind: 'sight',
            startTime: '21:15',
            durationMin: 60,
            rating: 5,
            note: 'Hóng gió nghe acoustic miễn phí, gửi xe hết 10k.',
            place: {
              name: 'Phố Đi Bộ Nguyễn Huệ',
              addressText: 'Đường Nguyễn Huệ, Quận 1, TP. HCM',
              province: 'TP. Hồ Chí Minh',
              mapUrl: 'https://www.google.com/maps/place/Nguyen+Hue+Walking+Street/@10.7745,106.7035,16z',
              lat: 10.7745,
              lng: 106.7035,
            },
            costs: [
              {
                label: 'Dạo phố đi bộ',
                category: 'sight',
                amountVnd: 0,
                amountMaxVnd: null,
                unit: 'per_person',
                priceDate: '2026-11-20',
              },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: 'seed-vung-tau-2n1d-cuoi-tuan',
    title: 'Vũng Tàu 2 ngày 1 đêm đổi gió cuối tuần cùng hội bạn 6 người',
    summary:
      'Sáng thứ 7 chạy xe 2 tiếng xuống biển, thuê villa Bãi Sau có bếp nướng BBQ hải sản chợ Xóm Lưới, chiều Chủ nhật ghé bánh khọt về.',
    destination: 'Bãi Sau & Hải Đăng',
    province: 'Bà Rịa - Vũng Tàu',
    partySize: 6,
    travelMonth: 6,
    tags: ['cuối tuần', 'chill', 'gia đình'],
    authorName: 'Khánh Linh',
    isSponsored: false,
    cover: {
      file: 'vungtau-cover.webp',
      bg1: '#1E3A8A',
      bg2: '#0284C7',
      badge: 'VŨNG TÀU · 2N1Đ',
      heading: 'Vũng Tàu Đổi Gió',
      sub: 'Villa BBQ · Chợ Xóm Lưới · Ngọn Hải Đăng',
    },
    days: [
      {
        title: 'Ngày 1: Di chuyển · Chợ Xóm Lưới · BBQ tại Villa',
        note: 'Đi xe limousine khứ hồi từ Sài Gòn cực khỏe.',
        stops: [
          {
            kind: 'transport',
            startTime: '07:30',
            durationMin: 135,
            rating: 5,
            note: 'Xe đón tận điểm ở Hàng Xanh, trả ngay cổng villa.',
            place: {
              name: 'Limousine Sài Gòn – Vũng Tàu',
              addressText: 'Bến Bãi Sau, TP. Vũng Tàu',
              province: 'Bà Rịa - Vũng Tàu',
              mapUrl: '',
              lat: null,
              lng: null,
            },
            costs: [
              {
                label: 'Vé khứ hồi / người',
                category: 'transport',
                amountVnd: 360000,
                amountMaxVnd: null,
                unit: 'per_person',
                priceDate: '2026-06-15',
              },
            ],
          },
          {
            kind: 'stay',
            startTime: '14:00',
            durationMin: 120,
            rating: 5,
            note: 'Villa 3 phòng ngủ có hồ bơi mini và sân BBQ, đi bộ 5 phút ra biển.',
            place: {
              name: 'Villa Bãi Sau Thùy Vân',
              addressText: 'Khu biệt thự Phương Nam, TP. Vũng Tàu',
              province: 'Bà Rịa - Vũng Tàu',
              mapUrl: 'https://www.google.com/maps/search/?api=1&query=Bai+Sau+Vung+Tau',
              lat: 10.3358,
              lng: 107.0908,
            },
            costs: [
              {
                label: 'Thuê nguyên căn 1 đêm cuối tuần',
                category: 'stay',
                amountVnd: 3600000,
                amountMaxVnd: null,
                unit: 'per_group',
                priceDate: '2026-06-15',
              },
            ],
          },
        ],
      },
      {
        title: 'Ngày 2: Hải đăng Vũng Tàu · Bánh khọt Gốc Vú Sữa',
        note: 'Chụp ảnh đường lên hải đăng có cây bông gòn rất đẹp.',
        stops: [
          {
            kind: 'food',
            startTime: '10:30',
            durationMin: 60,
            rating: 4,
            note: 'Hơi đông nhưng phục vụ nhanh, nên gọi thêm chả giò.',
            place: {
              name: 'Bánh Khọt Gốc Vú Sữa',
              addressText: '14 Nguyễn Trường Tộ, Phường 2, TP. Vũng Tàu',
              province: 'Bà Rịa - Vũng Tàu',
              mapUrl: 'https://www.google.com/maps/search/?api=1&query=Banh+Khot+Goc+Vu+Sua+Vung+Tau',
              lat: 10.3388,
              lng: 107.0792,
            },
            costs: [
              {
                label: 'Bánh khọt + nước mía',
                category: 'food',
                amountVnd: 85000,
                amountMaxVnd: null,
                unit: 'per_person',
                priceDate: '2026-06-15',
              },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: 'seed-ha-giang-4n3d-cung-duong-hanh-phuc',
    title: 'Hà Giang 4 ngày 3 đêm chinh phục đèo Mã Pí Lèng & sông Nho Quế',
    summary:
      'Cung đường kinh điển mùa tam giác mạch: Quản Bạ – Yên Minh – Đồng Văn – Mèo Vạc. Có ghi chú mức giá cũ từ mùa trước để tham khảo.',
    destination: 'Đồng Văn & Mèo Vạc',
    province: 'Hà Giang',
    partySize: 4,
    travelMonth: 10,
    tags: ['phượt', 'săn mây', 'chill'],
    authorName: 'Tuấn Kiệt',
    isSponsored: false,
    cover: {
      file: 'hagiang-cover.webp',
      bg1: '#312E81',
      bg2: '#6D28D9',
      badge: 'HÀ GIANG · 4N3Đ',
      heading: 'Cung Đường Hạnh Phúc',
      sub: 'Mã Pí Lèng · Hẻm Tu Sản · Phố Cổ Đồng Văn',
    },
    days: [
      {
        title: 'Ngày 1: TP Hà Giang · Cổng trời Quản Bạ · Yên Minh',
        note: 'Nhận xe máy ở thành phố Hà Giang lúc 7h sáng, mang áo mưa bộ.',
        stops: [
          {
            kind: 'sight',
            startTime: '15:00',
            durationMin: 90,
            rating: 5,
            note: 'Đi thuyền trên sông Nho Quế ngắm hẻm Tu Sản hùng vĩ.',
            place: {
              name: 'Hẻm Tu Sản – Sông Nho Quế',
              addressText: 'Mèo Vạc, Hà Giang',
              province: 'Hà Giang',
              mapUrl: 'https://www.google.com/maps/search/?api=1&query=Song+Nho+Que+Ma+Pi+Leng',
              lat: 23.2377,
              lng: 105.4153,
            },
            costs: [
              {
                label: 'Vé thuyền + xe trung chuyển bến',
                category: 'ticket',
                amountVnd: 120000,
                amountMaxVnd: null,
                unit: 'per_person',
                priceDate: '2024-11-10',
              },
            ],
          },
          {
            kind: 'food',
            startTime: '19:00',
            durationMin: 75,
            rating: 5,
            note: 'Lẩu gà đen Đồng Văn ăn giữa tiết trời se lạnh rất hợp.',
            place: {
              name: 'Phố Cổ Đồng Văn',
              addressText: 'Thị trấn Đồng Văn, Hà Giang',
              province: 'Hà Giang',
              mapUrl: 'https://www.google.com/maps/search/?api=1&query=Pho+Co+Dong+Van+Ha+Giang',
              lat: 23.2797,
              lng: 105.3622,
            },
            costs: [
              {
                label: 'Lẩu gà đen + rau cải mèo',
                category: 'food',
                amountVnd: 600000,
                amountMaxVnd: null,
                unit: 'per_group',
                priceDate: '2024-11-10',
              },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: 'seed-phu-quoc-3n2d-ngam-hoang-hon',
    title: 'Phú Quốc 3 ngày 2 đêm ngắm hoàng hôn Bãi Trường & tour 3 đảo',
    summary:
      'Lịch trình nghỉ dưỡng nhẹ nhàng cho cặp đôi: Sunset Sanato, tour cano lặn ngắm san hô, bún quậy Kiến Xây.',
    destination: 'Dương Đông & An Thới',
    province: 'Kiên Giang',
    partySize: 2,
    travelMonth: 3,
    tags: ['cặp đôi', 'chill'],
    authorName: 'Thảo Vy',
    isSponsored: true,
    cover: {
      file: 'phuquoc-cover.webp',
      bg1: '#831843',
      bg2: '#DB2777',
      badge: 'PHÚ QUỐC · 3N2Đ',
      heading: 'Hoàng Hôn Phú Quốc',
      sub: 'Bãi Trường · Cano 3 Đảo · Bún Quậy Kiến Xây',
    },
    days: [
      {
        title: 'Ngày 1: Check-in biển · Hoàng hôn · Bún quậy',
        note: 'Book resort có xe đưa đón sân bay miễn phí.',
        stops: [
          {
            kind: 'food',
            startTime: '19:00',
            durationMin: 45,
            rating: 5,
            note: 'Tự pha nước chấm muối ớt đường quất, chả cá và mực tươi.',
            place: {
              name: 'Bún Quậy Kiến Xây',
              addressText: '28 Bạch Đằng, Dương Đông, Phú Quốc',
              province: 'Kiên Giang',
              mapUrl: 'https://www.google.com/maps/search/?api=1&query=Bun+Quay+Kien+Xay+Phu+Quoc',
              lat: 10.2179,
              lng: 103.9574,
            },
            costs: [
              {
                label: 'Tô đặc biệt + nước mía tắc',
                category: 'food',
                amountVnd: 85000,
                amountMaxVnd: null,
                unit: 'per_person',
                priceDate: '2026-03-10',
              },
            ],
          },
          {
            kind: 'sight',
            startTime: '09:00',
            durationMin: 300,
            rating: 5,
            note: 'Tour cano 3 đảo ghép đoàn kèm ăn trưa và chụp ảnh SUP.',
            place: {
              name: 'Cảng An Thới – Tour 3 Đảo',
              addressText: 'Phường An Thới, Phú Quốc, Kiên Giang',
              province: 'Kiên Giang',
              mapUrl: 'https://www.google.com/maps/search/?api=1&query=Cang+An+Thoi+Phu+Quoc',
              lat: 10.0119,
              lng: 104.0155,
            },
            costs: [
              {
                label: 'Vé cano 3 đảo + bữa trưa',
                category: 'ticket',
                amountVnd: 650000,
                amountMaxVnd: 750000,
                unit: 'per_person',
                priceDate: '2026-03-10',
              },
            ],
          },
        ],
      },
    ],
  },
];

async function main() {
  const reset = process.argv.includes('--reset');

  let db = {
    trips: [],
    days: [],
    places: [],
    stops: [],
    costs: [],
    media: [],
    reports: [],
    auditLogs: [],
  };

  try {
    const raw = await fs.readFile(DB_PATH, 'utf8');
    db = { ...db, ...JSON.parse(raw) };
  } catch {
    // Khởi tạo mới nếu chưa có data/trips-db.json
  }

  if (reset) {
    const seedIds = new Set(
      db.trips.filter((t) => t.slug.startsWith('seed-')).map((t) => t.id)
    );
    const removedDayIds = new Set(
      db.days.filter((d) => seedIds.has(d.tripId)).map((d) => d.id)
    );
    const removedStopIds = new Set(
      db.stops.filter((s) => removedDayIds.has(s.dayId)).map((s) => s.id)
    );
    db.trips = db.trips.filter((t) => !seedIds.has(t.id));
    db.days = db.days.filter((d) => !seedIds.has(d.tripId));
    db.stops = db.stops.filter((s) => !removedDayIds.has(s.dayId));
    db.costs = db.costs.filter((c) => !removedStopIds.has(c.stopId));
    db.media = db.media.filter((m) => !seedIds.has(m.tripId));
  }

  let added = 0;
  let baseTime = Date.now() - SAMPLE_TRIPS.length * 3600 * 1000;

  for (const sample of SAMPLE_TRIPS) {
    if (db.trips.some((t) => !t.deletedAt && t.slug === sample.slug)) {
      console.log(`- Đã có sẵn: ${sample.slug}`);
      continue;
    }

    baseTime += 3600 * 1000;
    const publishedAt = new Date(baseTime).toISOString();
    const tripId = randomUUID();
    const coverImg = await generateCoverWebp(
      sample.cover.file,
      sample.cover.bg1,
      sample.cover.bg2,
      sample.cover.badge,
      sample.cover.heading,
      sample.cover.sub
    );

    const coverMediaId = randomUUID();
    const searchChunks = [
      sample.title,
      sample.summary,
      sample.destination,
      sample.province,
      ...sample.tags,
    ];
    const allCosts = [];
    let firstStopId = null;

    sample.days.forEach((day, dIdx) => {
      const dayId = randomUUID();
      db.days.push({
        id: dayId,
        tripId,
        dayIndex: dIdx + 1,
        title: day.title,
        note: day.note,
      });
      searchChunks.push(day.title, day.note);

      day.stops.forEach((stop, sIdx) => {
        const stopId = randomUUID();
        if (!firstStopId) firstStopId = stopId;

        const placeId = randomUUID();
        db.places.push({
          id: placeId,
          name: stop.place.name,
          nameNorm: normalizeViText(stop.place.name),
          addressText: stop.place.addressText,
          province: stop.place.province,
          mapUrl: stop.place.mapUrl,
          lat: stop.place.lat,
          lng: stop.place.lng,
          mergedInto: null,
          createdBy: SEED_AUTHOR_ID,
          createdAt: publishedAt,
        });

        db.stops.push({
          id: stopId,
          dayId,
          placeId,
          position: sIdx,
          kind: stop.kind,
          startTime: stop.startTime,
          durationMin: stop.durationMin,
          note: stop.note,
          rating: stop.rating,
        });

        searchChunks.push(stop.note, stop.place.name, stop.place.addressText);

        for (const c of stop.costs) {
          db.costs.push({
            id: randomUUID(),
            stopId,
            label: c.label,
            category: c.category,
            amountVnd: c.amountVnd,
            amountMaxVnd: c.amountMaxVnd,
            unit: c.unit,
            currency: 'VND',
            priceDate: c.priceDate,
          });
          allCosts.push(c);
        }
      });
    });

    db.media.push({
      id: coverMediaId,
      ownerId: SEED_AUTHOR_ID,
      tripId,
      stopId: firstStopId,
      clientId: randomUUID(),
      storageKey: coverImg.storageKey,
      url: coverImg.url,
      status: 'ready',
      kind: 'photo',
      width: coverImg.width,
      height: coverImg.height,
      placeholder: coverImg.placeholder,
      caption: sample.cover.heading,
      position: 0,
      createdAt: publishedAt,
    });

    const budget = computeTripBudget(allCosts, sample.partySize);

    db.trips.push({
      id: tripId,
      authorId: SEED_AUTHOR_ID,
      authorName: sample.authorName,
      slug: sample.slug,
      title: sample.title,
      summary: sample.summary,
      destination: sample.destination,
      province: sample.province,
      daysCount: sample.days.length,
      partySize: sample.partySize,
      travelMonth: sample.travelMonth,
      tags: sample.tags,
      coverMediaId,
      status: 'published',
      isSponsored: sample.isSponsored,
      consentAcceptedAt: publishedAt,
      totalPerPersonVnd: budget.perPersonVnd,
      searchText: normalizeViText(searchChunks.join(' ')),
      copiedFrom: null,
      sourceRoomId: null,
      likeCount: 8 + added * 3,
      saveCount: 4 + added * 2,
      copyCount: 2 + added,
      version: 1,
      publishedAt,
      createdAt: publishedAt,
      updatedAt: publishedAt,
      deletedAt: null,
    });

    added += 1;
    console.log(`+ Đã seed: ${sample.title} (${sample.slug})`);
  }

  await fs.mkdir(path.dirname(DB_PATH), { recursive: true });
  await fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
  console.log(`\nHoàn tất! Đã thêm ${added} lịch trình mẫu vào ${DB_PATH}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
