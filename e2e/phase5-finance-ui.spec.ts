import { test, expect } from '@playwright/test';
import { execFileSync } from 'child_process';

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

test.describe.serial('SmartExpress Phase 5.5 — Web Finance UI Live E2E', () => {
  const suffix = String(Date.now()).slice(-6);
  const shopAPhone = `0971${suffix}`;
  const shopBPhone = `0972${suffix}`;
  const password = 'Password@123';

  let shopAId = '';
  let shopAToken = '';
  let shopBId = '';
  let shopBToken = '';
  let adminToken = '';

  let orderA1Id = ''; // DELIVERED + RECONCILED_AT_HUB (Flow 1 -> Mark Paid)
  let orderA1Code = '';
  let orderA2Id = ''; // RETURNED + RETURN_FEE_PENDING (Flow 2 -> Finalize Offset + Debt)
  let orderA2Code = '';
  let orderA3Id = ''; // DELIVERED + RECONCILED_AT_HUB (Flow 3 -> Cancel -> Restored)
  let orderA3Code = '';
  let orderB1Id = ''; // Shop B DELIVERED + RECONCILED_AT_HUB (Anti-IDOR target)

  let shopAPaidPayoutId = '';
  let shopBPayoutId = '';

  test.beforeAll(async ({ request }) => {
    // 1. Register Shop A & Shop B
    const regA = await request.post(`${API_BASE}/auth/register`, {
      data: { fullName: `Phase55 Shop A ${suffix}`, phone: shopAPhone, password },
    });
    expect(regA.status()).toBe(201);
    const bodyA = await regA.json();
    shopAToken = bodyA.accessToken;
    shopAId = bodyA.user.id;

    const regB = await request.post(`${API_BASE}/auth/register`, {
      data: { fullName: `Phase55 Shop B ${suffix}`, phone: shopBPhone, password },
    });
    expect(regB.status()).toBe(201);
    const bodyB = await regB.json();
    shopBToken = bodyB.accessToken;
    shopBId = bodyB.user.id;

    // 2. Admin login via API
    const adminLogin = await request.post(`${API_BASE}/auth/login`, {
      data: { identifier: 'admin@smartexpress.vn', password: '123456' },
    });
    expect(adminLogin.status()).toBe(200);
    adminToken = (await adminLogin.json()).accessToken;

    const createOrder = async (
      token: string,
      senderName: string,
      senderPhone: string,
      opts: { codAmount: number; feePayer: 'SENDER' | 'RECEIVER'; itemName: string },
    ) => {
      const res = await request.post(`${API_BASE}/customer/orders`, {
        headers: { Authorization: `Bearer ${token}` },
        data: {
          pickupMethod: 'DOOR_PICKUP',
          serviceType: 'STANDARD',
          feePayer: opts.feePayer,
          senderName,
          senderPhone,
          pickupAddress: '12 Nguyễn Văn Bảo, Gò Vấp, TP.HCM',
          pickupLatitude: 10.8222,
          pickupLongitude: 106.6875,
          receiverName: 'Khách Nhận Finance E2E',
          receiverPhone: '0901122334',
          deliveryAddress: '45 Điện Biên Phủ, Bình Thạnh, TP.HCM',
          deliveryLatitude: 10.7983,
          deliveryLongitude: 106.7118,
          itemName: opts.itemName,
          weightKg: 1.0,
          declaredValue: 300000,
          codAmount: opts.codAmount,
        },
      });
      expect(res.status()).toBe(201);
      return (await res.json()) as { id: string; code: string };
    };

    const oA1 = await createOrder(shopAToken, `Phase55 Shop A ${suffix}`, shopAPhone, {
      codAmount: 400000,
      feePayer: 'SENDER',
      itemName: 'Flow1 Paid Item',
    });
    orderA1Id = oA1.id;
    orderA1Code = oA1.code;

    const oA2 = await createOrder(shopAToken, `Phase55 Shop A ${suffix}`, shopAPhone, {
      codAmount: 0,
      feePayer: 'SENDER',
      itemName: 'Flow2 Return Item',
    });
    orderA2Id = oA2.id;
    orderA2Code = oA2.code;

    const oA3 = await createOrder(shopAToken, `Phase55 Shop A ${suffix}`, shopAPhone, {
      codAmount: 200000,
      feePayer: 'RECEIVER',
      itemName: 'Flow3 Cancel Item',
    });
    orderA3Id = oA3.id;
    orderA3Code = oA3.code;

    const oB1 = await createOrder(shopBToken, `Phase55 Shop B ${suffix}`, shopBPhone, {
      codAmount: 350000,
      feePayer: 'RECEIVER',
      itemName: 'ShopB AntiIDOR Item',
    });
    orderB1Id = oB1.id;

    // 3. Transition ONLY our 4 temporary test orders into eligible COD settlement states in live MySQL
    runMysql(`
      UPDATE orders
      SET status = 'DELIVERED',
          cod_settlement_status = 'RECONCILED_AT_HUB',
          settled_shop_cod_amount = cod_amount
      WHERE id IN ('${orderA1Id}', '${orderA3Id}', '${orderB1Id}');

      UPDATE orders
      SET status = 'RETURNED',
          cod_settlement_status = 'RETURN_FEE_PENDING',
          settled_shop_cod_amount = 0
      WHERE id = '${orderA2Id}';
    `);

    // 4. Create one payout for Shop B via API so we can test CUSTOMER A anti-IDOR 403
    const createB = await request.post(`${API_BASE}/settlements/payouts`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: { customerId: shopBId, orderIds: [orderB1Id] },
    });
    expect(createB.status()).toBe(201);
    shopBPayoutId = (await createB.json()).payout.id;
  });

  test.afterAll(async () => {
    if (!shopAId || !shopBId) return;
    runMysql(`
      DELETE FROM cod_payout_items WHERE payout_id IN (
        SELECT id FROM cod_payouts WHERE customer_id IN ('${shopAId}', '${shopBId}')
      );
      DELETE FROM shop_debt_ledgers WHERE customer_id IN ('${shopAId}', '${shopBId}');
      DELETE FROM cod_payouts WHERE customer_id IN ('${shopAId}', '${shopBId}');
      DELETE FROM pickup_tasks WHERE order_id IN (
        SELECT id FROM orders WHERE customer_id IN ('${shopAId}', '${shopBId}')
      );
      DELETE FROM order_status_histories WHERE order_id IN (
        SELECT id FROM orders WHERE customer_id IN ('${shopAId}', '${shopBId}')
      );
      DELETE FROM orders WHERE customer_id IN ('${shopAId}', '${shopBId}');
      DELETE FROM users WHERE id IN ('${shopAId}', '${shopBId}');
    `);
  });

  test('1. ADMIN Flow 1 — Create Payout (DRAFT) -> Confirm -> Mark Paid', async ({ page }) => {
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.fill('#login-identifier', 'admin@smartexpress.vn');
    await page.fill('#login-password', '123456');
    await page.click('#btn-sign-in');
    await page.waitForURL('**/dashboard', { timeout: 15000 });

    // Open Finance Dashboard via Sidebar
    await page.click('a[href="/dashboard/finance"]');
    await page.waitForURL('**/dashboard/finance', { timeout: 15000 });
    await expect(page.getByText('Tổng quan Tài chính COD')).toBeVisible();
    await expect(page.getByTestId('kpi-total-cod')).toBeVisible();

    // Navigate to Create Payout
    await page.click('#btn-dashboard-create-payout');
    await page.waitForURL('**/dashboard/finance/payouts/create', { timeout: 15000 });

    // Select Shop A
    await page.selectOption('#select-create-payout-shop', shopAId);
    await expect(page.getByTestId(`eligible-order-${orderA1Id}`)).toBeVisible();
    await expect(page.getByTestId(`eligible-order-${orderA2Id}`)).toBeVisible();
    await expect(page.getByTestId(`eligible-order-${orderA3Id}`)).toBeVisible();

    // Uncheck Order A2 and Order A3 so Flow 1 creates payout with Order A1 only (positive net)
    await page.getByLabel(`Chọn đơn ${orderA2Code}`).uncheck();
    await page.getByLabel(`Chọn đơn ${orderA3Code}`).uncheck();

    // Fill optional bank info
    await page.fill('#input-bank-name', 'Vietcombank');
    await page.fill('#input-bank-account', '0123456789');
    await page.fill('#input-bank-holder', 'PHASE55 SHOP A');

    // Create DRAFT payout
    await page.click('#btn-open-create-payout-modal');
    await page.click('#btn-confirm-create-payout');
    await page.waitForURL(/\/dashboard\/finance\/payouts\/(?!create)[0-9a-f-]+$/i, {
      timeout: 15000,
    });

    shopAPaidPayoutId = page.url().split('/').pop() || '';
    expect(shopAPaidPayoutId.length).toBeGreaterThan(10);

    await expect(page.locator('[data-payout-status="DRAFT"]')).toHaveText('Nháp');

    // Confirm DRAFT -> CONFIRMED
    await page.click('#btn-open-confirm-payout');
    await page.click('#btn-confirm-payout-submit');
    await expect(page.locator('[data-payout-status="CONFIRMED"]')).toHaveText('Đã xác nhận');
    await expect(page.locator('#btn-open-mark-paid')).toBeVisible();
    await expect(page.locator('#btn-open-finalize-offset')).toHaveCount(0);

    // Mark Paid CONFIRMED -> PAID
    await page.click('#btn-open-mark-paid');
    await page.fill('#input-payment-reference', 'VCB-FT261205-E2E01');
    await page.fill('#input-mark-paid-note', 'Chuyen khoan thanh toan E2E Flow 1');
    await page.click('#btn-mark-paid-submit');

    await expect(page.locator('[data-payout-status="PAID"]')).toHaveText('Đã thanh toán');
    await expect(page.getByTestId('payout-payment-ref')).toHaveText('VCB-FT261205-E2E01');
    // Terminal state: all mutation buttons must be gone
    await expect(page.locator('#btn-open-confirm-payout')).toHaveCount(0);
    await expect(page.locator('#btn-open-mark-paid')).toHaveCount(0);
    await expect(page.locator('#btn-open-finalize-offset')).toHaveCount(0);
    await expect(page.locator('#btn-open-cancel-payout')).toHaveCount(0);
  });

  test('2. ADMIN Flow 2 — Negative Period -> Finalize Offset (DEBT_CARRIED_FORWARD) + Manual Debt Payment', async ({
    page,
  }) => {
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.fill('#login-identifier', 'admin@smartexpress.vn');
    await page.fill('#login-password', '123456');
    await page.click('#btn-sign-in');
    await page.waitForURL('**/dashboard', { timeout: 15000 });

    await page.goto('/dashboard/finance/payouts/create', { waitUntil: 'networkidle' });
    await page.selectOption('#select-create-payout-shop', shopAId);

    // Only Order A2 (RETURNED) and Order A3 remain; uncheck A3 to test pure negative period
    await expect(page.getByTestId(`eligible-order-${orderA2Id}`)).toBeVisible();
    await page.getByLabel(`Chọn đơn ${orderA3Code}`).uncheck();

    await expect(page.getByTestId('create-preview-net-payout')).toContainText('0');

    await page.click('#btn-open-create-payout-modal');
    await page.click('#btn-confirm-create-payout');
    await page.waitForURL(/\/dashboard\/finance\/payouts\/(?!create)[0-9a-f-]+$/i, {
      timeout: 15000,
    });

    // Confirm DRAFT -> CONFIRMED
    await page.click('#btn-open-confirm-payout');
    await page.click('#btn-confirm-payout-submit');
    await expect(page.locator('[data-payout-status="CONFIRMED"]')).toHaveText('Đã xác nhận');

    // Net === 0 -> Finalize Offset visible, Mark Paid hidden
    await expect(page.locator('#btn-open-finalize-offset')).toBeVisible();
    await expect(page.locator('#btn-open-mark-paid')).toHaveCount(0);

    // Finalize Offset -> DEBT_CARRIED_FORWARD + linked DEBT_ACCRUED ledger entry
    await page.click('#btn-open-finalize-offset');
    await page.fill('#input-offset-note', 'Chot chuyen no phi hoan hang E2E');
    await page.click('#btn-finalize-offset-submit');

    await expect(page.locator('[data-payout-status="DEBT_CARRIED_FORWARD"]')).toHaveText(
      'Chuyển nợ kỳ sau',
    );
    await expect(page.getByText('Phát sinh nợ', { exact: true })).toBeVisible();

    // Go to Shop Debts page -> select Shop A -> record manual debt payment -> balance becomes 0
    await page.goto('/dashboard/finance/debts', { waitUntil: 'networkidle' });
    await page.getByTestId(`shop-debt-item-${shopAId}`).click();
    await expect(page.getByTestId('selected-shop-debt-balance')).not.toHaveText('0 ₫');

    await page.click('#btn-open-record-debt-payment');
    await page.fill('#input-debt-ref', 'FT-DEBT-E2E01');
    await page.fill('#input-debt-note', 'Shop A chuyen khoan tat toan cong no E2E');
    await page.click('#btn-debt-payment-submit');

    await expect(page.getByTestId('selected-shop-debt-balance')).toContainText('0');
    await expect(
      page.locator('table').getByText('Thanh toán trực tiếp', { exact: true }),
    ).toBeVisible();
  });

  test('3. ADMIN Flow 3 — Create Payout -> Cancel with Reason -> Order Restored to Eligible', async ({
    page,
  }) => {
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.fill('#login-identifier', 'admin@smartexpress.vn');
    await page.fill('#login-password', '123456');
    await page.click('#btn-sign-in');
    await page.waitForURL('**/dashboard', { timeout: 15000 });

    await page.goto('/dashboard/finance/payouts/create', { waitUntil: 'networkidle' });
    await page.selectOption('#select-create-payout-shop', shopAId);
    await expect(page.getByTestId(`eligible-order-${orderA3Id}`)).toBeVisible();

    await page.click('#btn-open-create-payout-modal');
    await page.click('#btn-confirm-create-payout');
    await page.waitForURL(/\/dashboard\/finance\/payouts\/(?!create)[0-9a-f-]+$/i, {
      timeout: 15000,
    });

    // Cancel DRAFT payout with mandatory reason
    await page.click('#btn-open-cancel-payout');
    await page.fill('#input-cancel-reason', 'Huy phieu de tach ky doi soat ke toan E2E');
    await page.click('#btn-cancel-payout-submit');

    await expect(page.locator('[data-payout-status="CANCELLED"]')).toHaveText('Đã hủy');
    await expect(page.getByTestId('payout-cancelled-banner')).toContainText(
      'Huy phieu de tach ky doi soat ke toan E2E',
    );

    // Return to create page and verify Order A3 is restored to eligible orders
    await page.goto('/dashboard/finance/payouts/create', { waitUntil: 'networkidle' });
    await page.selectOption('#select-create-payout-shop', shopAId);
    await expect(page.getByTestId(`eligible-order-${orderA3Id}`)).toBeVisible();

    // Verify Settlement History renders finalized payouts
    await page.goto('/dashboard/finance/settlements', { waitUntil: 'networkidle' });
    await expect(page.getByText('VCB-FT261205-E2E01')).toBeVisible();
  });

  test('4. CUSTOMER Flow — Portal Finance Read-Only, Anti-IDOR 403, and RBAC Redirect', async ({
    page,
  }) => {
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.evaluate(() => localStorage.clear());
    await page.goto('/login', { waitUntil: 'networkidle' });

    await page.fill('#login-identifier', shopAPhone);
    await page.fill('#login-password', password);
    await page.click('#btn-sign-in');
    await page.waitForURL('**/portal/orders', { timeout: 15000 });

    // Navigate via CustomerPortalShell link
    await page.click('a[href="/portal/finance"]');
    await page.waitForURL('**/portal/finance', { timeout: 15000 });
    await expect(
      page.getByRole('heading', { name: 'Tài chính & Đối soát COD', level: 1 }),
    ).toBeVisible();
    await expect(page.getByTestId('kpi-customer-expected-cod')).toBeVisible();
    await expect(page.getByTestId('kpi-customer-paid-cod')).toBeVisible();
    await expect(page.getByTestId('customer-latest-payout-card')).toBeVisible();

    // Open own paid payout detail -> strictly read-only
    await page.goto(`/portal/finance/payouts/${shopAPaidPayoutId}`, { waitUntil: 'networkidle' });
    await expect(page.locator('[data-payout-status="PAID"]')).toHaveText('Đã thanh toán');
    await expect(page.getByTestId('payout-payment-ref')).toHaveText('VCB-FT261205-E2E01');
    await expect(page.getByText(orderA1Code)).toBeVisible();
    await expect(page.locator('#btn-open-confirm-payout')).toHaveCount(0);
    await expect(page.locator('#btn-open-mark-paid')).toHaveCount(0);
    await expect(page.locator('#btn-open-finalize-offset')).toHaveCount(0);
    await expect(page.locator('#btn-open-cancel-payout')).toHaveCount(0);

    // Open own Debt Ledger -> strictly read-only
    await page.goto('/portal/finance/debts', { waitUntil: 'networkidle' });
    await expect(page.locator('table').getByText('Phát sinh nợ', { exact: true })).toBeVisible();
    await expect(
      page.locator('table').getByText('Thanh toán trực tiếp', { exact: true }),
    ).toBeVisible();
    await expect(page.locator('#btn-open-record-debt-payment')).toHaveCount(0);

    // Anti-IDOR: Attempt to view Shop B's payout -> 403 Forbidden UI
    await page.goto(`/portal/finance/payouts/${shopBPayoutId}`, { waitUntil: 'networkidle' });
    await expect(page.getByTestId('payout-forbidden-state')).toBeVisible();

    // RBAC: Customer accessing /dashboard/finance -> redirected away to /portal/orders
    await page.goto('/dashboard/finance', { waitUntil: 'networkidle' });
    await page.waitForURL('**/portal/orders', { timeout: 15000 });
  });
});
