import { apiClient, ApiClientError } from "@/lib/apiClient";
import type {
  CartItem,
  CategoryName,
  UploadedCustomerPhoto,
  UploadedPhotoGroup,
} from "@/types/store";

export const MAX_SERVER_CART_ITEMS = 20;
export const MAX_SERVER_TOTAL_CART_QUANTITY = 200;
export const MAX_SERVER_ITEM_QUANTITY = 100;
export const MAX_SERVER_CART_PAYLOAD_BYTES = 64 * 1024;
export const MAX_SERVER_PHOTO_DATA_URL_LENGTH = 32_768;
export const MAX_SERVER_PHOTO_GROUP_COUNT = 50;
export const MAX_SERVER_PHOTO_GROUP_REQUIRED_COUNT = 100;
export const MAX_SERVER_PHOTO_GROUPS_PER_ITEM = 20;

export interface ServerUploadedPhotoMeta {
  fileName: string;
  fileSize: number;
  mimeType: string;
  storagePath?: string;
  dataUrl?: string;
}

export interface ServerUploadedPhotoGroup {
  groupId: string;
  groupLabel: string;
  requiredCount: number;
  minRequiredCount?: number;
  photos: ServerUploadedPhotoMeta[];
  submissionType?: "upload" | "drive";
  googleDriveLink?: string;
}

export interface ServerCartItemInput {
  cartItemId: string;
  productId: string;
  name: string;
  category: string;
  price: number;
  qty: number;
  img: string;
  meta: string;
  options: Record<string, string>;
  monogram?: string;
  uploadedPhoto?: ServerUploadedPhotoMeta;
  uploadedPhotos?: ServerUploadedPhotoGroup[];
  googleDriveLink?: string;
  isCombo?: boolean;
  comboSlug?: string;
  comboOptionId?: string;
  priceNote?: string;
}

export interface SavedCartApiResponse {
  items: unknown[];
  itemCount: number;
  updatedAt?: string;
}

const VALID_CATEGORIES = new Set<string>([
  "Albums",
  "Frames",
  "Calendars",
  "Polaroids",
  "Mini Albums",
  "Journal Books",
  "Combo Collection",
]);

function normalizeCategory(raw: unknown): CategoryName | "Combo Collection" {
  if (typeof raw === "string" && VALID_CATEGORIES.has(raw)) {
    return raw as CategoryName | "Combo Collection";
  }
  return "Albums";
}

function serializePhotoMeta(
  photo: UploadedCustomerPhoto
): { ok: true; value: ServerUploadedPhotoMeta } | { ok: false; error: string } {
  const fileName = photo.fileName.trim().slice(0, 255);
  const mimeType = (photo.mimeType || "image/jpeg").trim().slice(0, 100);
  const fileSize =
    Number.isInteger(photo.fileSize) && photo.fileSize >= 1
      ? photo.fileSize
      : 1;

  if (!fileName || !mimeType) {
    return {
      ok: false,
      error: "Uploaded photo metadata is missing required file details.",
    };
  }

  if (fileSize > 10 * 1024 * 1024) {
    return {
      ok: false,
      error: `Photo "${fileName}" exceeds the 10 MB server cart metadata limit.`,
    };
  }

  if (photo.dataUrl && photo.dataUrl.length > MAX_SERVER_PHOTO_DATA_URL_LENGTH) {
    return {
      ok: false,
      error: `Selected photo "${fileName}" uses inline data (${photo.dataUrl.length} chars) exceeding the backend 32 KB cart limit and cannot sync to your account until photo upload integration is enabled.`,
    };
  }

  const out: ServerUploadedPhotoMeta = {
    fileName,
    fileSize,
    mimeType,
  };

  if (photo.storagePath && photo.storagePath.trim().length > 0) {
    out.storagePath = photo.storagePath.trim().slice(0, 500);
  }
  if (photo.dataUrl && photo.dataUrl.trim().length > 0) {
    out.dataUrl = photo.dataUrl;
  }

  return { ok: true, value: out };
}

