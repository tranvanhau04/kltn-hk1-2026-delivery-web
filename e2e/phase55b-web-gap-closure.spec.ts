import { test, expect } from '@playwright/test';
import { execFileSync } from 'child_process';
import { randomUUID } from 'crypto';

const API_BASE = 'http://localhost:3001/api';

function runMysql(sql: string) {
  const dbPass = process.env.DB_PASSWORD || 'sapassword';
  const dbName = process.env.DB_NAME || 'delivery_db';
  execFileSync(
    'docker',
    ['exec', 'delivery_mysql', 'mysql', '-uroot', `-p${dbPass}`, dbName, '-e', sql],
    { encoding: 'utf8', stdio: 'pipe' },
  );
}

test.describe.serial('SmartExpress Phase 5.5b — Live API E2E (Tasks 1, 2, 3)', () => {
  const suffix = String(Date.now()).slice(-6);
  const shopPhone = `0975${suffix}`;
  const password = 'Password@123';

  let shopId = '';
  let shopToken = '';
  let driverId = '';

  const shiftClosedId = randomUUID();
  const routeClosedId = randomUUID();
  const stopShortfallId = randomUUID();
  const podShortfallId = randomUUID();
  let shortfallOrderId = '';
  let shortfallOrderCode = '';

  const shiftPendingId = randomUUID();
  const routePendingId = randomUUID();
  const stopReceiverId = randomUUID();
  const podReceiverId = randomUUID();
  let receiverOrderId = '';
  let receiverOrderCode = '';

  test.beforeAll(async ({ request }) => {
    // 1. Register temporary Customer/Shop
    const regRes = await request.post(`${API_BASE}/auth/register`, {
      data: { fullName: `Phase55b Shop ${suffix}`, phone: shopPhone, password },
    });
    expect(regRes.status()).toBe(201);
    const regBody = await regRes.json();
    shopId = regBody.user.id;
    shopToken = regBody.accessToken;

    // 2. Login as Admin to find an existing driver ID
    const adminLogin = await request.post(`${API_BASE}/auth/login`, {
      data: { identifier: 'admin@smartexpress.vn', password: '123456' },
    });
    expect(adminLogin.status()).toBe(200);
    const adminToken = (await adminLogin.json()).accessToken;

    const driversRes = await request.get(`${API_BASE}/drivers?limit=5`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(driversRes.status()).toBe(200);
    const driversBody = await driversRes.json();
    driverId = driversBody.data?.[0]?.userId;
    expect(driverId).toBeTruthy();

    // 3. Create 2 real orders via Customer Orders API (both RECEIVER-paid so driverCollectAmount > codAmount)
    const createOrder = async (itemName: string, codAmount: number) => {
      const res = await request.post(`${API_BASE}/customer/orders`, {
        headers: { Authorization: `Bearer ${shopToken}` },
        data: {
          pickupMethod: 'DOOR_PICKUP',
          serviceType: 'STANDARD',
          feePayer: 'RECEIVER',
          senderName: `Phase55b Shop ${suffix}`,
          senderPhone: shopPhone,
          pickupAddress: '12 Nguyễn Văn Bảo, Gò Vấp, TP.HCM',
          pickupLatitude: 10.8222,
          pickupLongitude: 106.6875,
          receiverName: 'Khách Phase55b',
          receiverPhone: '0909888777',
          deliveryAddress: '45 Điện Biên Phủ, Bình Thạnh, TP.HCM',
          deliveryLatitude: 10.7983,
          deliveryLongitude: 106.7118,
          itemName,
          weightKg: 1.0,
          declaredValue: 300000,
          codAmount,
        },
      });
      expect(res.status()).toBe(201);
      return (await res.json()) as {
        id: string;
        code: string;
        driverCollectAmount: number;
        codAmount: number;
      };
    };

    const ord1 = await createOrder('Phase55b Shortfall Item', 300000);
    shortfallOrderId = ord1.id;
    shortfallOrderCode = ord1.code;
    const ord1Expected = Number(ord1.driverCollectAmount);
    const ord1Collected = Math.max(0, ord1Expected - 30000);

    const ord2 = await createOrder('Phase55b ShiftRecon Item', 250000);
    receiverOrderId = ord2.id;
    receiverOrderCode = ord2.code;
    const ord2Expected = Number(ord2.driverCollectAmount);
    const ord2Collected = Math.max(0, ord2Expected - 20000);

    // 4. Seed ONLY our 2 temporary shifts + routes + stops + PODs in MySQL for live testing:
    //    - shiftClosedId (CLOSED) with POD_SHORTFALL order ready to be resolved by ADMIN in Task 1
    //    - shiftPendingId (PENDING_SETTLEMENT, cod_submitted = 0!) with RECEIVER order (podCollected < driverCollectAmount) for Task 2
    runMysql(`
      INSERT INTO shifts (id, driver_id, start_time, end_time, status, starting_cash_cod, cod_collected, cod_submitted, reconciled_at)
      VALUES
        ('${shiftClosedId}', '${driverId}', DATE_SUB(NOW(), INTERVAL 4 HOUR), DATE_SUB(NOW(), INTERVAL 2 HOUR), 'CLOSED', 0, ${ord1Collected}, ${ord1Collected}, DATE_SUB(NOW(), INTERVAL 1 HOUR)),
        ('${shiftPendingId}', '${driverId}', DATE_SUB(NOW(), INTERVAL 3 HOUR), DATE_SUB(NOW(), INTERVAL 1 HOUR), 'PENDING_SETTLEMENT', 0, ${ord2Collected}, 0, NULL);

      INSERT INTO routes (id, depot_id, driver_id, shift_id, route_date, status, total_distance_km, total_estimated_time_min, created_at)
      VALUES
        ('${routeClosedId}', (SELECT id FROM depots LIMIT 1), '${driverId}', '${shiftClosedId}', CURDATE(), 'COMPLETED', 5.2, 20, NOW()),
        ('${routePendingId}', (SELECT id FROM depots LIMIT 1), '${driverId}', '${shiftPendingId}', CURDATE(), 'COMPLETED', 6.4, 25, NOW());

      INSERT INTO stops (id, route_id, order_id, sequence_no, status, arrived_at)
      VALUES
        ('${stopShortfallId}', '${routeClosedId}', '${shortfallOrderId}', 1, 'COMPLETED', NOW()),
        ('${stopReceiverId}', '${routePendingId}', '${receiverOrderId}', 1, 'COMPLETED', NOW());

      INSERT INTO proof_of_deliveries (id, stop_id, cod_collected, confirmed_at)
      VALUES
        ('${podShortfallId}', '${stopShortfallId}', ${ord1Collected}, NOW()),
        ('${podReceiverId}', '${stopReceiverId}', ${ord2Collected}, NOW());

      UPDATE orders
      SET status = 'DELIVERED',
          driver_id = '${driverId}',
          cod_settlement_status = 'SHORTFALL_PENDING_REVIEW',
          shortfall_amount = 30000
      WHERE id = '${shortfallOrderId}';

      UPDATE orders
      SET status = 'DELIVERED',
          driver_id = '${driverId}',
          cod_settlement_status = 'SHORTFALL_PENDING_REVIEW',
          shortfall_amount = 20000
      WHERE id = '${receiverOrderId}';
    `);
  });

  test.afterAll(async () => {
    if (!shopId) return;
    runMysql(`
      DELETE FROM proof_of_deliveries WHERE id IN ('${podShortfallId}', '${podReceiverId}');
      DELETE FROM stops WHERE id IN ('${stopShortfallId}', '${stopReceiverId}');
      DELETE FROM routes WHERE id IN ('${routeClosedId}', '${routePendingId}');
      DELETE FROM shifts WHERE id IN ('${shiftClosedId}', '${shiftPendingId}');
      DELETE FROM order_status_histories WHERE order_id IN ('${shortfallOrderId}', '${receiverOrderId}');
      DELETE FROM orders WHERE customer_id = '${shopId}';
      DELETE FROM users WHERE id = '${shopId}';
    `);
  });

  test('Task 1 Live — ADMIN lists shortfalls, inspects detail by Order ID, resolves shortfall, and UI refreshes', async ({
    page,
  }) => {
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.fill('#login-identifier', 'admin@smartexpress.vn');
    await page.fill('#login-password', '123456');
    await page.click('#btn-sign-in');
    await page.waitForURL('**/dashboard', { timeout: 15000 });

    await page.goto('/dashboard/finance/shortfalls', { waitUntil: 'networkidle' });
    await expect(page.getByText('Quản lý Thiếu hụt COD (Shortfall)')).toBeVisible();

    // Search for our seeded shortfall order
    await page.fill('#input-shortfall-search', shortfallOrderCode);
    await page.click('button:has-text("Tìm")');

    const row = page.getByTestId(`shortfall-row-${shortfallOrderId}`);
    await expect(row).toBeVisible();
    await expect(row).toContainText(shortfallOrderCode);
    await expect(row).toContainText('Chờ duyệt xử lý');

    // Open detail modal -> verify GET /settlements/shortfalls/:orderId
    const detailPromise = page.waitForResponse(
      (res) =>
        res.url().includes(`/settlements/shortfalls/${shortfallOrderId}`) &&
        res.request().method() === 'GET',
    );
    await page.getByTestId(`btn-open-shortfall-${shortfallOrderId}`).click();
    const detailRes = await detailPromise;
    expect(detailRes.status()).toBe(200);

    await expect(page.getByTestId('shortfall-detail-content')).toBeVisible();
    await expect(page.getByTestId('shortfall-accounting-preview')).toBeVisible();

    // Choose DRIVER_DEBT_CONFIRMED + valid note + confirm
    await page.getByTestId('resolution-option-DRIVER_DEBT_CONFIRMED').click();
    await page.fill('#input-shortfall-note', 'Xác nhận ghi nợ tài xế theo biên bản Phase 5.5b E2E');
    await page.click('#btn-prepare-resolve-shortfall');
    await expect(page.getByTestId('shortfall-confirm-box')).toBeVisible();

    const resolvePromise = page.waitForResponse(
      (res) =>
        res.url().includes(`/settlements/orders/${shortfallOrderId}/resolve-shortfall`) &&
        res.request().method() === 'POST',
    );
    await page.click('#btn-confirm-resolve-shortfall');
    const resolveRes = await resolvePromise;
    expect(resolveRes.status()).toBe(200);
    const reqBody = resolveRes.request().postDataJSON();
    expect(reqBody).toEqual({
      resolution: 'DRIVER_DEBT_CONFIRMED',
      note: 'Xác nhận ghi nợ tài xế theo biên bản Phase 5.5b E2E',
    });

    // Modal refreshes to read-only resolved audit trail & list updates
    await expect(page.getByTestId('shortfall-resolved-audit')).toBeVisible();
    await expect(page.getByTestId('shortfall-detail-resolution-status')).toContainText('Đã xử lý');
  });

  test('Task 2 Live — /dashboard/finance/shifts does NOT fallback codSubmitted=0, shows driverCollectAmount, requires reason on discrepancy', async ({
    page,
  }) => {
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.fill('#login-identifier', 'admin@smartexpress.vn');
    await page.fill('#login-password', '123456');
    await page.click('#btn-sign-in');
    await page.waitForURL('**/dashboard', { timeout: 15000 });

    await page.goto('/dashboard/finance/shifts', { waitUntil: 'networkidle' });

    // Our pending shift has codSubmitted = 0 and codCollected > 0 => MUST show "Kiểm tra", NOT quick-approve
    const actionBtn = page.locator(`#btn-reconcile-${shiftPendingId}`);
    await expect(actionBtn).toBeVisible();
    await expect(actionBtn).toContainText('Kiểm tra');

    await actionBtn.click();
    await expect(page.getByTestId('shift-detail-modal')).toBeVisible();

    // Input MUST stay '0', NEVER replaced with codCollected!
    await expect(page.locator('#reconcile-actual-cash')).toHaveValue('0');
    await expect(page.getByTestId('reconcile-live-discrepancy')).toContainText('Thiếu tiền nộp');

    // Stop row MUST compare against driverCollectAmount (not codAmount) and show POD deficit banner
    await expect(page.getByTestId('shift-detail-modal')).toContainText(receiverOrderCode);
    await expect(page.getByTestId(`stop-driver-collect-${receiverOrderId}`)).not.toContainText(
      '250.000 ₫',
    );
    await expect(page.getByTestId(`stop-cod-diff-${receiverOrderId}`)).toContainText('Thiếu');
    await expect(page.getByTestId('shift-pod-discrepancy-banner')).toBeVisible();

    // Attempting submit WITHOUT reason MUST be blocked client-side (zero PATCH request)
    await page.click('#btn-modal-reconcile-submit');
    await expect(page.getByTestId('reconcile-validation-error')).toBeVisible();

    // Enter valid reason and submit -> real PATCH /reports/shifts/:id/reconcile receives submittedAmount=0 & notes
    await page.fill(
      '#reconcile-discrepancy-notes',
      'Tài xế chưa nộp tiền ca và thu thiếu tại POD, giữ trạng thái chờ xử lý',
    );
    const patchPromise = page.waitForResponse(
      (res) =>
        res.url().includes(`/reports/shifts/${shiftPendingId}/reconcile`) &&
        res.request().method() === 'PATCH',
    );
    await page.click('#btn-modal-reconcile-submit');
    const patchRes = await patchPromise;
    expect(patchRes.status()).toBe(200);
    const patchPayload = patchRes.request().postDataJSON();
    expect(patchPayload.submittedAmount).toBe(0);
    expect(patchPayload.notes).toContain('chưa nộp tiền ca');
  });

  test('Task 3 & RBAC Live — /portal/cod redirects properly for guest, CUSTOMER (no duplicate API), and ADMIN; CUSTOMER blocked from shortfalls', async ({
    page,
  }) => {
    // 1. Unauthenticated access to /portal/cod -> redirected to /portal/finance -> /login?redirect=%2Fportal%2Ffinance
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.evaluate(() => localStorage.clear());
    await page.goto('/portal/cod', { waitUntil: 'networkidle' });
    await page.waitForURL(/\/login\?redirect=%2Fportal%2Ffinance/, { timeout: 15000 });

    // 2. Login as CUSTOMER from /login?redirect=%2Fportal%2Ffinance -> lands on /portal/finance!
    await page.fill('#login-identifier', shopPhone);
    await page.fill('#login-password', password);
    await page.click('#btn-sign-in');
    await page.waitForURL('**/portal/finance', { timeout: 15000 });
    await expect(page.getByRole('heading', { name: 'Tài chính & Đối soát COD' })).toBeVisible();

    // Navigate away, then visit /portal/cod as authenticated CUSTOMER -> redirects to /portal/finance with NO duplicate API requests
    await page.goto('/portal/orders', { waitUntil: 'networkidle' });

    const financeApiCalls: string[] = [];
    page.on('request', (req) => {
      const url = req.url();
      if (
        url.includes(`/settlements/shops/${shopId}/eligible-orders`) ||
        url.includes(`/settlements/shops/${shopId}/debt-ledger`) ||
        url.includes(`/settlements/shops/${shopId}/payouts`)
      ) {
        financeApiCalls.push(url);
      }
    });

    await page.goto('/portal/cod', { waitUntil: 'networkidle' });
    await page.waitForURL('**/portal/finance', { timeout: 15000 });
    await expect(page.getByRole('heading', { name: 'Tài chính & Đối soát COD' })).toBeVisible();

    // Exactly 1 request per endpoint (no duplicate API calls!)
    expect(
      financeApiCalls.filter((u) => u.includes('/eligible-orders')).length,
    ).toBe(1);
    expect(
      financeApiCalls.filter((u) => u.includes('/debt-ledger')).length,
    ).toBe(1);
    expect(
      financeApiCalls.filter((u) => u.includes('/payouts')).length,
    ).toBe(1);

    // 3. CUSTOMER trying to access ADMIN /dashboard/finance/shortfalls -> redirected to /portal/orders
    await page.goto('/dashboard/finance/shortfalls', { waitUntil: 'networkidle' });
    await page.waitForURL('**/portal/orders', { timeout: 15000 });

    // 4. ADMIN accessing /portal/cod -> redirected to /dashboard
    await page.context().clearCookies();
    await page.evaluate(() => localStorage.clear());
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.fill('#login-identifier', 'admin@smartexpress.vn');
    await page.fill('#login-password', '123456');
    await page.click('#btn-sign-in');
    await page.waitForURL('**/dashboard', { timeout: 15000 });

    await page.goto('/portal/cod', { waitUntil: 'networkidle' });
    await page.waitForURL('**/dashboard', { timeout: 15000 });
  });
});

test.describe('SmartExpress Phase 5.5b — UI Edge-Case Browser Tests (Intercepted Responses)', () => {
  test('Shortfall UI shows error banner with ZERO mock rows when API returns 500', async ({
    page,
  }) => {
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.fill('#login-identifier', 'admin@smartexpress.vn');
    await page.fill('#login-password', '123456');
    await page.click('#btn-sign-in');
    await page.waitForURL('**/dashboard', { timeout: 15000 });

    await page.route('**/api/settlements/shortfalls*', async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Internal Server Error (Simulated)' }),
      });
    });

    await page.goto('/dashboard/finance/shortfalls', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('shortfalls-error-banner')).toContainText(
      'Internal Server Error (Simulated)',
    );
    await expect(page.getByTestId('shortfalls-table')).toHaveCount(0);
  });

  test('Shortfall UI handles HTTP 409 Conflict cleanly and prevents double-submit', async ({
    page,
  }) => {
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.fill('#login-identifier', 'admin@smartexpress.vn');
    await page.fill('#login-password', '123456');
    await page.click('#btn-sign-in');
    await page.waitForURL('**/dashboard', { timeout: 15000 });

    const orderId = 'order-409-test';
    let postCount = 0;

    await page.route('**/api/settlements/shortfalls?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          total: 1,
          page: 1,
          limit: 20,
          totalPages: 1,
          summary: { pendingCount: 1, resolvedCount: 0 },
          items: [
            {
              orderId,
              orderCode: 'ORD-409-TEST',
              orderStatus: 'DELIVERED',
              codSettlementStatus: 'SHORTFALL_PENDING_REVIEW',
              shortfallType: 'POD_SHORTFALL',
              resolutionStatus: 'PENDING',
              shiftId: 'sh-409',
              shiftStatus: 'CLOSED',
              shiftCodCollected: 300000,
              shiftCodSubmitted: 300000,
              shiftDiscrepancy: 0,
              driver: { id: 'd-1', fullName: 'Tài xế Test', phone: '0901', licensePlate: '51A' },
              shop: { id: 's-1', fullName: 'Shop Test', phone: '0902', email: null },
              feePayer: 'RECEIVER',
              codAmount: 300000,
              deliveryFee: 25000,
              insuranceFee: 5000,
              driverCollectAmount: 330000,
              podCodCollected: 300000,
              podShortfallAmount: 30000,
              shortfallAmount: 30000,
              reason: 'Thu thiếu 30.000đ tại POD',
              allowedResolutions: ['DRIVER_DEBT_CONFIRMED', 'ADJUST_SHOP_COD'],
              shortfallResolution: null,
              shortfallResolvedBy: null,
              shortfallResolvedByName: null,
              shortfallResolvedAt: null,
              shortfallResolutionNote: null,
              driverDebtAmount: 0,
              settledShopCodAmount: null,
              platformFeeCollected: null,
              updatedAt: new Date().toISOString(),
            },
          ],
        }),
      });
    });

    await page.route(`**/api/settlements/shortfalls/${orderId}`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          order: {
            id: orderId,
            code: 'ORD-409-TEST',
            status: 'DELIVERED',
            feePayer: 'RECEIVER',
            codAmount: 300000,
            deliveryFee: 25000,
            insuranceFee: 5000,
            driverCollectAmount: 330000,
            codSettlementStatus: 'SHORTFALL_PENDING_REVIEW',
            shortfallAmount: 30000,
            shortfallResolution: null,
            shortfallResolvedBy: null,
            shortfallResolvedByName: null,
            shortfallResolvedAt: null,
            shortfallResolutionNote: null,
            driverDebtAmount: 0,
            settledShopCodAmount: null,
            platformFeeCollected: null,
          },
          pod: { id: 'p-1', stopId: 'st-1', codCollected: 300000, photoUrl: null, confirmedAt: null },
          shift: {
            id: 'sh-409',
            status: 'CLOSED',
            startTime: null,
            endTime: null,
            codCollected: 300000,
            codSubmitted: 300000,
            discrepancy: 0,
            reconciledBy: null,
            reconciledAt: null,
          },
          driver: { id: 'd-1', fullName: 'Tài xế Test', phone: '0901', licensePlate: '51A' },
          shop: { id: 's-1', fullName: 'Shop Test', phone: '0902', email: null },
          classification: {
            shortfallType: 'POD_SHORTFALL',
            resolutionStatus: 'PENDING',
            podShortfallAmount: 30000,
            shiftDiscrepancy: 0,
            effectiveShortfallAmount: 30000,
            reason: 'Thu thiếu 30.000đ tại POD',
            allowedResolutions: ['DRIVER_DEBT_CONFIRMED', 'ADJUST_SHOP_COD'],
          },
          accountingPreview: {
            DRIVER_DEBT_CONFIRMED: {
              codAmount: 300000,
              totalFee: 30000,
              driverCollectAmount: 330000,
              podCodCollected: 300000,
              driverDebtAmount: 30000,
              settledShopCodAmount: 300000,
              platformFeeCollected: 30000,
              expectedShippingFeeDeducted: 0,
              expectedNetItemAmount: 300000,
              accountingBalanced: true,
            },
            ADJUST_SHOP_COD: {
              codAmount: 300000,
              totalFee: 30000,
              driverCollectAmount: 330000,
              podCodCollected: 300000,
              driverDebtAmount: 0,
              settledShopCodAmount: 270000,
              platformFeeCollected: 30000,
              expectedShippingFeeDeducted: 0,
              expectedNetItemAmount: 270000,
              accountingBalanced: true,
            },
          },
        }),
      });
    });

    await page.route(`**/api/settlements/orders/${orderId}/resolve-shortfall`, async (route) => {
      postCount += 1;
      await new Promise((r) => setTimeout(r, 250));
      await route.fulfill({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({
          message: 'Đơn hàng này đã được xử lý shortfall trước đó (không thể xử lý trùng lặp).',
        }),
      });
    });

    await page.goto('/dashboard/finance/shortfalls', { waitUntil: 'networkidle' });
    await page.getByTestId(`btn-open-shortfall-${orderId}`).click();
    await expect(page.getByTestId('shortfall-detail-content')).toBeVisible();

    await page.fill('#input-shortfall-note', 'Kiểm tra chống double-submit và 409 Conflict');
    await page.click('#btn-prepare-resolve-shortfall');

    await expect(page.locator('#btn-confirm-resolve-shortfall')).toBeVisible();
    // Rapid synchronous double-click to prove double-submit guard (ref + disabled) prevents duplicate POST
    await page.evaluate(() => {
      const btn = document.getElementById('btn-confirm-resolve-shortfall') as HTMLButtonElement | null;
      btn?.click();
      btn?.click();
    });

    await expect(page.getByTestId('shortfall-conflict-alert')).toContainText('HTTP 409 Conflict');
    expect(postCount).toBe(1);
  });
});
