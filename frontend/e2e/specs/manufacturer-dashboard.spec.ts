import { expect, test } from '@playwright/test';

const MFG_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
const MFG_AUTH_KEY = 'mp_manufacturer_auth_v1';

async function seedMfg(page: import('@playwright/test').Page) {
  await page.goto('/manufacturer/login');
  await page.evaluate(
    ({ key, userId }) => {
      window.localStorage.setItem(
        key,
        JSON.stringify({
          accessToken: 'mfg-valid-jwt',
          refreshToken: 'mfg-refresh',
          expiresAt: Math.floor(Date.now() / 1000) + 3600,
          expiresIn: 3600,
          userId,
          email: 'mfg@example.com',
        })
      );
    },
    { key: MFG_AUTH_KEY, userId: MFG_ID }
  );

  await page.route('**/api/v1/auth/me', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          user: { id: MFG_ID, email: 'mfg@example.com' },
          access: { userId: MFG_ID, role: 'manufacturer', active: true, profileId: MFG_ID },
        },
      }),
    });
  });
}

test.describe('Manufacturer dashboard and profile Express integration', () => {
  test('loads dashboard and profile from Express /api/v1/manufacturer/* with Bearer token', async ({
    page,
  }) => {
    await seedMfg(page);
    let sawDashboardBearer = false;
    let sawProfileBearer = false;

    await page.route('**/api/v1/manufacturer/dashboard', async (route) => {
      sawDashboardBearer = route.request().headers()['authorization'] === 'Bearer mfg-valid-jwt';
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            assignedOrders: { total: 3, byStage: { '1': 2, '3': 1 } },
            support: { total: 4, open: 1 },
          },
        }),
      });
    });

    await page.route('**/api/v1/manufacturer/profile', async (route) => {
      sawProfileBearer = route.request().headers()['authorization'] === 'Bearer mfg-valid-jwt';
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            profile: {
              userId: MFG_ID,
              email: 'studio@partner.example',
              name: 'Precision Print House',
              phone: '9876543210',
              city: 'Chennai',
              role: 'manufacturer',
              active: true,
            },
          },
        }),
      });
    });

    await page.goto('/manufacturer/dashboard?tab=profile');
    await expect(page.getByText('Precision Print House')).toBeVisible();
    await expect(page.getByText('studio@partner.example')).toBeVisible();
    await expect(page.getByText('9876543210')).toBeVisible();
    expect(sawDashboardBearer).toBe(true);
    expect(sawProfileBearer).toBe(true);
  });

  test('redirects to /manufacturer/login and clears session on 401', async ({ page }) => {
    await seedMfg(page);

    await page.route('**/api/v1/manufacturer/dashboard', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { code: 'UNAUTHORIZED', message: 'Expired' },
        }),
      });
    });
    await page.route('**/api/v1/manufacturer/profile', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { code: 'UNAUTHORIZED', message: 'Expired' },
        }),
      });
    });

    await page.goto('/manufacturer/dashboard?tab=profile');
    await page.waitForURL('**/manufacturer/login');
    const stored = await page.evaluate((key) => window.localStorage.getItem(key), MFG_AUTH_KEY);
    expect(stored).toBeNull();
  });

  test('surfaces 403 error without exposing profile data', async ({ page }) => {
    await seedMfg(page);

    await page.route('**/api/v1/manufacturer/dashboard', async (route) => {
      await route.fulfill({
        status: 403,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { code: 'INSUFFICIENT_PERMISSIONS', message: 'Manufacturer access denied' },
        }),
      });
    });
    await page.route('**/api/v1/manufacturer/profile', async (route) => {
      await route.fulfill({
        status: 403,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { code: 'INSUFFICIENT_PERMISSIONS', message: 'Manufacturer access denied' },
        }),
      });
    });

    await page.goto('/manufacturer/dashboard?tab=profile');
    await expect(page.getByText('Manufacturer access denied')).toBeVisible();
    await expect(page.getByText('Precision Print House')).not.toBeVisible();
  });
});
