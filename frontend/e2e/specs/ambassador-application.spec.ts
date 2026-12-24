import { expect, test, type Page } from "@playwright/test";

async function seedMockCustomerSession(page: Page, expired = false): Promise<void> {
  await page.route("**/api/v1/customers/me", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: {
          profile: {
            id: "cust-apply-1",
            email: "applicant@example.com",
            name: "Meera Nair",
            phone: "+91 98450 11111",
            city: "Bengaluru",
            active: true,
          },
        },
      }),
    });
  });

  await page.route("**/api/v1/customers/me/state", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: { state: { addresses: [], wishlist: [] } },
      }),
    });
  });

  await page.route("**/api/v1/orders", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: { items: [], total: 0, page: 1, limit: 20, totalPages: 1 },
      }),
    });
  });

  await page.route("**/api/v1/cart", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: { items: [], updatedAt: new Date().toISOString() },
      }),
    });
  });

  await page.goto("/", { waitUntil: "networkidle" });
  await page.evaluate((isExpired) => {
    const expiresAt = isExpired
      ? Math.floor(Date.now() / 1000) - 60
      : Math.floor(Date.now() / 1000) + 3600;
    window.localStorage.setItem(
      "mp_customer_auth_session_v1",
      JSON.stringify({
        user: {
          id: "cust-apply-1",
          email: "applicant@example.com",
          emailConfirmedAt: "2026-12-01T00:00:00.000Z",
          createdAt: "2026-12-01T00:00:00.000Z",
          lastSignInAt: "2026-12-23T00:00:00.000Z",
        },
        session: {
          accessToken: isExpired ? "expired.cust.jwt" : "valid.cust.jwt",
          tokenType: "bearer",
          expiresIn: 3600,
          expiresAt,
        },
      })
    );
    window.localStorage.setItem(
      "mp_customer_session_v1",
      JSON.stringify({
        id: "cust-apply-1",
        email: "applicant@example.com",
        name: "Meera Nair",
        phone: "+91 98450 11111",
      })
    );
  }, expired);
}

