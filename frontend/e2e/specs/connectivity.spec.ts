import { expect, test } from "@playwright/test";
import { mockHealthOffline, unmockHealth } from "../fixtures/api-mocks";

test.describe("Backend Connectivity Monitoring", () => {
  test("displays unavailable banner when backend health fails and removes it on recovery", async ({
    page,
  }) => {
    await page.goto("/", { waitUntil: "networkidle" });

    await mockHealthOffline(page);
    await page.reload({ waitUntil: "domcontentloaded" });

    await expect(page.getByText("Unable to connect to server. Please try again.")).toBeVisible({
      timeout: 10_000,
    });

    await unmockHealth(page);
    await expect(page.getByText("Unable to connect to server. Please try again.")).toBeHidden({
      timeout: 20_000,
    });
  });
});
