import { expect, test } from "@playwright/test";

test.describe("Manufacturer Portal Route Guards & Login", () => {
  test("redirects unauthenticated visitors from protected Manufacturer routes to /manufacturer/login", async ({
    page,
  }) => {
    for (const route of [
      "/manufacturer/dashboard",
      "/manufacturer/products",
      "/manufacturer/orders/ord-1",
    ]) {
      await page.goto(route, { waitUntil: "networkidle" });
      await expect(page).toHaveURL(/\/manufacturer\/login/);
      await expect(page.locator("main")).toContainText("Manufacturer Sign In");
    }
  });

  test("manufacturer login displays error without false success when sign-in fails", async ({
    page,
  }) => {
    await page.goto("/manufacturer/login", { waitUntil: "networkidle" });
    await page.fill('input[type="email"]', "mfg@example.com");
    await page.fill('input[type="password"]', "InvalidPassword123!");
    await page.click('button[type="submit"]');

    await expect(page.locator('main [role="alert"]')).toContainText("Unable to sign in");
    await expect(page).toHaveURL(/\/manufacturer\/login/);
  });
});
