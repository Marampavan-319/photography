"use strict";

/**
 * Mocked Playwright browser runtime test for Mindful AI Assistant.
 * Intercepts all /api/chatbot/* requests — ZERO live Supabase/Groq calls.
 *
 * Run after `npm run build`:
 *   node tests/chatbot-widget.e2e.cjs
 */

const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const path = require("node:path");
const { chromium } = require("playwright");

const PORT = 3099;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const FRONTEND_DIR = path.resolve(__dirname, "..");
const SESSION_UUID = "11111111-1111-4111-8111-111111111111";
const MSG_UUID = "33333333-3333-4333-8333-333333333333";

async function waitForServer(url, timeoutMs = 30_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Server at ${url} did not become ready within ${timeoutMs}ms`);
}

async function run() {
  const nextBin = path.join(FRONTEND_DIR, "node_modules", "next", "dist", "bin", "next");
  const server = spawn(process.execPath, [nextBin, "start", "-H", "127.0.0.1", "-p", String(PORT)], {
    cwd: FRONTEND_DIR,
    stdio: "ignore",
    env: {
      ...process.env,
      NODE_ENV: "production",
    },
  });

  let browser;
  try {
    await waitForServer(`${BASE_URL}/`);
    browser = await chromium.launch({ headless: true });

    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();

    let healthMode = "ready";
    await page.route("**/api/chatbot/health", async (route) => {
      if (healthMode === "disabled") {
        await route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ error: "Chatbot disabled" }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: {
            status: "ready",
            enabled: true,
            provider: "groq",
            model: "openai/gpt-oss-20b",
            llmConfigured: false,
            quotaEnforcementReady: false,
            databaseReady: true,
          },
        }),
      });
    });

    await page.route("**/api/chatbot/sessions", async (route) => {
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          data: {
            session: {
              id: SESSION_UUID,
              title: null,
              status: "active",
              createdAt: "2026-12-29T07:00:00.000Z",
              updatedAt: "2026-12-29T07:00:00.000Z",
            },
          },
        }),
      });
    });

    let lastMessageBody = null;
    let feedbackCalled = false;
    await page.route("**/api/chatbot/feedback", async (route) => {
      feedbackCalled = true;
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ data: { feedback: { id: "44444444-4444-4444-8444-444444444444" } } }),
      });
    });

    await page.route("**/api/chatbot/messages", async (route) => {
      lastMessageBody = JSON.parse(route.request().postData() || "{}");
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: {
            messageId: MSG_UUID,
            reply: "Here are matching options and your order summary.",
            source: "database",
            intent: "product_recommendation",
            requiresAuth: false,
            fallbackUsed: false,
            detectedLanguage: "ta",
            languageHint: "tanglish",
            partialFailure: true,
            truncatedIntents: true,
            intentResults: [
              {
                intent: "product_recommendation",
                reply: "2 matching products found.",
                source: "database",
                requiresAuth: false,
                fallbackUsed: false,
              },
              {
                intent: "order_tracking",
                reply: "Sign in required for order details.",
                source: "rule",
                requiresAuth: true,
                fallbackUsed: false,
              },
            ],
            productCards: [
              {
                productId: "classic-frame",
                productName: "Classic Frame",
                category: "Frames",
                selectedVariant: "8×10",
                size: "8×10",
                priceInr: 499,
                priceType: "catalogue_price",
                stockStatus: "in_stock",
                pagePath: "/products/classic-frame",
                recommendationReason: "Matches budget",
                comboContents: ["8×10 Wooden Frame", "Gift Box"],
              },
              {
                productId: "mini-album",
                productName: "Mini Album",
                category: "Albums",
                selectedVariant: "20 Photos",
                photoCapacity: 20,
                priceInr: 399,
                priceType: "catalogue_price",
                stockStatus: "in_stock",
                pagePath: "/products/mini-album",
                recommendationReason: "Compact gift option",
              },
            ],
            orderSummaries: [
              {
                orderNumber: "MP-TEST1234",
                createdAt: "2026-12-20T10:00:00.000Z",
                status: "Delivery",
                stageIndex: 7,
                schemaVersion: "v2_0_8",
                productSummary: ["Classic Frame × 1"],
                stageHistory: [{ stage: "Delivery", changedAt: "2026-12-28T10:00:00.000Z" }],
                trackingInfo: null,
                estimatedDispatch: null,
              },
            ],
            cartSummary: {
              itemCount: 1,
              catalogueSubtotalInr: 499,
              items: [
                {
                  productId: "classic-frame",
                  name: "Classic Frame",
                  variantLabel: "8×10",
                  qty: 1,
                  unitPriceInr: 499,
                  inStock: true,
                  pagePath: "/products/classic-frame",
                },
              ],
            },
            wishlistItems: [
              {
                productId: "mini-album",
                name: "Mini Album",
                priceInr: 399,
                inStock: true,
                pagePath: "/products/mini-album",
              },
            ],
            supportTicketPreview: {
              subject: "Delivery question",
              category: "delivery",
              description: "Checking dispatch update",
              requiresExplicitConfirmation: true,
              executionEnabled: false,
            },
            actionPreview: {
              actionType: "cart",
              action: "add",
              requiresExplicitConfirmation: true,
              executionEnabled: false,
              summary: "Add Classic Frame to cart (disabled pending verification).",
            },
          },
        }),
      });
    });

    // 1. Customer page: drag launcher WITHOUT opening it
    await page.goto(`${BASE_URL}/`, { waitUntil: "domcontentloaded" });
    const launcher = page.getByRole("button", { name: "Open Mindful AI Assistant" });
    await launcher.waitFor({ state: "visible", timeout: 15_000 });

    const beforeBox = await launcher.boundingBox();
    assert.ok(beforeBox, "Launcher must have bounding box");
    await page.mouse.move(beforeBox.x + beforeBox.width / 2, beforeBox.y + beforeBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(beforeBox.x - 100, beforeBox.y - 60, { steps: 6 });
    await page.mouse.up();
    const afterBox = await launcher.boundingBox();
    assert.ok(afterBox && afterBox.x < beforeBox.x - 40, "Launcher should move on drag");
    assert.equal(await page.getByRole("dialog").count(), 0, "Dragging launcher must NOT open dialog");

    // Keyboard arrow repositioning on launcher
    await launcher.focus();
    await page.keyboard.press("ArrowLeft");
    const afterKeyBox = await launcher.boundingBox();
    assert.ok(afterKeyBox && afterKeyBox.x <= afterBox.x, "Launcher should move left on ArrowLeft");

    // 2. Open dialog, verify full untruncated title
    await launcher.click();
    const dialog = page.getByRole("dialog", { name: "Mindful AI Assistant" });
    await dialog.waitFor({ state: "visible", timeout: 10_000 });

    const titleMetrics = await dialog.getByTestId("chatbot-title").evaluate((el) => ({
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      text: el.textContent,
      fontSize: getComputedStyle(el).fontSize,
      fontFamily: getComputedStyle(el).fontFamily,
      dialogW: el.closest('[role="dialog"]')?.getBoundingClientRect().width,
    }));
    console.log("TITLE_METRICS:", JSON.stringify(titleMetrics));
    assert.equal(
      titleMetrics.scrollWidth <= titleMetrics.clientWidth + 1,
      true,
      `Header title 'Mindful AI Assistant' must not truncate (${JSON.stringify(titleMetrics)})`,
    );

    // 3. Drag the OPEN PANEL by its header and verify it actually moves
    const header = dialog.getByTestId("chatbot-header");
    const headerBox = await header.boundingBox();
    const dialogBefore = await dialog.boundingBox();
    assert.ok(headerBox && dialogBefore, "Header & dialog bounding boxes required");
    await page.mouse.move(headerBox.x + 60, headerBox.y + headerBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(headerBox.x - 120, headerBox.y - 80, { steps: 6 });
    await page.mouse.up();
    const dialogAfter = await dialog.boundingBox();
    assert.ok(
      dialogAfter && (dialogAfter.x < dialogBefore.x - 50 || dialogAfter.y < dialogBefore.y - 30),
      "Open panel must move when dragged by header",
    );

    // 4. Test real mouse click on CLOSE button, reopen, MINIMIZE button, reopen, RESET button
    await dialog.getByRole("button", { name: "Close Mindful AI Assistant" }).click();
    await dialog.waitFor({ state: "hidden", timeout: 5_000 });
    await launcher.click();
    await dialog.waitFor({ state: "visible", timeout: 5_000 });
    await dialog.getByRole("button", { name: "Minimize Mindful AI Assistant" }).click();
    await dialog.waitFor({ state: "hidden", timeout: 5_000 });
    await launcher.click();
    await dialog.waitFor({ state: "visible", timeout: 5_000 });
    await dialog.getByRole("button", { name: "Reset position" }).click();

    // 5. Verify all 4 interface languages translate UI elements completely
    const langSelect = dialog.locator("select");
    await langSelect.selectOption("ta");
    assert.match(await dialog.getByTestId("chatbot-mode-label").innerText(), /விருந்தினர் முறை/);
    assert.match(await dialog.getByTestId("chatbot-welcome-text").innerText(), /வணக்கம்/);
    await langSelect.selectOption("te");
    assert.match(await dialog.getByTestId("chatbot-mode-label").innerText(), /గెస్ట్ మోడ్/);
    assert.match(await dialog.getByTestId("chatbot-welcome-text").innerText(), /నమస్కారం/);
    await langSelect.selectOption("hi");
    assert.match(await dialog.getByTestId("chatbot-mode-label").innerText(), /अतिथि मोड/);
    assert.match(await dialog.getByTestId("chatbot-welcome-text").innerText(), /नमस्ते/);

    // Switch to Tamil and send a quick action
    await langSelect.selectOption("ta");
    await dialog.getByRole("button", { name: "காம்போக்களைப் பார்" }).click();

    // Verify rich cards, preferredLanguage=ta, and immediate feedback on returned messageId
    await dialog.getByTestId("chatbot-product-card").first().waitFor({ state: "visible", timeout: 10_000 });
    assert.equal(lastMessageBody?.preferredLanguage, "ta", "Should send preferredLanguage=ta");
    assert.equal(await dialog.getByTestId("chatbot-product-card").count(), 2, "Should render 2 product cards");
    const helpfulBtn = dialog.getByRole("button", { name: "பயனுள்ள பதில்", exact: true });
    await helpfulBtn.waitFor({ state: "visible", timeout: 5_000 });
    await helpfulBtn.click();
    await page.waitForTimeout(200);
    assert.equal(feedbackCalled, true, "Thumbs-up must call /api/chatbot/feedback");

    // Conversation persists across Close + Reopen
    await dialog.getByRole("button", { name: "மூடு" }).click();
    await dialog.waitFor({ state: "hidden", timeout: 5_000 });
    await page.getByRole("button", { name: "Mindful AI Assistant-ஐத் திற" }).click();
    await dialog.waitFor({ state: "visible", timeout: 5_000 });
    assert.equal(await dialog.getByTestId("chatbot-product-card").count(), 2, "Conversation must persist across close/reopen");

    // Escape closes dialog
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden", timeout: 5_000 });

    // 6. Other portals must NOT render chatbot launcher
    for (const portalPath of ["/admin/login", "/manufacturer/login", "/ambassador/auth"]) {
      await page.goto(`${BASE_URL}${portalPath}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(300);
      assert.equal(
        await page.getByRole("button", { name: /Mindful AI Assistant/i }).count(),
        0,
        `Chatbot must NOT mount on ${portalPath}`,
      );
    }

    // 7. Disabled backend state still allows closing
    healthMode = "disabled";
    await page.goto(`${BASE_URL}/`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Open Mindful AI Assistant" }).click();
    const disabledDialog = page.getByRole("dialog", { name: "Mindful AI Assistant" });
    await disabledDialog.getByText(/currently unavailable|disabled/i).waitFor({ state: "visible", timeout: 10_000 });
    await disabledDialog.getByRole("button", { name: "Close Mindful AI Assistant" }).click();
    await disabledDialog.waitFor({ state: "hidden", timeout: 5_000 });

    // 8. Mobile viewport check (390×844) + zero overflow + working close
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE_URL}/`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Open Mindful AI Assistant" }).click();
    const mobileDialog = page.getByRole("dialog", { name: "Mindful AI Assistant" });
    await mobileDialog.waitFor({ state: "visible", timeout: 10_000 });
    const mobileBox = await mobileDialog.boundingBox();
    assert.ok(mobileBox && mobileBox.width <= 390 && mobileBox.x >= 0, "Mobile dialog must fit inside 390px viewport");
    await mobileDialog.getByRole("button", { name: "Close Mindful AI Assistant" }).click();
    await mobileDialog.waitFor({ state: "hidden", timeout: 5_000 });

    // 9. Zero chatbot storage keys
    const storageKeys = await page.evaluate(() => ({
      local: Object.keys(window.localStorage).filter((k) => /chat/i.test(k)),
      session: Object.keys(window.sessionStorage).filter((k) => /chat/i.test(k)),
    }));
    assert.deepEqual(storageKeys.local, [], "No chatbot keys in localStorage");
    assert.deepEqual(storageKeys.session, [], "No chatbot keys in sessionStorage");

    console.log("PASS: chatbot-widget.e2e.cjs (Close/Minimize/Drag/Panel-Move/4-Lang/Mobile/Disabled/Zero-Storage)");
  } finally {
    if (browser) await browser.close();
    server.kill("SIGTERM");
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
