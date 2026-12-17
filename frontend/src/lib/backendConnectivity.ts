import { apiClient, ApiClientError } from "@/lib/apiClient";

export const BACKEND_UNAVAILABLE_MESSAGE =
  "Unable to connect to server. Please try again.";

export const DEFAULT_HEALTH_POLL_INTERVAL_MS = 30_000;
export const DEFAULT_HEALTH_REQUEST_TIMEOUT_MS = 5_000;

export interface BackendHealthPayload {
  status: "ok" | "degraded";
  checks?: {
    process?: string;
    database?: string;
  };
}

export interface CheckBackendConnectivityOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

export type BackendConnectivityCheckResult = "available" | "unavailable" | "aborted";

/**
 * Distinguishes transport/availability failures from ordinary HTTP 4xx
 * application, validation, or authentication errors.
 */
export function isBackendConnectivityError(
  error: unknown,
  timedOut = false
): boolean {
  if (timedOut) {
    return true;
  }

  if (error instanceof ApiClientError) {
    if (error.isNetworkError) {
      return true;
    }
    if (error.code === "REQUEST_ABORTED") {
      return false;
    }
    if (error.status >= 400 && error.status < 500) {
      return false;
    }
    if (error.status >= 500) {
      return true;
    }
    if (error.status === 0) {
      return true;
    }
    return false;
  }

  if (error instanceof DOMException && error.name === "AbortError") {
    return false;
  }

  return true;
}

export async function checkBackendConnectivity(
  options: CheckBackendConnectivityOptions = {}
): Promise<BackendConnectivityCheckResult> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_HEALTH_REQUEST_TIMEOUT_MS;
  const controller = new AbortController();
  let timedOut = false;

  const handleCallerAbort = () => {
    controller.abort();
  };

  if (options.signal) {
    if (options.signal.aborted) {
      return "aborted";
    }
    options.signal.addEventListener("abort", handleCallerAbort, { once: true });
  }

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const health = await apiClient.get<BackendHealthPayload>("/health", {
      accessToken: null,
      cache: "no-store",
      signal: controller.signal,
    });

    if (options.signal?.aborted) {
      return "aborted";
    }

    if (
      health &&
      typeof health === "object" &&
      health.checks?.process === "down"
    ) {
      return "unavailable";
    }

    return "available";
  } catch (error) {
    if (options.signal?.aborted && !timedOut) {
      return "aborted";
    }

    return isBackendConnectivityError(error, timedOut)
      ? "unavailable"
      : "available";
  } finally {
    clearTimeout(timeoutId);
    if (options.signal) {
      options.signal.removeEventListener("abort", handleCallerAbort);
    }
  }
}

export interface BackendHealthMonitorOptions {
  intervalMs?: number;
  timeoutMs?: number;
  onStatusChange: (isUnavailable: boolean) => void;
  checkConnectivity?: (
    options: CheckBackendConnectivityOptions
  ) => Promise<BackendConnectivityCheckResult>;
  addWindowListener?: (type: string, listener: EventListener) => void;
  removeWindowListener?: (type: string, listener: EventListener) => void;
  addDocumentListener?: (type: string, listener: EventListener) => void;
  removeDocumentListener?: (type: string, listener: EventListener) => void;
  isDocumentHidden?: () => boolean;
}

export interface BackendHealthMonitor {
  start: () => void;
  stop: () => void;
  checkNow: () => Promise<void>;
}

export function createBackendHealthMonitor(
  options: BackendHealthMonitorOptions
): BackendHealthMonitor {
  const intervalMs = options.intervalMs ?? DEFAULT_HEALTH_POLL_INTERVAL_MS;
  const timeoutMs = options.timeoutMs ?? DEFAULT_HEALTH_REQUEST_TIMEOUT_MS;
  const checkConnectivity =
    options.checkConnectivity ?? checkBackendConnectivity;

  let intervalId: ReturnType<typeof setInterval> | null = null;
  let inFlightController: AbortController | null = null;
  let disposed = false;
  let currentUnavailable = false;
  let hasResolvedOnce = false;
  let listenersAttached = false;

  const setStatus = (nextUnavailable: boolean) => {
    if (disposed) {
      return;
    }
    if (!hasResolvedOnce || nextUnavailable !== currentUnavailable) {
      hasResolvedOnce = true;
      currentUnavailable = nextUnavailable;
      options.onStatusChange(nextUnavailable);
    }
  };

  const checkNow = async () => {
    if (disposed || inFlightController !== null) {
      return;
    }

    const controller = new AbortController();
    inFlightController = controller;

    try {
      const outcome = await checkConnectivity({
        signal: controller.signal,
        timeoutMs,
      });

      if (disposed || outcome === "aborted") {
        return;
      }

      setStatus(outcome === "unavailable");
    } finally {
      if (inFlightController === controller) {
        inFlightController = null;
      }
    }
  };

  const handleOnline: EventListener = () => {
    void checkNow();
  };

  const handleVisibilityChange: EventListener = () => {
    const hidden =
      options.isDocumentHidden?.() ??
      (typeof document !== "undefined" && document.hidden);
    if (!hidden) {
      void checkNow();
    }
  };

  const attachListeners = () => {
    if (listenersAttached) {
      return;
    }
    listenersAttached = true;

    if (options.addWindowListener) {
      options.addWindowListener("online", handleOnline);
    } else if (typeof window !== "undefined") {
      window.addEventListener("online", handleOnline);
    }

    if (options.addDocumentListener) {
      options.addDocumentListener("visibilitychange", handleVisibilityChange);
    } else if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityChange);
    }
  };

  const detachListeners = () => {
    if (!listenersAttached) {
      return;
    }
    listenersAttached = false;

    if (options.removeWindowListener) {
      options.removeWindowListener("online", handleOnline);
    } else if (typeof window !== "undefined") {
      window.removeEventListener("online", handleOnline);
    }

    if (options.removeDocumentListener) {
      options.removeDocumentListener("visibilitychange", handleVisibilityChange);
    } else if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    }
  };

  const start = () => {
    if (disposed) {
      return;
    }
    if (intervalId !== null) {
      return;
    }

    attachListeners();
    void checkNow();
    intervalId = setInterval(() => {
      void checkNow();
    }, intervalMs);
  };

  const stop = () => {
    if (disposed) {
      return;
    }
    disposed = true;

    if (intervalId !== null) {
      clearInterval(intervalId);
      intervalId = null;
    }

    if (inFlightController) {
      inFlightController.abort();
      inFlightController = null;
    }

    detachListeners();
  };

  return {
    start,
    stop,
    checkNow,
  };
}