test.describe("Ambassador Application Frontend Integration (/apply-ambassador)", () => {
  test("requires valid non-expired customer authentication before showing application form", async ({
    page,
  }) => {
    // 1. Unauthenticated visitor sees sign-in prompt and no form
    await page.goto("/apply-ambassador", { waitUntil: "networkidle" });
    await expect(page.locator("main")).toContainText("Sign In to Apply as an Ambassador");
    await expect(page.locator("main form")).toHaveCount(0);

    // 2. Expired customer token also blocks application form
    await seedMockCustomerSession(page, true);
    await page.goto("/apply-ambassador", { waitUntil: "networkidle" });
    await expect(page.locator("main")).toContainText("Sign In to Apply as an Ambassador");
    await expect(page.locator("main form")).toHaveCount(0);
  });

  test("retrieves Pending, Approved, and Rejected application statuses from backend", async ({
    page,
  }) => {
    await seedMockCustomerSession(page, false);

    // 1. Pending
    await page.route("**/api/v1/ambassador-applications/me", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            status: "Pending",
            history: [
              {
                id: "app-pending-1",
                customerId: "cust-apply-1",
                fullName: "Meera Nair",
                phone: "+91 98450 11111",
                social: "@meeranair",
                reason: "Campus photography lead",
                experience: "",
                status: "Pending",
                createdAt: "2026-12-20T10:00:00.000Z",
                reviewedAt: null,
                reviewNotes: null,
              },
            ],
          },
        }),
      });
    });

    await page.goto("/apply-ambassador", { waitUntil: "networkidle" });
    await expect(page.locator("main")).toContainText("Application Submitted & Pending Review");
    await expect(page.locator("main form")).toHaveCount(0);

    // 2. Approved
    await page.unroute("**/api/v1/ambassador-applications/me");
    await page.route("**/api/v1/ambassador-applications/me", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            status: "Approved",
            history: [
              {
                id: "app-approved-1",
                customerId: "cust-apply-1",
                fullName: "Meera Nair",
                phone: "+91 98450 11111",
                social: "@meeranair",
                reason: "Campus photography lead",
                experience: "",
                status: "Approved",
                createdAt: "2026-12-20T10:00:00.000Z",
                reviewedAt: "2026-12-21T10:00:00.000Z",
                reviewNotes: null,
              },
            ],
          },
        }),
      });
    });

    await page.reload({ waitUntil: "networkidle" });
    await expect(page.locator("main")).toContainText("Your Ambassador Application Is Approved");
    await expect(page.locator("main form")).toHaveCount(0);

    // 3. Rejected shows admin note and allows re-applying
    await page.unroute("**/api/v1/ambassador-applications/me");
    await page.route("**/api/v1/ambassador-applications/me", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            status: "Rejected",
            history: [
              {
                id: "app-rejected-1",
                customerId: "cust-apply-1",
                fullName: "Meera Nair",
                phone: "+91 98450 11111",
                social: "@meeranair",
                reason: "Campus photography lead",
                experience: "",
                status: "Rejected",
                createdAt: "2026-12-20T10:00:00.000Z",
                reviewedAt: "2026-12-21T10:00:00.000Z",
                reviewNotes: "Please share your public portfolio link.",
              },
            ],
          },
        }),
      });
    });

    await page.reload({ waitUntil: "networkidle" });
    await expect(page.locator("main")).toContainText("Previous Application Not Approved");
    await expect(page.locator("main")).toContainText("Please share your public portfolio link.");
    await expect(page.locator("main form")).toHaveCount(1);
  });

  test("handles GET/POST errors without false success, handles 409/422, and submits exact schema", async ({
    page,
  }) => {
    await seedMockCustomerSession(page, false);

    let allowGetSuccess = false;
    await page.route("**/api/v1/ambassador-applications/me", async (route) => {
      if (!allowGetSuccess) {
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            error: { code: "INTERNAL_ERROR", message: "Status service unavailable" },
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: { status: "Not Applied", history: [] },
        }),
      });
    });

    const capturedPayloads: Array<Record<string, unknown>> = [];
    let postAttempt = 0;
    await page.route("**/api/v1/ambassador-applications", async (route) => {
      postAttempt += 1;
      capturedPayloads.push(route.request().postDataJSON() as Record<string, unknown>);
      if (postAttempt === 1) {
        await route.fulfill({
          status: 422,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            error: { code: "VALIDATION_ERROR", message: "Invalid social handle format" },
          }),
        });
        return;
      }
      if (postAttempt === 2) {
        await route.fulfill({
          status: 409,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            error: {
              code: "CONFLICT",
              message: "You already have a pending or approved ambassador application",
            },
          }),
        });
        return;
      }
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            application: {
              id: "app-created-1",
              customerId: "cust-apply-1",
              fullName: "Meera Nair",
              phone: "+91 98450 11111",
              social: "https://instagram.com/meeranair",
              reason: "Love sharing curated studio albums at university events.",
              experience: "Photography club lead",
              status: "Pending",
              createdAt: "2026-12-23T10:00:00.000Z",
            },
          },
        }),
      });
    });

    // 1. Initial GET 500 shows error + Retry, never false "Not Applied" form
    await page.goto("/apply-ambassador", { waitUntil: "networkidle" });
    await expect(page.locator("main")).toContainText("Unable to Load Application Status");
    await expect(page.locator("main")).toContainText("Status service unavailable");
    await expect(page.locator("main form")).toHaveCount(0);

    // 2. Retry succeeds and renders form
    allowGetSuccess = true;
    await page.click('button:has-text("Retry")');
    await expect(page.locator("main form")).toHaveCount(1);

    await page.locator('main form input[type="text"]').first().fill("Meera Nair");
    await page.fill('input[placeholder="https://instagram.com/yourhandle"]', "https://instagram.com/meeranair");
    await page.fill(
      'textarea[placeholder*="Share how you connect"]',
      "Love sharing curated studio albums at university events."
    );
    await page.fill('textarea[placeholder*="Campus photography"]', "Photography club lead");

    // 3. POST 422 shows validation error and preserves form without false success
    await page.click('button[type="submit"]:has-text("Submit Application to Admin")');
    await expect(page.locator('main [role="alert"]')).toContainText("Invalid social handle format");
    await expect(page.locator("main")).not.toContainText("Application Submitted & Pending Review");

    // 4. POST 409 shows conflict error without false success
    await page.click('button[type="submit"]:has-text("Submit Application to Admin")');
    await expect(page.locator('main [role="alert"]')).toContainText(
      "already have a pending or approved ambassador application"
    );
    await expect(page.locator("main")).not.toContainText("Application Submitted & Pending Review");

    // 5. POST 201 succeeds, sends exact supported schema, and transitions to Pending
    await page.click('button[type="submit"]:has-text("Submit Application to Admin")');
    await expect(page.locator("main")).toContainText("Application Submitted & Pending Review");

    expect(capturedPayloads[2]).toEqual({
      full_name: "Meera Nair",
      phone: "+91 98450 11111",
      social: "https://instagram.com/meeranair",
      reason: "Love sharing curated studio albums at university events.",
      experience: "Photography club lead",
    });
  });
});
