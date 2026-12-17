import assert from "node:assert/strict";
import http from "node:http";
import { describe, it } from "node:test";
import { ApiClientError } from "@/lib/apiClient";
import {
  BACKEND_UNAVAILABLE_MESSAGE,
  checkBackendConnectivity,
  createBackendHealthMonitor,
  isBackendConnectivityError,
  type CheckBackendConnectivityOptions,
} from "@/lib/backendConnectivity";

async function startHealthMockServer(
  port = 0,
  handler?: (req: http.IncomingMessage, res: http.ServerResponse) => void
): Promise<{ server: http.Server; port: number; baseUrl: string }> {
  const server = http.createServer((req, res) => {
    if (handler) {
      handler(req, res);
      return;
    }

    if (req.url?.startsWith("/api/v1/health")) {
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          success: true,
          data: {
            status: "ok",
            checks: { process: "up", database: "connected" },
          },
        })
      );
      return;
    }

    res.statusCode = 404;
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        success: false,
        error: { code: "NOT_FOUND", message: "Route not found" },
      })
    );
  });

  await new Promise<void>((resolve) => {
    server.listen(port, "127.0.0.1", resolve);
  });
  const addr = server.address();
  assert(addr && typeof addr === "object");

  return {
    server,
    port: addr.port,
    baseUrl: `http://127.0.0.1:${addr.port}/api/v1`,
  };
}

async function closeServer(server: http.Server): Promise<void> {
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
}

async function waitForCondition(
  predicate: () => boolean,
  timeoutMs = 1500
): Promise<void> {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error("Timed out waiting for connectivity state update");
    }
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
}

