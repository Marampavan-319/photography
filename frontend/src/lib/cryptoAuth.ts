"use client";

export const DEFAULT_MFG_STUDIO_EMAIL = "";

/** No default Manufacturer password digest is configured. */
export const DEFAULT_MFG_AUTH_DIGEST = "";

export async function hashManufacturerSecret(
  email: string,
  password: string
): Promise<{ ok: true; digest: string } | { ok: false; error: string }> {
  if (typeof window === "undefined" || !window.crypto?.subtle) {
    return {
      ok: false,
      error:
        "Web Crypto API is unavailable in this browser context. Secure password hashing requires HTTPS or localhost.",
    };
  }
  const normalizedEmail = email.trim().toLowerCase();
  const payload = new TextEncoder().encode(
    `mindful-photo-mfg-salt::${normalizedEmail}::${password}`
  );
  const buffer = await window.crypto.subtle.digest("SHA-256", payload);
  const digest = Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return { ok: true, digest };
}
