import { expect, type Page } from "@playwright/test";

const EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PLACEHOLDER_REGEX = /placeholder|changeme|your-|example\.com|replace_me/i;

export function getCustomerTestCredentials(): { email: string; password: string } | null {
  const email = process.env.E2E_CUSTOMER_EMAIL?.trim() || "";
  const password = process.env.E2E_CUSTOMER_PASSWORD?.trim() || "";
  if (
    !email ||
    !password ||
    !EMAIL_FORMAT_REGEX.test(email) ||
    PLACEHOLDER_REGEX.test(email) ||
    PLACEHOLDER_REGEX.test(password)
  ) {
    return null;
  }
  return { email, password };
}

export function getAmbassadorTestCredentials(): { email: string; password: string } | null {
  const email = process.env.E2E_AMBASSADOR_EMAIL?.trim() || "";
  const password = process.env.E2E_AMBASSADOR_PASSWORD?.trim() || "";
  if (
    !email ||
    !password ||
    !EMAIL_FORMAT_REGEX.test(email) ||
    PLACEHOLDER_REGEX.test(email) ||
    PLACEHOLDER_REGEX.test(password)
  ) {
    return null;
  }
  return { email, password };
}

export function getLiveAmbassadorTestCredentials(): { email: string; password: string } | null {
  if (process.env.E2E_LIVE_AMBASSADOR !== "true") {
    return null;
  }
  return getAmbassadorTestCredentials();
}

export async function signInCustomer(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/customer/auth", { waitUntil: "networkidle" });
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', password);

  const loginResPromise = page.waitForResponse(
    (res) => res.url().includes("/api/v1/auth/login") && res.request().method() === "POST"
  );
  await page.click('button[type="submit"]:has-text("Sign In")');
  const loginRes = await loginResPromise;
  expect(loginRes.status()).toBe(200);
  await page.waitForURL((url) => !url.pathname.includes("/customer/auth"), { timeout: 15_000 });
}

export async function signOutCustomer(page: Page): Promise<number> {
  await page.goto("/profile", { waitUntil: "networkidle" });
  await page.click('button:has-text("Logout")');
  const logoutPromise = page.waitForResponse(
    (res) => res.url().includes("/api/v1/auth/logout") && res.request().method() === "POST"
  );
  await page.locator('div[role="dialog"] button:has-text("Logout")').click();
  const logoutRes = await logoutPromise;
  await expect(page.locator("main")).toContainText("Guest mode");
  return logoutRes.status();
}

export async function signInAmbassador(page: Page, email: string, password: string): Promise<number> {
  await page.goto("/ambassador/auth", { waitUntil: "networkidle" });
  await page.fill('input[type="text"]', email);
  await page.fill('input[type="password"]', password);
  const loginPromise = page.waitForResponse(
    (res) => res.url().includes("/api/v1/auth/login") && res.request().method() === "POST"
  );
  await page.click('button[type="submit"]:has-text("Sign In")');
  const loginRes = await loginPromise;
  return loginRes.status();
}
