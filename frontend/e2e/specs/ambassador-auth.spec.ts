import { expect, test } from "@playwright/test";
import {
  getAmbassadorTestCredentials,
  getCustomerTestCredentials,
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

  test("authenticates active Ambassador account and loads dashboard", async ({ page }) => {
    const ambCreds = getAmbassadorTestCredentials();
    test.skip(
      !ambCreds,
      "E2E_AMBASSADOR_EMAIL and E2E_AMBASSADOR_PASSWORD are not configured"
    );

    const loginStatus = await signInAmbassador(page, ambCreds!.email, ambCreds!.password);
    expect(loginStatus).toBe(200);
    await page.waitForURL(/\/ambassador\/dashboard/, { timeout: 15_000 });
    await expect(page.locator("main")).toContainText(/Referral Link & Code|Dashboard/);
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
            accessContext: { role: "ambassador", active: true },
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
});