export function serializeCartItemsForServer(
  items: CartItem[]
): { ok: true; items: ServerCartItemInput[] } | { ok: false; error: string } {
  if (items.length > MAX_SERVER_CART_ITEMS) {
    return {
      ok: false,
      error: `Cart cannot contain more than ${MAX_SERVER_CART_ITEMS} distinct items.`,
    };
  }

  let totalQty = 0;
  const serialized: ServerCartItemInput[] = [];

  for (const item of items) {
    if (!Number.isInteger(item.qty) || item.qty < 1 || item.qty > MAX_SERVER_ITEM_QUANTITY) {
      return {
        ok: false,
        error: `Quantity for "${item.name}" must be between 1 and ${MAX_SERVER_ITEM_QUANTITY}.`,
      };
    }
    totalQty += item.qty;

    const cleanOptions: Record<string, string> = {};
    for (const [k, v] of Object.entries(item.options ?? {})) {
      const key = k.trim().slice(0, 80);
      const val = String(v).trim().slice(0, 200);
      if (key.length > 0 && val.length > 0) {
        cleanOptions[key] = val;
      }
    }

    if (Object.keys(cleanOptions).length > 20) {
      return {
        ok: false,
        error: `Item "${item.name}" has too many options to sync with the server.`,
      };
    }

    const outItem: ServerCartItemInput = {
      cartItemId: item.cartItemId.trim().slice(0, 120),
      productId: item.productId.trim().slice(0, 120),
      name: item.name.trim().slice(0, 200),
      category: item.category.trim().slice(0, 100),
      price: Number.isFinite(item.price) && item.price >= 0 ? item.price : 0,
      qty: item.qty,
      img: item.img.trim().slice(0, 500),
      meta: (item.meta || "").trim().slice(0, 500),
      options: cleanOptions,
    };

    if (item.monogram && item.monogram.trim().length > 0) {
      outItem.monogram = item.monogram.trim().slice(0, 100);
    }

    if (item.uploadedPhoto) {
      const photoRes = serializePhotoMeta(item.uploadedPhoto);
      if (!photoRes.ok) {
        return photoRes;
      }
      outItem.uploadedPhoto = photoRes.value;
    }

    if (item.uploadedPhotos && item.uploadedPhotos.length > 0) {
      if (item.uploadedPhotos.length > MAX_SERVER_PHOTO_GROUPS_PER_ITEM) {
        return {
          ok: false,
          error: `Item "${item.name}" exceeds the ${MAX_SERVER_PHOTO_GROUPS_PER_ITEM}-group server cart limit.`,
        };
      }

      const serializedGroups: ServerUploadedPhotoGroup[] = [];
      for (const grp of item.uploadedPhotos) {
        if (
          grp.requiredCount > MAX_SERVER_PHOTO_GROUP_REQUIRED_COUNT ||
          grp.photos.length > MAX_SERVER_PHOTO_GROUP_COUNT ||
          (grp.minRequiredCount !== undefined &&
            grp.minRequiredCount > MAX_SERVER_PHOTO_GROUP_REQUIRED_COUNT)
        ) {
          return {
            ok: false,
            error: `Combo photo group "${grp.groupLabel}" exceeds the current backend cart schema limit and cannot sync to your account.`,
          };
        }

        const serializedPhotos: ServerUploadedPhotoMeta[] = [];
        for (const p of grp.photos) {
          const pRes = serializePhotoMeta(p);
          if (!pRes.ok) {
            return pRes;
          }
          serializedPhotos.push(pRes.value);
        }

        const outGrp: ServerUploadedPhotoGroup = {
          groupId: grp.groupId.trim().slice(0, 100),
          groupLabel: grp.groupLabel.trim().slice(0, 150),
          requiredCount: Math.max(1, grp.requiredCount),
          photos: serializedPhotos,
        };
        if (grp.minRequiredCount !== undefined) {
          outGrp.minRequiredCount = Math.max(1, grp.minRequiredCount);
        }
        if (grp.submissionType === "upload" || grp.submissionType === "drive") {
          outGrp.submissionType = grp.submissionType;
        }
        if (grp.googleDriveLink && grp.googleDriveLink.trim().length > 0) {
          outGrp.googleDriveLink = grp.googleDriveLink.trim().slice(0, 2000);
        }
        serializedGroups.push(outGrp);
      }
      outItem.uploadedPhotos = serializedGroups;
    }

    if (item.googleDriveLink && item.googleDriveLink.trim().length > 0) {
      outItem.googleDriveLink = item.googleDriveLink.trim().slice(0, 2000);
    }

    if (item.isCombo !== undefined) {
      outItem.isCombo = item.isCombo;
    }
    if (item.comboSlug && item.comboSlug.trim().length > 0) {
      outItem.comboSlug = item.comboSlug.trim().slice(0, 120);
    }
    if (item.comboOptionId && item.comboOptionId.trim().length > 0) {
      outItem.comboOptionId = item.comboOptionId.trim().slice(0, 120);
    }
    if (item.priceNote && item.priceNote.trim().length > 0) {
      outItem.priceNote = item.priceNote.trim().slice(0, 300);
    }

    serialized.push(outItem);
  }

  if (totalQty > MAX_SERVER_TOTAL_CART_QUANTITY) {
    return {
      ok: false,
      error: `Total cart quantity cannot exceed ${MAX_SERVER_TOTAL_CART_QUANTITY}.`,
    };
  }

  const byteLength = new TextEncoder().encode(
    JSON.stringify({ items: serialized })
  ).length;
  if (byteLength > MAX_SERVER_CART_PAYLOAD_BYTES) {
    return {
      ok: false,
      error: `Cart payload (${Math.ceil(byteLength / 1024)} KB) exceeds the backend 64 KB saved cart limit and cannot sync until photo paths replace inline Base64 data.`,
    };
  }

  return { ok: true, items: serialized };
}

