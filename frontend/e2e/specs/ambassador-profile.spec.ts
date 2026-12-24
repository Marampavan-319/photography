import { expect, test, type Page } from "@playwright/test";

async function seedAmbassadorSession(page: Page, expired = false): Promise<void> {
  await page.goto("/ambassador/auth", { waitUntil: "networkidle" });
  await page.evaluate((isExpired) => {
    const expiresAt = isExpired
      ? Math.floor(Date.now() / 1000) - 60
      : Math.floor(Date.now() / 1000) + 3600;
    window.localStorage.setItem(
      "mp_ambassador_auth_v1",
      JSON.stringify({
        accessToken: isExpired ? "expired.amb.jwt" : "valid.amb.jwt",
        refreshToken: "mock-refresh",
        expiresAt,
        expiresIn: 3600,
        userId: "amb-prof-1",
        email: "profile@example.com",
      })
    );
    window.localStorage.setItem(
      "mp_ambassador_session_v1",
      JSON.stringify({
        ambassadorId: "amb-prof-1",
        email: "profile@example.com",
        name: "Profile Partner",
        referralCode: "MP-PROF2026",
        signedInAt: new Date().toISOString(),
      })
    );
  }, expired);
}

test.describe("Ambassador Profile & Account Integration", () => {
  test("retrieves profile with failure/retry, updates only supported fields, handles expired sessions, and enforces password restriction (mocked)", async ({
    page,
  }) => {
    const baseProfile = {
      userId: "amb-prof-1",
      email: "profile@example.com",
      name: "Profile Partner",
      phone: "+91 98450 12345",
      city: "Bengaluru",
      profileActive: true,
      ambassadorActive: true,
      referralCode: "MP-PROF2026",
      applicationId: "app-prof-1",
      createdAt: "2026-12-01T10:00:00.000Z",
      social: "@profilepartner",
      experience: "Campus photo walks",
    };

    let allowProfileGet = false;
    const capturedPatches: Array<Record<string, unknown>> = [];

    await page.route("**/api/v1/ambassadors/me", async (route) => {
      if (route.request().method() === "GET") {
        if (!allowProfileGet) {
          await route.fulfill({
            status: 500,
            contentType: "application/json",
            body: JSON.stringify({
              success: false,
              error: { code: "INTERNAL_ERROR", message: "Profile service unavailable" },
            }),
          });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ success: true, data: { profile: baseProfile } }),
        });
        return;
      }

      if (route.request().method() === "PATCH") {
        const body = route.request().postDataJSON() as Record<string, unknown>;
        capturedPatches.push(body);
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: { profile: { ...baseProfile, ...body } },
          }),
        });
      }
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

    await seedAmbassadorSession(page, false);
    await page.goto("/ambassador/dashboard?section=profile", { waitUntil: "networkidle" });

    // 1. Initial GET 500 shows error + Retry and disables Edit Profile
    await expect(page.locator('main [role="alert"]')).toContainText("Profile service unavailable");
    await expect(page.locator('button:has-text("Edit Profile")')).toBeDisabled();

    // 2. Retry loads profile from backend
    allowProfileGet = true;
    await page.click('main [role="alert"] button:has-text("Retry")');
    await expect(page.locator("main")).toContainText("@profilepartner");
    await expect(page.locator("main")).toContainText("Campus photo walks");
    await expect(page.locator('button:has-text("Edit Profile")')).toBeEnabled();

    // 3. Edit Profile sends only name, phone, city (social & About remain read-only)
    await page.click('button:has-text("Edit Profile")');
    const dialog = page.locator('section[role="dialog"]');
    await expect(dialog.locator("input").nth(3)).toBeDisabled();
    await expect(dialog.locator("textarea")).toBeDisabled();
    await dialog.locator("input").nth(0).fill("Partner Updated");
    await dialog.locator("input").nth(2).fill("Chennai");
    await dialog.locator('button:has-text("Save Changes")').click();

    await expect(page.locator("main")).toContainText("Profile details updated successfully.");
    await expect(page.locator("main")).toContainText("Chennai");
    expect(capturedPatches).toEqual([
      { name: "Partner Updated", phone: "+91 98450 12345", city: "Chennai" },
    ]);

    // 4. Logout clears Ambassador session while preserving Customer session
    await page.evaluate(() => {
      window.localStorage.setItem(
        "mp_customer_auth_session_v1",
        JSON.stringify({ user: { id: "cust-1" }, session: { accessToken: "cust.jwt" } })
      );
    });
    await page.route("**/api/v1/auth/logout", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { loggedOut: true } }),
      });
    });
    await page.click('button:has-text("Sign Out")');
    await page.waitForURL(/\/ambassador\/auth/, { timeout: 10_000 });
    await expect
      .poll(() =>
        page.evaluate(() => ({
          ambAuth: window.localStorage.getItem("mp_ambassador_auth_v1"),
          ambUi: window.localStorage.getItem("mp_ambassador_session_v1"),
          custAuth: Boolean(window.localStorage.getItem("mp_customer_auth_session_v1")),
        }))
      )
      .toEqual({ ambAuth: null, ambUi: null, custAuth: true });

    // 5. Forgot Password shows policy notice without calling /auth/forgot-password
    let forgotCalled = 0;
    await page.route("**/api/v1/auth/forgot-password", async (route) => {
      forgotCalled += 1;
      await route.abort("failed");
    });
    await page.click('button:has-text("Forgot Password?")');
    await expect(page.locator("main")).toContainText(
      "Self-service password reset is disabled for active Ambassador accounts"
    );
    expect(forgotCalled).toBe(0);

    // 6. Expired session redirects to /ambassador/auth
    await seedAmbassadorSession(page, true);
    await page.goto("/ambassador/dashboard?section=profile", { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/ambassador\/auth/);
  });
});
