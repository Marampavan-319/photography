import { expect, test } from '@playwright/test';

const ADMIN_USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const ADMIN_AUTH_KEY = 'mp_admin_auth_v1';
const LEGACY_ADMIN_KEY = 'mindful_admin_authenticated';

function futureExpiresAtSeconds() {
  return Math.floor(Date.now() / 1000) + 3600;
}

test.describe('Admin authentication and route protection', () => {
  test('allows active Admin login, verifies /auth/me, and logs out cleanly', async ({ page }) => {
    let logoutCalled = false;

    await page.route('**/api/v1/auth/login', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            user: { id: ADMIN_USER_ID, email: 'admin-e2e@example.com' },
            session: {
              accessToken: 'admin-jwt-token',
              refreshToken: 'admin-refresh-token',
              tokenType: 'bearer',
              expiresIn: 3600,
              expiresAt: futureExpiresAtSeconds(),
            },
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

    await page.route('**/api/v1/auth/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            user: { id: ADMIN_USER_ID, email: 'admin-e2e@example.com' },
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

    await page.route('**/api/v1/auth/logout', async (route) => {
      logoutCalled = true;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { loggedOut: true } }),
      });
    });

    await page.goto('/admin/login');
    await expect(page.locator('input[type="email"]')).toHaveValue('');
    await expect(page.locator('input[type="password"]')).toHaveValue('');

    await page.fill('input[type="email"]', 'admin-e2e@example.com');
    await page.fill('input[type="password"]', 'ValidPass123!');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await page.waitForURL('**/admin/dashboard');

    const stored = await page.evaluate((key) => window.localStorage.getItem(key), ADMIN_AUTH_KEY);
    expect(stored).toBeTruthy();

    await page.getByRole('button', { name: 'Logout', exact: true }).click();
    await page.waitForURL('**/admin/login');

    expect(logoutCalled).toBe(true);
    const afterLogout = await page.evaluate((key) => window.localStorage.getItem(key), ADMIN_AUTH_KEY);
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

    await page.goto('/admin/login');
    await page.fill('input[type="email"]', 'wrong@example.com');
    await page.fill('input[type="password"]', 'WrongPass123!');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.locator('form p[role="alert"]')).toContainText('Invalid email or password');
    expect(page.url()).toContain('/admin/login');
  });

  test('rejects customer and manufacturer accounts and revokes their session', async ({ page }) => {
    for (const role of ['customer', 'manufacturer']) {
      let revoked = false;
      await page.route('**/api/v1/auth/login', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              user: { id: ADMIN_USER_ID, email: `${role}@example.com` },
              session: {
                accessToken: `${role}-jwt`,
                tokenType: 'bearer',
                expiresIn: 3600,
                expiresAt: futureExpiresAtSeconds(),
              },
              access: {
                userId: ADMIN_USER_ID,
                role,
                active: true,
                profileId: ADMIN_USER_ID,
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

      await page.goto('/admin/login');
      await page.fill('input[type="email"]', `${role}@example.com`);
      await page.fill('input[type="password"]', 'ValidPass123!');
      await page.getByRole('button', { name: 'Sign in' }).click();

      await expect(page.locator('form p[role="alert"]')).toContainText('does not have active Admin access');
      expect(revoked).toBe(true);
      expect(page.url()).toContain('/admin/login');
    }
  });

  test('rejects inactive Admin account with clear error', async ({ page }) => {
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

    await page.goto('/admin/login');
    await page.fill('input[type="email"]', 'inactive-admin@example.com');
    await page.fill('input[type="password"]', 'ValidPass123!');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.locator('form p[role="alert"]')).toContainText('deactivated');
    expect(page.url()).toContain('/admin/login');
  });

  test('blocks legacy sessionStorage bypass and expired Admin sessions on /admin/dashboard', async ({ page }) => {
    await page.goto('/admin/login');
    await page.evaluate(
      ({ legacyKey, authKey }) => {
        window.sessionStorage.setItem(legacyKey, 'true');
        window.localStorage.setItem(
          authKey,
          JSON.stringify({
            accessToken: 'expired-token',
            userId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
            email: 'admin@example.com',
            expiresAt: Math.floor(Date.now() / 1000) - 60,
          })
        );
      },
      { legacyKey: LEGACY_ADMIN_KEY, authKey: ADMIN_AUTH_KEY }
    );

    await page.goto('/admin/dashboard');
    await page.waitForURL('**/admin/login');

    const stored = await page.evaluate((key) => window.localStorage.getItem(key), ADMIN_AUTH_KEY);
    expect(stored).toBeNull();
  });
});