function normalizePhotoMeta(raw: unknown): UploadedCustomerPhoto | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const candidate = raw as Record<string, unknown>;
  if (
    typeof candidate.fileName !== "string" ||
    typeof candidate.fileSize !== "number" ||
    typeof candidate.mimeType !== "string"
  ) {
    return undefined;
  }

  return {
    dataUrl: typeof candidate.dataUrl === "string" ? candidate.dataUrl : "",
    fileName: candidate.fileName,
    fileSize: candidate.fileSize,
    mimeType: candidate.mimeType,
    ...(typeof candidate.storagePath === "string"
      ? { storagePath: candidate.storagePath }
      : {}),
  };
}

function normalizePhotoGroups(raw: unknown): UploadedPhotoGroup[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const groups: UploadedPhotoGroup[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const candidate = entry as Record<string, unknown>;
    if (
      typeof candidate.groupId !== "string" ||
      typeof candidate.groupLabel !== "string" ||
      typeof candidate.requiredCount !== "number" ||
      !Array.isArray(candidate.photos)
    ) {
      continue;
    }

    const photos: UploadedCustomerPhoto[] = [];
    for (const p of candidate.photos) {
      const normalized = normalizePhotoMeta(p);
      if (normalized) photos.push(normalized);
    }

    groups.push({
      groupId: candidate.groupId,
      groupLabel: candidate.groupLabel,
      requiredCount: candidate.requiredCount,
      ...(typeof candidate.minRequiredCount === "number"
        ? { minRequiredCount: candidate.minRequiredCount }
        : {}),
      photos,
      ...(candidate.submissionType === "upload" ||
      candidate.submissionType === "drive"
        ? { submissionType: candidate.submissionType }
        : {}),
      ...(typeof candidate.googleDriveLink === "string"
        ? { googleDriveLink: candidate.googleDriveLink }
        : {}),
    });
  }
  return groups;
}

