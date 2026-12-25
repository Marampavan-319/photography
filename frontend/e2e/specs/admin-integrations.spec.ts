import { expect, test } from '@playwright/test';

const ADMIN_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const MFG_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
const ORDER_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1';
const ADMIN_AUTH_KEY = 'mp_admin_auth_v1';

async function seedAdmin(page: import('@playwright/test').Page) {
  await page.goto('/admin/login');
  await page.evaluate(
    ({ key, userId }) => {
      window.localStorage.setItem(
        key,
        JSON.stringify({
          accessToken: 'admin-jwt',
          refreshToken: 'admin-refresh',
          expiresAt: Math.floor(Date.now() / 1000) + 3600,
          expiresIn: 3600,
          userId,
          email: 'admin@example.com',
        })
      );
    },
    { key: ADMIN_AUTH_KEY, userId: ADMIN_ID }
  );
  await page.route('**/api/v1/auth/me', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          user: { id: ADMIN_ID, email: 'admin@example.com' },
          access: { userId: ADMIN_ID, role: 'admin', active: true, profileId: ADMIN_ID },
        },
      }),
    });
  });
  await page.route('**/api/v1/admin/profile', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          profile: {
            userId: ADMIN_ID,
            email: 'admin@example.com',
            name: 'Admin User',
            phone: '',
            city: '',
            role: 'admin',
            active: true,
          },
        },
      }),
    });
  });
}

test.describe('Admin dashboard, pagination, and order assignment', () => {
  test('loads dashboard KPIs from GET /api/v1/admin/dashboard', async ({ page }) => {
    await seedAdmin(page);
    let hitDashboard = false;

    await page.route('**/api/v1/admin/dashboard', async (route) => {
      hitDashboard = true;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            orders: { total: 42, unassigned: 5, byStage: { '8': 19 }, totalRevenue: 98500 },
            inventory: { totalSkus: 62, activeSkus: 62, lowStockSkus: 2 },
            support: { total: 7, open: 3 },
          },
        }),
      });
    });
    await page.route('**/api/v1/admin/customers*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { items: [], total: 25, limit: 20, offset: 0 } }),
      });
    });
    await page.route('**/api/v1/admin/manufacturers', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items: [{ id: MFG_ID, name: 'Print House', email: 'ph@example.com', phone: '', active: true, createdAt: '' }],
            total: 1,
          },
        }),
      });
    });

    await page.goto('/admin/dashboard');
    await expect(page.getByText('42', { exact: true })).toBeVisible();
    await expect(page.getByText('19 delivered')).toBeVisible();
    expect(hitDashboard).toBe(true);
  });

  test('paginates customers via limit and offset parameters', async ({ page }) => {
    await seedAdmin(page);
    const seenOffsets: string[] = [];

    await page.route('**/api/v1/admin/customers*', async (route) => {
      const url = new URL(route.request().url());
      const offset = url.searchParams.get('offset') ?? '0';
      seenOffsets.push(offset);
      const isPage2 = offset === '20';
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items: [
              {
                id: isPage2 ? 'cust-21' : 'cust-1',
                email: isPage2 ? 'p2@example.com' : 'p1@example.com',
                name: isPage2 ? 'Page Two Buyer' : 'Page One Buyer',
                phone: '',
                city: 'Bengaluru',
                active: true,
                createdAt: '2026-12-20T00:00:00.000Z',
              },
            ],
            total: 25,
            limit: 20,
            offset: Number(offset),
          },
        }),
      });
    });

    await page.goto('/admin/dashboard/customers');
    await expect(page.getByText('Page One Buyer')).toBeVisible();
    await expect(page.getByText('Page 1 of 2')).toBeVisible();
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByText('Page Two Buyer')).toBeVisible();
    expect(seenOffsets).toContain('0');
    expect(seenOffsets).toContain('20');
  });

  test('assigns a manufacturer from Admin order detail via PATCH /api/v1/admin/orders/:id/assign', async ({ page }) => {
    await seedAdmin(page);
    let assignedPayload: unknown = null;
    let currentManufacturerId: string | null = null;

    await page.route('**/api/v1/admin/orders?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items: [
              {
                id: ORDER_ID,
                orderNumber: 'MP-ORDER001',
                customerId: 'cust-1',
                requestId: '11111111-1111-4111-8111-111111111111',
                manufacturerId: currentManufacturerId,
                createdAt: '2026-12-24T06:00:00.000Z',
                customerName: 'Alice',
                customerEmail: 'alice@example.com',
                customerPhone: '9999999999',
                deliveryAddress: '123 Studio St',
                deliveryNotes: '',
                stageIndex: 0,
                status: 'Order Placed',
                paymentStatus: 'Pending',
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

    await page.route('**/api/v1/admin/manufacturers', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items: [{ id: MFG_ID, name: 'Print House', email: 'ph@example.com', phone: '', active: true, createdAt: '' }],
            total: 1,
          },
        }),
      });
    });

    await page.route(`**/api/v1/admin/orders/${ORDER_ID}/assign`, async (route) => {
      assignedPayload = route.request().postDataJSON();
      currentManufacturerId = MFG_ID;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { order: { id: ORDER_ID, manufacturerId: MFG_ID } } }),
      });
    });

    await page.goto(`/admin/dashboard/orders/${ORDER_ID}`);
    await page.getByLabel('Assign manufacturer').selectOption(MFG_ID);
    await expect(page.getByRole('status')).toContainText('Print House');
    expect(assignedPayload).toEqual({ manufacturerId: MFG_ID });
  });
});
