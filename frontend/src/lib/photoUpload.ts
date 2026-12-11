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
    return {
      ok: true,
      photo: {
        dataUrl,
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type || "image/jpeg",
      },
    };
  } catch {
    return {
      ok: false,
      error: "Failed to read the selected photograph. Please try another file.",
    };
  }
}