export function normalizeServerCartItems(rawItems: unknown): CartItem[] {
  if (!Array.isArray(rawItems)) {
    throw new ApiClientError({
      message: "Received invalid cart data from server",
      status: 503,
      code: "INVALID_RESPONSE",
    });
  }

  const normalized: CartItem[] = [];
  for (const entry of rawItems) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new ApiClientError({
        message: "Received malformed cart item from server",
        status: 503,
        code: "INVALID_RESPONSE",
      });
    }
    const candidate = entry as Record<string, unknown>;
    if (
      typeof candidate.cartItemId !== "string" ||
      typeof candidate.productId !== "string" ||
      typeof candidate.name !== "string" ||
      typeof candidate.price !== "number" ||
      !Number.isFinite(candidate.price) ||
      typeof candidate.qty !== "number" ||
      !Number.isInteger(candidate.qty) ||
      candidate.qty < 1 ||
      typeof candidate.img !== "string"
    ) {
      throw new ApiClientError({
        message: "Received invalid cart item fields from server",
        status: 503,
        code: "INVALID_RESPONSE",
      });
    }

    const options: Record<string, string> = {};
    if (candidate.options && typeof candidate.options === "object" && !Array.isArray(candidate.options)) {
      for (const [k, v] of Object.entries(candidate.options as Record<string, unknown>)) {
        if (typeof v === "string") {
          options[k] = v;
        }
      }
    }

    const uploadedPhoto = normalizePhotoMeta(candidate.uploadedPhoto);
    const uploadedPhotos = normalizePhotoGroups(candidate.uploadedPhotos);

    normalized.push({
      cartItemId: candidate.cartItemId,
      productId: candidate.productId,
      name: candidate.name,
      category: normalizeCategory(candidate.category),
      price: candidate.price,
      qty: candidate.qty,
      img: candidate.img,
      meta: typeof candidate.meta === "string" ? candidate.meta : "",
      options,
      ...(typeof candidate.monogram === "string" ? { monogram: candidate.monogram } : {}),
      ...(uploadedPhoto ? { uploadedPhoto } : {}),
      ...(uploadedPhotos ? { uploadedPhotos } : {}),
      ...(typeof candidate.googleDriveLink === "string"
        ? { googleDriveLink: candidate.googleDriveLink }
        : {}),
      ...(typeof candidate.isCombo === "boolean" ? { isCombo: candidate.isCombo } : {}),
      ...(typeof candidate.comboSlug === "string" ? { comboSlug: candidate.comboSlug } : {}),
      ...(typeof candidate.comboOptionId === "string"
        ? { comboOptionId: candidate.comboOptionId }
        : {}),
      ...(typeof candidate.priceNote === "string" ? { priceNote: candidate.priceNote } : {}),
    });
  }

  return normalized;
}

export async function fetchSavedCartFromApi(): Promise<CartItem[]> {
  const result = await apiClient.get<SavedCartApiResponse>("/cart");
  if (!result || !Array.isArray(result.items)) {
    throw new ApiClientError({
      message: "Saved cart response was malformed",
      status: 503,
      code: "INVALID_RESPONSE",
    });
  }
  return normalizeServerCartItems(result.items);
}

export async function saveCartToApi(
  items: ServerCartItemInput[]
): Promise<CartItem[]> {
  const result = await apiClient.put<SavedCartApiResponse>("/cart", { items });
  if (!result || !Array.isArray(result.items)) {
    throw new ApiClientError({
      message: "Saved cart response was malformed",
      status: 503,
      code: "INVALID_RESPONSE",
    });
  }
  return normalizeServerCartItems(result.items);
}

export function isUnauthorizedCartError(err: unknown): boolean {
  return (
    err instanceof ApiClientError &&
    (err.status === 401 || err.code === "UNAUTHORIZED")
  );
}

export function formatCartApiError(err: unknown, actionLabel = "sync"): string {
  if (err instanceof ApiClientError) {
    if (err.status === 401 || err.code === "UNAUTHORIZED") {
      return "Your session has expired or is invalid. Please sign in again.";
    }
    if (err.status === 422 && err.details && err.details.length > 0) {
      return err.details[0].message;
    }
    if (err.message.trim().length > 0) {
      return err.message;
    }
  }
  return `Unable to ${actionLabel} your shopping cart with the server right now. Changes remain saved locally.`;
}
