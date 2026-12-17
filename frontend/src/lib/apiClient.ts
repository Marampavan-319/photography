export interface ApiErrorDetail {
  field?: string;
  message: string;
  code?: string;
}

export interface ApiResponseMeta {
  requestId?: string;
  timestamp: string;
}

export interface ApiSuccessEnvelope<T> {
  success: true;
  code?: string;
  message?: string;
  data: T;
  meta?: ApiResponseMeta;
}

export interface ApiErrorEnvelope {
  success: false;
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
    requestId?: string;
  };
}

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export type QueryParamValue = string | number | boolean | null | undefined;

export interface ApiRequestOptions {
  headers?: HeadersInit;
  query?: Record<string, QueryParamValue>;
  /**
   * Explicit Bearer token override for this request.
   * Pass `null` to suppress attaching a token even if a provider is registered.
   */
  accessToken?: string | null;
  baseUrl?: string;
  signal?: AbortSignal;
  credentials?: RequestCredentials;
  cache?: RequestCache;
}

export type AccessTokenProvider = () =>
  | string
  | null
  | undefined
  | Promise<string | null | undefined>;

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: ApiErrorDetail[];
  readonly requestId?: string;
  readonly isNetworkError: boolean;

  constructor(params: {
    message: string;
    status: number;
    code: string;
    details?: ApiErrorDetail[];
    requestId?: string;
    isNetworkError?: boolean;
  }) {
    super(params.message);
    this.name = "ApiClientError";
    this.status = params.status;
    this.code = params.code;
    this.details = params.details;
    this.requestId = params.requestId;
    this.isNetworkError = Boolean(params.isNetworkError);
  }
}

const DEFAULT_BACKEND_API_BASE_URL = "http://localhost:4000/api/v1";

let accessTokenProvider: AccessTokenProvider | null = null;

/**
 * Registers a synchronous or asynchronous provider used by the API client
 * to retrieve the active user's Bearer access token when available.
 */
export function setApiAccessTokenProvider(
  provider: AccessTokenProvider | null
): void {
  accessTokenProvider = provider;
}

export function getApiBaseUrl(overrideBaseUrl?: string): string {
  const configured =
    overrideBaseUrl ??
    process.env.NEXT_PUBLIC_API_BASE_URL ??
    DEFAULT_BACKEND_API_BASE_URL;

  const trimmed = configured.trim();
  const normalized = trimmed.length > 0 ? trimmed : DEFAULT_BACKEND_API_BASE_URL;
  return normalized.replace(/\/+$/, "");
}

function buildRequestUrl(
  path: string,
  query?: Record<string, QueryParamValue>,
  overrideBaseUrl?: string
): string {
  const isAbsoluteUrl = /^https?:\/\//i.test(path);
  const baseUrl = getApiBaseUrl(overrideBaseUrl);
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const fullUrl = isAbsoluteUrl ? path : `${baseUrl}${normalizedPath}`;

  if (!query) {
    return fullUrl;
  }

  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && String(value) !== "") {
      searchParams.set(key, String(value));
    }
  }

  const queryString = searchParams.toString();
  if (!queryString) {
    return fullUrl;
  }

  const separator = fullUrl.includes("?") ? "&" : "?";
  return `${fullUrl}${separator}${queryString}`;
}

function isFormDataBody(body: unknown): body is FormData {
  return typeof FormData !== "undefined" && body instanceof FormData;
}

function isRawBodyInit(body: unknown): body is BodyInit {
  if (typeof body === "string") return true;
  if (typeof URLSearchParams !== "undefined" && body instanceof URLSearchParams) {
    return true;
  }
  if (typeof Blob !== "undefined" && body instanceof Blob) return true;
  if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) return true;
  return false;
}

function isApiErrorEnvelope(payload: unknown): payload is ApiErrorEnvelope {
  if (!payload || typeof payload !== "object") {
    return false;
  }
  const candidate = payload as { success?: unknown; error?: unknown };
  if (candidate.success !== false || !candidate.error || typeof candidate.error !== "object") {
    return false;
  }
  const errObj = candidate.error as { code?: unknown; message?: unknown };
  return typeof errObj.code === "string" && typeof errObj.message === "string";
}

function isApiSuccessEnvelope<T>(payload: unknown): payload is ApiSuccessEnvelope<T> {
  if (!payload || typeof payload !== "object") {
    return false;
  }
  const candidate = payload as { success?: unknown };
  return candidate.success === true && "data" in candidate;
}

