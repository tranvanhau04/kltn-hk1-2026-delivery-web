import { test, expect } from '@playwright/test';

const TEST_PHONE = '0981234567';
const TEST_EMAIL = 'e2e_phase3@smartexpress.test';
const TEST_PASSWORD = 'Password@123';

test.describe.serial('SmartExpress Phase 3 – Full Customer Portal & Public Web E2E', () => {
  let createdOrderCode = '';

  test('1. Landing Page renders cleanly & passes Desktop / Tablet / Mobile responsive checks', async ({
    page,
  }) => {
    const viewports = [
      { name: 'Desktop', width: 1280, height: 800 },
      { name: 'Tablet', width: 768, height: 1024 },
      { name: 'Mobile', width: 390, height: 844 },
    ];

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/', { waitUntil: 'networkidle' });
      await expect(page.locator('#hero-cta-create-order')).toBeVisible();
      await expect(page.locator('#hero-cta-track')).toBeVisible();

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `Horizontal overflow on ${vp.name}`).toBeLessThanOrEqual(2);
    }

    // Verify Mobile hamburger menu toggles cleanly
    await page.setViewportSize({ width: 390, height: 844 });
    await page.click('#btn-mobile-menu');
    await expect(page.locator('header a[href="/register"]').last()).toBeVisible();
    await page.click('#btn-mobile-menu');
  });

  test('2. Public Pricing loads 4 live DB rules & estimates live shipping fees via Map Picker', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/pricing', { waitUntil: 'networkidle' });

    await expect(page.getByText('STD_INTRA_CITY')).toBeVisible();
    await expect(page.getByText('EXP_INTRA_CITY')).toBeVisible();
    await expect(page.getByText('STD_INTER_ZONE')).toBeVisible();
    await expect(page.getByText('EXP_INTER_ZONE')).toBeVisible();

    // Pick pickup location via OSM MapPickerModal
    await page.click('#btn-quick-pickup-map');
    await expect(page.locator('#btn-save-location')).toBeVisible();
    await page.click('#btn-save-location');

    // Pick delivery location via OSM MapPickerModal
    await page.click('#btn-quick-delivery-map');
    await expect(page.locator('#btn-save-location')).toBeVisible();
    await page.click('#btn-save-location');

    // Run live POST /api/pricing/estimate
    await page.click('#btn-quick-estimate');
    await expect(page.getByText('Cước vận chuyển').first()).toBeVisible();
    await expect(page.getByText('Tổng tài xế thu hộ')).toBeVisible();
  });

  test('3. Customer Registration (phone only), auto-redirect to /portal/orders & duplicate phone 409 check', async ({
    page,
  }) => {
    await page.goto('/register', { waitUntil: 'networkidle' });
    await page.fill('#reg-fullname', 'Shop E2E Phase 3');
    await page.fill('#reg-phone', TEST_PHONE);
    await page.fill('#reg-password', TEST_PASSWORD);
    await page.fill('#reg-confirm-password', TEST_PASSWORD);
    await page.click('#btn-register-submit');

    await page.waitForURL('**/portal/orders');
    await expect(page.getByText('Đơn hàng của tôi').first()).toBeVisible();

    // Logout and verify duplicate phone error on /register
    await page.click('#btn-portal-logout');
    await page.waitForURL(/\/login/);

    await page.goto('/register', { waitUntil: 'networkidle' });
    await page.fill('#reg-fullname', 'Duplicate Phone User');
    await page.fill('#reg-phone', TEST_PHONE);
    await page.fill('#reg-password', TEST_PASSWORD);
    await page.fill('#reg-confirm-password', TEST_PASSWORD);
    await page.click('#btn-register-submit');

    await expect(page.locator('form [role="alert"]')).toContainText('Số điện thoại đã được sử dụng');
  });

  test('4. Login handles wrong password error cleanly and succeeds with phone identifier', async ({
    page,
  }) => {
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.fill('#login-identifier', TEST_PHONE);
    await page.fill('#login-password', 'WrongPass@999');
    await page.click('#btn-sign-in');

    await expect(page.locator('form [role="alert"]')).toBeVisible();
    expect(page.url()).toContain('/login');

    await page.fill('#login-password', TEST_PASSWORD);
    await page.click('#btn-sign-in');
    await page.waitForURL('**/portal/orders');
  });

  test('5. RBAC Role Guard blocks CUSTOMER from internal /dashboard and /orders', async ({
    page,
  }) => {
    // Login first
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.fill('#login-identifier', TEST_PHONE);
    await page.fill('#login-password', TEST_PASSWORD);
    await page.click('#btn-sign-in');
    await page.waitForURL('**/portal/orders');

    await page.goto('/dashboard');
    await page.waitForURL('**/portal/orders');

    await page.goto('/orders');
    await page.waitForURL('**/portal/orders');
  });

  test('6. Customer Profile views live data (no role/passwordHash) & persists updates', async ({
    page,
  }) => {
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.fill('#login-identifier', TEST_PHONE);
    await page.fill('#login-password', TEST_PASSWORD);
    await page.click('#btn-sign-in');
    await page.waitForURL('**/portal/orders');

    await page.goto('/portal/profile', { waitUntil: 'networkidle' });
    await expect(page.locator('#profile-fullname')).toHaveValue('Shop E2E Phase 3');
    await expect(page.locator('#profile-phone')).toHaveValue(TEST_PHONE);

    const bodyText = await page.locator('main').innerText();
    expect(bodyText).not.toContain('passwordHash');
    expect(bodyText).not.toContain('CUSTOMER');

    await page.fill('#profile-fullname', 'Shop E2E Updated');
    await page.fill('#profile-email', TEST_EMAIL);
    await page.click('#btn-save-profile');
    await expect(page.getByText('Đã cập nhật thông tin tài khoản thành công.')).toBeVisible();

    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.locator('#profile-fullname')).toHaveValue('Shop E2E Updated');
    await expect(page.locator('#profile-email')).toHaveValue(TEST_EMAIL);
  });

  test('7. Address Book CRUD: create 2 addresses with OSM map, switch default, delete default -> auto-promote', async ({
    page,
  }) => {
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.fill('#login-identifier', TEST_PHONE);
    await page.fill('#login-password', TEST_PASSWORD);
    await page.click('#btn-sign-in');
    await page.waitForURL('**/portal/orders');

    await page.goto('/portal/addresses', { waitUntil: 'networkidle' });

    // Create Address 1 (auto-default)
    await page.click('#btn-add-address');
    await page.fill('#addr-label', 'Kho Gò Vấp');
    await page.fill('#addr-contact-name', 'Chủ Shop E2E');
    await page.fill('#addr-contact-phone', TEST_PHONE);
    await page.fill('#addr-line', '12 Nguyễn Văn Bảo');
    await page.fill('#addr-ward', 'Phường 4');
    await page.fill('#addr-district', 'Gò Vấp');
    await page.fill('#addr-city', 'TP.HCM');
    await page.click('#btn-addr-open-map');
    await expect(page.locator('#btn-save-location')).toBeVisible();
    await page.click('#btn-save-location');
    await page.click('#btn-addr-save');

    await expect(page.getByText('Kho Gò Vấp')).toBeVisible();
    await expect(page.getByText('Mặc định').first()).toBeVisible();

    // Create Address 2
    await page.click('#btn-add-address');
    await page.fill('#addr-label', 'Chi nhánh Q1');
    await page.fill('#addr-contact-name', 'Nhân viên Q1');
    await page.fill('#addr-contact-phone', '0909111222');
    await page.fill('#addr-line', '45 Lê Lợi');
    await page.fill('#addr-district', 'Quận 1');
    await page.fill('#addr-city', 'TP.HCM');
    await page.click('#btn-addr-open-map');
    await expect(page.locator('#btn-save-location')).toBeVisible();
    await page.click('#btn-save-location');
    await page.click('#btn-addr-save');

    await expect(page.getByText('Chi nhánh Q1')).toBeVisible();

    // Switch default to Chi nhánh Q1
    await page.getByRole('button', { name: 'Đặt làm mặc định' }).first().click();
    await expect(page.getByText('Mặc định', { exact: true })).toHaveCount(1);

    // Delete Chi nhánh Q1 -> Kho Gò Vấp promoted back to default
    const q1Card = page.locator('.card', { hasText: 'Chi nhánh Q1' });
    await q1Card.getByRole('button', { name: 'Xóa' }).click();
    await page.click('#btn-confirm-delete-address');

    await expect(page.getByText('Chi nhánh Q1')).toHaveCount(0);
    await expect(
      page.locator('.card', { hasText: 'Kho Gò Vấp' }).getByText('Mặc định', { exact: true }),
    ).toBeVisible();
  });

  test('8. Create Order Multi-Step Wizard: live server estimate, RoutePreviewMap, create order, verify & cancel', async ({
    page,
  }) => {
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.fill('#login-identifier', TEST_PHONE);
    await page.fill('#login-password', TEST_PASSWORD);
    await page.click('#btn-sign-in');
    await page.waitForURL('**/portal/orders');

    await page.goto('/portal/create-order', { waitUntil: 'networkidle' });

    // Step 1: Saved Pickup Address (Kho Gò Vấp auto-selected)
    await expect(page.getByText('Kho Gò Vấp')).toBeVisible();
    await page.click('#btn-wizard-next');

    // Step 2: Inline Delivery + Map Picker
    await page.fill('#co-receiver-name', 'Nguyễn Thị Nhận');
    await page.fill('#co-receiver-phone', '0909876543');
    await page.fill('#co-delivery-address', '45 Lê Lợi, Bến Nghé, Quận 1, TP.HCM');
    await page.click('#btn-co-delivery-map');
    await expect(page.locator('#btn-save-location')).toBeVisible();
    await page.click('#btn-save-location');
    await page.click('#btn-wizard-next');

    // Step 3: Package & Service
    await page.fill('#co-item-name', 'Tai nghe Bluetooth E2E');
    await page.fill('#co-weight', '2');
    await page.fill('#co-cod', '300000');
    await page.fill('#co-declared', '1500000');
    await page.selectOption('#co-service-type', 'STANDARD');
    await page.selectOption('#co-fee-payer', 'RECEIVER');
    await page.click('#btn-wizard-next');

    // Step 4: Live Server Pricing Estimate
    await expect(page.locator('#est-delivery-fee')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('#est-insurance-fee')).toBeVisible();
    await expect(page.locator('#est-return-fee')).toBeVisible();
    await expect(page.locator('#est-driver-collect')).toBeVisible();

    // Confirm Order
    await page.click('#btn-confirm-create-order');
    await expect(page.locator('#created-order-code')).toBeVisible({ timeout: 15_000 });
    createdOrderCode = (await page.locator('#created-order-code').innerText()).trim();
    expect(createdOrderCode).toMatch(/^ORD-/);

    // Go to Order Detail
    await page.click('#btn-view-created-order');
    await page.waitForURL('**/portal/orders/**');
    await expect(page.getByText(createdOrderCode)).toBeVisible();
    await expect(page.locator('#btn-open-cancel-order')).toBeVisible();

    // Verify order appears in My Orders list + search works
    await page.goto('/portal/orders', { waitUntil: 'networkidle' });
    await page.fill('#orders-search-input', createdOrderCode);
    await expect(page.getByRole('link', { name: createdOrderCode })).toBeVisible();
    await page.getByRole('link', { name: createdOrderCode }).click();
    await page.waitForURL('**/portal/orders/**');

    // Cancel order
    await page.click('#btn-open-cancel-order');
    await page.fill('#cancel-order-reason', 'Kiểm thử hủy đơn Phase 3');
    await page.click('#btn-confirm-cancel-order');
    await expect(page.getByText('Đã hủy').first()).toBeVisible();
    await expect(page.locator('#btn-open-cancel-order')).toHaveCount(0);
  });

  test('9. Public Tracking works WITHOUT JWT, masks PII, hides financial data & handles 404', async ({
    page,
  }) => {
    expect(createdOrderCode).toMatch(/^ORD-/);

    // Ensure completely logged out
    await page.goto('/track', { waitUntil: 'networkidle' });
    await page.fill('#public-track-input', createdOrderCode);
    await page.click('#btn-public-track-submit');

    await expect(page.locator('#public-track-result')).toBeVisible();
    const resultText = await page.locator('#public-track-result').innerText();

    expect(resultText).toContain(createdOrderCode);
    expect(resultText).toContain('090****543');
    expect(resultText).toContain('Quận 1, TP.HCM');
    // Strictly NO PII or financial figures exposed
    expect(resultText).not.toContain('0909876543');
    expect(resultText).not.toContain('45 Lê Lợi');
    expect(resultText).not.toContain('300.000');

    // Non-existent order code -> clean error state
    await page.fill('#public-track-input', 'ORD-INVALID-9999');
    await page.click('#btn-public-track-submit');
    await expect(page.locator('#public-track-error')).toBeVisible();
  });

  test('10. Mobile Responsive Portal Check (390x844) has zero horizontal overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.fill('#login-identifier', TEST_PHONE);
    await page.fill('#login-password', TEST_PASSWORD);
    await page.click('#btn-sign-in');
    await page.waitForURL('**/portal/orders');

    for (const route of ['/portal/orders', '/portal/create-order', '/portal/addresses', '/portal/profile']) {
      await page.goto(route, { waitUntil: 'networkidle' });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `Mobile overflow on ${route}`).toBeLessThanOrEqual(2);
    }
  });
});
