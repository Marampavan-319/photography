import type { Page } from "@playwright/test";

export async function captureNonHealthApiCalls(
  page: Page,
  action: () => Promise<void>
): Promise<string[]> {
  const calls: string[] = [];
  const onRequest = (req: import("@playwright/test").Request) => {
    const url = req.url();
    if (url.includes("/api/v1/") && !url.includes("/api/v1/health")) {
      calls.push(`${req.method()} ${url.replace(/^https?:\/\/[^/]+/, "")}`);
    }
  };
  page.on("request", onRequest);
  try {
    await action();
  } finally {
    page.off("request", onRequest);
  }
  return calls;
}
