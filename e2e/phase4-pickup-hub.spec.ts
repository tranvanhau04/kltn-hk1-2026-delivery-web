import { test, expect } from '@playwright/test';

const API_BASE = 'http://localhost:3001/api';

test.describe.serial('SmartExpress Phase 4 – Internal Pickups & Hub Intake E2E', () => {
  const suffix = String(Date.now()).slice(-6);
  const shopPhone = `0961${suffix}`;
  const shopPassword = 'Password@123';

  let shopToken = '';
  let adminToken = '';
  let driverToken = '';
  let driverId = '';
  let hub1Id = '';
  let orderCode = '';
  let orderId = '';
  let pickupTaskId = '';

  test('1. Seed real Customer order & verify RBAC blocks CUSTOMER on /pickups and /hub-intake', async ({
    page,
    request,
  }) => {
    // 1. Register test customer via real Backend API
    const regRes = await request.post(`${API_BASE}/auth/register`, {
      data: {
        fullName: `Phase4 Web Shop ${suffix}`,
        phone: shopPhone,
        password: shopPassword,
      },
    });
    expect(regRes.status()).toBe(201);
    const regBody = await regRes.json();
    shopToken = regBody.accessToken;

    // 2. Create a real DOOR_PICKUP customer order (CREATED)
    const createRes = await request.post(`${API_BASE}/customer/orders`, {
      headers: { Authorization: `Bearer ${shopToken}` },
      data: {
        pickupMethod: 'DOOR_PICKUP',
        serviceType: 'STANDARD',
        feePayer: 'RECEIVER',
        senderName: `Phase4 Web Shop ${suffix}`,
        senderPhone: shopPhone,
        pickupAddress: '12 Nguyễn Văn Bảo, Gò Vấp, TP.HCM',
        pickupLatitude: 10.8222,
        pickupLongitude: 106.6875,
        receiverName: 'Khách Nhận Phase4',
        receiverPhone: '0901122334',
        deliveryAddress: '45 Điện Biên Phủ, Bình Thạnh, TP.HCM',
        deliveryLatitude: 10.7983,
        deliveryLongitude: 106.7118,
        itemName: 'Tai nghe Bluetooth',
        weightKg: 1.2,
        declaredValue: 400000,
        codAmount: 350000,
      },
    });
    expect(createRes.status()).toBe(201);
    const orderBody = await createRes.json();
    orderId = orderBody.id;
    orderCode = orderBody.code;
    expect(orderBody.status).toBe('CREATED');

    // 3. Log in as CUSTOMER on Web -> verify /pickups and /hub-intake redirect immediately to /portal/orders
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.fill('#login-identifier', shopPhone);
    await page.fill('#login-password', shopPassword);
    await page.click('#btn-sign-in');
    await page.waitForURL('**/portal/orders', { timeout: 15000 });

    await page.goto('/pickups', { waitUntil: 'networkidle' });
    await page.waitForURL('**/portal/orders', { timeout: 15000 });

    await page.goto('/hub-intake', { waitUntil: 'networkidle' });
    await page.waitForURL('**/portal/orders', { timeout: 15000 });
  });

  test('2. Dispatcher confirms order & assigns pickup driver on /pickups UI', async ({
    page,
    request,
  }) => {
    // Sign in as Admin via UI
    await page.goto('/login', { waitUntil: 'networkidle' });
    // Clear previous customer session
    await page.evaluate(() => localStorage.clear());
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.fill('#login-identifier', 'admin@smartexpress.vn');
    await page.fill('#login-password', '123456');
    await page.click('#btn-sign-in');
    await page.waitForURL('**/dashboard', { timeout: 15000 });

    // Grab admin token via API for helper lookups
    const adminApiLogin = await request.post(`${API_BASE}/auth/login`, {
      data: { identifier: 'admin@smartexpress.vn', password: '123456' },
    });
    expect(adminApiLogin.status()).toBe(200);
    adminToken = (await adminApiLogin.json()).accessToken;
    expect(adminToken).toBeTruthy();

    const depotsRes = await request.get(`${API_BASE}/depots`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const depots = await depotsRes.json();
    hub1Id = depots[0].id;

    // Login real seeded driver (Hub 01) via API for Mobile pickup execution simulation
    const drvLogin = await request.post(`${API_BASE}/auth/login`, {
      data: { identifier: 'driver1@smartexpress.vn', password: '123456' },
    });
    expect(drvLogin.status()).toBe(200);
    const drvBody = await drvLogin.json();
    driverToken = drvBody.accessToken;
    driverId = drvBody.user.id;

    // Navigate to /pickups via Sidebar link
    await page.click('a[href="/pickups"]');
    await page.waitForURL('**/pickups', { timeout: 15000 });
    await expect(page.getByText('Điều phối lấy hàng First-Mile')).toBeVisible();

    // Search for our newly created order
    const searchInput = page.locator('input[placeholder*="Tìm mã đơn"]').first();
    await searchInput.fill(orderCode);
    await expect(page.getByText(orderCode)).toBeVisible({ timeout: 10000 });

    // Step A: Click "Duyệt đơn" (CREATED -> CONFIRMED) on the exact order row (avoid disabled bulk toolbar button)
    await page.locator('tr', { hasText: orderCode }).getByRole('button', { name: /Duyệt đơn/i }).click();
    await expect(page.getByText(`Duyệt đơn hàng (${orderCode})`)).toBeVisible();
    await page.getByRole('button', { name: /Xác nhận duyệt/i }).click();
    await expect(page.getByText('Đã xác nhận', { exact: true }).first()).toBeVisible({ timeout: 10000 });

    // Step B: Click "Phân công lấy" (CONFIRMED -> PICKUP_ASSIGNED) on the exact order row
    await page.locator('tr', { hasText: orderCode }).getByRole('button', { name: /Phân công lấy/i }).click();
    await expect(page.getByText(`Phân công tài xế lấy hàng (${orderCode})`)).toBeVisible();

    const modal = page.locator('form').last();
    await modal.locator('select').nth(0).selectOption(hub1Id);
    await modal.locator('select').nth(1).selectOption(driverId);
    await page.getByRole('button', { name: /Xác nhận phân công/i }).click();

    // Wait for modal to close and tasks table to show our order with ASSIGNED
    await expect(page.getByText(`Phân công tài xế lấy hàng (${orderCode})`)).toBeHidden({ timeout: 10000 });
    await expect(page.locator('td', { hasText: orderCode }).first()).toBeVisible({ timeout: 10000 });

    // Fetch created pickupTaskId from driver API
    const drvPickups = await request.get(`${API_BASE}/driver/pickups`, {
      headers: { Authorization: `Bearer ${driverToken}` },
    });
    const drvPickupsBody = await drvPickups.json();
    const myTask = drvPickupsBody.data.find(
      (t: { order?: { id: string } }) => t.order?.id === orderId,
    );
    expect(myTask).toBeTruthy();
    pickupTaskId = myTask.id;

    // Driver executes full Mobile Pickup lifecycle: START -> PICKED_UP -> HANDOVER_HUB
    const startRes = await request.patch(`${API_BASE}/driver/pickups/${pickupTaskId}/start`, {
      headers: { Authorization: `Bearer ${driverToken}` },
    });
    expect(startRes.status()).toBe(200);

    const pickedRes = await request.post(`${API_BASE}/driver/pickups/${pickupTaskId}/picked-up`, {
      headers: { Authorization: `Bearer ${driverToken}` },
      data: { note: 'Đã nhận kiện tại Shop' },
    });
    expect(pickedRes.status()).toBe(200);

    const handoverRes = await request.post(
      `${API_BASE}/driver/pickups/${pickupTaskId}/handover-hub`,
      {
        headers: { Authorization: `Bearer ${driverToken}` },
        data: { note: 'Đã giao quầy Hub' },
      },
    );
    expect(handoverRes.status()).toBe(200);
    const handoverBody = await handoverRes.json();
    expect(handoverBody.data.status).toBe('HANDOVER_PENDING');
    expect(handoverBody.data.order.status).toBe('PICKED_UP');
  });

  test('3. Hub staff scans inbound & sorts order into VRP Pool on /hub-intake UI', async ({
    page,
    request,
  }) => {
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.evaluate(() => localStorage.clear());
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.fill('#login-identifier', 'admin@smartexpress.vn');
    await page.fill('#login-password', '123456');
    await page.click('#btn-sign-in');
    await page.waitForURL('**/dashboard', { timeout: 15000 });

    await page.click('a[href="/hub-intake"]');
    await page.waitForURL('**/hub-intake', { timeout: 15000 });
    await expect(page.getByText('Nhập kho Hub & Phân loại vào VRP')).toBeVisible();

    // Quick lookup by waybill code
    await page.fill('input[placeholder*="Quét hoặc nhập mã vận đơn"]', orderCode);
    await page.getByRole('button', { name: /Tra cứu mã/i }).click();
    await expect(page.getByText(/Sẵn sàng xác nhận nhập kho/i)).toBeVisible({ timeout: 10000 });

    // Confirm Inbound -> AT_HUB
    await page.getByRole('button', { name: /Xác nhận nhập kho/i }).first().click();
    await expect(page.getByText(`Xác nhận nhập kho Hub (${orderCode})`)).toBeVisible();
    await page.getByRole('button', { name: /Xác nhận nhập kho \(AT_HUB\)/i }).click();

    // Wait for inbound modal to close and sorting tab table to show our order
    await expect(page.getByText(`Xác nhận nhập kho Hub (${orderCode})`)).toBeHidden({ timeout: 10000 });
    await expect(page.locator('td', { hasText: orderCode }).first()).toBeVisible({ timeout: 10000 });

    // Click "Phân loại vào VRP" -> select Hub 01 (same as pickup hub) so it enters VRP Pool (NEW) instead of transfer
    await page.locator('tr', { hasText: orderCode }).getByRole('button', { name: /Phân loại vào VRP/i }).click();
    await expect(page.getByText(`Phân loại & Đưa vào VRP (${orderCode})`)).toBeVisible();
    await page.locator('form').last().locator('select').first().selectOption(hub1Id);
    await page.getByRole('button', { name: /Đưa vào VRP Pool \(NEW\)/i }).click();

    // Verify order is now in VRP pool via Backend API
    await page.waitForTimeout(500);
    const poolRes = await request.get(`${API_BASE}/orders/pool`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(poolRes.status()).toBe(200);
    const poolData = await poolRes.json();
    const poolList = Array.isArray(poolData) ? poolData : poolData.data;
    expect(poolList.some((o: { code: string }) => o.code === orderCode)).toBe(true);
  });
});
