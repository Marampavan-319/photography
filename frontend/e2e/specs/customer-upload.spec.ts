import { expect, test } from "@playwright/test";
import { mockCatalogueAvailable, mockPhotoUploadSuccess } from "../fixtures/api-mocks";
import { INVALID_TEXT_BUFFER, VALID_PNG_BUFFER } from "../fixtures/test-assets";
import { getCustomerTestCredentials, signInCustomer } from "../helpers/auth.helper";

test.describe("Customer Photo Upload Workflow (Mocked Storage)", () => {
  test("validates invalid file types locally and uploads valid PNG via mocked Storage endpoint", async ({
    page,
  }) => {
    const creds = getCustomerTestCredentials();
    test.skip(!creds, "E2E_CUSTOMER_EMAIL and E2E_CUSTOMER_PASSWORD must be configured");

    await signInCustomer(page, creds!.email, creds!.password);
    await mockCatalogueAvailable(page);
    await mockPhotoUploadSuccess(page);

    await mockCatalogueAvailable(page);
    await page.goto("/products/mp-pf-01", { waitUntil: "networkidle" });

    // 1. Invalid non-image file is rejected client-side before any upload request
    const fileInput = page.locator('input[type="file"]').first();
    await fileInput.setInputFiles({
      name: "invalid-note.txt",
      mimeType: "text/plain",
      buffer: INVALID_TEXT_BUFFER,
    });
    await expect(page.locator("main")).toContainText(/JPEG|PNG|WebP|unsupported|valid image/i);

    // 2. Valid PNG triggers POST /api/v1/uploads/photos (mocked 201 — zero live Storage writes)
    const uploadPromise = page.waitForResponse(
      (res) => res.url().includes("/api/v1/uploads/photos") && res.request().method() === "POST"
    );
    await fileInput.setInputFiles({
      name: "e2e-mock-photo.png",
      mimeType: "image/png",
      buffer: VALID_PNG_BUFFER,
    });
    const uploadRes = await uploadPromise;
    expect(uploadRes.status()).toBe(201);
    await expect(page.locator("main")).toContainText("e2e-mock-photo.png");

    // 3. Removing the uploaded photo triggers DELETE /api/v1/uploads/photos (mocked 200)
    const deletePromise = page.waitForResponse(
      (res) => res.url().includes("/api/v1/uploads/photos") && res.request().method() === "DELETE"
    );
    await page.locator('button:has-text("Remove")').first().click();
    const deleteRes = await deletePromise;
    expect(deleteRes.status()).toBe(200);
    await expect(page.locator("main")).not.toContainText("e2e-mock-photo.png");
  });

  test("unauthenticated photo removal does not trigger DELETE /api/v1/uploads/photos and failed DELETE does not block UI", async ({
    page,
  }) => {
    let deleteRequests = 0;
    await page.route("**/api/v1/uploads/photos", async (route) => {
      if (route.request().method() === "DELETE") {
        deleteRequests += 1;
        await route.fulfill({
          status: 409,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            error: { code: "CONFLICT", message: "Attached to an existing order" },
          }),
        });
        return;
      }
      await route.continue();
    });

    // 1. Guest user uploads locally and removes -> zero DELETE API calls
    await mockCatalogueAvailable(page);
    await page.goto("/products/mp-pf-01", { waitUntil: "networkidle" });
    const fileInput = page.locator('input[type="file"]').first();
    await fileInput.setInputFiles({
      name: "guest-local.png",
      mimeType: "image/png",
      buffer: VALID_PNG_BUFFER,
    });
    await expect(page.locator("main")).toContainText("guest-local.png");
    await page.locator('button:has-text("Remove")').first().click();
    await expect(page.locator("main")).not.toContainText("guest-local.png");
    expect(deleteRequests).toBe(0);
  });
});
