import type { Product } from "@/types/store";
import { resolveProductSubmissionRule, type ResolvedComboRequirement } from "@/lib/catalogue-pricing";
// Submission behavior is determined by the database inventory SKU, not local category heuristics.
export function requiresGoogleDriveLink(product:Product,selectedOptions:Record<string,string>):boolean {
 return resolveProductSubmissionRule(product,selectedOptions)?.method==="drive";
}
export function comboRequirementUsesDriveLink(requirement:ResolvedComboRequirement):boolean {
 return requirement.submissionMethod==="drive";
}
export function resolveProductRequiredPhotoCount(product:Product,selectedOptions:Record<string,string>={}):number {
 const rule=resolveProductSubmissionRule(product,selectedOptions);return rule?.method==="upload"?rule.max:0;
}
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
