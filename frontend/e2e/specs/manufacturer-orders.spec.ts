import { expect, test } from '@playwright/test';

const MFG_A_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
const ORDER_A_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1';
const ORDER_B_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2';
const MFG_AUTH_KEY = 'mp_manufacturer_auth_v1';

async function seedMfgA(page: import('@playwright/test').Page) {
  await page.goto('/manufacturer/login');
  await page.evaluate(
    ({ key, userId }) => {
      window.localStorage.setItem(
        key,
        JSON.stringify({
          accessToken: 'mfg-a-jwt',
          refreshToken: 'mfg-a-refresh',
          expiresAt: Math.floor(Date.now() / 1000) + 3600,
          expiresIn: 3600,
          userId,
          email: 'mfga@example.com',
        })
      );
    },
    { key: MFG_AUTH_KEY, userId: MFG_A_ID }
  );
  await page.route('**/api/v1/auth/me', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          user: { id: MFG_A_ID, email: 'mfga@example.com' },
          access: { userId: MFG_A_ID, role: 'manufacturer', active: true, profileId: MFG_A_ID },
        },
      }),
    });
  });
}

test.describe('Manufacturer orders Express consistency and isolation', () => {
  test('loads assigned order list and detail from GET /api/v1/manufacturer/orders', async ({
    page,
  }) => {
    await seedMfgA(page);

    await page.route('**/api/v1/manufacturer/dashboard', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { assignedOrders: { total: 1, byStage: { '1': 1 } }, support: { total: 0, open: 0 } },
        }),
      });
    });
    await page.route('**/api/v1/manufacturer/profile', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            profile: {
              userId: MFG_A_ID,
              email: 'mfga@example.com',
              name: 'Factory A',
              phone: '',
              city: '',
              role: 'manufacturer',
              active: true,
            },
          },
        }),
      });
    });
    await page.route('**/api/v1/manufacturer/orders?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items: [
              {
                id: ORDER_A_ID,
                orderNumber: 'MP-ORDER00A',
                customerId: 'cust-1',
                requestId: '11111111-1111-4111-8111-111111111111',
                manufacturerId: MFG_A_ID,
                createdAt: '2026-12-24T06:00:00.000Z',
                customerName: 'Alice Assigned',
                deliveryAddress: '123 Studio St',
                deliveryNotes: '',
                stageIndex: 1,
                status: 'Order Confirmed',
                paymentStatus: 'Confirmed',
                subtotal: 1000,
                gst: 120,
                total: 1120,
                items: [],
                stageHistory: { '0': '2026-12-24T06:00:00.000Z' },
              },
            ],
            total: 1,
            page: 1,
            limit: 100,
            totalPages: 1,
          },
        }),
      });
    });

    await page.goto('/manufacturer/dashboard?tab=orders');
    await expect(page.getByText('MP-ORDER00A')).toBeVisible();

    await page.goto(`/manufacturer/orders/${ORDER_A_ID}`);
    await expect(page.getByText('Alice Assigned')).toBeVisible();
  });

  test('does not expose another manufacturer order on detail route', async ({ page }) => {
    await seedMfgA(page);

    await page.route('**/api/v1/manufacturer/orders?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { items: [], total: 0, page: 1, limit: 100, totalPages: 1 },
        }),
      });
    });

    await page.goto(`/manufacturer/orders/${ORDER_B_ID}`);
    await expect(page.getByText('Alice Assigned')).not.toBeVisible();
  });

  test('redirects to /manufacturer/login on 401 from orders endpoint', async ({ page }) => {
    await seedMfgA(page);

    await page.route('**/api/v1/manufacturer/orders?*', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { code: 'UNAUTHORIZED', message: 'Expired' },
        }),
      });
    });

    await page.goto(`/manufacturer/orders/${ORDER_A_ID}`);
    await page.waitForURL('**/manufacturer/login');
    const stored = await page.evaluate((key) => window.localStorage.getItem(key), MFG_AUTH_KEY);
    expect(stored).toBeNull();
  });

  test('displays empty state without demo fallback when Express returns zero orders', async ({
    page,
  }) => {
    await seedMfgA(page);

    await page.route('**/api/v1/manufacturer/dashboard', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { assignedOrders: { total: 0, byStage: {} }, support: { total: 0, open: 0 } },
        }),
      });
    });
    await page.route('**/api/v1/manufacturer/profile', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            profile: {
              userId: MFG_A_ID,
              email: 'mfga@example.com',
              name: 'Factory A',
              phone: '',
              city: '',
              role: 'manufacturer',
              active: true,
            },
          },
        }),
      });
    });
    await page.route('**/api/v1/manufacturer/orders?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { items: [], total: 0, page: 1, limit: 100, totalPages: 0 },
        }),
      });
    });

    await page.goto('/manufacturer/dashboard?tab=orders');
    await expect(page.getByText('MP-ORDER00A')).not.toBeVisible();
    await expect(page.getByText(/no orders|no assigned/i).first()).toBeVisible();
  });

  test('shows error state and does not display stale orders when orders API fails', async ({
    page,
  }) => {
    await seedMfgA(page);

    await page.route('**/api/v1/manufacturer/dashboard', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { assignedOrders: { total: 0, byStage: {} }, support: { total: 0, open: 0 } },
        }),
      });
    });
    await page.route('**/api/v1/manufacturer/profile', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            profile: {
              userId: MFG_A_ID,
              email: 'mfga@example.com',
              name: 'Factory A',
              phone: '',
              city: '',
              role: 'manufacturer',
              active: true,
            },
          },
        }),
      });
    });
    await page.route('**/api/v1/manufacturer/orders?*', async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { code: 'INTERNAL_ERROR', message: 'Orders service unavailable' },
        }),
      });
    });

    await page.goto('/manufacturer/dashboard?tab=orders');
    await expect(page.getByText('MP-ORDER00A')).not.toBeVisible();
    await expect(page.getByText('Orders service unavailable')).toBeVisible();
  });
});
