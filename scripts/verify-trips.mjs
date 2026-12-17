import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { computeTripBudget, formatCostLine, formatVnd } from '../lib/money.ts';

function runUnitTests() {
  console.log('1) Running money & formatting unit tests...');

  // Tính tiền VND nguyên (NULL vs 0, khoảng giá, nhóm 1 người, chia nhóm, không có chi phí)
  assert.equal(computeTripBudget([], 4).perPersonVnd, null);
  assert.equal(
    computeTripBudget([{ amountVnd: null, unit: 'per_person', category: 'food' }], 4).perPersonVnd,
    null
  );
  const freeBudget = computeTripBudget(
    [{ amountVnd: 0, unit: 'per_person', category: 'sight' }],
    4
  );
  assert.equal(freeBudget.perPersonVnd, 0);
  assert.equal(formatVnd(null), 'Chưa ghi giá');
  assert.equal(formatVnd(0), 'Miễn phí');
  assert.equal(formatCostLine(50000, 70000, 'per_person'), '50.000đ – 70.000đ /người');

  // Phở 50k/người + Xe 200k/nhóm 4 người = 100k/người
  const exampleBudget = computeTripBudget(
    [
      { amountVnd: 50000, unit: 'per_person', category: 'food', priceDate: '2026-12-01' },
      { amountVnd: 200000, unit: 'per_group', category: 'transport', priceDate: '2026-12-01' },
    ],
    4,
    new Date('2026-12-17T00:00:00Z')
  );
  assert.equal(exampleBudget.perPersonVnd, 100000);
  assert.equal(exampleBudget.groupTotalVnd, 400000);

  // Khoảng giá 50k-70k (trung bình 60k) + nhóm 1 người + giá cũ > 12 tháng
  const rangeStale = computeTripBudget(
    [
      {
        amountVnd: 50000,
        amountMaxVnd: 70000,
        unit: 'per_group',
        category: 'food',
        priceDate: '2024-01-01',
      },
    ],
    1,
    new Date('2026-12-17T00:00:00Z')
  );
  assert.equal(rangeStale.perPersonVnd, 60000);
  assert.equal(rangeStale.hasRange, true);
  assert.equal(rangeStale.staleCount, 1);

  console.log('   ✓ Money & rounding checks passed!');
}

