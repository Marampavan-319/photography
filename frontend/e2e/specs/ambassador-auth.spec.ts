import { expect, test } from "@playwright/test";
import {
  getCustomerTestCredentials,
  getLiveAmbassadorTestCredentials,
  signInAmbassador,
} from "../helpers/auth.helper";

test.describe("Ambassador Authentication & Portal Authorization", () => {
  test("rejects customer account on Ambassador sign-in (negative portal authorization)", async ({
    page,
  }) => {
    const customerCreds = getCustomerTestCredentials();
    test.skip(!customerCreds, "E2E_CUSTOMER_EMAIL and E2E_CUSTOMER_PASSWORD must be configured");

    const loginStatus = await signInAmbassador(
      page,
      customerCreds!.email,
      customerCreds!.password
    );
    expect(loginStatus).toBe(200);
    await expect(page.locator('[role="status"]')).toContainText(
      /You do not have permission to access this portal resource|does not have active Ambassador portal access/i
    );
    await expect(page).toHaveURL(/\/ambassador\/auth/);
  });

  test("rejects customer account on Ambassador sign-in and clears session (mocked)", async ({
    page,
  }) => {
    let logoutCalled = false;
    await page.route("**/api/v1/auth/login", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            user: {
              id: "cust-amb-reject-1",
              email: "customer@example.test",
              emailConfirmedAt: "2026-01-01T00:00:00.000Z",
              createdAt: "2026-01-01T00:00:00.000Z",
              lastSignInAt: "2026-12-24T00:00:00.000Z",
            },
            session: {
              accessToken: "cust-jwt-rejected",
              tokenType: "bearer",
              expiresIn: 3600,
              expiresAt: Math.floor(Date.now() / 1000) + 3600,
            },
          },
        }),
      });
    });
    await page.route("**/api/v1/auth/me", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            user: { id: "cust-amb-reject-1", email: "customer@example.test" },
            access: {
              userId: "cust-amb-reject-1",
              role: "customer",
              active: true,
              profileId: "cust-amb-reject-1",
            },
          },
        }),
      });
    });
    await page.route("**/api/v1/ambassadors/me", async (route) => {
      await route.fulfill({
        status: 403,
        contentType: "application/json",
        body: JSON.stringify({
          success: false,
          error: {
            code: "FORBIDDEN",
            message: "You do not have permission to access this portal resource",
          },
        }),
      });
    });
    await page.route("**/api/v1/auth/logout", async (route) => {
      logoutCalled = true;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { revoked: true } }),
      });
    });

    await page.goto("/ambassador/auth", { waitUntil: "networkidle" });
    await page.fill('input[type="text"]', "customer@example.test");
    await page.fill('input[type="password"]', "ValidPass!123");
    await page.click('button[type="submit"]:has-text("Sign In")');

    await expect(page.locator('[role="status"]')).toContainText(
      /You do not have permission to access this portal resource|does not have active Ambassador portal access/i
    );
    await expect(page).toHaveURL(/\/ambassador\/auth/);
    expect(logoutCalled).toBe(true);
    const storedAmbAuth = await page.evaluate(() =>
      window.localStorage.getItem("mp_ambassador_auth_v1")
    );
    expect(storedAmbAuth).toBeNull();
  });

  test("fails closed for missing, null, inactive, and wrong-role access on Ambassador login (mocked)", async ({
    page,
  }) => {
    const cases: Array<{ label: string; accessProp: Record<string, unknown> }> = [
      { label: "missing access", accessProp: {} },
      { label: "null access", accessProp: { access: null } },
      {
        label: "inactive ambassador",
        accessProp: { access: { role: "ambassador", active: false } },
      },
      {
        label: "wrong role",
        accessProp: { access: { role: "manufacturer", active: true } },
      },
    ];

    for (const tc of cases) {
      let logoutCalled = false;
      let meCalled = false;

      await page.unrouteAll({ behavior: "ignoreErrors" });
      await page.route("**/api/v1/auth/login", async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: {
              user: {
                id: "fail-closed-user",
                email: "amb-check@example.test",
                emailConfirmedAt: "2026-01-01T00:00:00.000Z",
                createdAt: "2026-01-01T00:00:00.000Z",
                lastSignInAt: "2026-12-25T00:00:00.000Z",
              },
              session: {
                accessToken: "jwt-fail-closed",
                tokenType: "bearer",
                expiresIn: 3600,
                expiresAt: Math.floor(Date.now() / 1000) + 3600,
              },
              ...tc.accessProp,
            },
          }),
        });
      });
      await page.route("**/api/v1/ambassadors/me", async (route) => {
        meCalled = true;
        await route.fulfill({ status: 500, body: "should not be called" });
      });
      await page.route("**/api/v1/auth/logout", async (route) => {
        logoutCalled = true;
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ success: true, data: { revoked: true } }),
        });
      });

      await page.goto("/ambassador/auth", { waitUntil: "networkidle" });
      await page.fill('input[type="text"]', "amb-check@example.test");
      await page.fill('input[type="password"]', "ValidPass!123");
      await page.click('button[type="submit"]:has-text("Sign In")');

      await expect(page.locator('[role="status"]'), tc.label).toContainText(
        "This account does not have active Ambassador portal access."
      );
      await expect(page, tc.label).toHaveURL(/\/ambassador\/auth/);
      expect(meCalled, `${tc.label}: /ambassadors/me must not be called`).toBe(false);
      expect(logoutCalled, `${tc.label}: /auth/logout must be called`).toBe(true);
      const storedAmbAuth = await page.evaluate(() =>
        window.localStorage.getItem("mp_ambassador_auth_v1")
      );
      expect(storedAmbAuth, `${tc.label}: session must not be stored`).toBeNull();
    }
  });

  test("authenticates active Ambassador account and loads dashboard (live, opt-in)", async ({
    page,
  }) => {
    const ambCreds = getLiveAmbassadorTestCredentials();
    test.skip(
      !ambCreds,
      "Live Ambassador login skipped: set E2E_LIVE_AMBASSADOR=true with valid non-placeholder E2E_AMBASSADOR_EMAIL and E2E_AMBASSADOR_PASSWORD"
    );

    const loginStatus = await signInAmbassador(page, ambCreds!.email, ambCreds!.password);
    expect(loginStatus).toBe(200);
    await page.waitForURL(/\/ambassador\/dashboard/, { timeout: 15_000 });
    await expect(page.locator("main")).toContainText(/Referral Link & Code|Dashboard/);
  });

  test("handles invalid credentials and succeeds with mocked Ambassador login to dashboard (mocked)", async ({
    page,
  }) => {
    let loginAttempt = 0;
    await page.route("**/api/v1/auth/login", async (route) => {
      loginAttempt += 1;
      if (loginAttempt === 1) {
        await route.fulfill({
          status: 401,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            error: { code: "UNAUTHORIZED", message: "Invalid email or password" },
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            user: { id: "amb-mock-login-1", email: "mockamb@example.com" },
            session: {
              accessToken: "mock.amb.login.jwt",
              refreshToken: "mock-refresh",
              expiresAt: Math.floor(Date.now() / 1000) + 3600,
              expiresIn: 3600,
            },
            access: { role: "ambassador", active: true },
          },
        }),
      });
    });

    await page.route("**/api/v1/ambassadors/me", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            profile: {
              userId: "amb-mock-login-1",
              email: "mockamb@example.com",
              name: "Mock Ambassador",
              phone: "+91 9876543210",
              city: "Bengaluru",
              profileActive: true,
              ambassadorActive: true,
              referralCode: "MP-MOCK2026",
              applicationId: "app-mock-1",
              createdAt: "2026-12-01T10:00:00.000Z",
              social: "@mockamb",
              experience: "Campus lead",
            },
          },
        }),
      });
    });

    await page.route("**/api/v1/ambassadors/me/referrals*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: { items: [], total: 0, page: 1, limit: 20, totalPages: 0 },
        }),
      });
    });

    await page.route("**/api/v1/notifications*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            items: [],
            total: 0,
            page: 1,
            limit: 20,
            totalPages: 0,
            synthesized: true,
            persistentReadStateSupported: false,
          },
        }),
      });
    });

    await page.goto("/ambassador/auth", { waitUntil: "networkidle" });
    await page.fill('input[type="text"]', "mockamb@example.com");
    await page.fill('input[type="password"]', "WrongPass123!");
    await page.click('button[type="submit"]:has-text("Sign In")');
    await expect(page.locator('[role="status"]')).toContainText("Invalid email or password");
    await expect(page).toHaveURL(/\/ambassador\/auth/);

    await page.fill('input[type="password"]', "CorrectPass123!");
    await page.click('button[type="submit"]:has-text("Sign In")');
    await page.waitForURL(/\/ambassador\/dashboard/, { timeout: 15_000 });
    await expect(page.locator("main")).toContainText("Code: MP-MOCK2026");
  });

  test("ambassador dashboard enforces token presence, loads referrals, and handles profile errors (mocked)", async ({
    page,
  }) => {
    // 1. Stale UI session without StoredAmbassadorAuthSession redirects to /ambassador/auth
    await page.goto("/ambassador/auth", { waitUntil: "networkidle" });
    await page.evaluate(() => {
      window.localStorage.setItem(
        "mp_ambassador_session_v1",
        JSON.stringify({
          ambassadorId: "amb-1",
          email: "amb@example.com",
          name: "Stale Amb",
          referralCode: "STALE10",
          signedInAt: new Date().toISOString(),
        })
      );
      window.localStorage.removeItem("mp_ambassador_auth_v1");
    });
    await page.goto("/ambassador/dashboard", { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/ambassador\/auth/);

    // 2. Mocked login + GET /ambassadors/me + GET /ambassadors/me/referrals + PATCH /ambassadors/me
    const mockProfile = {
      userId: "amb-uuid-1",
      email: "partner@example.com",
      name: "Asha Partner",
      phone: "+91 9876543210",
      city: "Bengaluru",
      profileActive: true,
      ambassadorActive: true,
      referralCode: "ASHA25",
      applicationId: "app-uuid-1",
      createdAt: "2026-12-01T10:00:00.000Z",
      social: "@ashapartner",
      experience: "Campus photography lead",
    };
    let patchCount = 0;

    await page.route("**/api/v1/auth/login", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            user: { id: "amb-uuid-1", email: "partner@example.com" },
            session: {
              accessToken: "mock.ambassador.jwt",
              refreshToken: "mock-refresh",
              expiresAt: Date.now() + 3600_000,
              expiresIn: 3600,
            },
            access: { role: "ambassador", active: true },
          },
        }),
      });
    });

    await page.route("**/api/v1/ambassadors/me", async (route) => {
      if (route.request().method() === "GET") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ success: true, data: { profile: mockProfile } }),
        });
        return;
      }
      if (route.request().method() === "PATCH") {
        patchCount += 1;
        if (patchCount === 1) {
          await route.fulfill({
            status: 500,
            contentType: "application/json",
            body: JSON.stringify({
              success: false,
              error: { code: "INTERNAL_ERROR", message: "Ambassador profile update failed" },
            }),
          });
          return;
        }
        const body = route.request().postDataJSON() as { name?: string; city?: string };
        const updated = { ...mockProfile, ...body };
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ success: true, data: { profile: updated } }),
        });
      }
    });

    await page.route("**/api/v1/ambassadors/me/referrals*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            items: [{ orderId: "ord-ref-101", createdAt: "2026-12-20T10:00:00.000Z" }],
            total: 1,
            page: 1,
            limit: 50,
            totalPages: 1,
          },
        }),
      });
    });

    await page.route("**/api/v1/notifications*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            items: [],
            total: 0,
            page: 1,
            limit: 20,
            totalPages: 0,
            synthesized: true,
            persistentReadStateSupported: false,
          },
        }),
      });
    });

    await page.fill('input[type="text"]', "partner@example.com");
    await page.fill('input[type="password"]', "StrongPass123!");
    await page.click('button[type="submit"]:has-text("Sign In")');
    await page.waitForURL(/\/ambassador\/dashboard/, { timeout: 15_000 });

    await expect(page.locator("main")).toContainText("Code: ASHA25");

    // Check Customer Orders section shows attributed server referral orderId
    await page.click('button:has-text("Customer Orders")');
    await expect(page.locator("main")).toContainText("ord-ref-101");

    // Open profile modal and test error handling + success
    await page.goto("/ambassador/dashboard?section=profile", { waitUntil: "networkidle" });
    await page.click('button:has-text("Edit Profile")');
    await page.locator('section[role="dialog"] input').nth(2).fill("Mysuru");
    await page.click('section[role="dialog"] button:has-text("Save Changes")');
    await expect(page.locator('section[role="dialog"]')).toContainText("Ambassador profile update failed");

    // Retry succeeds and closes modal
    await page.click('section[role="dialog"] button:has-text("Save Changes")');
    await expect(page.locator("main")).toContainText("Profile details updated successfully.");
    await expect(page.locator("main")).toContainText("Mysuru");
  });

  test("protected Ambassador pages enforce valid, non-expired, matching sessions and logout isolates Customer session (mocked)", async ({
    page,
  }) => {
    const protectedRoutes = [
      "/ambassador/showcase",
      "/ambassador/showcase/mp-pf-01",
      "/ambassador/showcase/combos/campus-memories",
      "/ambassador/posts/post-1",
    ];

    await page.goto("/ambassador/auth", { waitUntil: "networkidle" });

    // 1. Missing session redirects all protected pages to /ambassador/auth without rendering protected content
    for (const route of protectedRoutes) {
      await page.evaluate(() => {
        window.localStorage.removeItem("mp_ambassador_auth_v1");
        window.localStorage.removeItem("mp_ambassador_session_v1");
      });
      await page.goto(route, { waitUntil: "networkidle" });
      await expect(page).toHaveURL(/\/ambassador\/auth/);
    }

    // 2. Expired token redirects to /ambassador/auth and clears stale Ambassador keys
    await page.evaluate(() => {
      window.localStorage.setItem(
        "mp_ambassador_auth_v1",
        JSON.stringify({
          accessToken: "expired.amb.jwt",
          refreshToken: null,
          expiresAt: Math.floor(Date.now() / 1000) - 60,
          expiresIn: 3600,
          userId: "amb-uuid-1",
          email: "partner@example.com",
        })
      );
      window.localStorage.setItem(
        "mp_ambassador_session_v1",
        JSON.stringify({
          ambassadorId: "amb-uuid-1",
          email: "partner@example.com",
          name: "Asha Partner",
          referralCode: "ASHA25",
          signedInAt: new Date().toISOString(),
        })
      );
    });
    await page.goto("/ambassador/showcase", { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/ambassador\/auth/);
    await expect
      .poll(() =>
        page.evaluate(() => ({
          auth: window.localStorage.getItem("mp_ambassador_auth_v1"),
          ui: window.localStorage.getItem("mp_ambassador_session_v1"),
        }))
      )
      .toEqual({ auth: null, ui: null });

    // 3. Mismatched userId between storedAuth and UI session redirects to /ambassador/auth
    await page.evaluate(() => {
      window.localStorage.setItem(
        "mp_ambassador_auth_v1",
        JSON.stringify({
          accessToken: "valid.amb.jwt",
          refreshToken: null,
          expiresAt: Math.floor(Date.now() / 1000) + 3600,
          expiresIn: 3600,
          userId: "amb-uuid-1",
          email: "partner@example.com",
        })
      );
      window.localStorage.setItem(
        "mp_ambassador_session_v1",
        JSON.stringify({
          ambassadorId: "amb-uuid-OTHER",
          email: "partner@example.com",
          name: "Wrong Amb",
          referralCode: "WRONG10",
          signedInAt: new Date().toISOString(),
        })
      );
    });
    await page.goto("/ambassador/posts/post-1", { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/ambassador\/auth/);

    // 4. Valid matching session renders /ambassador/showcase, and logout calls /auth/logout,
    //    clears Ambassador keys even if /auth/logout fails, and preserves Customer session
    let logoutCalled = 0;
    await page.route("**/api/v1/auth/logout", async (route) => {
      logoutCalled += 1;
      await route.abort("failed");
    });

    await page.evaluate(() => {
      window.localStorage.setItem(
        "mp_customer_auth_v1",
        JSON.stringify({ accessToken: "cust.keep.jwt", userId: "cust-1" })
      );
      window.localStorage.setItem(
        "mp_ambassador_auth_v1",
        JSON.stringify({
          accessToken: "valid.amb.jwt",
          refreshToken: null,
          expiresAt: Math.floor(Date.now() / 1000) + 3600,
          expiresIn: 3600,
          userId: "amb-uuid-1",
          email: "partner@example.com",
        })
      );
      window.localStorage.setItem(
        "mp_ambassador_session_v1",
        JSON.stringify({
          ambassadorId: "amb-uuid-1",
          email: "partner@example.com",
          name: "Asha Partner",
          referralCode: "ASHA25",
          signedInAt: new Date().toISOString(),
        })
      );
    });
    await page.goto("/ambassador/showcase", { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/ambassador\/showcase/);
    await expect(page.locator("main")).toContainText("Our Product");

    await page.click('button:has-text("Sign Out")');
    await page.waitForURL(/\/ambassador\/auth/, { timeout: 10_000 });
    expect(logoutCalled).toBe(1);

    await expect
      .poll(() =>
        page.evaluate(() => ({
          ambAuth: window.localStorage.getItem("mp_ambassador_auth_v1"),
          ambUi: window.localStorage.getItem("mp_ambassador_session_v1"),
          custAuth: window.localStorage.getItem("mp_customer_auth_v1"),
        }))
      )
      .toEqual({
        ambAuth: null,
        ambUi: null,
        custAuth: JSON.stringify({ accessToken: "cust.keep.jwt", userId: "cust-1" }),
      });

    // Stale session cannot restore access after logout
    await page.goto("/ambassador/showcase", { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/ambassador\/auth/);
  });
});
