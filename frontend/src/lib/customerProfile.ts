import { apiClient, ApiClientError } from "@/lib/apiClient";
import type { AccountStatus, CustomerProfile, SavedAddress } from "@/types/store";

export type ServerCustomerProfileRecord = Record<string, unknown>;

export interface CustomerProfileApiResponse {
  profile: ServerCustomerProfileRecord;
}

function pickString(
  record: ServerCustomerProfileRecord,
  keys: readonly string[]
): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed.length > 0) {
        return trimmed;
      }
    }
  }
  return undefined;
}

function resolveAccountStatus(
  record: ServerCustomerProfileRecord,
  fallback?: AccountStatus
): AccountStatus {
  const rawStatus = pickString(record, ["status", "account_status"]);
  if (rawStatus) {
    const lower = rawStatus.toLowerCase();
    if (lower === "inactive" || lower === "disabled" || lower === "suspended") {
      return "Inactive";
    }
    if (lower === "active") {
      return "Active";
    }
  }

  for (const boolKey of ["is_active", "active"]) {
    const val = record[boolKey];
    if (typeof val === "boolean") {
      return val ? "Active" : "Inactive";
    }
  }

  return fallback ?? "Active";
}

function formatRegisteredDate(raw: string | undefined, fallback?: string): string | undefined {
  if (!raw) return fallback;
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) return raw;
  return new Date(parsed).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/**
 * Maps fields returned by `GET /api/v1/customers/me` (`photo_profiles`) into
 * the frontend `CustomerProfile` model while preserving existing frontend values
 * for any fields not present or unsupported by the backend record.
 */
export function mapServerCustomerProfile(
  serverRecord: ServerCustomerProfileRecord,
  fallback: CustomerProfile
): CustomerProfile {
  const id = pickString(serverRecord, ["id", "user_id"]) ?? fallback.id;
  const email = (pickString(serverRecord, ["email"]) ?? fallback.email).toLowerCase();
  const name =
    pickString(serverRecord, ["full_name", "name", "display_name"]) ??
    fallback.name;
  const phone =
    pickString(serverRecord, ["phone", "phone_number", "mobile"]) ??
    fallback.phone;
  const city =
    typeof serverRecord.city === "string"
      ? serverRecord.city.trim()
      : serverRecord.city === null
        ? ""
        : fallback.city;
  const avatarUrl =
    pickString(serverRecord, ["avatar_url", "avatarUrl"]) ?? fallback.avatarUrl;
  const referredBy =
    pickString(serverRecord, ["referred_by", "referredBy", "referral_code"]) ??
    fallback.referredBy;
  const registeredAt = formatRegisteredDate(
    pickString(serverRecord, ["registered_at", "created_at"]),
    fallback.registeredAt
  );
  const status = resolveAccountStatus(serverRecord, fallback.status);

  return {
    ...fallback,
    id,
    name,
    email,
    phone,
    city,
    avatarUrl,
    status,
    registeredAt,
    referredBy,
  };
}

export async function fetchCustomerProfileFromApi(): Promise<ServerCustomerProfileRecord> {
  const result = await apiClient.get<CustomerProfileApiResponse>("/customers/me");
  if (!result || !result.profile || typeof result.profile !== "object" || Array.isArray(result.profile)) {
    throw new ApiClientError({
      message: "Customer profile response was malformed",
      status: 503,
      code: "INVALID_RESPONSE",
    });
  }
  return result.profile;
}

export function isUnauthorizedProfileError(err: unknown): boolean {
  return (
    err instanceof ApiClientError &&
    (err.status === 401 || err.code === "UNAUTHORIZED")
  );
}

export function formatProfileLoadError(err: unknown): string {
  if (err instanceof ApiClientError) {
    if (err.status === 401 || err.code === "UNAUTHORIZED") {
      return "Your session has expired or is invalid. Please sign in again.";
    }
    if (err.status === 404 || err.code === "NOT_FOUND") {
      return "Your server profile record was not found. Showing locally saved details.";
    }
    if (err.message.trim().length > 0) {
      return `${err.message} Showing locally saved details.`;
    }
  }
  return "Unable to load profile details from the server. Showing locally saved details.";
}

const PHONE_PATTERN = /^[+\d\s().-]+$/;

export function validateCustomerProfilePatch(input: {
  name?: string;
  phone?: string;
  city?: string;
}): { ok: true; payload: { name?: string; phone?: string; city?: string } } | { ok: false; error: string } {
  const payload: { name?: string; phone?: string; city?: string } = {};

  if (input.name !== undefined) {
    const trimmed = input.name.trim();
    if (trimmed.length < 2 || trimmed.length > 150) {
      return {
        ok: false,
        error: "Full name must be between 2 and 150 characters.",
      };
    }
    payload.name = trimmed;
  }

  if (input.phone !== undefined) {
    const trimmed = input.phone.trim();
    if (trimmed.length > 0) {
      if (trimmed.length < 7 || trimmed.length > 35 || !PHONE_PATTERN.test(trimmed)) {
        return {
          ok: false,
          error: "Phone number must be 7–35 characters and contain only digits, spaces, +, -, (, ), or .",
        };
      }
      payload.phone = trimmed;
    }
  }

  if (input.city !== undefined) {
    const trimmed = input.city.trim();
    if (trimmed.length > 100) {
      return {
        ok: false,
        error: "City must not exceed 100 characters.",
      };
    }
    payload.city = trimmed;
  }

  if (
    payload.name === undefined &&
    payload.phone === undefined &&
    payload.city === undefined
  ) {
    return {
      ok: false,
      error: "At least one of name, phone, or city must be provided.",
    };
  }

  return { ok: true, payload };
}

export async function updateCustomerProfileOnApi(input: {
  name?: string;
  phone?: string;
  city?: string;
}): Promise<ServerCustomerProfileRecord> {
  const validation = validateCustomerProfilePatch(input);
  if (!validation.ok) {
    throw new ApiClientError({
      message: validation.error,
      status: 422,
      code: "VALIDATION_ERROR",
    });
  }
  const result = await apiClient.patch<CustomerProfileApiResponse>(
    "/customers/me",
    validation.payload
  );
  if (!result || !result.profile || typeof result.profile !== "object") {
    throw new ApiClientError({
      message: "Customer profile update response was malformed",
      status: 503,
      code: "INVALID_RESPONSE",
    });
  }
  return result.profile;
}

export interface CustomerStateApiResponse {
  addresses: SavedAddress[];
  wishlist: string[];
  updatedAt?: string;
}

export async function fetchCustomerStateFromApi(): Promise<CustomerStateApiResponse> {
  const result = await apiClient.get<CustomerStateApiResponse>("/customers/me/state");
  return {
    addresses: Array.isArray(result?.addresses) ? result.addresses : [],
    wishlist: Array.isArray(result?.wishlist) ? result.wishlist : [],
    ...(typeof result?.updatedAt === "string" ? { updatedAt: result.updatedAt } : {}),
  };
}

export async function saveCustomerStateToApi(input: {
  addresses?: SavedAddress[];
  wishlist?: string[];
}): Promise<CustomerStateApiResponse> {
  const result = await apiClient.put<CustomerStateApiResponse>(
    "/customers/me/state",
    input
  );
  return {
    addresses: Array.isArray(result?.addresses) ? result.addresses : [],
    wishlist: Array.isArray(result?.wishlist) ? result.wishlist : [],
    ...(typeof result?.updatedAt === "string" ? { updatedAt: result.updatedAt } : {}),
  };
}