describe("Backend connectivity monitor", () => {
  it("exposes exact disconnected message constant", () => {
    assert.equal(
      BACKEND_UNAVAILABLE_MESSAGE,
      "Unable to connect to server. Please try again."
    );
  });

  it("distinguishes connectivity failures from ordinary 400/401/403/404/422 API errors", () => {
    for (const status of [400, 401, 403, 404, 422]) {
      const apiErr = new ApiClientError({
        message: "Application error",
        status,
        code: "APPLICATION_ERROR",
      });
      assert.equal(
        isBackendConnectivityError(apiErr),
        false,
        `Status ${status} must not be treated as disconnected`
      );
    }

    const netErr = new ApiClientError({
      message: "Network failure",
      status: 0,
      code: "NETWORK_ERROR",
      isNetworkError: true,
    });
    assert.equal(isBackendConnectivityError(netErr), true);

    const serverErr = new ApiClientError({
      message: "Bad gateway",
      status: 503,
      code: "SERVICE_UNAVAILABLE",
    });
    assert.equal(isBackendConnectivityError(serverErr), true);
    assert.equal(isBackendConnectivityError(new Error("boom"), true), true);
  });

  it("reports backend available when GET /api/v1/health responds", async () => {
    const { server, baseUrl } = await startHealthMockServer(0);
    const prevBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;
    process.env.NEXT_PUBLIC_API_BASE_URL = baseUrl;

    const statuses: boolean[] = [];
    const monitor = createBackendHealthMonitor({
      intervalMs: 40,
      onStatusChange: (isUnavailable) => statuses.push(isUnavailable),
    });

    try {
      monitor.start();
      await waitForCondition(() => statuses.length >= 1);
      assert.deepEqual(statuses, [false]);
    } finally {
      monitor.stop();
      await closeServer(server);
      if (prevBaseUrl === undefined) {
        delete process.env.NEXT_PUBLIC_API_BASE_URL;
      } else {
        process.env.NEXT_PUBLIC_API_BASE_URL = prevBaseUrl;
      }
    }
  });

  it("reports backend unavailable when server cannot be reached", async () => {
    const temp = await startHealthMockServer(0);
    await closeServer(temp.server);

    const prevBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;
    process.env.NEXT_PUBLIC_API_BASE_URL = temp.baseUrl;

    const statuses: boolean[] = [];
    const monitor = createBackendHealthMonitor({
      intervalMs: 40,
      onStatusChange: (isUnavailable) => statuses.push(isUnavailable),
    });

    try {
      monitor.start();
      await waitForCondition(() => statuses.length >= 1);
      assert.deepEqual(statuses, [true]);
    } finally {
      monitor.stop();
      if (prevBaseUrl === undefined) {
        delete process.env.NEXT_PUBLIC_API_BASE_URL;
      } else {
        process.env.NEXT_PUBLIC_API_BASE_URL = prevBaseUrl;
      }
    }
  });

  it("detects when backend stops after initially being available and when it reconnects", async () => {
    const initial = await startHealthMockServer(0);
    const port = initial.port;
    const prevBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;
    process.env.NEXT_PUBLIC_API_BASE_URL = initial.baseUrl;

    const statuses: boolean[] = [];
    const monitor = createBackendHealthMonitor({
      intervalMs: 40,
      onStatusChange: (isUnavailable) => statuses.push(isUnavailable),
    });

    let reconnectedServer: http.Server | null = null;
    try {
      // 1. Initial load: available
      monitor.start();
      await waitForCondition(() => statuses.length === 1);
      assert.deepEqual(statuses, [false]);

      // 2. Backend stops responding — wait for periodic interval poll
      await closeServer(initial.server);
      await waitForCondition(() => statuses.length >= 2);
      assert.deepEqual(statuses, [false, true]);

      // 3. Backend becomes available again — wait for periodic interval poll
      const restarted = await startHealthMockServer(port);
      reconnectedServer = restarted.server;
      await waitForCondition(() => statuses.length >= 3);
      assert.deepEqual(statuses, [false, true, false]);
    } finally {
      monitor.stop();
      if (reconnectedServer) {
        await closeServer(reconnectedServer);
      } else {
        await closeServer(initial.server).catch(() => undefined);
      }
      if (prevBaseUrl === undefined) {
        delete process.env.NEXT_PUBLIC_API_BASE_URL;
      } else {
        process.env.NEXT_PUBLIC_API_BASE_URL = prevBaseUrl;
      }
    }
  });

  it("prevents overlapping health checks and ignores 4xx HTTP errors during health checks", async () => {
    const { server, baseUrl } = await startHealthMockServer(0, (_req, res) => {
      res.statusCode = 404;
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          success: false,
          error: { code: "NOT_FOUND", message: "Not found" },
        })
      );
    });
    const prevBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;
    process.env.NEXT_PUBLIC_API_BASE_URL = baseUrl;

    try {
      const outcome = await checkBackendConnectivity();
      assert.equal(outcome, "available");

      let concurrentCalls = 0;
      let resolvePending!: (val: "available") => void;
      const monitor = createBackendHealthMonitor({
        intervalMs: 60_000,
        onStatusChange: () => undefined,
        checkConnectivity: () => {
          concurrentCalls += 1;
          return new Promise((resolve) => {
            resolvePending = resolve;
          });
        },
      });

      monitor.start();
      await monitor.checkNow();
      await monitor.checkNow();
      assert.equal(concurrentCalls, 1);

      resolvePending("available");
      monitor.stop();
    } finally {
      await closeServer(server);
      if (prevBaseUrl === undefined) {
        delete process.env.NEXT_PUBLIC_API_BASE_URL;
      } else {
        process.env.NEXT_PUBLIC_API_BASE_URL = prevBaseUrl;
      }
    }
  });

  it("cleans up polling intervals, event listeners, and aborts in-flight checks on unmount", async () => {
    const windowListeners = new Map<string, Set<EventListener>>();
    const documentListeners = new Map<string, Set<EventListener>>();
    let abortedOnStop = false;
    const statuses: boolean[] = [];

    let capturedOptions: CheckBackendConnectivityOptions | undefined;
    let resolveInFlight!: (res: "unavailable" | "aborted") => void;

    const monitor = createBackendHealthMonitor({
      intervalMs: 25,
      onStatusChange: (isUnavailable) => statuses.push(isUnavailable),
      checkConnectivity: (opts) => {
        capturedOptions = opts;
        opts.signal?.addEventListener("abort", () => {
          abortedOnStop = true;
        });
        return new Promise((resolve) => {
          resolveInFlight = resolve;
        });
      },
      addWindowListener: (type, listener) => {
        const set = windowListeners.get(type) ?? new Set();
        set.add(listener);
        windowListeners.set(type, set);
      },
      removeWindowListener: (type, listener) => {
        windowListeners.get(type)?.delete(listener);
      },
      addDocumentListener: (type, listener) => {
        const set = documentListeners.get(type) ?? new Set();
        set.add(listener);
        documentListeners.set(type, set);
      },
      removeDocumentListener: (type, listener) => {
        documentListeners.get(type)?.delete(listener);
      },
      isDocumentHidden: () => false,
    });

    monitor.start();
    assert.equal(windowListeners.get("online")?.size, 1);
    assert.equal(documentListeners.get("visibilitychange")?.size, 1);
    assert(capturedOptions?.signal);

    monitor.stop();

    assert.equal(abortedOnStop, true);
    assert.equal(windowListeners.get("online")?.size, 0);
    assert.equal(documentListeners.get("visibilitychange")?.size, 0);

    // Late resolution after unmount must not invoke onStatusChange
    resolveInFlight("unavailable");
    await new Promise((resolve) => setTimeout(resolve, 60));
    assert.deepEqual(statuses, []);
  });
});
