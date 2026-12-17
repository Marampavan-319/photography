import type { CategoryName, ComboPhotoRequirement, Product } from "@/types/store";

export const DRIVE_LINK_CATEGORIES: readonly CategoryName[] = [
  "Albums",
  "Polaroids",
  "Journal Books",
  "Mini Albums",
];

/**
 * Only Albums, Polaroids, Journal Books, and Mini Albums accept Google Drive
 * links instead of direct file uploads.
 */
export function requiresGoogleDriveLink(
  category: CategoryName | "Combo Collection"
): boolean {
  return DRIVE_LINK_CATEGORIES.includes(category as CategoryName);
}

/**
 * Resolves per-product submission type inside Combo Collections using the same
 * category rule (Albums, Polaroids, Journal Books, and Mini Albums use Google Drive Link).
 */
export function comboRequirementUsesDriveLink(
  requirement: Pick<ComboPhotoRequirement, "kind" | "label">
): boolean {
  if (
    requirement.kind === "album" ||
    requirement.kind === "polaroid" ||
    requirement.kind === "journal"
  ) {
    return true;
  }
  const lower = (requirement.label || "").toLowerCase();
  return (
    lower.includes("mini album") ||
    lower.includes("album") ||
    lower.includes("polaroid") ||
    lower.includes("journal") ||
    lower.includes("journey book")
  );
}

/**
 * Resolves how many direct upload photos an individual non-Drive product requires
 * for its currently selected options (e.g., 3-Page vs 6-Page Wall Calendar).
 */
export function resolveProductRequiredPhotoCount(
  product: Product,
  selectedOptions: Record<string, string> = {}
): number {
  if (product.category === "Calendars") {
    const sizeText = (selectedOptions["Size"] || product.sizeOptions[0]?.label || "").toLowerCase();
    const match = sizeText.match(/(\d+)\s*page/);
    if (match?.[1]) {
      const parsed = Number(match[1]);
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    }
  }
  return 1;
}

/**
 * Validates that a customer-supplied string is a valid Google Drive URL
 * (folder or file share link) using https/http.
 */
export function validateGoogleDriveLink(
  rawUrl: string
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: "Please paste your Google Drive link before continuing.",
    };
  }

  const candidate =
    /^https?:\/\//i.test(trimmed)
      ? trimmed
      : /^drive\.google\.com\b/i.test(trimmed)
      ? `https://${trimmed}`
      : "";

  if (!candidate) {
    return {
      ok: false,
      error:
        "Please enter a valid Google Drive URL starting with https://drive.google.com/...",
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      ok: false,
      error:
        "Please enter a valid Google Drive URL (e.g. https://drive.google.com/drive/folders/...).",
    };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return {
      ok: false,
      error: "Google Drive links must use https:// or http://.",
    };
  }

  const host = parsed.hostname.toLowerCase();
  const isGoogleDriveHost =
    host === "drive.google.com" || host === "www.drive.google.com";

  if (!isGoogleDriveHost) {
    return {
      ok: false,
      error:
        "Only Google Drive links (drive.google.com) are accepted for this product.",
    };
  }

  const hasTarget =
    (parsed.pathname && parsed.pathname !== "/" && parsed.pathname.length > 2) ||
    parsed.searchParams.has("id");

  if (!hasTarget) {
    return {
      ok: false,
      error:
        "Please paste the full Google Drive folder or file share link, not just the homepage URL.",
    };
  }

  return { ok: true, url: parsed.toString() };
}
