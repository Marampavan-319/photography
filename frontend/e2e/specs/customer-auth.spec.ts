import { expect, test } from "@playwright/test";
import {
  getCustomerTestCredentials,
  signInCustomer,
  signOutCustomer,
} from "../helpers/auth.helper";

test.describe("Customer Authentication & Session Restoration", () => {
  test("rejects invalid customer credentials without creating a session", async ({ page }) => {
    await page.goto("/customer/auth", { waitUntil: "networkidle" });
    await page.fill('input[type="email"]', "invalid.e2e@example.com");
    await page.fill('input[type="password"]', "WrongPassword!999");

    const loginPromise = page.waitForResponse(
      (res) => res.url().includes("/api/v1/auth/login") && res.request().method() === "POST"
    );
    await page.click('button[type="submit"]:has-text("Sign In")');
    const loginRes = await loginPromise;
    expect(loginRes.status()).toBe(401);
    await expect(page).toHaveURL(/\/customer\/auth/);
  });

  test("signs in, restores session across reload, and logs out cleanly", async ({ page }) => {
    const creds = getCustomerTestCredentials();
    test.skip(!creds, "E2E_CUSTOMER_EMAIL and E2E_CUSTOMER_PASSWORD must be configured");

    await signInCustomer(page, creds!.email, creds!.password);

    await page.goto("/profile", { waitUntil: "networkidle" });
    await expect(page.locator("main")).toContainText(creds!.email);

    await page.reload({ waitUntil: "networkidle" });
    await expect(page.locator("main")).toContainText(creds!.email);

    const logoutStatus = await signOutCustomer(page);
    expect(logoutStatus).toBe(200);
  });

  test("blocks unauthenticated access to Ambassador and Manufacturer dashboards", async ({ page }) => {
    await page.goto("/ambassador/dashboard", { waitUntil: "networkidle" });
    await page.waitForURL(/\/ambassador\/auth/, { timeout: 10_000 });

    await page.goto("/manufacturer/dashboard", { waitUntil: "networkidle" });
    await page.waitForURL(/\/manufacturer\/login/, { timeout: 10_000 });
  });
});
