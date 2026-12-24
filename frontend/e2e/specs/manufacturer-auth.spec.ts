import { expect, test } from '@playwright/test';

const MFG_USER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
const MFG_AUTH_KEY = 'mp_manufacturer_auth_v1';
const LEGACY_MFG_KEY = 'mp_manufacturer_session_v1';

function futureExpiresAtSeconds() {
  return Math.floor(Date.now() / 1000) + 3600;
}

test.describe('Manufacturer authentication and route protection', () => {
  test('allows active Manufacturer login, verifies /auth/me, and logs out cleanly', async ({ page }) => {
    let logoutCalled = false;

    await page.route('**/api/v1/auth/login', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            user: { id: MFG_USER_ID, email: 'mfg-e2e@example.com' },
            session: {
              accessToken: 'mfg-jwt-token',
              refreshToken: 'mfg-refresh-token',
              tokenType: 'bearer',
              expiresIn: 3600,
              expiresAt: futureExpiresAtSeconds(),
            },
            access: {
              userId: MFG_USER_ID,
              role: 'manufacturer',
              active: true,
              profileId: MFG_USER_ID,
            },
          },
        }),
      });
    });

    await page.route('**/api/v1/auth/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            user: { id: MFG_USER_ID, email: 'mfg-e2e@example.com' },
            access: {
              userId: MFG_USER_ID,
              role: 'manufacturer',
              active: true,
              profileId: MFG_USER_ID,
            },
          },
        }),
      });
    });

    await page.route('**/api/v1/auth/logout', async (route) => {
      logoutCalled = true;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { loggedOut: true } }),
      });
    });

    await page.goto('/manufacturer/login');
    await page.fill('input[type="email"]', 'mfg-e2e@example.com');
    await page.fill('input[type="password"]', 'ValidPass123!');
    await page.getByRole('button', { name: 'Sign In' }).click();

    await page.waitForURL('**/manufacturer/dashboard');

    const stored = await page.evaluate((key) => window.localStorage.getItem(key), MFG_AUTH_KEY);
    expect(stored).toBeTruthy();

    await page.getByRole('button', { name: 'Log Out' }).click();
    await page.waitForURL('**/manufacturer/login');

    expect(logoutCalled).toBe(true);
    const afterLogout = await page.evaluate((key) => window.localStorage.getItem(key), MFG_AUTH_KEY);
    expect(afterLogout).toBeNull();
  });

  test('rejects invalid credentials and keeps user on login page', async ({ page }) => {
    await page.route('**/api/v1/auth/login', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { code: 'UNAUTHORIZED', message: 'Invalid email or password' },
        }),
      });
    });

    await page.goto('/manufacturer/login');
    await page.fill('input[type="email"]', 'wrong@example.com');
    await page.fill('input[type="password"]', 'WrongPass123!');
    await page.getByRole('button', { name: 'Sign In' }).click();

    await expect(page.locator('form div[role="alert"]')).toContainText('Invalid email or password');
    expect(page.url()).toContain('/manufacturer/login');
  });

  test('rejects admin, customer, and ambassador accounts and revokes their tokens', async ({ page }) => {
    for (const role of ['admin', 'customer', 'ambassador']) {
      let revoked = false;
      await page.route('**/api/v1/auth/login', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              user: { id: MFG_USER_ID, email: `${role}@example.com` },
              session: {
                accessToken: `${role}-jwt`,
                tokenType: 'bearer',
                expiresIn: 3600,
                expiresAt: futureExpiresAtSeconds(),
              },
              access: {
                userId: MFG_USER_ID,
                role,
                active: true,
                profileId: MFG_USER_ID,
              },
            },
          }),
        });
      });
      await page.route('**/api/v1/auth/logout', async (route) => {
        revoked = true;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: { loggedOut: true } }),
        });
      });

      await page.goto('/manufacturer/login');
      await page.fill('input[type="email"]', `${role}@example.com`);
      await page.fill('input[type="password"]', 'ValidPass123!');
      await page.getByRole('button', { name: 'Sign In' }).click();

      await expect(page.locator('form div[role="alert"]')).toContainText(
        'does not have active Manufacturer access'
      );
      expect(revoked).toBe(true);
      expect(page.url()).toContain('/manufacturer/login');
    }
  });

  test('rejects inactive Manufacturer account with clear error', async ({ page }) => {
    await page.route('**/api/v1/auth/login', async (route) => {
      await route.fulfill({
        status: 403,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { code: 'ACCOUNT_INACTIVE', message: 'Account deactivated' },
        }),
      });
    });

    await page.goto('/manufacturer/login');
    await page.fill('input[type="email"]', 'inactive-mfg@example.com');
    await page.fill('input[type="password"]', 'ValidPass123!');
    await page.getByRole('button', { name: 'Sign In' }).click();

    await expect(page.locator('form div[role="alert"]')).toContainText('deactivated');
    expect(page.url()).toContain('/manufacturer/login');
  });

  test('blocks legacy session bypass and expired Manufacturer sessions on /manufacturer/dashboard', async ({
    page,
  }) => {
    await page.goto('/manufacturer/login');
    await page.evaluate(
      ({ legacyKey, authKey }) => {
        window.localStorage.setItem(legacyKey, JSON.stringify({ authenticated: true }));
        window.localStorage.setItem(
          authKey,
          JSON.stringify({
            accessToken: 'expired-token',
            userId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
            email: 'mfg@example.com',
            expiresAt: Math.floor(Date.now() / 1000) - 60,
          })
        );
      },
      { legacyKey: LEGACY_MFG_KEY, authKey: MFG_AUTH_KEY }
    );

    await page.goto('/manufacturer/dashboard');
    await page.waitForURL('**/manufacturer/login');

    const stored = await page.evaluate((key) => window.localStorage.getItem(key), MFG_AUTH_KEY);
    expect(stored).toBeNull();
  });
});
