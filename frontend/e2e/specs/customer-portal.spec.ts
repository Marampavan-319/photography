import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { mockCatalogueAvailable, mockPhotoUploadSuccess } from "../fixtures/api-mocks";
import { getCustomerTestCredentials, signInCustomer, signOutCustomer } from "../helpers/auth.helper";
import { captureNonHealthApiCalls } from "../helpers/network.helper";

test.describe("Customer Portal Catalogue, Profile, Cart & Order History", () => {
  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    const creds = getCustomerTestCredentials();
    test.skip(!creds, "E2E_CUSTOMER_EMAIL and E2E_CUSTOMER_PASSWORD must be configured");
    context = await browser.newContext();
    page = await context.newPage();
    await signInCustomer(page, creds!.email, creds!.password);
    await page.waitForTimeout(300);
  });

  test.afterAll(async () => {
    await context?.close();
  });

  test("browses catalogue, checks server inventory, and avoids duplicate API hydration", async () => {
    const repeatedCalls = await captureNonHealthApiCalls(page, async () => {
      await page.goto("/products", { waitUntil: "networkidle" });
      await expect(page.locator("main")).toContainText(/Album|Frame/);
      await page.goto("/cart", { waitUntil: "networkidle" });
      await page.goto("/wishlist", { waitUntil: "networkidle" });
      await page.goto("/products", { waitUntil: "networkidle" });
    });
    expect(repeatedCalls).toEqual([]);

    // Unmatched static SKU reports 0 server stock (not browser-local inventory)
    await page.goto("/products/mp-frames-01", { waitUntil: "networkidle" });
    await expect(page.locator("main")).toContainText("0 unit(s) currently available");

    // Live DB SKU reports real server stock
    await page.goto("/products/mp-pf-01", { waitUntil: "networkidle" });
    await expect(page.locator("h1").first()).toContainText("Heritage Brass");
    await expect(page.locator("main")).toContainText(/\d+ unit\(s\) currently available/);
  });

  test("loads read-only order history and persists profile update cleanly", async () => {
    // Order history (read-only)
    await page.goto("/profile", { waitUntil: "networkidle" });
    await expect(page.locator("main")).toContainText(/Order History|No Orders Yet/);

    // Profile update & restore
    await page.goto("/profile?tab=details", { waitUntil: "networkidle" });
    const cityInput = page.locator('form input[type="text"]').nth(1);
    const originalCity = await cityInput.inputValue();
    const nextCity = originalCity === "Chennai" ? "Bengaluru" : "Chennai";

    await cityInput.fill(nextCity);
    const patchPromise = page.waitForResponse(
      (res) => res.url().includes("/api/v1/customers/me") && res.request().method() === "PATCH"
    );
    await page.click('button[type="submit"]:has-text("Save Changes")');
    expect((await patchPromise).status()).toBe(200);

    await page.reload({ waitUntil: "networkidle" });
    await expect(page.locator('form input[type="text"]').nth(1)).toHaveValue(nextCity);

    // Restore original city
    await page.locator('form input[type="text"]').nth(1).fill(originalCity || "Bengaluru");
    const restorePromise = page.waitForResponse(
      (res) => res.url().includes("/api/v1/customers/me") && res.request().method() === "PATCH"
    );
    await page.click('button[type="submit"]:has-text("Save Changes")');
    expect((await restorePromise).status()).toBe(200);
  });

  test("cart page renders persisted state cleanly without mutating live orders", async () => {
    await page.goto("/cart", { waitUntil: "networkidle" });
    await expect(page.locator("main")).toContainText(/Shopping Cart|Your Cart is Empty/);
  });

  test("order history retrieves temporary signed URLs for uploaded order photos and handles missing/error states gracefully", async () => {
    const validPngDataUri =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=";
    let signedUrlRequests = 0;

    // 1. Mock successful signed-URL retrieval
    await page.route("**/api/v1/uploads/photos/signed-urls", async (route) => {
      signedUrlRequests += 1;
      const body = route.request().postDataJSON() as { paths?: string[] };
      const urls: Record<string, { signedUrl: string | null; expiresIn?: number; expiresAt?: string; error?: string }> = {};
      for (const p of body.paths ?? []) {
        urls[p] = {
          signedUrl: validPngDataUri,
          expiresIn: 300,
          expiresAt: new Date(Date.now() + 300_000).toISOString(),
        };
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            expiresIn: 300,
            expiresAt: new Date(Date.now() + 300_000).toISOString(),
            urls,
          },
        }),
      });
    });

    await page.goto("/profile", { waitUntil: "networkidle" });
    await expect(page.locator("main")).toContainText("Uploaded Photo");
    expect(signedUrlRequests).toBe(1);

    // Switching tabs in-memory reuses cached signed URL without re-requesting
    await page.click('button:has-text("Personal Details")');
    await page.click('button:has-text("Order History")');
    await expect(page.locator("main")).toContainText("Uploaded Photo");
    expect(signedUrlRequests).toBe(1);
    await page.unroute("**/api/v1/uploads/photos/signed-urls");

    // 2. Mock API failure (403 unauthorized / unavailable) in a fresh context -> graceful fallback
    const freshCtx = await page.context().browser()!.newContext();
    const freshPage = await freshCtx.newPage();
    try {
      const creds = getCustomerTestCredentials()!;
      await freshPage.route("**/api/v1/uploads/photos/signed-urls", async (route) => {
        await route.fulfill({
          status: 403,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            error: { code: "FORBIDDEN", message: "Access denied" },
          }),
        });
      });
      await signInCustomer(freshPage, creds.email, creds.password);
      await freshPage.goto("/profile", { waitUntil: "networkidle" });
      await expect(freshPage.locator("main")).toContainText("Photo unavailable");
    } finally {
      await freshCtx.close();
    }
  });

  test("order history shows distinct error state on GET /orders failure and recovers on retry", async () => {
    const creds = getCustomerTestCredentials()!;
    const freshCtx = await page.context().browser()!.newContext();
    const freshPage = await freshCtx.newPage();
    try {
      let failOrders = true;
      await freshPage.route("**/api/v1/orders**", async (route) => {
        if (failOrders) {
          await route.fulfill({
            status: 503,
            contentType: "application/json",
            body: JSON.stringify({
              success: false,
              error: { code: "SERVICE_UNAVAILABLE", message: "Orders unavailable" },
            }),
          });
          return;
        }
        await route.continue();
      });

      await signInCustomer(freshPage, creds.email, creds.password);
      await freshPage.goto("/profile", { waitUntil: "networkidle" });
      await expect(freshPage.locator("main")).toContainText("Unable to Load Orders");
      await expect(freshPage.locator("main")).not.toContainText("No Orders Yet");

      failOrders = false;
      await freshPage.click('button:has-text("Retry")');
      await expect(freshPage.locator("main")).toContainText(/ORDER #/);
    } finally {
      await freshCtx.close();
    }
  });

  test("checkout reuses idempotent requestId on timeout retry, preserves cart on failure, and clears cart only on success (mocked)", async () => {
    const creds = getCustomerTestCredentials()!;
    const freshCtx = await page.context().browser()!.newContext();
    const freshPage = await freshCtx.newPage();
    try {
      const mockPhotoPath = "737e340d-aef4-42a4-90a8-bff8373ad429/11111111-1111-4111-8111-111111111111.png";
      const capturedRequestIds: string[] = [];
      let checkoutAttempt = 0;
      let savedCartItems: unknown[] = [];

      await freshPage.route("**/api/v1/uploads/photos", async (route) => {
        if (route.request().method() === "POST") {
          await route.fulfill({
            status: 201,
            contentType: "application/json",
            body: JSON.stringify({
              success: true,
              data: { photoPath: mockPhotoPath, fileName: "checkout-test.png", fileSize: 68, mimeType: "image/png" },
            }),
          });
          return;
        }
        await route.continue();
      });

      await freshPage.route("**/api/v1/cart**", async (route) => {
        const method = route.request().method();
        if (method === "PUT") {
          const body = route.request().postDataJSON() as { items?: unknown[] };
          savedCartItems = body.items ?? [];
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ success: true, data: { items: savedCartItems, itemCount: savedCartItems.length } }),
          });
          return;
        }
        if (method === "GET") {
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ success: true, data: { items: savedCartItems, itemCount: savedCartItems.length } }),
          });
          return;
        }
        await route.continue();
      });

      await freshPage.route("**/api/v1/orders/checkout", async (route) => {
        checkoutAttempt += 1;
        const body = route.request().postDataJSON() as { requestId: string };
        capturedRequestIds.push(body.requestId);
        if (checkoutAttempt === 1) {
          await route.fulfill({
            status: 503,
            contentType: "application/json",
            body: JSON.stringify({ success: false, error: { code: "SERVICE_UNAVAILABLE", message: "Upstream timeout" } }),
          });
          return;
        }
        await route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: {
              order: {
                id: "99999999-9999-4999-8999-999999999999",
                requestId: body.requestId,
                stage: "Order Placed",
                subtotal: 1499,
                gst: 180,
                total: 1679,
                paymentMethod: "UPI",
                deliveryAddress: "42 Studio Lane, Bengaluru",
                createdAt: new Date().toISOString(),
                items: [
                  {
                    id: "item-1",
                    productId: "mp-pf-01",
                    snapshot: { name: "Heritage Brass & Walnut Frame", category: "Photo Frames", img: "/images/cat_photo_frames.jpg" },
                    qty: 1,
                    price: 1499,
                    options: {},
                    photoPath: mockPhotoPath,
                  },
                ],
              },
            },
          }),
        });
      });

      await signInCustomer(freshPage, creds.email, creds.password);
      await freshPage.goto("/products/mp-pf-01", { waitUntil: "networkidle" });

      const pngBuffer = Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
        "base64"
      );
      await freshPage.locator('input[type="file"]').first().setInputFiles({
        name: "checkout-test.png",
        mimeType: "image/png",
        buffer: pngBuffer,
      });
      await freshPage.waitForSelector('text=checkout-test.png');
      await freshPage.click('button:has-text("Add to Cart")');
      await expect(freshPage.locator("main")).toContainText("Added to Cart");
      expect(savedCartItems.length).toBe(1);

      await freshPage.goto("/checkout", { waitUntil: "networkidle" });
      await freshPage.click('button:has-text("Continue to Delivery Address")');
      const addNewBtn = freshPage.locator('button:has-text("Add New Address")');
      if (await addNewBtn.isVisible().catch(() => false)) {
        await addNewBtn.click();
      }
      const streetInput = freshPage.locator('input[placeholder="Street & Apartment"]');
      if (await streetInput.isVisible().catch(() => false)) {
        await freshPage.fill('input[placeholder*="Label"]', "Home");
        await streetInput.fill("42 Studio Lane");
        await freshPage.fill('input[placeholder="City"]', "Bengaluru");
        await freshPage.fill('input[placeholder="State"]', "Karnataka");
        await freshPage.fill('input[placeholder="PIN Code"]', "560038");
        await freshPage.click('button:has-text("Save & Select Address")');
      }
      await freshPage.click('button:has-text("Continue to Order Review")');
      await freshPage.click('button:has-text("Continue to Payment")');

      // Attempt 1 fails with 503 -> cart MUST remain intact
      await freshPage.click('button:has-text("Place Order")');
      await expect(freshPage.locator("main")).toContainText("Unable to complete checkout");
      expect(savedCartItems.length).toBe(1);

      // Attempt 2 retries -> MUST send identical requestId and clear cart on 201
      await freshPage.click('button:has-text("Place Order")');
      await expect(freshPage.locator("main")).toContainText(/Order Confirmed|MP-/i);
      expect(capturedRequestIds.length).toBe(2);
      expect(capturedRequestIds[0]).toBe(capturedRequestIds[1]);
      expect(savedCartItems.length).toBe(0);
    } finally {
      await freshCtx.close();
    }
  });

  test("authenticated cart loads Drive-linked items, serializes concurrent updates, and isolates logout (mocked)", async () => {
    const creds = getCustomerTestCredentials()!;
    const freshCtx = await page.context().browser()!.newContext();
    const freshPage = await freshCtx.newPage();

    try {
      const initialDriveItem = {
        cartItemId: "ci-drive-1",
        productId: "mp-wa-01",
        name: "Royal Ivory Silk Wedding Album",
        category: "Albums",
        price: 4899,
        qty: 1,
        img: "/images/cat_wedding_albums.jpg",
        meta: "10 × 10 in",
        options: { Size: "10 × 10 in" },
        googleDriveLink: "https://drive.google.com/drive/folders/test-album",
      };
      let serverCartItems: Array<Record<string, unknown>> = [initialDriveItem];
      const putQuantities: number[] = [];
      let failNextPut = false;

      await freshPage.route("**/api/v1/cart", async (route) => {
        if (route.request().method() === "GET") {
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
              success: true,
              data: { items: serverCartItems, itemCount: serverCartItems.length },
            }),
          });
          return;
        }
        if (route.request().method() === "PUT") {
          const body = route.request().postDataJSON() as { items?: Array<Record<string, unknown>> };
          if (failNextPut) {
            failNextPut = false;
            await route.fulfill({
              status: 500,
              contentType: "application/json",
              body: JSON.stringify({
                success: false,
                error: { code: "INTERNAL_ERROR", message: "Temporary cart sync error" },
              }),
            });
            return;
          }
          // Delay first PUT to verify serialization prevents out-of-order overwrites
          if (putQuantities.length === 0) {
            await new Promise((r) => setTimeout(r, 150));
          }
          serverCartItems = body.items ?? [];
          putQuantities.push(Number(serverCartItems[0]?.qty ?? 0));
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
              success: true,
              data: { items: serverCartItems, itemCount: serverCartItems.length },
            }),
          });
        }
      });

      await signInCustomer(freshPage, creds.email, creds.password);
      await freshPage.goto("/cart", { waitUntil: "networkidle" });
      await expect(freshPage.locator("main")).toContainText("Royal Ivory Silk Wedding Album");
      await expect(freshPage.locator("main")).toContainText("https://drive.google.com/drive/folders/test-album");

      // Rapidly click '+' twice -> serialized PUTs must end at qty 3 without losing updates
      const plusBtn = freshPage.locator('button[aria-label="Increase quantity"]').first();
      await plusBtn.click();
      await plusBtn.click();
      await expect.poll(() => Number(serverCartItems[0]?.qty ?? 0)).toBe(3);
      expect(putQuantities[putQuantities.length - 1]).toBe(3);

      // Failed PUT shows error toast and does not overwrite valid server cart (stays at qty 3)
      failNextPut = true;
      await plusBtn.click();
      await expect(freshPage.locator("body")).toContainText("Temporary cart sync error");
      expect(Number(serverCartItems[0]?.qty ?? 0)).toBe(3);

      // Logout clears UI cart without sending PUT /cart []
      await signOutCustomer(freshPage);
      await freshPage.goto("/cart", { waitUntil: "networkidle" });
      await expect(freshPage.locator("main")).toContainText("Your shopping cart is empty");
      expect(serverCartItems.length).toBe(1);
    } finally {
      await freshCtx.close();
    }
  });

  test("reviews and support enforce authentication, handle server errors without fake success, and use server IDs (mocked)", async () => {
    const creds = getCustomerTestCredentials()!;
    const guestCtx = await page.context().browser()!.newContext();
    const guestPage = await guestCtx.newPage();

    try {
      // 1. Unauthenticated user cannot create fake reviews or support tickets
      await guestPage.goto("/support", { waitUntil: "networkidle" });
      await guestPage.fill("#revText", "Beautiful archival print quality.");
      await guestPage.click('button:has-text("Submit Review")');
      await expect(guestPage.locator("main")).toContainText("Please sign in to submit a product review.");

      await guestPage.fill("#supName", "Guest User");
      await guestPage.fill("#supEmail", "guest@example.com");
      await guestPage.fill("#supSubject", "Order inquiry");
      await guestPage.fill("#supMsg", "Checking delivery status for my order.");
      await guestPage.click('button:has-text("Submit Support Request")');
      await expect(guestPage.locator("main")).toContainText("Please sign in to submit a support request.");
    } finally {
      await guestCtx.close();
    }

    const authCtx = await page.context().browser()!.newContext();
    const authPage = await authCtx.newPage();

    try {
      let reviewAttempt = 0;
      let supportAttempt = 0;

      await authPage.route("**/api/v1/reviews", async (route) => {
        if (route.request().method() !== "POST") {
          await route.continue();
          return;
        }
        reviewAttempt += 1;
        if (reviewAttempt === 1) {
          await route.fulfill({
            status: 403,
            contentType: "application/json",
            body: JSON.stringify({
              success: false,
              error: {
                code: "FORBIDDEN",
                message: "Only customers with a delivered order for this product can submit a review",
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
            data: { submitted: true, published: false, productId: "mp-wa-01", rating: 5 },
          }),
        });
      });

      await authPage.route("**/api/v1/support", async (route) => {
        if (route.request().method() !== "POST") {
          await route.continue();
          return;
        }
        supportAttempt += 1;
        if (supportAttempt === 1) {
          await route.fulfill({
            status: 500,
            contentType: "application/json",
            body: JSON.stringify({
              success: false,
              error: { code: "INTERNAL_ERROR", message: "Support service failed" },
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
              ticket: {
                id: "srv-sup-9999",
                subject: "Custom album inquiry",
                message: "Need help choosing an archival linen cover.",
                status: "Received",
                createdAt: new Date().toISOString(),
              },
            },
          }),
        });
      });

      await signInCustomer(authPage, creds.email, creds.password);
      await authPage.goto("/support", { waitUntil: "networkidle" });

      // Review 403 -> shows error and preserves input
      await authPage.fill("#revText", "Unique unverified review comment 123");
      await authPage.click('button:has-text("Submit Review")');
      await expect(authPage.locator("main")).toContainText("delivered order for this product");
      await expect(authPage.locator("#revText")).toHaveValue("Unique unverified review comment 123");

      // Review 201 -> shows pending verification message without injecting unpublished review
      await authPage.click('button:has-text("Submit Review")');
      await expect(authPage.locator("main")).toContainText("submitted for verification");
      await expect(authPage.locator("main")).not.toContainText("Unique unverified review comment 123");

      // Support 500 -> shows error and does not add fake ticket
      await authPage.fill("#supName", "Test Customer");
      await authPage.fill("#supEmail", creds.email);
      await authPage.fill("#supSubject", "Custom album inquiry");
      await authPage.fill("#supMsg", "Need help choosing an archival linen cover.");
      await authPage.click('button:has-text("Submit Support Request")');
      await expect(authPage.locator("main")).toContainText("Support service failed");
      await expect(authPage.locator("#supSubject")).toHaveValue("Custom album inquiry");

      // Support 201 -> shows real server ticket ID
      await authPage.click('button:has-text("Submit Support Request")');
      await expect(authPage.locator("main")).toContainText("#srv-sup-9999");
    } finally {
      await authCtx.close();
    }
  });

  test("profile update validates inputs, does not falsely update local state on failure, and clears on logout (mocked)", async () => {
    const creds = getCustomerTestCredentials()!;
    const freshCtx = await page.context().browser()!.newContext();
    const freshPage = await freshCtx.newPage();

    try {
      let patchRequests = 0;

      await freshPage.route("**/api/v1/customers/me", async (route) => {
        if (route.request().method() !== "PATCH") {
          await route.continue();
          return;
        }
        patchRequests += 1;
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            error: { code: "INTERNAL_ERROR", message: "Profile server error" },
          }),
        });
      });

      await signInCustomer(freshPage, creds.email, creds.password);
      await freshPage.goto("/profile?tab=details", { waitUntil: "networkidle" });

      const cityInput = freshPage.locator('form input[type="text"]').nth(1);
      const originalCity = await cityInput.inputValue();

      // Client-side phone validation blocks invalid characters without hitting server
      const phoneInput = freshPage.locator("#profPhone");
      const originalPhone = await phoneInput.inputValue();
      await phoneInput.fill("abc");
      await freshPage.click('button[type="submit"]:has-text("Save Changes")');
      await expect(freshPage.locator("main")).toContainText("Phone number must be 7–35 characters");
      expect(patchRequests).toBe(0);

      // Restore valid phone and attempt city update -> 500 must NOT show saved confirmation or persist locally
      await phoneInput.fill(originalPhone || "+91 9876543210");
      await cityInput.fill("FailedCityUpdate");
      await freshPage.click('button[type="submit"]:has-text("Save Changes")');
      await expect(freshPage.locator("main")).toContainText("Profile server error");
      await expect(freshPage.locator("main")).not.toContainText("Profile saved to your account.");
      expect(patchRequests).toBe(1);

      await freshPage.reload({ waitUntil: "networkidle" });
      await expect(freshPage.locator('form input[type="text"]').nth(1)).toHaveValue(originalCity);

      // Logout clears customer-specific profile data
      await signOutCustomer(freshPage);
      await expect(freshPage.locator("main")).toContainText("Guest mode");
    } finally {
      await freshCtx.close();
    }
  });

  test("referral code persists across multiple links, registration, refresh, and checkout payload (mocked)", async () => {
    const freshCtx = await page.context().browser()!.newContext();
    const freshPage = await freshCtx.newPage();

    try {
      const mockPhotoPath = "11111111-1111-4111-8111-111111111111/referral-e2e-photo.png";
      let savedCartItems: unknown[] = [];
      const capturedCheckoutPayloads: Array<{ referralCode?: string }> = [];

      await mockCatalogueAvailable(freshPage, "mp-pf-01", 10);
      await mockPhotoUploadSuccess(freshPage, mockPhotoPath);

      await freshPage.route("**/api/v1/auth/register", async (route) => {
        await route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: {
              user: {
                id: "11111111-1111-4111-8111-111111111111",
                email: "referral-e2e@example.com",
              },
              session: {
                accessToken: "mock-referral-access-token",
                refreshToken: "mock-referral-refresh-token",
                expiresAt: Math.floor(Date.now() / 1000) + 3600,
                expiresIn: 3600,
              },
              requiresEmailConfirmation: false,
            },
          }),
        });
      });

      await freshPage.route("**/api/v1/customers/me", async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: {
              profile: {
                id: "11111111-1111-4111-8111-111111111111",
                email: "referral-e2e@example.com",
                name: "Referral Tester",
                phone: "+91 9876543210",
                city: "Bengaluru",
                active: true,
              },
            },
          }),
        });
      });

      await freshPage.route("**/api/v1/customers/me/state", async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: {
              state: {
                addresses: [],
                wishlist: [],
              },
            },
          }),
        });
      });

      await freshPage.route("**/api/v1/orders", async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: { items: [], total: 0, page: 1, limit: 20, totalPages: 1 },
          }),
        });
      });

      await freshPage.route("**/api/v1/cart", async (route) => {
        if (route.request().method() === "PUT") {
          const body = route.request().postDataJSON() as { items?: unknown[] };
          savedCartItems = Array.isArray(body?.items) ? body.items : [];
        }
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: { items: savedCartItems, updatedAt: new Date().toISOString() },
          }),
        });
      });

      await freshPage.route("**/api/v1/orders/checkout", async (route) => {
        const body = route.request().postDataJSON() as {
          requestId: string;
          referralCode?: string;
        };
        capturedCheckoutPayloads.push({ referralCode: body.referralCode });
        savedCartItems = [];
        await route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: {
              order: {
                id: "99999999-9999-4999-8999-999999999998",
                requestId: body.requestId,
                stage: "Order Placed",
                subtotal: 1499,
                gst: 180,
                total: 1679,
                paymentMethod: "UPI",
                deliveryAddress: "42 Studio Lane, Bengaluru",
                createdAt: new Date().toISOString(),
                items: [
                  {
                    id: "item-1",
                    productId: "mp-pf-01",
                    snapshot: {
                      name: "Heritage Brass & Walnut Frame",
                      category: "Photo Frames",
                      img: "/images/cat_photo_frames.jpg",
                    },
                    qty: 1,
                    price: 1499,
                    options: {},
                    photoPath: mockPhotoPath,
                  },
                ],
              },
            },
          }),
        });
      });

      // 1. Visiting multiple referral links while unauthenticated updates pending referral to the latest valid link
      await freshPage.goto("/?ref=mp-first111", { waitUntil: "networkidle" });
      await expect
        .poll(() => freshPage.evaluate(() => localStorage.getItem("mp_pending_referral_v1")))
        .toBe("MP-FIRST111");

      await freshPage.goto("/?ref=mp-second22", { waitUntil: "networkidle" });
      await expect
        .poll(() => freshPage.evaluate(() => localStorage.getItem("mp_pending_referral_v1")))
        .toBe("MP-SECOND22");

      // Invalid referral link format is ignored and does not overwrite valid pending code
      await freshPage.goto("/?ref=bad!!", { waitUntil: "networkidle" });
      await expect
        .poll(() => freshPage.evaluate(() => localStorage.getItem("mp_pending_referral_v1")))
        .toBe("MP-SECOND22");

      // 2. Registering transfers pending referral into profile.referredBy and clears mp_pending_referral_v1
      await freshPage.goto("/customer/auth", { waitUntil: "networkidle" });
      await freshPage.click('button:has-text("Create an Account")');
      await freshPage.fill('input[placeholder="Aarav Sharma"]', "Referral Tester");
      await freshPage.fill('input[placeholder="aarav@example.in"]', "referral-e2e@example.com");
      await freshPage.fill('input[placeholder="+91 98450 00000"]', "+91 9876543210");
      await freshPage.fill('input[placeholder="Min. 6 characters"]', "StrongPass123!");
      await freshPage.fill('input[placeholder="Re-enter password"]', "StrongPass123!");
      await freshPage.click('button[type="submit"]:has-text("Create Customer Account")');
      await expect(freshPage.locator("main")).toContainText("Signed In as Referral Tester");

      await expect
        .poll(() => freshPage.evaluate(() => localStorage.getItem("mp_pending_referral_v1")))
        .toBeNull();

      // 3. Reloading and visiting another referral link while authenticated must NOT overwrite accepted referral
      await freshPage.reload({ waitUntil: "networkidle" });
      await freshPage.goto("/?ref=MP-THIRD333", { waitUntil: "networkidle" });
      await expect
        .poll(() => freshPage.evaluate(() => localStorage.getItem("mp_pending_referral_v1")))
        .toBeNull();

      // 4. Checkout sends the accepted referral code MP-SECOND22 in POST /api/v1/orders/checkout
      await freshPage.goto("/products/mp-pf-01", { waitUntil: "networkidle" });
      const pngBuffer = Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
        "base64"
      );
      await freshPage.locator('input[type="file"]').first().setInputFiles({
        name: "referral-test.png",
        mimeType: "image/png",
        buffer: pngBuffer,
      });
      await freshPage.waitForSelector("text=referral-test.png");
      await freshPage.click('button:has-text("Add to Cart")');
      await expect(freshPage.locator("main")).toContainText("Added to Cart");

      await freshPage.goto("/checkout", { waitUntil: "networkidle" });
      await freshPage.click('button:has-text("Continue to Delivery Address")');
      const addNewBtn = freshPage.locator('button:has-text("Add New Address")');
      if (await addNewBtn.isVisible().catch(() => false)) {
        await addNewBtn.click();
      }
      const streetInput = freshPage.locator('input[placeholder="Street & Apartment"]');
      if (await streetInput.isVisible().catch(() => false)) {
        await freshPage.fill('input[placeholder*="Label"]', "Home");
        await streetInput.fill("42 Studio Lane");
        await freshPage.fill('input[placeholder="City"]', "Bengaluru");
        await freshPage.fill('input[placeholder="State"]', "Karnataka");
        await freshPage.fill('input[placeholder="PIN Code"]', "560038");
        await freshPage.click('button:has-text("Save & Select Address")');
      }
      await freshPage.click('button:has-text("Continue to Order Review")');
      await freshPage.click('button:has-text("Continue to Payment")');
      await freshPage.click('button:has-text("Place Order")');

      await expect(freshPage.locator("main")).toContainText(/Order Confirmed|MP-/i);
      expect(capturedCheckoutPayloads).toEqual([{ referralCode: "MP-SECOND22" }]);
    } finally {
      await freshCtx.close();
    }
  });
});
