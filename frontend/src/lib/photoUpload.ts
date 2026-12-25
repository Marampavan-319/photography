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
  quality = 0.82,
  requireDecodedImage = false
): Promise<string> {
  return new Promise((resolve, reject) => {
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
    img.onerror = () => requireDecodedImage ? reject(new Error("Invalid image")) : resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

function widthCheck(img: HTMLImageElement, maxDim: number, rawLen: number): boolean {
  return img.width <= maxDim && img.height <= maxDim && rawLen < 180_000;
}

export async function detectCustomerImageMime(file: File): Promise<string | null> {
  if (!file.size || file.size > MAX_UPLOAD_BYTES) return null;
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const jpeg = b.length >= 3 && b[0] === 255 && b[1] === 216 && b[2] === 255;
  const png = b.length >= 8 && [137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v);
  const webp = b.length >= 12 && [82,73,70,70].every((v,i)=>b[i]===v) && [87,69,66,80].every((v,i)=>b[i+8]===v);
  const detected = jpeg ? "image/jpeg" : png ? "image/png" : webp ? "image/webp" : null;
  const declared = file.type.toLowerCase().replace("image/jpg","image/jpeg");
  return detected && (!declared || declared === detected || declared === "application/octet-stream") ? detected : null;
}

export async function processCustomerPhotoUpload(
  file: File,
  options?: { maxDim?: number; quality?: number; verifyImage?: boolean }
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
    let input = file;
    if (options?.verifyImage) {
      const mime = await detectCustomerImageMime(file);
      if (!mime) return { ok: false, error: "The selected file is not a valid JPG, PNG or WebP image." };
      if (file.type !== mime) input = new File([file], file.name, { type: mime });
    }
    const rawDataUrl = await readFileAsDataUrl(input);
    const dataUrl = await compressDataUrl(
      rawDataUrl,
      input.type,
      options?.maxDim ?? 900,
      options?.quality ?? 0.82,
      options?.verifyImage ?? false
    );
    return {
      ok: true,
      photo: {
        dataUrl,
        fileName: file.name,
        fileSize: file.size,
        mimeType: input.type || "image/jpeg",
      },
    };
  } catch {
    return {
      ok: false,
      error: "Failed to read the selected photograph. Please try another file.",
    };
  }
}
