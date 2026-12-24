import { expect, test, type Page } from "@playwright/test";

async function seedValidAmbassadorSession(page: Page): Promise<void> {
  await page.goto("/ambassador/auth", { waitUntil: "networkidle" });
  await page.evaluate(() => {
    window.localStorage.setItem(
      "mp_ambassador_auth_v1",
      JSON.stringify({
        accessToken: "mock.ambassador.jwt",
        refreshToken: "mock-refresh",
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
        expiresIn: 3600,
        userId: "amb-dash-1",
        email: "asha@example.com",
      })
    );
    window.localStorage.setItem(
      "mp_ambassador_session_v1",
      JSON.stringify({
        ambassadorId: "amb-dash-1",
        email: "asha@example.com",
        name: "Asha Partner",
        referralCode: "MP-ASHA2026",
        signedInAt: new Date().toISOString(),
      })
    );
  });
}

test.describe("Ambassador Dashboard Data & Notifications Integration", () => {
  test("displays real referral count, honest unavailable stats, referral pagination, and retry recovery (mocked)", async ({
    page,
  }) => {
    const mockProfile = {
      userId: "amb-dash-1",
      email: "asha@example.com",
      name: "Asha Partner",
      phone: "+91 9876543210",
      city: "Bengaluru",
      profileActive: true,
      ambassadorActive: true,
      referralCode: "MP-ASHA2026",
      applicationId: "app-dash-1",
      createdAt: "2026-12-01T10:00:00.000Z",
      social: "@ashapartner",
      experience: "Campus photography lead",
    };

    const capturedPatchBodies: Array<Record<string, unknown>> = [];
    let referralAttempts = 0;

    await page.route("**/api/v1/ambassadors/me", async (route) => {
      if (route.request().method() === "PATCH") {
        const body = route.request().postDataJSON() as Record<string, unknown>;
        capturedPatchBodies.push(body);
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: { profile: { ...mockProfile, ...body } },
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { profile: mockProfile } }),
      });
    });

    await page.route("**/api/v1/ambassadors/me/referrals*", async (route) => {
      referralAttempts += 1;
      const url = new URL(route.request().url());
      const reqPage = Number(url.searchParams.get("page") || "1");

      if (referralAttempts === 1) {
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            error: { code: "INTERNAL_ERROR", message: "Referrals service failed" },
          }),
        });
        return;
      }

      if (reqPage === 2) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: {
              items: [{ orderId: "ord-page-2", createdAt: "2026-12-19T10:00:00.000Z" }],
              total: 21,
              page: 2,
              limit: 20,
              totalPages: 2,
            },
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
            items: [{ orderId: "ord-page-1", createdAt: "2026-12-20T10:00:00.000Z" }],
            total: 21,
            page: 1,
            limit: 20,
            totalPages: 2,
          },
        }),
      });
    });

    let notifAttempts = 0;
    await page.route("**/api/v1/notifications*", async (route) => {
      notifAttempts += 1;
      if (notifAttempts === 1) {
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            error: { code: "INTERNAL_ERROR", message: "Notifications service failed" },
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
            items: [
              {
                id: "application:app-dash-1:approved",
                type: "approved",
                title: "Ambassador Application Approved",
                message: "Your Ambassador application has been approved.",
                applicationId: "app-dash-1",
                status: "Approved",
                createdAt: "2026-12-10T10:00:00.000Z",
                persisted: false,
              },
            ],
            total: 1,
            page: 1,
            limit: 20,
            totalPages: 1,
            synthesized: true,
            persistentReadStateSupported: false,
          },
        }),
      });
    });

    await seedValidAmbassadorSession(page);
    await page.goto("/ambassador/dashboard", { waitUntil: "networkidle" });

    // 1. Dashboard shows honest Unavailable for customers & commissions, and error state for failed referrals
    await expect(page.locator("main")).toContainText("Unavailable");
    await expect(page.locator("main")).not.toContainText("₹");

    // 2. Customer Orders section shows error + Retry, then loads page 1 & page 2
    await page.click('button:has-text("Customer Orders")');
    await expect(page.locator('main [role="alert"]')).toContainText("Referrals service failed");
    await page.click('main [role="alert"] button:has-text("Retry")');
    await expect(page.locator("main")).toContainText("ord-page-1");
    await expect(page.locator("main")).toContainText("Page 1 of 2");

    await page.click('button:has-text("Next")');
    await expect(page.locator("main")).toContainText("ord-page-2");
    await expect(page.locator("main")).toContainText("Page 2 of 2");

    // Dashboard overview now reflects real server total (21)
    await page.click('button:has-text("Dashboard")');
    await expect(page.locator("main")).toContainText("21");

    // 3. Commissions section shows Unavailable and disabled Request Payout (no fake earnings)
    await page.click('button:has-text("Commission & Payments")');
    await expect(page.locator("main")).toContainText("Unavailable");
    await expect(page.locator('button:has-text("Request Payout")')).toBeDisabled();

    // 4. Notifications section shows error + Retry, then loads server application notification
    await page.click('button:has-text("Notifications")');
    await expect(page.locator('main [role="alert"]')).toContainText("Notifications service failed");
    await page.click('main [role="alert"] button:has-text("Retry")');
    await expect(page.locator("main")).toContainText("Ambassador Application Approved");
    await expect(page.locator("main")).toContainText("app-dash-1");

    // 5. Profile modal updates only name, phone, city (social & About are read-only)
    await page.goto("/ambassador/dashboard?section=profile", { waitUntil: "networkidle" });
    await page.click('button:has-text("Edit Profile")');
    const dialog = page.locator('section[role="dialog"]');
    await expect(dialog.locator("input").nth(3)).toBeDisabled();
    await expect(dialog.locator("textarea")).toBeDisabled();

    await dialog.locator("input").nth(0).fill("Asha Updated");
    await dialog.locator("input").nth(1).fill("+91 9988776655");
    await dialog.locator("input").nth(2).fill("Mysuru");
    await dialog.locator('button:has-text("Save Changes")').click();

    await expect(page.locator("main")).toContainText("Profile details updated successfully.");
    expect(capturedPatchBodies).toEqual([
      { name: "Asha Updated", phone: "+91 9988776655", city: "Mysuru" },
    ]);
  });

  test("renders empty referral state cleanly when server returns zero referrals (mocked)", async ({
    page,
  }) => {
    await page.route("**/api/v1/ambassadors/me", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            profile: {
              userId: "amb-dash-1",
              email: "asha@example.com",
              name: "Asha Partner",
              phone: "+91 9876543210",
              city: "Bengaluru",
              profileActive: true,
              ambassadorActive: true,
              referralCode: "MP-ASHA2026",
              applicationId: "app-dash-1",
              createdAt: "2026-12-01T10:00:00.000Z",
              social: "@ashapartner",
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

    await seedValidAmbassadorSession(page);
    await page.goto("/ambassador/dashboard?section=orders", { waitUntil: "networkidle" });
    await expect(page.locator("main")).toContainText("No customer orders yet");
    await expect(page.locator("main")).toContainText("Total: 0");
  });
});
