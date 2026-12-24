import { expect, test } from '@playwright/test';

const ADMIN_USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const ADMIN_AUTH_KEY = 'mp_admin_auth_v1';

async function seedValidAdminSession(page: import('@playwright/test').Page) {
  await page.goto('/admin/login');
  await page.evaluate(
    ({ key, userId }) => {
      window.localStorage.setItem(
        key,
        JSON.stringify({
          accessToken: 'admin-valid-jwt',
          refreshToken: 'admin-refresh',
          expiresAt: Math.floor(Date.now() / 1000) + 3600,
          expiresIn: 3600,
          userId,
          email: 'admin@example.com',
        })
      );
    },
    { key: ADMIN_AUTH_KEY, userId: ADMIN_USER_ID }
  );

  await page.route('**/api/v1/auth/me', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          user: { id: ADMIN_USER_ID, email: 'admin@example.com' },
          access: {
            userId: ADMIN_USER_ID,
            role: 'admin',
            active: true,
            profileId: ADMIN_USER_ID,
          },
        },
      }),
    });
  });
}

test.describe('Admin directory UI integration', () => {
  test('loads customers from Express /api/v1/admin/customers with Bearer token', async ({ page }) => {
    await seedValidAdminSession(page);
    let sawBearer = false;

    await page.route('**/api/v1/admin/customers*', async (route) => {
      sawBearer = route.request().headers()['authorization'] === 'Bearer admin-valid-jwt';
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items: [
              {
                id: 'cust-1',
                email: 'alice@example.com',
                name: 'Alice Customer',
                phone: '9999999999',
                city: 'Bengaluru',
                active: true,
                createdAt: '2026-12-20T00:00:00.000Z',
              },
            ],
            total: 1,
            limit: 20,
            offset: 0,
          },
        }),
      });
    });

    await page.goto('/admin/dashboard/customers');
    await expect(page.getByText('Alice Customer')).toBeVisible();
    expect(sawBearer).toBe(true);
  });

  test('loads active and inactive manufacturers from Express /api/v1/admin/manufacturers', async ({ page }) => {
    await seedValidAdminSession(page);
    let calledLegacy = false;

    await page.route('**/api/admin/manufacturers*', async (route) => {
      calledLegacy = true;
      await route.abort();
    });

    await page.route('**/api/v1/admin/manufacturers', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items: [
              {
                id: 'mfg-1',
                name: 'Active Factory',
                email: 'active@factory.example',
                phone: '8888888888',
                active: true,
                createdAt: '2026-12-10T00:00:00.000Z',
              },
              {
                id: 'mfg-2',
                name: 'Paused Factory',
                email: 'paused@factory.example',
                phone: '',
                active: false,
                createdAt: '',
              },
            ],
            total: 2,
          },
        }),
      });
    });

    await page.goto('/admin/dashboard/manufacturers');
    await expect(page.getByText('Active Factory')).toBeVisible();
    await expect(page.getByText('Paused Factory')).toBeVisible();
    expect(calledLegacy).toBe(false);
  });

  test('redirects to /admin/login and clears session on 401 from customer directory', async ({ page }) => {
    await seedValidAdminSession(page);

    await page.route('**/api/v1/admin/customers*', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { code: 'UNAUTHORIZED', message: 'Session expired' },
        }),
      });
    });

    await page.goto('/admin/dashboard/customers');
    await page.waitForURL('**/admin/login');
    const stored = await page.evaluate((key) => window.localStorage.getItem(key), ADMIN_AUTH_KEY);
    expect(stored).toBeNull();
  });

  test('does not expose directory data on 403', async ({ page }) => {
    await seedValidAdminSession(page);

    await page.route('**/api/v1/admin/customers*', async (route) => {
      await route.fulfill({
        status: 403,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { code: 'INSUFFICIENT_PERMISSIONS', message: 'Admin access required' },
        }),
      });
    });

    await page.goto('/admin/dashboard/customers');
    await expect(page.getByText('Admin access required')).toBeVisible();
    await expect(page.getByText('Alice Customer')).not.toBeVisible();
  });
});