async function resolveBearerToken(
  explicitToken?: string | null
): Promise<string | null> {
  if (explicitToken === null) {
    return null;
  }
  if (typeof explicitToken === "string") {
    const trimmed = explicitToken.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (!accessTokenProvider) {
    return null;
  }
  const provided = await accessTokenProvider();
  if (typeof provided !== "string") {
    return null;
  }
  const trimmed = provided.trim();
  return trimmed.length > 0 ? trimmed : null;
}

async function parseResponsePayload(response: Response): Promise<unknown> {
  if (response.status === 204) {
    return undefined;
  }

  const rawText = await response.text();
  if (!rawText.trim()) {
    return undefined;
  }

  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  if (contentType.includes("application/json")) {
    try {
      return JSON.parse(rawText) as unknown;
    } catch {
      throw new ApiClientError({
        message: "Received malformed JSON response from server",
        status: response.status,
        code: "INVALID_RESPONSE",
      });
    }
  }

  try {
    return JSON.parse(rawText) as unknown;
  } catch {
    return rawText;
  }
}

export async function apiRequestEnvelope<T>(
  method: HttpMethod,
  path: string,
  body?: unknown,
  options: ApiRequestOptions = {}
): Promise<ApiSuccessEnvelope<T>> {
  const url = buildRequestUrl(path, options.query, options.baseUrl);
  const headers = new Headers(options.headers);

  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }

  if (!headers.has("Authorization")) {
    const token = await resolveBearerToken(options.accessToken);
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  let requestBody: BodyInit | undefined;
  if (body !== undefined) {
    if (isFormDataBody(body)) {
      // Allow fetch to generate the multipart boundary automatically.
      headers.delete("Content-Type");
      requestBody = body;
    } else if (isRawBodyInit(body)) {
      requestBody = body;
    } else {
      if (!headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
      }
      requestBody = JSON.stringify(body);
    }
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: method === "GET" ? undefined : requestBody,
      signal: options.signal,
      credentials: options.credentials,
      cache: options.cache,
    });
  } catch (err) {
    const isAborted = err instanceof DOMException && err.name === "AbortError";
    throw new ApiClientError({
      message: isAborted
        ? "Request was cancelled"
        : "Unable to reach the Mindful Photography server. Please check your connection and try again.",
      status: 0,
      code: isAborted ? "REQUEST_ABORTED" : "NETWORK_ERROR",
      isNetworkError: !isAborted,
    });
  }

  const payload = await parseResponsePayload(response);

  if (!response.ok) {
    if (isApiErrorEnvelope(payload)) {
      throw new ApiClientError({
        message: payload.error.message,
        status: response.status,
        code: payload.error.code,
        details: payload.error.details,
        requestId: payload.error.requestId,
      });
    }

    throw new ApiClientError({
      message:
        typeof payload === "string" && payload.trim().length > 0
          ? `Request failed (${response.status})`
          : response.statusText || `Request failed (${response.status})`,
      status: response.status,
      code: "HTTP_ERROR",
    });
  }

  if (isApiErrorEnvelope(payload)) {
    throw new ApiClientError({
      message: payload.error.message,
      status: response.status,
      code: payload.error.code,
      details: payload.error.details,
      requestId: payload.error.requestId,
    });
  }

  if (isApiSuccessEnvelope<T>(payload)) {
    return payload;
  }

  return {
    success: true,
    data: payload as T,
  };
}

export async function apiRequest<T>(
  method: HttpMethod,
  path: string,
  body?: unknown,
  options: ApiRequestOptions = {}
): Promise<T> {
  const envelope = await apiRequestEnvelope<T>(method, path, body, options);
  return envelope.data;
}

export const apiClient = {
  get<T>(path: string, options?: ApiRequestOptions): Promise<T> {
    return apiRequest<T>("GET", path, undefined, options);
  },

  post<T>(path: string, body?: unknown, options?: ApiRequestOptions): Promise<T> {
    return apiRequest<T>("POST", path, body, options);
  },

  put<T>(path: string, body?: unknown, options?: ApiRequestOptions): Promise<T> {
    return apiRequest<T>("PUT", path, body, options);
  },

  patch<T>(path: string, body?: unknown, options?: ApiRequestOptions): Promise<T> {
    return apiRequest<T>("PATCH", path, body, options);
  },

  delete<T>(path: string, options?: ApiRequestOptions): Promise<T> {
    return apiRequest<T>("DELETE", path, undefined, options);
  },

  requestEnvelope: apiRequestEnvelope,
  setAccessTokenProvider: setApiAccessTokenProvider,
  getBaseUrl: getApiBaseUrl,
};
