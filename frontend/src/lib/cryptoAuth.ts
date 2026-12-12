"use client";

export const DEFAULT_MFG_STUDIO_EMAIL = "studio@mindfulphoto.in";

/**
 * Precomputed SHA-256 digest of the default Manufacturer demo passphrase
 * under the studio salt so no plain-text password needs to be persisted.
 */
export const DEFAULT_MFG_AUTH_DIGEST =
  "594f211d975e76ecbb9793b7026f3c5201a2f6a3d15d4231b73993af6cedd6b8";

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
