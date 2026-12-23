import { apiClient } from "@/lib/apiClient";
import { readStoredCustomerAuthSession } from "@/lib/customerAuth";
import type { UploadedCustomerPhoto } from "@/types/store";

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
] as const;

export const ALLOWED_IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp"];

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Could not read image file."));
      }
    };
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });
}

function compressDataUrl(
  rawDataUrl: string,
  mimeType: string,
  maxDim = 900,
  quality = 0.82
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (widthCheck(img, maxDim, rawDataUrl.length)) {
        resolve(rawDataUrl);
        return;
      }
      let { width, height } = img;
      if (width > height && width > maxDim) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else if (height > maxDim) {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const outType =
        mimeType === "image/png" && maxDim >= 800 ? "image/png" : "image/jpeg";
      const compressed = canvas.toDataURL(outType, quality);
      resolve(compressed.length < rawDataUrl.length ? compressed : rawDataUrl);
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

function widthCheck(img: HTMLImageElement, maxDim: number, rawLen: number): boolean {
  return img.width <= maxDim && img.height <= maxDim && rawLen < 180_000;
}

export async function processCustomerPhotoUpload(
  file: File,
  options?: { maxDim?: number; quality?: number }
): Promise<{ ok: true; photo: UploadedCustomerPhoto } | { ok: false; error: string }> {
  const lowerName = file.name.toLowerCase();
  const hasValidExt = ALLOWED_IMAGE_EXTENSIONS.some((ext) =>
    lowerName.endsWith(ext)
  );
  const hasValidMime = ALLOWED_IMAGE_MIME_TYPES.includes(
    file.type.toLowerCase() as (typeof ALLOWED_IMAGE_MIME_TYPES)[number]
  );

  if (!hasValidMime && !hasValidExt) {
    return {
      ok: false,
      error: "Unsupported file format. Please upload a JPG, JPEG, PNG, or WebP image.",
    };
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      error: "File size exceeds 5 MB. Please choose a smaller photograph.",
    };
  }

  try {
    const rawDataUrl = await readFileAsDataUrl(file);
    const dataUrl = await compressDataUrl(
      rawDataUrl,
      file.type,
      options?.maxDim ?? 900,
      options?.quality ?? 0.82
    );

    let storagePath: string | undefined;
    if (readStoredCustomerAuthSession()) {
      const formData = new FormData();
      formData.append("file", file);
      const uploaded = await apiClient.post<{ photoPath: string }>(
        "/uploads/photos",
        formData
      );
      if (uploaded && typeof uploaded.photoPath === "string") {
        storagePath = uploaded.photoPath;
      }
    }

    return {
      ok: true,
      photo: {
        dataUrl,
        ...(storagePath ? { storagePath } : {}),
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type || "image/jpeg",
      },
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : "Failed to upload the selected photograph. Please try another file.",
    };
  }
}

const MAX_DELETE_BATCH_SIZE = 20;
const MAX_SIGNED_URL_BATCH_SIZE = 100;
const SIGNED_URL_REFRESH_BUFFER_MS = 15_000;

export interface SignedPhotoUrlEntry {
  signedUrl: string | null;
  expiresIn?: number;
  expiresAt?: string;
  error?: string;
}

interface CachedSignedUrlEntry extends SignedPhotoUrlEntry {
  expiresAtMs: number;
}

// In-memory-only cache so temporary signed URLs are never persisted to Web Storage
const signedUrlCache = new Map<string, CachedSignedUrlEntry>();
const inflightSignedUrlRequests = new Map<string, Promise<void>>();

export function clearSignedPhotoUrlCache(): void {
  signedUrlCache.clear();
  inflightSignedUrlRequests.clear();
}

/**
 * Fetches temporary signed read URLs (`POST /api/v1/uploads/photos/signed-urls`)
 * with in-memory TTL caching and in-flight request deduplication.
 */
export async function fetchCustomerPhotoSignedUrls(
  paths: string[],
  options?: { forceRefresh?: boolean }
): Promise<Record<string, SignedPhotoUrlEntry>> {
  const result: Record<string, SignedPhotoUrlEntry> = {};
  if (!readStoredCustomerAuthSession()) return result;

  const uniquePaths = [...new Set(paths.map((p) => p.trim()).filter(Boolean))];
  if (uniquePaths.length === 0) return result;

  const now = Date.now();
  const pathsToFetch: string[] = [];
  const pendingPromises = new Set<Promise<void>>();
  const forceRefresh = Boolean(options?.forceRefresh);

  for (const path of uniquePaths) {
    const cached = signedUrlCache.get(path);
    if (
      !forceRefresh &&
      cached &&
      cached.signedUrl &&
      cached.expiresAtMs - SIGNED_URL_REFRESH_BUFFER_MS > now
    ) {
      result[path] = {
        signedUrl: cached.signedUrl,
        expiresIn: cached.expiresIn,
        expiresAt: cached.expiresAt,
      };
      continue;
    }
    const inflight = inflightSignedUrlRequests.get(path);
    if (inflight) {
      pendingPromises.add(inflight);
    } else {
      pathsToFetch.push(path);
    }
  }

  for (let i = 0; i < pathsToFetch.length; i += MAX_SIGNED_URL_BATCH_SIZE) {
    const chunk = pathsToFetch.slice(i, i + MAX_SIGNED_URL_BATCH_SIZE);
    const batchPromise = apiClient
      .post<{
        expiresIn: number;
        expiresAt: string;
        urls: Record<string, SignedPhotoUrlEntry>;
      }>("/uploads/photos/signed-urls", { paths: chunk })
      .then((res) => {
        const defaultExpiresAtMs = res.expiresAt
          ? Date.parse(res.expiresAt)
          : Date.now() + (res.expiresIn || 300) * 1000;
        for (const p of chunk) {
          const entry = res.urls?.[p];
          if (entry?.signedUrl) {
            const entryExpiresAtMs = entry.expiresAt ? Date.parse(entry.expiresAt) : defaultExpiresAtMs;
            signedUrlCache.set(p, {
              signedUrl: entry.signedUrl,
              expiresIn: entry.expiresIn ?? res.expiresIn,
              expiresAt: entry.expiresAt ?? res.expiresAt,
              expiresAtMs: Number.isFinite(entryExpiresAtMs) ? entryExpiresAtMs : defaultExpiresAtMs,
            });
          } else {
            signedUrlCache.set(p, {
              signedUrl: null,
              error: entry?.error || "Photo unavailable",
              expiresAtMs: Date.now() + 30_000,
            });
          }
        }
      })
      .catch((err) => {
        const message =
          err instanceof Error && err.message.trim()
            ? err.message
            : "Unable to load signed photo URL";
        for (const p of chunk) {
          signedUrlCache.set(p, {
            signedUrl: null,
            error: message,
            expiresAtMs: Date.now() + 10_000,
          });
        }
      })
      .finally(() => {
        for (const p of chunk) {
          inflightSignedUrlRequests.delete(p);
        }
      });

    for (const p of chunk) {
      inflightSignedUrlRequests.set(p, batchPromise);
    }
    pendingPromises.add(batchPromise);
  }

  if (pendingPromises.size > 0) {
    await Promise.all(pendingPromises);
  }

  for (const path of uniquePaths) {
    if (result[path]) continue;
    const cached = signedUrlCache.get(path);
    if (cached) {
      result[path] = {
        signedUrl: cached.signedUrl,
        expiresIn: cached.expiresIn,
        expiresAt: cached.expiresAt,
        ...(cached.error ? { error: cached.error } : {}),
      };
    } else {
      result[path] = { signedUrl: null, error: "Photo unavailable" };
    }
  }

  return result;
}

/**
 * Deletes unattached customer photos from private Storage (`DELETE /api/v1/uploads/photos`).
 * Safe to call best-effort on UI removal: skips when unauthenticated and ignores
 * 409/offline errors (the server enforces attachment and ownership checks).
 */
export async function deleteUnattachedCustomerPhotos(paths: string[]): Promise<void> {
  if (!readStoredCustomerAuthSession()) return;
  const uniquePaths = [...new Set(paths.map((p) => p.trim()).filter(Boolean))];
  if (uniquePaths.length === 0) return;

  for (let i = 0; i < uniquePaths.length; i += MAX_DELETE_BATCH_SIZE) {
    const chunk = uniquePaths.slice(i, i + MAX_DELETE_BATCH_SIZE);
    try {
      await apiClient.requestEnvelope("DELETE", "/uploads/photos", {
        paths: chunk,
      });
    } catch {
      // Best-effort cleanup; never block UI removal on network or 409 attachment errors
    }
  }
}
