import type { Page } from "@playwright/test";

export async function mockHealthOffline(page: Page): Promise<void> {
  await page.route("**/api/v1/health", (route) => route.abort("failed"));
}

export async function unmockHealth(page: Page): Promise<void> {
  await page.unroute("**/api/v1/health");
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
}

export async function mockPhotoUploadSuccess(
  page: Page,
  photoPath = "00000000-0000-4000-8000-000000000001/e2e-mock-photo.png"
): Promise<void> {
  await page.route("**/api/v1/uploads/photos", async (route) => {
    const method = route.request().method();
    if (method === "POST") {
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            photoPath,
            fileName: "e2e-mock-photo.png",
            fileSize: 68,
            mimeType: "image/png",
          },
        }),
      });
      return;
    }
    if (method === "DELETE") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            deletedPaths: [photoPath],
            deletedCount: 1,
          },
        }),
      });
      return;
    }
    await route.continue();
  });
}

export async function mockCatalogueAvailable(
  page: Page,
  productId = "mp-pf-01",
  stock = 10
): Promise<void> {
  const item = {
    id: productId,
    details: {
      name: "Heritage Brass & Walnut Frame",
      category: "Frames",
      description: "Solid walnut frame",
    },
    price: 1499,
    stock,
    paused: false,
  };

  await page.route("**/api/v1/catalogue*", async (route) => {
    const url = route.request().url();
    if (url.includes(`/api/v1/catalogue/${productId}`)) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { product: item } }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: { items: [item], total: 1, page: 1, limit: 50, totalPages: 1 },
      }),
    });
  });
}
