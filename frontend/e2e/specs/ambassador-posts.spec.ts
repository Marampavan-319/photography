import { expect, test } from "@playwright/test";

test.describe("Ambassador Campus Posts (/ambassador/posts/[id])", () => {
  test("requires authentication and shows honest unavailable state without reading demo localStorage posts", async ({
    page,
  }) => {
    // 1. Unauthenticated access redirects to /ambassador/auth
    await page.goto("/ambassador/posts/post-demo-1", { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/ambassador\/auth/);

    // 2. Even if demo posts exist in localStorage, authenticated user sees honest unavailable state
    await page.evaluate(() => {
      window.localStorage.setItem(
        "mp_ambassador_auth_v1",
        JSON.stringify({
          accessToken: "mock.ambassador.jwt",
          refreshToken: "mock-refresh",
          expiresAt: Math.floor(Date.now() / 1000) + 3600,
          expiresIn: 3600,
          userId: "amb-post-1",
          email: "posts@example.com",
        })
      );
      window.localStorage.setItem(
        "mp_ambassador_session_v1",
        JSON.stringify({
          ambassadorId: "amb-post-1",
          email: "posts@example.com",
          name: "Post Partner",
          referralCode: "MP-POSTS",
          signedInAt: new Date().toISOString(),
        })
      );
      window.localStorage.setItem(
        "mp_admin_posts_v1",
        JSON.stringify([
          {
            id: "post-demo-1",
            title: "Demo Campus Shoot",
            college: "Demo College",
            status: "Published",
            images: [],
          },
        ])
      );
    });

    await page.goto("/ambassador/posts/post-demo-1", { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/ambassador\/posts\/post-demo-1/);
    await expect(page.locator("main")).toContainText("Campus Posts Not Yet Available");
    await expect(page.locator("main")).not.toContainText("Demo Campus Shoot");
  });
});