async function waitForServer(baseUrl) {
  for (let i = 0; i < 80; i++) {
    try {
      const res = await fetch(`${baseUrl}/api/auth/me`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('Server did not start');
}

async function runApiTests() {
  console.log('2) Running live HTTP integration, SSR & security checks...');
  const port = 3198;
  const base = `http://127.0.0.1:${port}`;
  const proc = spawn('node', ['server.mjs'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(port),
      HOSTNAME: '127.0.0.1',
      NODE_ENV: 'production',
      AUTH_MODE: 'dev',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverErr = '';
  proc.stderr?.on('data', (d) => {
    serverErr += d.toString();
  });

  let createdTripId = null;
  let createdRoomCode = null;
  let uploadedRelUrl = null;
  let cookieA = '';

  try {
    await waitForServer(base);

    // 1. Public SSR page /trips renders 200 without login
    const feedPage = await fetch(`${base}/trips`);
    assert.equal(feedPage.status, 200);

    // 2. Unauthenticated POST /api/trips -> 401
    const unauthRes = await fetch(`${base}/api/trips`, { method: 'POST', body: '{}' });
    assert.equal(unauthRes.status, 401);

    // Login user A & user B
    const loginA = await fetch(`${base}/api/auth/dev`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'forum-author@gmail.com',
        password: 'TestPassword123',
        captchaToken: 'dev-bypass',
      }),
    });
    cookieA = loginA.headers.get('set-cookie').split(';')[0];

    const loginB = await fetch(`${base}/api/auth/dev`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'forum-other@gmail.com',
        password: 'TestPassword123',
        captchaToken: 'dev-bypass',
      }),
    });
    const cookieB = loginB.headers.get('set-cookie').split(';')[0];

    // 3. Create draft with Idempotency-Key
    const idemKey = `verify-${randomUUID()}`;
    const draft1 = await fetch(`${base}/api/trips`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieA,
        'Idempotency-Key': idemKey,
      },
      body: JSON.stringify({
        title: 'Đà Lạt 2 ngày 1 đêm cực chill',
        destination: 'Đà Lạt',
        province: 'Lâm Đồng',
      }),
    });
    assert.equal(draft1.status, 201);
    const { trip } = await draft1.json();
    createdTripId = trip.id;

    const draft2 = await fetch(`${base}/api/trips`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieA,
        'Idempotency-Key': idemKey,
      },
      body: JSON.stringify({ title: 'Đà Lạt 2 ngày 1 đêm cực chill' }),
    });
    const { trip: tripSame } = await draft2.json();
    assert.equal(tripSame.id, trip.id);

    // 4. IDOR checks: user B gets 404 (not 403/200) on user A's draft API & SSR page
    const idorApi = await fetch(`${base}/api/trips/${trip.id}`, {
      headers: { Cookie: cookieB },
    });
    assert.equal(idorApi.status, 404);

    const idorSsr = await fetch(`${base}/trips/${trip.slug}`, {
      headers: { Cookie: cookieB },
    });
    const idorSsrHtml = await idorSsr.text();
    assert.ok(!idorSsrHtml.includes('Đà Lạt 2 ngày 1 đêm cực chill'), 'Draft title leaked via SSR!');
    assert.ok(
      idorSsr.status === 404 || idorSsrHtml.includes('NEXT_HTTP_ERROR_FALLBACK;404') || idorSsrHtml.includes('404'),
      'Expected 404 boundary on IDOR SSR'
    );

    const idorWrite = await fetch(`${base}/api/trips/${trip.id}/content`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookieB },
      body: JSON.stringify({
        version: 1,
        title: 'Hack title',
        days: [{ id: trip.days[0].id, dayIndex: 1, stops: [] }],
      }),
    });
    assert.equal(idorWrite.status, 404);

    // 5. Upload spoofing blocked (SVG / EXE -> 400); valid PNG -> sharp converts to WebP (201)
    for (const badContent of ['<svg onload=alert(1)>', 'MZfake-exe-binary']) {
      const badForm = new FormData();
      badForm.append('file', new Blob([badContent], { type: 'image/png' }), 'evil.png');
      const badUpload = await fetch(`${base}/api/trips/upload`, {
        method: 'POST',
        headers: { Cookie: cookieA },
        body: badForm,
      });
      assert.equal(badUpload.status, 400);
    }

    const pngBuf = await sharp({
      create: { width: 32, height: 24, channels: 3, background: { r: 255, g: 180, b: 190 } },
    })
      .png()
      .toBuffer();
    const goodForm = new FormData();
    goodForm.append('file', new Blob([pngBuf], { type: 'image/png' }), 'dalat.png');
    goodForm.append('tripId', trip.id);
    goodForm.append('clientId', randomUUID());
    const goodUpload = await fetch(`${base}/api/trips/upload`, {
      method: 'POST',
      headers: { Cookie: cookieA },
      body: goodForm,
    });
    assert.equal(goodUpload.status, 201);
    const { media } = await goodUpload.json();
    uploadedRelUrl = media.url;
    assert.equal(media.width, 32);
    assert.equal(media.height, 24);
    assert.ok(media.url.endsWith('.webp'));
    assert.ok(media.placeholder.startsWith('data:image/webp;base64,'));

    const dayId = trip.days[0].id;

    // 6. Security validation bad paths: Google Maps bypasses, mass assignment, reversed price range -> 400
    const badUrls = [
      'javascript:alert(1)',
      'http://maps.google.com/?q=dalat',
      'https://www.google.com.evil.com/maps',
      'https://www.google.com@evil.com/maps',
      'https://evil.com/google.com/maps',
    ];
    for (const badUrl of badUrls) {
      const badMapRes = await fetch(`${base}/api/trips/${trip.id}/content`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: cookieA },
        body: JSON.stringify({
          version: 1,
          title: trip.title,
          days: [
            {
              id: dayId,
              dayIndex: 1,
              stops: [
                {
                  id: randomUUID(),
                  position: 0,
                  place: { name: 'Bad Map', mapUrl: badUrl },
                },
              ],
            },
          ],
        }),
      });
      assert.equal(badMapRes.status, 400, `Expected 400 for ${badUrl}`);
    }

    const massAssignRes = await fetch(`${base}/api/trips/${trip.id}/content`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        version: 1,
        title: trip.title,
        authorId: 'someone-else',
        days: [{ id: dayId, dayIndex: 1, stops: [] }],
      }),
    });
    assert.equal(massAssignRes.status, 400);

    const reversedCostRes = await fetch(`${base}/api/trips/${trip.id}/content`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        version: 1,
        title: trip.title,
        days: [
          {
            id: dayId,
            dayIndex: 1,
            stops: [
              {
                id: randomUUID(),
                position: 0,
                costs: [
                  { id: randomUUID(), label: 'Phở', amountVnd: 80000, amountMaxVnd: 40000 },
                ],
              },
            ],
          },
        ],
      }),
    });
    assert.equal(reversedCostRes.status, 400);

    // 7. Save valid trip content + test XSS escaping on SSR + test 409 optimistic locking
    const stopId = randomUUID();
    const costId = randomUUID();
    const saveRes = await fetch(`${base}/api/trips/${trip.id}/content`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        version: trip.version,
        title: trip.title,
        summary: 'Lịch trình <script>alert(1)</script> Đà Lạt',
        destination: 'Đà Lạt',
        province: 'Lâm Đồng',
        partySize: 4,
        travelMonth: 12,
        tags: ['chill', 'săn mây'],
        coverMediaId: media.id,
        isSponsored: false,
        days: [
          {
            id: dayId,
            dayIndex: 1,
            title: 'Ngày 1 săn mây',
            note: '',
            stops: [
              {
                id: stopId,
                position: 0,
                kind: 'food',
                startTime: '08:30',
                durationMin: 60,
                note: 'Ngon bổ rẻ',
                rating: 5,
                place: {
                  name: 'Tiệm Cà Phê Bình Minh',
                  addressText: 'Đà Lạt, Lâm Đồng',
                  province: 'Lâm Đồng',
                  mapUrl: 'https://www.google.com/maps/place/Da+Lat/@11.94,108.45,14z?utm_source=fb&fbclid=xyz',
                },
                costs: [
                  {
                    id: costId,
                    label: 'Cà phê sáng',
                    category: 'food',
                    amountVnd: 50000,
                    unit: 'per_person',
                  },
                ],
                media: [{ id: media.id, kind: 'photo', caption: 'View sáng', position: 0 }],
              },
            ],
          },
        ],
      }),
    });
    assert.equal(saveRes.status, 200);
    const { trip: savedTrip } = await saveRes.json();
    assert.equal(savedTrip.version, 2);
    assert.equal(savedTrip.totalPerPersonVnd, 50000);
    assert.ok(!savedTrip.days[0].stops[0].place.mapUrl.includes('utm_source'));
    assert.ok(!savedTrip.days[0].stops[0].place.mapUrl.includes('fbclid'));

    // Stale version -> 409
    const staleRes = await fetch(`${base}/api/trips/${trip.id}/content`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        version: 1,
        title: trip.title,
        days: [{ id: dayId, dayIndex: 1, stops: [] }],
      }),
    });
    assert.equal(staleRes.status, 409);

    // 8. Publish without consent -> 400; with consent -> 200
    const badPub = await fetch(`${base}/api/trips/${trip.id}/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({}),
    });
    assert.equal(badPub.status, 400);

    const goodPub = await fetch(`${base}/api/trips/${trip.id}/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ acceptPrivacyConsent: true }),
    });
    assert.equal(goodPub.status, 200);
    const { trip: pubTrip } = await goodPub.json();

    // XSS escaped on public SSR detail page
    const detailHtmlRes = await fetch(`${base}/trips/${pubTrip.slug}`);
    assert.equal(detailHtmlRes.status, 200);
    const detailHtml = await detailHtmlRes.text();
    assert.ok(!detailHtml.includes('<script>alert(1)</script>'));

    // 9. Public unauthenticated search (accent-insensitive "da lat") finds published trip
    const feedRes = await fetch(`${base}/api/trips?q=da%20lat`);
    assert.equal(feedRes.status, 200);
    const feedData = await feedRes.json();
    assert.ok(feedData.items.some((i) => i.id === trip.id));

    // 10. Place suggestion works
    const suggestRes = await fetch(`${base}/api/places/suggest?q=binh%20minh`, {
      headers: { Cookie: cookieB },
    });
    assert.equal(suggestRes.status, 200);
    const suggestData = await suggestRes.json();
    assert.ok(suggestData.places.some((p) => p.name.includes('Bình Minh')));

    // 11. Create room from trip -> snapshot created
    const roomRes = await fetch(`${base}/api/trips/${trip.id}/room`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieB },
      body: JSON.stringify({}),
    });
    assert.equal(roomRes.status, 201);
    const roomData = await roomRes.json();
    createdRoomCode = roomData.code;
    assert.ok(createdRoomCode);

    const roomFetch = await fetch(`${base}/api/rooms/${createdRoomCode}`, {
      headers: { Cookie: cookieB },
    });
    assert.equal(roomFetch.status, 200);
    const roomInfo = await roomFetch.json();
    assert.ok(roomInfo.places.length >= 1);

    await fetch(`${base}/api/rooms/${createdRoomCode}`, {
      method: 'DELETE',
      headers: { Cookie: cookieB },
    });
    createdRoomCode = null;

    // 12. Report dedupe
    const r1 = await fetch(`${base}/api/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieB },
      body: JSON.stringify({ targetType: 'trip', targetId: trip.id, reason: 'spam' }),
    });
    assert.equal(r1.status, 201);
    const r2 = await fetch(`${base}/api/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieB },
      body: JSON.stringify({ targetType: 'trip', targetId: trip.id, reason: 'spam' }),
    });
    assert.equal(r2.status, 200);
    assert.equal((await r2.json()).duplicate, true);

    console.log('   ✓ Live HTTP integration, SSR, and security checks passed!');
  } catch (err) {
    if (serverErr) console.error('Server stderr:\n', serverErr);
    throw err;
  } finally {
    if (createdTripId && cookieA) {
      await fetch(`${base}/api/trips/${createdTripId}`, {
        method: 'DELETE',
        headers: { Cookie: cookieA },
      }).catch(() => {});
    }
    if (uploadedRelUrl && uploadedRelUrl.startsWith('/uploads/')) {
      const diskFile = path.join(process.cwd(), 'public', uploadedRelUrl);
      await fs.unlink(diskFile).catch(() => {});
    }
    proc.kill();
  }
}

runUnitTests();
await runApiTests();
console.log('ALL TRIPS FORUM TESTS PASSED!');
