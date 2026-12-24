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
        userId: "amb-show-1",
        email: "showcase@example.com",
      })
    );
    window.localStorage.setItem(
      "mp_ambassador_session_v1",
      JSON.stringify({
        ambassadorId: "amb-show-1",
        email: "showcase@example.com",
        name: "Showcase Partner",
        referralCode: "MP-SHOWCASE",
        signedInAt: new Date().toISOString(),
      })
    );
  });
}

test.describe("Ambassador Showcase Backend Integration (/ambassador/showcase)", () => {
  test("renders products from GET /api/v1/catalogue, handles API failure/retry without demo fallback, and navigates to detail page (mocked)", async ({
    page,
  }) => {
    const serverProduct = {
      id: "mp-pa-01",
      details: {
        name: "Server Archival Portrait Album",
        category: "Photo Albums",
        description: "Handcrafted archival album from server catalogue.",
        img: "/images/catalogue/catalogue_showcase.jpg",
      },
      price: 2499,
      stock: 14,
      paused: false,
    };

    let allowCatalogueSuccess = false;
    await page.route("**/api/v1/catalogue?*", async (route) => {
      if (!allowCatalogueSuccess) {
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            error: { code: "INTERNAL_ERROR", message: "Catalogue service unavailable" },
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
            items: [serverProduct],
            total: 1,
            page: 1,
            limit: 50,
            totalPages: 1,
          },
        }),
      });
    });

    await page.route("**/api/v1/catalogue/mp-pa-01", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: { product: serverProduct },
        }),
      });
    });

    await seedValidAmbassadorSession(page);
    await page.goto("/ambassador/showcase", { waitUntil: "networkidle" });

    // 1. API failure shows error + Retry and does NOT display demo products
    await expect(page.locator('main [role="alert"]')).toContainText("Unable to Load Catalogue");
    await expect(page.locator('main [role="alert"]')).toContainText("Catalogue service unavailable");
    await expect(page.locator("main")).not.toContainText("Heritage Brass & Walnut Frame");

    // 2. Retry loads server catalogue product
    allowCatalogueSuccess = true;
    await page.click('main [role="alert"] button:has-text("Retry")');
    await expect(page.locator("main")).toContainText("Server Archival Portrait Album");
    await expect(page.locator("main")).toContainText("In Stock (14)");
    await expect(page.locator("main")).toContainText("2,499");
    await expect(page.locator("main")).not.toContainText("Heritage Brass & Walnut Frame");

    // 3. Navigating to View Details loads GET /api/v1/catalogue/mp-pa-01
    await page.click('a:has-text("View Details")');
    await page.waitForURL(/\/ambassador\/showcase\/mp-pa-01/, { timeout: 10_000 });
    await expect(page.locator("main")).toContainText("Server Archival Portrait Album");
    await expect(page.locator("main")).toContainText("SKU: mp-pa-01");
    await expect(page.locator("main")).toContainText("14 units available in live catalogue");
  });

  test("renders empty state when GET /api/v1/catalogue returns zero products (mocked)", async ({
    page,
  }) => {
    await page.route("**/api/v1/catalogue?*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: { items: [], total: 0, page: 1, limit: 50, totalPages: 0 },
        }),
      });
    });

    await seedValidAmbassadorSession(page);
    await page.goto("/ambassador/showcase", { waitUntil: "networkidle" });

    await expect(page.locator("main")).toContainText("No matching items in Our Product");
    await expect(page.locator("main")).toContainText(
      "No published products are currently available in the catalogue."
    );
    await expect(page.locator("main")).not.toContainText("Heritage Brass & Walnut Frame");
  });
});
